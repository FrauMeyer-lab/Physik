import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";

const config = "wrangler.local.jsonc";
const cli = "node_modules/wrangler/bin/wrangler.js";
const teacherCode = "demo_test_code_1234567/+==";
const studentPath = "/api/student";

async function availablePort() {
  const reservation = createServer();
  await new Promise(resolve => reservation.listen(0, "127.0.0.1", resolve));
  const port = reservation.address().port;
  await new Promise(resolve => reservation.close(resolve));
  return port;
}

async function startWorker(port, databaseDir, env) {
  const worker = spawn(process.execPath, [cli, "dev", "--config", config, "--ip", "127.0.0.1",
    "--port", String(port), "--persist-to", databaseDir, "--var", `TEACHER_CODE: ${teacherCode}  `],
  { stdio: ["ignore", "pipe", "pipe"], env, detached: true });
  let log = "";
  worker.stdout.on("data", chunk => { log += chunk; });
  worker.stderr.on("data", chunk => { log += chunk; });
  const base = `http://127.0.0.1:${port}`;
  function stop() {
    if (worker.exitCode !== null) return Promise.resolve();
    return new Promise(resolve => {
      worker.once("exit", resolve);
      process.kill(-worker.pid, "SIGTERM");
    });
  }
  for (let attempt = 0; attempt < 160; attempt++) {
    try {
      if ((await fetch(base, { signal: AbortSignal.timeout(1000) })).ok) return { base, stop, log: () => log };
    } catch (error) {
      if (worker.exitCode !== null) break;
    }
    await sleep(250);
  }
  await stop();
  throw new Error(log || "Der lokale Worker konnte nicht gestartet werden.");
}

function device(base) {
  let cookie;
  return async (path, body = undefined, status = 200, origin = base) => {
    const headers = { origin };
    if (cookie) headers.cookie = cookie;
    const init = { headers };
    if (body !== undefined) {
      headers["content-type"] = "application/json";
      init.method = "POST";
      init.body = JSON.stringify(body);
    }
    const response = await fetch(base + path, init);
    const raw = await response.text();
    assert.equal(response.status, status, `${path}: ${raw.slice(0, 250)}`);
    const newCookie = response.headers.get("set-cookie");
    if (newCookie) {
      assert.match(newCookie, /HttpOnly; SameSite=Lax/);
      cookie = newCookie.split(";")[0];
    }
    if (path.startsWith("/api/")) {
      assert.equal(response.headers.get("cache-control"), "no-store");
      return JSON.parse(raw);
    }
    return raw;
  };
}

test("Kräfte-XP von Anmeldung bis Einlösung auf Worker und D1", async () => {
  const databaseDir = await mkdtemp(join(tmpdir(), "kraefte-xp-test-"));
  const env = { ...process.env, CI: "true", WRANGLER_SEND_METRICS: "false" };
  let instance;
  try {
    const initialize = spawnSync(process.execPath,
      [cli, "d1", "migrations", "apply", "DB", "--local", "--config", config, "--persist-to", databaseDir],
      { env, encoding: "utf8", timeout: 60000 });
    assert.equal(initialize.status, 0, initialize.stdout + initialize.stderr);
    instance = await startWorker(await availablePort(), databaseDir, env);
    const teacher = device(instance.base);
    const mia = device(instance.base);
    const second = device(instance.base);
    const login = (browser, code, status) => browser("/api/login", { code }, status);
    const state = browser => browser("/api/state");
    const redeem = (browser, reward, status) => browser("/api/redeem", { reward }, status);
    const transition = (id, status, expected) => teacher("/api/status", { id, status }, expected);

    assert.match(await teacher("/"), /Physik/);
    await teacher("/app.js");
    await teacher("/style.css");
    await teacher("/src/aufgaben.json", undefined, 404);
    await teacher("/api/state", undefined, 401);
    await teacher("/api/login", { code: teacherCode }, 403, "https://example.test");
    await teacher("/api/login", { code: "x".repeat(4096) }, 413);
    assert.equal((await login(teacher, teacherCode)).role, "teacher");

    const student = (name, className = "7a") => teacher(studentPath, { name, class_name: className });
    const miaCode = (await student("Mia K.")).code;
    const secondCode = (await student("Mia L.")).code;
    const anotherClassCode = (await student("Noah", "7b")).code;
    await teacher(studentPath, { name: "mia k.", class_name: "7A" }, 409);
    assert.equal((await login(mia, miaCode)).name, "Mia K.");
    const githubStart = await fetch(instance.base + "/start", {
      method: "POST", redirect: "manual", headers: { Origin: "https://fraumeyer-lab.github.io" },
      body: new URLSearchParams({ code: miaCode })
    });
    assert.equal(githubStart.status, 303);
    assert.equal(githubStart.headers.get("location"), instance.base + "/portal");
    const githubSession = githubStart.headers.get("set-cookie").split(";")[0];
    const portalAccount = await fetch(instance.base + "/api/state", { headers: { Cookie: githubSession } });
    assert.equal((await portalAccount.json()).name, "Mia K.");
    const chemStart = await fetch(instance.base + "/start", {
      method: "POST", redirect: "manual", headers: { Origin: "https://fraumeyer-lab.github.io" },
      body: new URLSearchParams({ code: miaCode, subject: "chemie" })
    });
    assert.equal(chemStart.status, 303);
    assert.equal(chemStart.headers.get("location"), instance.base + "/chemie");
    assert.match(await teacher("/chemie"), /Chemie verstehen/);
    assert.match(await teacher("/shop"), /Physik lernen/);
    assert.match(await teacher("/lesson?book=bewegungen"), /Physik lernen/);
    await login(second, secondCode);
    assert.equal((await state(second)).earned, 0);
    assert.doesNotMatch(JSON.stringify(await state(mia)), /Mia L/);
    await mia(studentPath, { name: "Test", class_name: "7b" }, 403);
    await mia("/api/status", { id: 1, status: "approved" }, 403);
    await redeem(mia, "hausaufgabenjoker", 409);

    const tasks = (await state(mia)).tasks;
    const plasticsTasks = tasks.filter(task => task.book === "chem-kunststoffe");
    assert.equal(plasticsTasks.reduce((sum, task) => sum + task.possible, 0), 200);
    assert.deepEqual((await state(mia)).rewards.map(({ id, cost }) => [id, cost]),
      [["stundenplus", 200], ["hausaufgabenjoker", 1000], ["partnerwahl", 100], ["sitzplatzwahl", 150], ["einzelbonbon", 200], ["musikjoker", 150]]);
    const doTask = (index, action, extra = {}) => mia("/api/task", { task: tasks[index].id, action, ...extra });
    assert.ok(tasks.every(task => !task.solution && task.richtig === undefined));
    assert.equal((await doTask(0, "answer", { answer: 1 })).state.earned, 0);
    assert.equal((await doTask(0, "answer", { answer: 0 })).state.earned, 15);
    assert.equal((await doTask(1, "answer", { answer: 1 })).state.earned, 40);
    assert.equal((await doTask(1, "answer", { answer: 1 })).state.earned, 40);
    await redeem(mia, "stundenplus", 409);
    const balanceTask = tasks.find(task => task.book === "sonnensystem");
    await mia("/api/task", { task: balanceTask.id, action: "answer", answer: 1 });
    const request = (await redeem(mia, "stundenplus")).state;
    assert.equal(request.balance, 40);
    await transition(request.requests[0].id, "rejected");
    assert.equal((await state(mia)).balance, 240);
    assert.equal((await state(mia)).rewards.find(reward => reward.id === "stundenplus").cost, 200);
    await transition(request.requests[0].id, "rejected", 409);

    assert.equal((await doTask(2, "hint", { level: 2 })).state.tasks[2].hints.length, 0);
    assert.equal((await doTask(2, "hint", { level: 1 })).state.tasks[2].possible, 21);
    assert.equal((await doTask(2, "hint", { level: 1 })).state.tasks[2].possible, 21);
    assert.equal((await doTask(2, "hint", { level: 2 })).state.tasks[2].possible, 12);
    assert.equal((await doTask(2, "answer", { answer: 3 })).state.earned, 252);
    assert.equal((await doTask(3, "reveal")).state.tasks[3].possible, 0);
    const anotherDevice = device(instance.base);
    assert.ok((await login(anotherDevice, miaCode)).tasks[3].solution);
    assert.equal((await doTask(3, "answer", { answer: 1 })).state.earned, 252);

    const outcomes = await Promise.allSettled([redeem(anotherDevice, "stundenplus"), redeem(mia, "stundenplus")]);
    assert.equal(outcomes.filter(outcome => outcome.status === "fulfilled").length, 1);
    const declined = outcomes.find(outcome => outcome.status === "rejected");
    assert.equal(declined.reason.actual, 409);
    const [active] = (await state(mia)).requests;
    await transition(active.id, "approved");
    await transition(active.id, "used");
    assert.equal((await state(mia)).balance, 52);
    assert.equal((await state(mia)).requests[0].status, "used");
    await mia("/api/logout", {});
    await mia("/api/state", undefined, 401);

    const studentRecord = (await state(teacher)).students.find(person => person.name === "Mia K.");
    const offer = { id: studentRecord.id, version: studentRecord.code_version };
    const rotation = await teacher("/api/student-code", offer);
    const rotated = rotation.code;
    assert.deepEqual(rotation.student, {
      id: studentRecord.id,
      name: "Mia K.",
      class_name: "7a",
      code_version: studentRecord.code_version + 1
    });
    await teacher("/api/student-code", offer, 409);
    const pastedCode = rotated.toLowerCase().replaceAll("-", " – ");
    await anotherDevice("/api/state", undefined, 401);
    await login(mia, miaCode, 401);
    await instance.stop();
    instance = await startWorker(await availablePort(), databaseDir, env);
    const restored = await login(device(instance.base), pastedCode);
    assert.equal(restored.earned, 252);
    assert.equal(restored.balance, 52);
    assert.equal(restored.requests[0].status, "used");
    assert.ok(restored.tasks.filter(task => task.book === "kraefte").every(task => task.solved));

    const token = randomBytes(32).toString("base64url");
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const seed = spawnSync(process.execPath, [cli, "d1", "execute", "DB", "--local", "--config", config,
      "--persist-to", databaseDir, "--command",
      `INSERT INTO teacher_setup VALUES (1, '${tokenHash}', unixepoch() + 600)`
    ], { env, encoding: "utf8", timeout: 60000 });
    assert.equal(seed.status, 0, seed.stdout + seed.stderr);
    const recoveryBrowser = device(instance.base);
    assert.match(await recoveryBrowser("/setup"), /Lehrkraft-Zugang einrichten/);
    await recoveryBrowser("/api/teacher-setup", { token: randomBytes(32).toString("base64url"), code: teacherCode }, 403);
    const newTeacherCode = randomBytes(16).toString("hex");
    const outcome = await recoveryBrowser("/api/teacher-setup", { token, code: newTeacherCode });
    assert.equal(outcome.role, "teacher");
    assert.equal((await state(recoveryBrowser)).role, "teacher");
    await recoveryBrowser("/api/teacher-setup", { token, code: teacherCode }, 403);
    await login(recoveryBrowser, teacherCode, 401);
    assert.equal((await login(recoveryBrowser, newTeacherCode)).role, "teacher");

    const contributor = device(instance.base);
    const peer = device(instance.base);
    const outsider = device(instance.base);
    await login(contributor, rotated);
    await login(peer, secondCode);
    await login(outsider, anotherClassCode);
    const extra = restored.tasks.find(task => task.book === "bewegungen");
    const earned = await contributor("/api/task", { task: extra.id, action: "answer", answer: 1 });
    assert.equal(earned.state.earned, 452);
    assert.equal(earned.state.balance, 252);
    const payload = { fund: "kuchen", amount: 80, reference: crypto.randomUUID() };
    const [first, repeated] = await Promise.all([contributor("/api/donate", payload), contributor("/api/donate", payload)]);
    assert.equal(first.state.balance, 172);
    assert.equal(repeated.state.balance, 172);
    await contributor("/api/donate", { fund: "suessigkeiten", amount: 173, reference: crypto.randomUUID() }, 409);
    await contributor("/api/donate", { fund: "suessigkeiten", amount: 22, reference: crypto.randomUUID() });
    const seat = await redeem(contributor, "sitzplatzwahl");
    assert.equal(seat.state.balance, 0);
    assert.equal(seat.state.requests[0].cost, 150);
    await redeem(peer, "einzelbonbon", 409);
    await peer("/api/task", { task: extra.id, action: "answer", answer: 1 });
    const candy = await redeem(peer, "einzelbonbon");
    assert.equal(candy.state.balance, 0);
    assert.equal(candy.state.requests[0].label, "Süßigkeit für Dich");
    assert.equal(candy.state.requests[0].cost, 200);
    assert.deepEqual((await state(peer)).funds.map(fund => [fund.raised, fund.target]), [[80, 21000], [22, 10000]]);
    assert.deepEqual((await state(outsider)).funds.map(fund => fund.raised), [0, 0]);
    const dashboard = await state(recoveryBrowser);
    assert.deepEqual(dashboard.fundsByClass.find(group => group.name === "7a").funds.map(fund => fund.raised), [80, 22]);

    const makePartner = name => recoveryBrowser(studentPath, { name, class_name: "7c" });
    const firstCode = (await makePartner("Eli")).code;
    const partnerCode = (await makePartner("Toni")).code;
    const team = device(instance.base);
    const firstSolo = device(instance.base);
    const partnerSolo = device(instance.base);
    const startPair = (code, status) => team("/api/pair", { book: "kraefte", code }, status);
    await login(team, firstCode);
    await login(firstSolo, firstCode);
    await login(partnerSolo, partnerCode);
    await startPair(firstCode, 400);
    await startPair(anotherClassCode, 400);
    await recoveryBrowser("/api/pair", { book: "kraefte", code: partnerCode }, 403);
    await firstSolo("/api/task", { task: tasks[3].id, action: "answer", answer: 1 });
    const paired = await startPair(partnerCode);
    assert.deepEqual(paired.state.pair, { name: "Toni", book: "kraefte" });
    assert.equal(paired.state.tasks[0].possible, 7.5);
    assert.equal(paired.state.tasks[3].possible, 0);
    await redeem(team, "stundenplus", 409);

    const jointTask = (index, action, extra = {}) => team("/api/task", {
      mode: "pair", task: tasks[index].id, action, ...extra
    });
    await Promise.all([jointTask(0, "answer", { answer: 0 }), jointTask(0, "answer", { answer: 0 })]);
    assert.equal((await state(firstSolo)).tasks[0].earned, 7.5);
    assert.equal((await state(partnerSolo)).tasks[0].earned, 7.5);
    assert.equal((await jointTask(1, "hint", { level: 1 })).state.tasks[1].possible, 8.5);
    await jointTask(1, "answer", { answer: 1 });
    await jointTask(2, "reveal");
    await jointTask(2, "answer", { answer: 3 });
    await jointTask(3, "answer", { answer: 1 });
    const firstProgress = await state(firstSolo);
    const partnerProgress = await state(partnerSolo);
    assert.deepEqual(firstProgress.tasks.slice(0, 4).map(task => [task.solved, task.earned]),
      [[true, 7.5], [true, 8.5], [true, 0], [true, 30]]);
    assert.deepEqual(partnerProgress.tasks.slice(0, 4).map(task => [task.solved, task.earned]),
      [[true, 7.5], [true, 8.5], [true, 0], [true, 0]]);
    assert.equal(firstProgress.earned, 46);
    assert.equal(partnerProgress.earned, 16);
    await team("/api/pair-end", {});
    await team("/api/task", { mode: "pair", task: tasks[0].id, action: "answer", answer: 0 }, 409);

    const chemistry = firstProgress.tasks.filter(task => task.book.startsWith("chem-"));
    assert.equal(chemistry.length, 35);
    assert.equal(new Set(chemistry.map(task => task.book)).size, 7);
    for (const book of ["chem-substitution", "chem-addition"]) {
      const exercises = chemistry.filter(task => task.book === book);
      assert.equal(exercises.length, 5);
      assert.ok(exercises.every(task => task.xp === 40 && task.possible === 40));
    }
    const firstChem = await firstSolo("/api/task", { task: "chem-stoffgemische-muelsi-v1", action: "answer", answer: 1 });
    assert.equal(firstChem.state.earned, 246);
    assert.equal(firstChem.state.tasks[0].earned, 7.5);
    assert.ok(firstChem.state.tasks.find(task => task.id === "chem-stoffgemische-muelsi-v1").solved);

    const tenthGrader = device(instance.base);
    const tenthGradePeer = device(instance.base);
    const makeTenthGrader = name => recoveryBrowser(studentPath, { name, class_name: "10a" });
    const tenthGraderCode = (await makeTenthGrader("Kim")).code;
    const tenthGradePeerCode = (await makeTenthGrader("Alex")).code;
    const gradeTenState = await login(tenthGrader, tenthGraderCode);
    for (const book of ["chem-alkane", "chem-alkene"]) {
      const exercises = gradeTenState.tasks.filter(task => task.book === book);
      assert.equal(exercises.reduce((total, task) => total + task.possible, 0), 250);
    }
    await login(tenthGradePeer, tenthGradePeerCode);
    const answer = (browser, task, choice) => browser("/api/task", { task, action: "answer", answer: choice });
    for (const [task, choice] of [
      [extra.id, 1],
      ["chem-stoffgemische-muelsi-v1", 1],
      ["chem-isopunkt-definition-v1", 1]
    ]) {
      assert.equal(gradeTenState.tasks.find(item => item.id === task).possible, 0);
      const { state: result } = await answer(tenthGrader, task, choice);
      assert.ok(result.tasks.find(item => item.id === task).solved);
      assert.equal(result.earned, 0);
    }

    assert.equal((await answer(tenthGrader, "chem-kunststoffe-monomer-v1", 1)).state.earned, 40);
    assert.equal((await answer(tenthGrader, "wurf-horizontal-v1", 0)).state.earned, 240);
    await tenthGrader("/api/pair", { book: "energie", code: tenthGradePeerCode });
    const { state: jointPractice } = await answer(tenthGrader, "energie-wind-v1", 1);
    assert.equal(jointPractice.earned, 240);
    assert.ok(jointPractice.tasks.find(task => task.id === "energie-wind-v1").solved);
    assert.equal((await state(tenthGradePeer)).earned, 0);
    assert.ok((await state(tenthGradePeer)).tasks.find(task => task.id === "energie-wind-v1").solved);
    await tenthGrader("/api/pair", { book: "chem-kunststoffe", code: tenthGradePeerCode });
    assert.equal((await answer(tenthGrader, "chem-kunststoffe-einheit-v1", 0)).state.earned, 260);
    assert.equal((await state(tenthGradePeer)).earned, 20);

    for (const [task, choice] of [
      ["wind", 1], ["sonne", 0], ["waermepumpe", 2], ["speicher", 0], ["wirkungsgrad", 1]
    ]) {
      await answer(contributor, "energie-" + task + "-v1", choice);
    }
    for (const [task, choice] of [["horizontal", 0], ["fallzeit", 1], ["weite", 1]]) {
      await answer(contributor, "wurf-" + task + "-v1", choice);
    }
    const price = (state, id = "stundenplus") => state.rewards.find(reward => reward.id === id).cost;
    assert.equal(price(await state(contributor)), 400);
    assert.equal(price(await state(peer)), 200);
    await contributor("/api/redeem", { reward: "stundenplus", cost: 200 }, 409);
    const secondPlus = (await contributor("/api/redeem", { reward: "stundenplus", cost: 400 })).state;
    assert.equal(secondPlus.requests[0].cost, 400);
    assert.equal(secondPlus.balance, 1200);
    await recoveryBrowser("/api/status", { id: secondPlus.requests[0].id, status: "approved" });
    assert.equal(price(await state(contributor)), 400);
    await recoveryBrowser("/api/status", { id: secondPlus.requests[0].id, status: "used" });
    const nextPrices = await state(contributor);
    assert.equal(price(nextPrices), 600);
    assert.equal(price(nextPrices, "hausaufgabenjoker"), 1000);
    assert.deepEqual(nextPrices.funds.map(fund => fund.target), [21000, 10000]);
    const thirdPlus = (await contributor("/api/redeem", { reward: "stundenplus", cost: 600 })).state;
    assert.equal(thirdPlus.requests[0].cost, 600);
    assert.equal(thirdPlus.balance, 600);
    await recoveryBrowser("/api/status", { id: thirdPlus.requests[0].id, status: "approved" });
    await recoveryBrowser("/api/status", { id: thirdPlus.requests[0].id, status: "used" });
    assert.equal(price(await state(contributor)), 900);
    const music = (await redeem(contributor, "musikjoker")).state.requests[0];
    assert.equal(music.cost, 150);
    await recoveryBrowser("/api/status", { id: music.id, status: "approved" });
    await recoveryBrowser("/api/status", { id: music.id, status: "used" });
    assert.equal(price(await state(contributor), "musikjoker"), 150);

    const cakeBudget = spawnSync(process.execPath, [cli, "d1", "execute", "DB", "--local", "--config", config,
      "--persist-to", databaseDir, "--command",
      `INSERT INTO progress (account_id, task_id, solved, earned) VALUES (${studentRecord.id}, 'cake-test-budget', 1, 65000)`
    ], { env, encoding: "utf8", timeout: 60000 });
    assert.equal(cakeBudget.status, 0, cakeBudget.stdout + cakeBudget.stderr);
    const donateCake = (round, amount, status = 200, reference = crypto.randomUUID()) =>
      contributor("/api/donate", { fund: "kuchen", round, amount, reference }, status);
    await donateCake(2, 1, 409);
    await donateCake(1, 20921, 409);
    const finalFirstRoundReference = crypto.randomUUID();
    const firstCake = (await donateCake(1, 20920, 200, finalFirstRoundReference)).state.funds[0];
    assert.deepEqual([firstCake.round, firstCake.raised, firstCake.target], [2, 0, 42000]);
    await donateCake(1, 20920, 200, finalFirstRoundReference);
    await donateCake(1, 1, 409);
    assert.equal((await donateCake(2, 41000)).state.funds[0].raised, 41000);
    await donateCake(2, 1001, 409);
    await donateCake(2, 1000);
    await donateCake(2, 1, 409);
    const updatedClass = (await state(recoveryBrowser)).fundsByClass.find(group => group.name === "7a");
    assert.deepEqual(updatedClass.funds.map(fund => [fund.raised, fund.target]), [[42000, 42000], [22, 10000]]);
  } catch (error) {
    if (instance) console.error(instance.log());
    throw error;
  } finally {
    await instance?.stop();
    await rm(databaseDir, { recursive: true, force: true });
  }
});
