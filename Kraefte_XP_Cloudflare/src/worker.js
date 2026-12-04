import { tasks } from "./checks.js";
import { books } from "../public/catalog.js";

const taskById = new Map(tasks.map(task => [task.id, task]));
const gradeByBook = new Map(books.map(book => [book.id, book.grade]));
const rewards = [
  { id: "stundenplus", label: "Stundenplus", cost: 400,
    description: "Bitte Frau Meyer um ein Plus für eine Unterrichtsstunde." },
  { id: "hausaufgabenjoker", label: "Hausaufgabenjoker", cost: 1000,
    description: "Bitte Frau Meyer darum, einmal eine vereinbarte Hausaufgabe auszulassen." },
  { id: "partnerwahl", label: "Freie Partnerwahl", cost: 100,
    description: "Bitte Frau Meyer darum, bei einer passenden Partnerarbeit selbst zu wählen." },
  { id: "sitzplatzwahl", label: "Sitzplatzwahl", cost: 150,
    description: "Bitte Frau Meyer darum, deinen Sitzplatz für eine Unterrichtsstunde selbst zu wählen." },
  { id: "einzelbonbon", label: "Süßigkeit für Dich", cost: 200,
    description: "Frag bei Frau Meyer eine Süßigkeit für dich an." },
  { id: "musikjoker", label: "Musikjoker", cost: 150,
    description: "Höre in einer vereinbarten Einzelarbeitsphase 15 Minuten lang eigene Musik über Kopfhörer." }
];
const fundOptions = [
  { id: "kuchen", label: "Kuchen für die Klasse", target: 21000 },
  { id: "suessigkeiten", label: "Süßigkeiten für die Klasse", target: 10000 }
];
const pagesOrigin = "https://fraumeyer-lab.github.io";
const hintFactors = [100, 70, 40];
const sessionAge = 8 * 60 * 60;
const codePattern = /^[\x21-\x7e]{22,128}$/;
const studentAlphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const studentCodePattern = /^XP[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{26}$/;
const encoder = new TextEncoder();
const unauthorized = "Bitte melde dich mit deinem persönlichen Code an.";
const totalsSql = `
  SELECT
    COALESCE((SELECT SUM(earned) FROM progress WHERE account_id = ?1), 0) AS earned,
    COALESCE((SELECT SUM(cost) FROM redemptions WHERE account_id = ?1 AND status <> 'rejected'), 0) +
    COALESCE((SELECT SUM(amount) FROM donations WHERE account_id = ?1), 0) AS spent
`;
const timesRedeemedSql = "SELECT COUNT(*) AS used FROM redemptions WHERE account_id = ?1 AND reward_id = ?2 AND status = 'used'";

class Problem extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function randomCode(bytes) {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(bytes))))
    .replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function formatStudentCode(symbols) {
  return "XP-" + symbols.match(/.{1,5}/g).join("-");
}

function randomStudentCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(26));
  return formatStudentCode(Array.from(bytes, byte => studentAlphabet[byte & 31]).join(""));
}

function studentCodeInput(code) {
  const withoutSpaces = code.replace(/[\s\u200B-\u200D\u2060]/g, "");
  const compact = withoutSpaces.replace(/[-\u2010-\u2015\u2212]/g, "").toUpperCase();
  return studentCodePattern.test(compact) ? formatStudentCode(compact.slice(2)) : withoutSpaces;
}

async function hash(value) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
  return [...digest].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

function teacherCredential(env) {
  const code = typeof env.TEACHER_CODE === "string" ? env.TEACHER_CODE.trim() : "";
  return codePattern.test(code) ? hash(code) : null;
}

function sessionCookie(url, token, age) {
  const secure = url.protocol === "https:";
  const name = secure ? "__Host-xp_session" : "xp_local_session";
  return {
    name,
    header: `${name}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure ? "; Secure" : ""}`
  };
}

async function sessionHash(request, url) {
  const name = sessionCookie(url, "", 0).name;
  for (const part of (request.headers.get("Cookie") || "").split(";")) {
    const [key, value] = part.trim().split("=", 2);
    if (key === name && /^[A-Za-z0-9_-]{43}$/.test(value || "")) return hash(value);
  }
  return "";
}

async function accountFor(request, url, env) {
  const tokenHash = await sessionHash(request, url);
  if (!tokenHash) throw new Problem(401, unauthorized);
  const account = await env.DB.prepare(`
    SELECT a.id, a.name, a.class_name, a.role, a.code_hash, s.credential_hash, s.token_hash
    FROM sessions s JOIN accounts a ON a.id = s.account_id
    WHERE s.token_hash = ? AND s.expires > unixepoch()
      AND (a.role = 'teacher' OR s.credential_hash = a.code_hash)
  `).bind(tokenHash).first();
  if (!account || (account.role === "teacher" &&
      account.credential_hash !== (account.code_hash ?? await teacherCredential(env)))) {
    throw new Problem(401, unauthorized);
  }
  return account;
}

async function signIn(request, url, env, body) {
  const code = typeof body.code === "string" ? body.code.trim() : "";
  const studentCode = studentCodeInput(code);
  if (!codePattern.test(code) && !codePattern.test(studentCode)) {
    throw new Problem(401, "Der Anmeldecode ist ungültig.");
  }
  const credential = codePattern.test(code) ? await hash(code) : "";
  const studentHash = studentCode === code ? credential : await hash(studentCode);
  const teacher = await env.DB.prepare("SELECT code_hash FROM accounts WHERE id = 1 AND role = 'teacher'").first();
  const teacherHash = teacher?.code_hash ?? await teacherCredential(env);
  const isTeacher = credential && teacherHash !== null &&
    crypto.subtle.timingSafeEqual(encoder.encode(credential), encoder.encode(teacherHash));
  const result = await env.DB.prepare(`
    SELECT id, role, name, class_name, code_hash FROM accounts
    WHERE (?1 = 1 AND role = 'teacher') OR (role = 'student' AND code_hash IN (?2, ?3))
    ORDER BY role = 'teacher' DESC, code_hash = ?2 DESC
  `).bind(isTeacher ? 1 : 0, credential, studentHash).first();
  if (!result) {
    if (!teacherHash) throw new Problem(503, "Der Lehrkraft-Zugang ist noch nicht eingerichtet.");
    throw new Problem(401, "Der Anmeldecode ist ungültig.");
  }

  const token = randomCode(32);
  const oldToken = await sessionHash(request, url);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions WHERE token_hash = ? OR expires <= unixepoch()").bind(oldToken),
    env.DB.prepare(`
      INSERT INTO sessions (token_hash, account_id, credential_hash, expires)
      VALUES (?, ?, ?, unixepoch() + ?)
    `).bind(await hash(token), result.id, result.role === "teacher" ? credential : result.code_hash, sessionAge)
  ]);
  return { state: await snapshot(env.DB, result), cookie: sessionCookie(url, token, sessionAge).header };
}

async function setTeacherCode(request, url, env, body) {
  const code = typeof body.code === "string" ? body.code.trim() : "";
  if (!codePattern.test(code)) {
    throw new Problem(400, "Verwende einen zufälligen Code mit mindestens 22 Zeichen ohne Leerzeichen.");
  }
  if (typeof body.token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(body.token)) {
    throw new Problem(403, "Dieser Einrichtungslink ist ungültig oder abgelaufen.");
  }
  const [tokenHash, codeHash] = await Promise.all([hash(body.token), hash(code)]);
  const [change] = await env.DB.batch([
    env.DB.prepare(`
      UPDATE accounts SET code_hash = ?1 WHERE id = 1 AND role = 'teacher' AND EXISTS (
        SELECT 1 FROM teacher_setup WHERE id = 1 AND token_hash = ?2 AND expires > unixepoch()
      )
    `).bind(codeHash, tokenHash),
    env.DB.prepare("DELETE FROM teacher_setup WHERE id = 1 AND token_hash = ?").bind(tokenHash)
  ]);
  if (!change.meta.changes) throw new Problem(403, "Dieser Einrichtungslink ist bereits benutzt oder abgelaufen.");
  return signIn(request, url, env, { code });
}

function possibleXp(task, state) {
  return state.revealed ? 0 : Math.floor(task.xp * hintFactors[state.hints] / 100);
}

function taskView(task, state = { hints: 0, revealed: 0, solved: 0, earned: 0 }) {
  const { id, book, titel, frage, auswahl, xp } = task;
  return { id, book, titel, frage, auswahl, xp, hints: task.hilfen.slice(0, state.hints),
    solution: state.revealed || state.solved ? task.loesung : null,
    solved: Boolean(state.solved), earned: state.earned, possible: possibleXp(task, state) };
}

function classKey(name) {
  return name.trim().normalize("NFC").toLocaleLowerCase("de");
}

function taskForClass(task, className) {
  const tenthGrade = /^(?:(?:klasse|jahrgang|jg\.?)\s+)?10(?:$|[\s.-]|[a-z]$)/.test(className);
  return tenthGrade && gradeByBook.get(task.book) !== 10 ? { ...task, xp: 0 } : task;
}

function nextPrice(price) {
  return Math.min(Number.MAX_SAFE_INTEGER, price + Math.ceil(price / 2));
}

function rewardPrice(price, used) {
  for (let count = 0; count < used && price < Number.MAX_SAFE_INTEGER; count++) {
    price = nextPrice(price);
  }
  return price;
}

function fundRound(fund, total) {
  let { target } = fund;
  let offset = 0;
  let round = 1;
  while (total - offset >= target) {
    offset += target;
    target = nextPrice(target);
    round++;
  }
  return { target, raised: total - offset, round, offset };
}

function classFunds(rows, key) {
  return fundOptions.map(fund => {
    const total = rows.find(row => row.class_key === key && row.fund_id === fund.id)?.raised ?? 0;
    const { target, raised, round } = fundRound(fund, total);
    return { id: fund.id, label: fund.label, target, raised, round };
  });
}

async function activePair(db, account) {
  if (!account.token_hash || account.role !== "student") return null;
  return db.prepare(`
    SELECT p.partner_id, p.book_id, a.name FROM lesson_pairs p JOIN accounts a ON a.id = p.partner_id
    WHERE p.session_hash = ? AND a.role = 'student' AND a.code_hash = p.partner_credential
  `).bind(account.token_hash).first();
}

async function joinPair(db, account, body) {
  if (!tasks.some(task => task.book === body.book)) throw new Problem(404, "Dieses Lernheft gibt es nicht.");
  const code = typeof body.code === "string" ? body.code.trim() : "";
  const normalized = studentCodeInput(code);
  if (!codePattern.test(normalized)) throw new Problem(400, "Gib den persönlichen Code der zweiten Person ein.");
  const normalizedHash = await hash(normalized);
  const partner = await db.prepare(`
    SELECT id, class_name, code_hash FROM accounts WHERE code_hash IN (?1, ?2) AND role = 'student'
    ORDER BY code_hash = ?1 DESC
  `).bind(code === normalized ? normalizedHash : await hash(code), normalizedHash).first();
  if (!partner || partner.id === account.id || classKey(partner.class_name) !== classKey(account.class_name)) {
    throw new Problem(400, "Für den Partner-Modus braucht ihr zwei verschiedene Konten derselben Klasse.");
  }
  await db.prepare(`
    INSERT INTO lesson_pairs (session_hash, partner_id, partner_credential, book_id) VALUES (?, ?, ?, ?)
    ON CONFLICT (session_hash) DO UPDATE SET partner_id = excluded.partner_id,
      partner_credential = excluded.partner_credential, book_id = excluded.book_id
  `).bind(account.token_hash, partner.id, partner.code_hash, body.book).run();
  return "Partner-Modus gestartet.";
}

async function snapshot(db, account) {
  if (account.role === "teacher") {
    const [accounts, requests, donations] = await db.batch([
      db.prepare(`
        SELECT a.id, a.name, a.class_name, a.code_version,
          COALESCE(p.earned, 0) AS earned,
          COALESCE(p.earned, 0) - COALESCE(r.spent, 0) - COALESCE(d.spent, 0) AS balance
        FROM accounts a
        LEFT JOIN (SELECT account_id, SUM(earned) AS earned FROM progress GROUP BY account_id) p
          ON p.account_id = a.id
        LEFT JOIN (SELECT account_id, SUM(cost) AS spent FROM redemptions WHERE status <> 'rejected'
                   GROUP BY account_id) r ON r.account_id = a.id
        LEFT JOIN (SELECT account_id, SUM(amount) AS spent FROM donations GROUP BY account_id) d
          ON d.account_id = a.id
        WHERE a.role = 'student'
        ORDER BY a.class_name, a.name
      `),
      db.prepare(`
        SELECT r.id, r.label, r.cost, r.status, a.name, a.class_name
        FROM redemptions r JOIN accounts a ON a.id = r.account_id
        ORDER BY r.status <> 'pending', r.id DESC
      `),
      db.prepare("SELECT class_key, fund_id, SUM(amount) AS raised FROM donations GROUP BY class_key, fund_id")
    ]);
    const classes = new Map(accounts.results.map(student => [classKey(student.class_name), student.class_name]));
    const fundsByClass = [...classes].map(([key, name]) => ({ name, funds: classFunds(donations.results, key) }));
    return { role: "teacher", students: accounts.results, requests: requests.results, fundsByClass };
  }

  const pair = await activePair(db, account);
  const key = classKey(account.class_name);
  const [scores, progress, requests, donations] = await db.batch([
    db.prepare(totalsSql).bind(account.id),
    db.prepare("SELECT task_id, hints, revealed, solved, earned FROM progress WHERE account_id = ?").bind(account.id),
    db.prepare(`
      SELECT id, reward_id, label, cost, status
      FROM redemptions WHERE account_id = ? ORDER BY id DESC
    `).bind(account.id),
    db.prepare(`
      SELECT class_key, fund_id, SUM(amount) AS raised FROM donations WHERE class_key = ? GROUP BY fund_id
    `).bind(key)
  ]);
  const { earned, spent } = scores.results[0];
  const states = new Map(progress.results.map(row => [row.task_id, row]));
  const usedByReward = new Map();
  for (const request of requests.results) {
    if (request.status === "used") {
      usedByReward.set(request.reward_id, (usedByReward.get(request.reward_id) ?? 0) + 1);
    }
  }
  const pricedRewards = rewards.map(reward => ({
    ...reward,
    cost: rewardPrice(reward.cost, usedByReward.get(reward.id) ?? 0)
  }));
  let partnerStates;
  if (pair) {
    const records = await db.prepare(`
      SELECT task_id, hints, revealed, solved FROM progress WHERE account_id = ?
    `).bind(pair.partner_id).all();
    partnerStates = new Map(records.results.map(row => [row.task_id, row]));
  }
  return { role: "student", name: account.name, class_name: account.class_name, earned,
    balance: earned - spent, requests: requests.results, rewards: pricedRewards, funds: classFunds(donations.results, key),
    pair: pair ? { name: pair.name, book: pair.book_id } : null,
    tasks: tasks.map(original => {
      const task = taskForClass(original, key);
      if (pair?.book_id !== task.book) return taskView(task, states.get(task.id));
      const first = states.get(task.id);
      const second = partnerStates.get(task.id);
      const solved = Boolean(first?.solved && second?.solved);
      const pairState = { hints: Math.max(first?.hints ?? 0, second?.hints ?? 0),
        revealed: Boolean(first?.revealed || second?.revealed), solved, earned: 0 };
      return { ...taskView(task, pairState), paired: true,
        possible: first?.solved || second?.solved ? 0 : possibleXp(task, pairState) / 2 };
    }) };
}

async function donate(db, account, body) {
  const fund = fundOptions.find(item => item.id === body.fund);
  const round = body.round ?? 1;
  if (!fund || !Number.isSafeInteger(round) || round < 1 || !Number.isSafeInteger(body.amount) || body.amount < 1 ||
      typeof body.reference !== "string" || !/^[0-9a-f-]{36}$/.test(body.reference)) {
    throw new Problem(400, "Gib einen ganzen XP-Betrag für einen Klassentopf ein.");
  }
  const key = classKey(account.class_name);
  const fundTotalSql = "SELECT COALESCE(SUM(amount), 0) AS raised FROM donations";
  const total = await db.prepare(`${fundTotalSql} WHERE class_key = ? AND fund_id = ?`).bind(key, fund.id).first("raised");
  const current = fundRound(fund, total);
  const result = await db.prepare(`
    WITH fund_total AS (
      ${fundTotalSql} WHERE class_key = ?2 AND fund_id = ?3
    )
    INSERT INTO donations (account_id, class_key, fund_id, amount, reference)
    SELECT ?1, ?2, ?3, ?4, ?5 FROM (${totalsSql}) CROSS JOIN fund_total
    WHERE earned - spent >= ?4 AND raised >= ?6 AND raised - ?6 <= ?7 - ?4 AND ?8 = ?9
    ON CONFLICT (account_id, reference) DO NOTHING
  `).bind(account.id, key, fund.id, body.amount, body.reference, current.offset, current.target, round, current.round).run();
  if (!result.meta.changes) {
    const existing = await db.prepare(`
      SELECT fund_id, amount FROM donations WHERE account_id = ? AND reference = ?
    `).bind(account.id, body.reference).first();
    if (existing?.fund_id === fund.id && existing.amount === body.amount) return "Deine Spende ist bereits verbucht.";
    throw new Problem(409, "Prüfe dein verfügbares Guthaben und den Restbetrag im Klassentopf.");
  }
  return `${body.amount.toLocaleString("de-DE")} XP gespendet. Danke!`;
}

async function pairTaskAction(db, account, task, body) {
  const { action } = body;
  const level = action === "hint" ? body.level : 0;
  if (action === "hint" && (!Number.isInteger(level) || level < 1 || level > task.hilfen.length)) {
    throw new Problem(400, "Ungültige Tippstufe.");
  }
  if (action === "answer") {
    if (!Number.isInteger(body.answer) || body.answer < 0 || body.answer >= task.auswahl.length) {
      throw new Problem(400, "Wähle eine Antwort aus.");
    }
    if (body.answer !== task.richtig) return "Versucht es noch einmal. Für diesen Versuch wurden 0 XP gebucht.";
  } else if (action !== "hint" && action !== "reveal") {
    throw new Problem(400, "Unbekannte Aktion für diese Aufgabe.");
  }
  const [full, first, second] = hintFactors.map(factor => Math.floor(task.xp * factor / 100) / 2);
  const saved = await db.prepare(`
    WITH partner AS MATERIALIZED (
      SELECT p.partner_id FROM lesson_pairs p
      JOIN accounts a ON a.id = p.partner_id AND a.code_hash = p.partner_credential
      JOIN sessions s ON s.token_hash = p.session_hash
      WHERE p.session_hash = ?1 AND p.book_id = ?2 AND s.account_id = ?3 AND s.expires > unixepoch()
    ), people AS MATERIALIZED (
      SELECT ?3 AS id FROM partner UNION ALL SELECT partner_id FROM partner
    ), prior AS MATERIALIZED (
      SELECT COALESCE(MAX(hints), 0) AS hints, COALESCE(MAX(revealed), 0) AS revealed,
             COALESCE(MAX(solved), 0) AS solved
      FROM progress WHERE task_id = ?4 AND account_id IN (SELECT id FROM people)
    )
    INSERT INTO progress (account_id, task_id, hints, revealed, solved, earned)
    SELECT people.id, ?4, CASE WHEN ?5 = 'hint' THEN ?6 ELSE prior.hints END,
      CASE WHEN ?5 = 'reveal' THEN 1 ELSE prior.revealed END, ?5 = 'answer',
      CASE WHEN ?5 <> 'answer' OR prior.revealed OR prior.solved THEN 0
        WHEN prior.hints = 1 THEN ?8 WHEN prior.hints = 2 THEN ?9 ELSE ?7 END
    FROM people CROSS JOIN prior
    WHERE ?5 <> 'hint' OR (prior.revealed = 0 AND prior.hints = ?6 - 1)
    ON CONFLICT (account_id, task_id) DO UPDATE SET
      hints = excluded.hints, revealed = excluded.revealed, solved = excluded.solved, earned = excluded.earned
    WHERE progress.solved = 0
    RETURNING earned
  `).bind(account.token_hash, task.book, account.id, task.id, action, level, full, first, second).all();
  if (!saved.results.length && !await activePair(db, account)) {
    throw new Problem(409, "Der Partner-Modus ist beendet. Meldet euch erneut zusammen an.");
  }
  if (action === "answer") {
    const share = saved.results[0]?.earned ?? 0;
    return share ? `Richtig! +${share.toLocaleString("de-DE")} XP für jede Person.`
      : "Richtig! Euer Fortschritt ist gespeichert.";
  }
  return action === "hint" ? "Tipp geöffnet." : "Musterlösung geöffnet. Für diese Aufgabe gibt es 0 XP.";
}

async function taskAction(db, account, body) {
  const original = taskById.get(body.task);
  if (!original) throw new Problem(404, "Diese Aufgabe gibt es nicht.");
  const task = taskForClass(original, classKey(account.class_name));
  const pair = await activePair(db, account);
  if (pair?.book_id === task.book) return pairTaskAction(db, account, task, body);
  if (body.mode === "pair") throw new Problem(409, "Der Partner-Modus ist beendet. Meldet euch erneut zusammen an.");
  const id = account.id;

  if (body.action === "hint") {
    if (!Number.isInteger(body.level) || body.level < 1 || body.level > task.hilfen.length) {
      throw new Problem(400, "Ungültige Tippstufe.");
    }
    const result = await db.prepare(`
      INSERT INTO progress (account_id, task_id, hints)
      SELECT ?1, ?2, 1 WHERE ?3 = 1 OR EXISTS (
        SELECT 1 FROM progress WHERE account_id = ?1 AND task_id = ?2
      )
      ON CONFLICT (account_id, task_id) DO UPDATE SET hints = ?3
      WHERE solved = 0 AND revealed = 0 AND hints = ?3 - 1
    `).bind(id, task.id, body.level).run();
    return result.meta.changes ? "Tipp geöffnet." : "Der Aufgabenstand wurde aktualisiert.";
  }

  if (body.action === "reveal") {
    const result = await db.prepare(`
      INSERT INTO progress (account_id, task_id, revealed) VALUES (?, ?, 1)
      ON CONFLICT (account_id, task_id) DO UPDATE SET revealed = 1
      WHERE solved = 0
    `).bind(id, task.id).run();
    return result.meta.changes ? "Musterlösung geöffnet. Du kannst diese Aufgabe weiter üben."
      : "Du hast diese Aufgabe bereits gelöst.";
  }

  if (body.action !== "answer" || !Number.isInteger(body.answer) ||
      body.answer < 0 || body.answer >= task.auswahl.length) {
    throw new Problem(400, "Wähle eine Antwort aus.");
  }
  if (body.answer !== task.richtig) {
    return "Versuch es noch einmal. Für diesen Versuch wurden 0 XP gebucht.";
  }

  const [full, first, second] = hintFactors.map(factor => Math.floor(task.xp * factor / 100));
  const result = await db.prepare(`
    INSERT INTO progress (account_id, task_id, solved, earned) VALUES (?1, ?2, 1, ?3)
    ON CONFLICT (account_id, task_id) DO UPDATE SET solved = 1, earned = CASE
      WHEN revealed = 1 THEN 0
      WHEN hints = 1 THEN ?4
      WHEN hints = 2 THEN ?5
      ELSE ?3 END
    WHERE solved = 0
    RETURNING earned
  `).bind(id, task.id, full, first, second).first();
  if (!result) return "Du hast diese Aufgabe bereits gelöst.";
  return result.earned ? `Richtig! +${result.earned} XP.` : "Richtig! Diese Aufgabe war im Übungsmodus.";
}

async function redeem(db, id, body) {
  const reward = rewards.find(item => item.id === body.reward);
  if (!reward) throw new Problem(404, "Diese Prämie gibt es nicht.");
  const expectedCost = body.cost ?? reward.cost;
  if (!Number.isSafeInteger(expectedCost) || expectedCost < 1) throw new Problem(400, "Ungültiger Preis.");
  const used = await db.prepare(timesRedeemedSql).bind(id, reward.id).first("used");
  const cost = rewardPrice(reward.cost, used);
  const result = await db.prepare(`
    INSERT INTO redemptions (account_id, reward_id, label, cost, status)
    SELECT ?1, ?2, ?3, ?4, 'pending' FROM (${totalsSql})
    WHERE earned - spent >= ?4 AND ?4 = ?5 AND ?6 = (${timesRedeemedSql}) AND NOT EXISTS (
      SELECT 1 FROM redemptions WHERE account_id = ?1 AND reward_id = ?2 AND status IN ('pending', 'approved')
    )
  `).bind(id, reward.id, reward.label, cost, expectedCost, used).run();
  if (!result.meta.changes) {
    throw new Problem(409, "Anfrage nicht möglich. Aktualisiere den Shop und prüfe Preis, Guthaben und offene Einlösungen.");
  }
  return "Anfrage gesendet. Die XP sind reserviert.";
}

async function changeStatus(db, body) {
  const transitions = new Map([
    ["approved", ["pending", "Prämie freigegeben."]],
    ["rejected", ["pending", "Anfrage abgelehnt und XP zurückgebucht."]],
    ["used", ["approved", "Prämie als eingelöst markiert."]]
  ]);
  const transition = transitions.get(body.status);
  if (!Number.isSafeInteger(body.id) || !transition) throw new Problem(400, "Ungültige Einlösung.");
  const [previous, message] = transition;
  const result = await db.prepare(`
    UPDATE redemptions SET status = ?, updated = unixepoch() WHERE id = ? AND status = ?
  `).bind(body.status, body.id, previous).run();
  if (!result.meta.changes) throw new Problem(409, "Diese Einlösung wurde bereits bearbeitet. Lade die Übersicht neu.");
  return message;
}

async function addStudent(db, body) {
  const name = typeof body.name === "string" ? body.name.trim().normalize("NFC") : "";
  const className = typeof body.class_name === "string" ? body.class_name.trim().normalize("NFC") : "";
  if ([name, className].some(value => !value || value.length > 40 || /[\p{Cc}\p{Cf}]/u.test(value))) {
    throw new Problem(400, "Gib einen Anzeigenamen und eine Klasse mit je maximal 40 Zeichen ein.");
  }
  const code = randomStudentCode();
  const identity = JSON.stringify([className.toLocaleLowerCase("de"), name.toLocaleLowerCase("de")]);
  const student = await db.prepare(`
    INSERT INTO accounts (role, code_hash, name, class_name, identity_key)
    VALUES ('student', ?, ?, ?, ?)
    ON CONFLICT (identity_key) DO NOTHING
    RETURNING id, name, class_name, code_version
  `).bind(await hash(code), name, className, identity).first();
  if (!student) throw new Problem(409, "Dieser Anzeigename ist in dieser Klasse schon vergeben.");
  return { code, student, message: "Konto erstellt." };
}

async function replaceStudentCode(db, body) {
  if (!Number.isSafeInteger(body.id) || !Number.isSafeInteger(body.version) || body.version < 0) {
    throw new Problem(409, "Aktualisiere die Übersicht, bevor du einen neuen Code erstellst.");
  }
  const code = randomStudentCode();
  const newHash = await hash(code);
  const [update] = await db.batch([
    db.prepare(`
      UPDATE accounts SET code_hash = ?, code_version = code_version + 1
      WHERE id = ? AND role = 'student' AND code_version = ?
      RETURNING id, name, class_name, code_version
    `).bind(newHash, body.id, body.version),
    db.prepare(`
      DELETE FROM sessions WHERE account_id = ?1 AND account_id IN (
        SELECT id FROM accounts WHERE id = ?1 AND role = 'student' AND code_hash = ?2
      )
    `).bind(body.id, newHash)
  ]);
  const student = update.results[0];
  if (!student) throw new Problem(409, "Das Schülerkonto wurde inzwischen geändert. Aktualisiere die Übersicht.");
  return { code, student, message: "Neuer Code erstellt." };
}

async function mutate(db, account, path, body) {
  if (account.role === "teacher") {
    if (path === "/api/student") return addStudent(db, body);
    if (path === "/api/student-code") return replaceStudentCode(db, body);
    if (path === "/api/status") return { message: await changeStatus(db, body) };
  } else {
    if (path === "/api/pair") return { message: await joinPair(db, account, body) };
    if (path === "/api/pair-end") {
      await db.prepare("DELETE FROM lesson_pairs WHERE session_hash = ?").bind(account.token_hash).run();
      return { message: "Partner-Modus beendet." };
    }
    if (path === "/api/task") return { message: await taskAction(db, account, body) };
    if ((path === "/api/redeem" || path === "/api/donate") && await activePair(db, account)) {
      throw new Problem(409, "Beende den Partner-Modus, um dein persönliches Guthaben auszugeben.");
    }
    if (path === "/api/redeem") return { message: await redeem(db, account.id, body) };
    if (path === "/api/donate") return { message: await donate(db, account, body) };
  }
  throw new Problem(403, "Für diese Aktion fehlt die Berechtigung.");
}

async function readBody(request, url) {
  if (request.headers.get("Origin") !== url.origin) throw new Problem(403, "Öffne das Lernheft direkt über seine Adresse.");
  if (request.headers.get("Content-Type")?.split(";")[0].trim() !== "application/json" || !request.body) {
    throw new Problem(400, "Ungültiges Anfrageformat.");
  }
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let raw = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 4096) {
        await reader.cancel();
        throw new Problem(413, "Die Eingabe ist zu groß.");
      }
      raw += decoder.decode(value, { stream: true });
    }
    const body = JSON.parse(raw + decoder.decode());
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error();
    return body;
  } catch (error) {
    if (error instanceof Problem) throw error;
    throw new Problem(400, "Ungültige Eingabe.");
  }
}

function secured(response, { api = false, cookie, portal = false } = {}) {
  const headers = new Headers(response.headers);
  const images = portal ? `; img-src 'self' ${pagesOrigin} data:` : "";
  headers.set("Content-Security-Policy", `default-src 'self'; frame-src ${pagesOrigin}; frame-ancestors 'none'; form-action 'self'; base-uri 'none'${images}`);
  headers.set("Referrer-Policy", "no-referrer");
  headers.set("X-Content-Type-Options", "nosniff");
  if (api) headers.set("Cache-Control", "no-store");
  if (cookie) headers.set("Set-Cookie", cookie);
  return new Response(response.body, { status: response.status, headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (path === "/start" && request.method === "POST") {
      if (request.headers.get("Origin") !== pagesOrigin ||
          request.headers.get("Content-Type")?.split(";")[0] !== "application/x-www-form-urlencoded") {
        return secured(new Response("Öffne die Anmeldung über die Physik- oder Chemie-Startseite.", { status: 403 }));
      }
      const redirect = (target, cookie) => secured(new Response(null, {
        status: 303, headers: { Location: new URL(target, url).href }
      }), { api: true, cookie });
      let destination = "/portal";
      try {
        const reader = request.body?.getReader();
        let body = "";
        const decoder = new TextDecoder();
        if (reader) {
          for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            body += decoder.decode(value, { stream: true });
            if (body.length > 1024) {
              await reader.cancel();
              throw new Problem(413, "Die Eingabe ist zu groß.");
            }
          }
          body += decoder.decode();
        }
        const fields = new URLSearchParams(body);
        if (fields.get("subject") === "chemie") destination = "/chemie";
        const { cookie } = await signIn(request, url, env, { code: fields.get("code") });
        return redirect(destination, cookie);
      } catch (error) {
        return redirect(destination + (error instanceof Problem && error.status < 500 ? "?login=invalid" : "?login=unavailable"));
      }
    }
    if (!path.startsWith("/api/")) {
      const portal = ["/", "/portal", "/portal.html", "/chemie", "/chemie.html"].includes(path);
      const assetPath = path === "/" ? "/portal" : ["/shop", "/lesson"].includes(path) ? "/" : null;
      const shell = assetPath ? new Request(new URL(assetPath, url), request) : request;
      return secured(await env.ASSETS.fetch(shell), { portal });
    }
    try {
      if (path === "/api/state" && request.method === "GET") {
        const account = await accountFor(request, url, env);
        return secured(Response.json(await snapshot(env.DB, account)), { api: true });
      }
      if (request.method !== "POST") throw new Problem(405, "Diese Aktion ist nicht verfügbar.");
      const body = await readBody(request, url);
      if (path === "/api/login" || path === "/api/teacher-setup") {
        const { state, cookie } = path === "/api/login" ? await signIn(request, url, env, body)
          : await setTeacherCode(request, url, env, body);
        return secured(Response.json(state), { api: true, cookie });
      }
      if (path === "/api/logout") {
        await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sessionHash(request, url)).run();
        return secured(Response.json({}), { api: true, cookie: sessionCookie(url, "", 0).header });
      }
      const account = await accountFor(request, url, env);
      const result = await mutate(env.DB, account, path, body);
      return secured(Response.json({ ...result, state: await snapshot(env.DB, account) }), { api: true });
    } catch (error) {
      const failure = error instanceof Problem ? error :
        new Problem(503, "Speichern gerade nicht möglich. Lade die Übersicht neu.");
      if (!(error instanceof Problem)) console.error("XP API failure", path, error.name);
      return secured(Response.json({ error: failure.message }, { status: failure.status }), { api: true });
    }
  }
};
