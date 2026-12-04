import { books, chemieUrl, physikUrl } from "./catalog.js";

const view = document.querySelector("#view");
const login = document.querySelector("#login");
const logout = document.querySelector("#logout");
const message = document.querySelector("#message");
const subtitle = document.querySelector("#subtitle");
const title = document.querySelector("#page-title");
const lessonCatalog = document.querySelector("#lesson-catalog");
const parameters = new URLSearchParams(location.search);
const page = location.pathname;
const selectedBook = books.find(book => book.id === parameters.get("book"));
const chemistry = page.startsWith("/chemie") || selectedBook?.subject === "chemie" || parameters.get("fach") === "chemie";
const subject = chemistry ? "Chemie" : "Physik";
const home = chemistry ? "/chemie" : "/portal";
const bookAddress = book => (book.subject === "chemie" ? chemieUrl : physikUrl) + book.file;
const format = new Intl.NumberFormat("de-DE");
const xp = value => format.format(value) + " XP";
let busy = false;
const issuedStudentCodes = new Map();

const statuses = {
  pending: "Wartet auf Freigabe",
  approved: "Freigegeben",
  used: "Eingelöst",
  rejected: "Abgelehnt · XP zurückgebucht"
};

function element(tag, value = "", className) {
  const node = document.createElement(tag);
  node.textContent = value;
  if (className) node.className = className;
  return node;
}

function section(title, className = "panel") {
  const node = element("section", "", className);
  node.append(element("h2", title));
  return node;
}

function link(label, href, className) {
  const node = element("a", label, className);
  node.href = href;
  return node;
}

function button(label, action, { quiet = false, disabled = false } = {}) {
  const node = element("button", label, quiet ? "quiet" : undefined);
  node.type = action ? "button" : "submit";
  node.disabled = disabled;
  if (action) node.addEventListener("click", action);
  return node;
}

function notify(value, error = false) {
  message.textContent = value;
  message.classList.toggle("error", error);
}

async function api(path, body) {
  const options = body === undefined ? {} : {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  };
  const response = await fetch("/api/" + path, options);
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error), { status: response.status });
  return data;
}

async function run(action) {
  if (busy) return;
  busy = true;
  try {
    await action();
  } catch (error) {
    if (error.status === 401 && login.hidden) render(null);
    notify(error.message || "Die Verbindung zum Lernheft ist unterbrochen.", true);
  } finally {
    busy = false;
  }
}

function codeDisplay(code) {
  const box = element("div", "", "issued-code");
  const input = element("input");
  input.type = "text";
  input.value = code;
  input.readOnly = true;
  input.autocomplete = "off";
  input.spellcheck = false;
  input.setAttribute("aria-label", "Neuer persönlicher Zugangscode");
  input.addEventListener("click", () => input.select());
  const status = element("small", "", "muted");
  const copy = button("Code kopieren", async () => {
    try {
      await navigator.clipboard.writeText(code);
      status.textContent = "Code kopiert.";
    } catch {
      input.focus();
      input.select();
      status.textContent = "Code markiert. Bitte über Kopieren übernehmen.";
    }
  }, { quiet: true });
  box.append(input, copy, status);
  return box;
}

function showIssuedCode(student, code) {
  document.querySelector("#student-code-dialog")?.remove();
  const dialog = element("dialog", "", "shop-dialog");
  dialog.id = "student-code-dialog";
  dialog.setAttribute("aria-labelledby", "student-code-title");
  const heading = element("h2", "Neuer Zugangscode");
  heading.id = "student-code-title";
  dialog.append(heading,
    element("p", student.name + " · " + student.class_name),
    codeDisplay(code),
    element("p", "Gib diesen Code dem Kind weiter. Der bisherige Code ist ungültig. Der neue Code bleibt bis zum Neuladen auch direkt beim Schülerkonto sichtbar.", "muted"),
    button("Schließen", () => dialog.close(), { quiet: true }));
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
}

function update(path, payload) {
  run(async () => {
    const data = await api(path, payload);
    const { code, student } = data;
    if (code && student) {
      issuedStudentCodes.set(student.id, { code, version: student.code_version });
    }
    render(data.state);
    notify(data.message);
    if (code && student) showIssuedCode(student, code);
  });
}

function refreshButton() {
  return button("Aktualisieren", () => run(async () => {
    render(await api("state"));
    notify("Übersicht aktualisiert.");
  }), { quiet: true });
}

function taskCard(task) {
  const card = element("article", "", "panel");
  const taskAction = (action, data = {}) => update("task", {
    task: task.id, action, ...data, ...(task.paired ? { mode: "pair" } : {})
  });
  const heading = element("div", "", "card-top");
  heading.append(
    element("h3", task.titel),
    element("span", task.paired && task.solved ? "Zu zweit gelöst"
      : xp(task.solved ? task.earned : task.possible) + (task.paired ? " je Person" : ""), "points")
  );
  card.append(heading, element("p", task.frage));
  if (task.solved) {
    card.append(element("p", "Gelöst", "muted"));
  } else {
    const form = element("form");
    const choices = element("div", "", "choices");
    task.auswahl.forEach((value, index) => {
      const label = element("label", "", "choice");
      const radio = element("input");
      radio.type = "radio";
      radio.name = "answer";
      radio.value = index;
      radio.required = true;
      label.append(radio, " ", value);
      choices.append(label);
    });
    form.append(choices, button("Antwort prüfen"));
    form.addEventListener("submit", event => {
      event.preventDefault();
      const answer = Number(new FormData(form).get("answer"));
      taskAction("answer", { answer });
    });
    card.append(form);

    if (!task.solution) {
      const actions = element("div", "", "actions");
      if (task.hints.length < 2) {
        const nextHint = task.hints.length + 1;
        const percent = nextHint === 1 ? 70 : 40;
        const remaining = task.possible === 0 ? 0 : Math.floor(task.xp * percent / 100) / (task.paired ? 2 : 1);
        actions.append(button("Tipp " + nextHint + " · " + xp(remaining) + (task.paired ? " je Person" : " möglich"),
          () => taskAction("hint", { level: nextHint }), { quiet: true }));
      }
      actions.append(button("Musterlösung ansehen", () => {
        if (window.confirm("Mit der Musterlösung wird diese Aufgabe zum Üben. Für diese Aufgabe gibt es dann 0 XP. Fortfahren?")) {
          taskAction("reveal");
        }
      }, { quiet: true }));
      card.append(actions);
    }
  }
  task.hints.forEach((hint, index) => card.append(element("p", "Tipp " + (index + 1) + " · " + hint, "hint")));
  if (task.solution) card.append(element("p", "Musterlösung · " + task.solution, "solution"));
  return card;
}

function walletView(state) {
  const wallet = section("Dein XP-Konto");
  const metrics = element("div", "", "wallet");
  for (const [label, score] of [["Verdient", state.earned], ["Verfügbar", state.balance]]) {
    const item = element("div", label, "metric");
    item.append(element("strong", xp(score)));
    metrics.append(item);
  }
  wallet.append(metrics);
  return wallet;
}

function historyView(state) {
  const history = section("Deine Einlösungen");
  if (!state.requests.length) history.append(element("p", "Du hast bisher keine Prämie angefragt.", "muted"));
  for (const request of state.requests) {
    const row = element("div", "", "request");
    row.append(element("strong", request.label + " · " + xp(request.cost)),
      element("span", statuses[request.status], "muted"));
    history.append(row);
  }
  history.append(refreshButton());
  return history;
}

function fundProgress(fund) {
  const node = element("div", "", "fund-progress");
  const bar = element("progress", "", "progress");
  bar.max = fund.target;
  bar.value = fund.raised;
  bar.setAttribute("aria-label", fund.label);
  if (fund.round) {
    const reached = fund.round === 2 ? " · 1 Ziel erreicht" : fund.round > 2 ? " · " + (fund.round - 1) + " Ziele erreicht" : "";
    node.append(element("p", "Sammelrunde " + fund.round + reached, "muted"));
  }
  node.append(element("strong", xp(fund.raised) + " von " + xp(fund.target)), bar);
  if (fund.raised >= fund.target) node.append(element("p", "Ziel erreicht!", "fund-complete"));
  return node;
}

function shopIcon(id) {
  const icon = element("span", { stundenplus: "+", partnerwahl: "👥", sitzplatzwahl: "🪑", einzelbonbon: "🍬", musikjoker: "🎧", kuchen: "🍰",
    suessigkeiten: "🍭" }[id] || "", "shop-icon icon-" + id);
  icon.setAttribute("aria-hidden", "true");
  if (id === "hausaufgabenjoker") {
    const note = element("span", "HA", "ha-paper");
    note.append(element("i", "", "ha-writing"));
    icon.append(note, element("span", "✏️", "ha-pencil"));
  }
  return icon;
}

function shopView(state) {
  if (state.pair) {
    const notice = section("Partner-Modus aktiv");
    notice.append(element("p", "Beendet den Partner-Modus, um das persönliche XP-Guthaben auszugeben."),
      button("Partner-Modus beenden", () => update("pair-end", {})));
    return notice;
  }
  const box = element("div");
  box.append(walletView(state));
  const display = element("section", "", "market");
  display.setAttribute("aria-label", "Marktstand");
  const counter = element("div", "", "market-counter");
  const items = [...state.rewards, ...state.funds];

  const dialog = element("dialog", "", "shop-dialog");
  dialog.setAttribute("aria-labelledby", "shop-dialog-title");
  function showItem(item) {
    const heading = element("h2", item.label);
    heading.id = "shop-dialog-title";
    const close = button("Schließen", () => dialog.close(), { quiet: true });
    dialog.replaceChildren(heading);
    if (item.target) {
      dialog.append(fundProgress(item));
      const max = Math.min(state.balance, item.target - item.raised);
      if (max > 0) {
        const form = element("form");
        const input = element("input");
        input.type = "number";
        input.inputMode = "numeric";
        input.min = 1;
        input.max = max;
        input.required = true;
        const label = element("label", "Wie viele XP möchtest du spenden?");
        label.append(element("br"), input);
        const donate = button("XP spenden");
        const reference = crypto.randomUUID();
        form.append(label, element("small", "Du kannst bis zu " + xp(max) + " spenden."), donate, close);
        form.addEventListener("submit", event => {
          event.preventDefault();
          donate.disabled = true;
          run(async () => {
            try {
              const result = await api("donate", { fund: item.id, amount: input.valueAsNumber, reference, round: item.round });
              dialog.close();
              render(result.state);
              notify(result.message);
            } catch (error) {
              dialog.append(element("p", error.message, "muted"));
              donate.disabled = false;
            }
          });
        });
        dialog.append(form);
      } else {
        if (state.balance <= 0 && item.raised < item.target) {
          dialog.append(element("p", "Zum Spenden brauchst du verfügbare XP."));
        }
        dialog.append(close);
      }
    } else {
      const active = state.requests.some(request => request.reward_id === item.id &&
        ["pending", "approved"].includes(request.status));
      const label = active ? "Einlösung läuft" : state.balance < item.cost
        ? xp(item.cost - state.balance) + " fehlen" : "Für " + xp(item.cost) + " anfragen";
      dialog.append(element("p", item.description),
        element("p", "Nach jeder Einlösung steigt der aktuelle Preis um 50 %. Halbe XP werden aufgerundet.", "muted"),
        button(label, () => { dialog.close(); update("redeem", { reward: item.id, cost: item.cost }); },
          { disabled: active || state.balance < item.cost }), close);
    }
    dialog.showModal();
  }
  for (const item of items) {
    const art = button("", () => showItem(item));
    art.className = "market-item";
    const label = element("strong", item.label, "market-label");
    if (item.id === "hausaufgabenjoker") {
      label.replaceChildren(element("span", "Hausaufgaben-", "market-word"), element("wbr"),
        element("span", "joker", "market-word"));
      art.setAttribute("aria-label", "Hausaufgaben-joker " + xp(item.cost));
    }
    art.append(shopIcon(item.id), label, element("span", xp(item.cost || item.target), "price-tag"));
    counter.append(art);
  }
  display.append(counter);

  const funds = section("Klassentöpfe · " + state.class_name);
  for (const fund of state.funds) {
    const tile = element("article", "", "fund-tile");
    tile.append(element("h3", fund.label), fundProgress(fund),
      button("Spenden", () => showItem(fund), { quiet: true, disabled: fund.raised >= fund.target }));
    funds.append(tile);
  }
  box.append(display, funds, historyView(state), dialog);
  return box;
}

function portalView(state) {
  const box = element("div");
  if (!lessonCatalog) {
    box.append(link("Zur persönlichen " + subject + "-Startseite", home, "page-link"));
    return box;
  }
  const grid = element("div", "", "grid xp-cards");
  const account = element("article", "", "card");
  const accountBody = element("div", "", "card-body");
  if (state.role === "student") {
    accountBody.append(...walletView(state).childNodes);
  } else {
    accountBody.append(element("h2", "Lehrkraftübersicht"), element("p", "Schülerkonten, Einlösungen und Klassentöpfe"),
      link("Übersicht öffnen", "#lehrkraft", "card-link"));
  }
  account.append(accountBody);
  const market = element("article", "", "card");
  const cover = element("div", "", "cover-frame xp-cover");
  const image = element("img");
  image.src = "/marktstand.webp";
  image.alt = "";
  cover.append(image);
  const body = element("div", "", "card-body");
  body.append(element("h2", "XP-Shop"), element("p", "Prämien und Klassentöpfe"),
    link("Marktstand öffnen", chemistry ? "/shop?fach=chemie" : "/shop", "card-link"));
  market.append(cover, body);
  grid.append(account, market);
  const catalog = lessonCatalog.content.cloneNode(true);
  if (state.role === "teacher") {
    for (const cardLink of catalog.querySelectorAll('a[href^="/lesson?"]')) {
      const selection = new URL(cardLink.getAttribute("href"), location.origin);
      const book = books.find(item => selection.searchParams.get("book") === item.id);
      const section = selection.searchParams.get("abschnitt");
      if (book) cardLink.href = book.file ? bookAddress(book) + (section ? "#" + section : "") : "/kraefte-ohne-xp";
    }
  }
  box.append(grid, catalog);
  return box;
}

function lessonView(state, book) {
  const box = element("div");
  const tasks = state.tasks.filter(task => task.book === book.id);
  const practice = tasks.length > 0 && tasks.every(task => task.xp === 0);
  const learning = section(practice ? "Übungsaufgaben" : "XP-Aufgaben", "");
  learning.id = "xp-aufgaben";
  learning.dataset.lessonTasks = book.id;
  if (practice) {
    learning.append(element("p", "In Klasse 10 sammelst du XP mit Lernheften der Jahrgangsstufe 10. Hier kannst du ohne XP üben."));
  }
  const done = tasks.filter(task => task.solved).length;
  const progress = element("progress", "", "progress");
  progress.max = tasks.length;
  progress.value = done;
  progress.setAttribute("aria-label", "Gelöste Aufgaben");
  learning.append(element("p", done + " von " + tasks.length + " Aufgaben gelöst"), progress, ...tasks.map(taskCard));
  const context = element("div");
  const pair = section("Partner-Modus");
  if (state.pair) {
    const current = books.find(item => item.id === state.pair.book);
    pair.append(element("p", "Du arbeitest mit " + state.pair.name + (current ? " · " + current.title : "") + "."),
      button("Partner-Modus beenden", () => update("pair-end", {}), { quiet: true }));
    if (state.pair.book !== book.id && current) {
      pair.append(" ", link("Zum gemeinsamen Lernheft", "/lesson?book=" + current.id, "page-link"));
    }
  } else {
    const form = element("form", "", "actions");
    const label = element("label", "Persönlicher Code der zweiten Person");
    const input = element("input");
    input.type = "password";
    input.required = true;
    input.autocomplete = "off";
    input.autocapitalize = "off";
    input.maxLength = 128;
    label.append(element("br"), input);
    form.append(label, button("Zu zweit starten"));
    form.addEventListener("submit", event => {
      event.preventDefault();
      const code = input.value;
      input.value = "";
      update("pair", { book: book.id, code });
    });
    pair.append(element("p", practice
      ? "Arbeitet am selben Gerät. Die gelösten Aufgaben zählen für beide."
      : "Arbeitet am selben Gerät. Die gelösten Aufgaben zählen für beide, die XP werden geteilt."), form);
    context.append(walletView(state));
  }
  context.append(pair);
  box.append(context);
  if (book.file) {
    const original = section("Lernheft");
    const reader = element("details", "", "lesson-reader");
    reader.open = true;
    reader.append(element("summary", "Material anzeigen"));
    const iframe = element("iframe");
    iframe.title = book.title;
    iframe.loading = "lazy";
    const fragment = parameters.get("abschnitt");
    const resource = new URL(bookAddress(book));
    if (fragment && /^[a-z0-9-]+$/.test(fragment)) resource.hash = fragment;
    iframe.src = resource.href;
    reader.append(iframe);
    const external = link("Material in neuem Tab öffnen", iframe.src, "page-link");
    external.target = "_blank";
    external.rel = "noopener";
    const navigation = element("div", "", "actions");
    navigation.append(link(practice ? "Zu den Übungsaufgaben" : "Zu den XP-Aufgaben", "#xp-aufgaben", "page-link"), external);
    original.append(navigation, reader);
    box.append(original);
  }
  box.append(learning);
  return box;
}

function addStudentForm() {
  const form = element("form");
  const fields = element("div", "", "actions");
  for (const [name, label] of [["name", "Anzeigename, z. B. Mia K."], ["class_name", "Klasse, z. B. 7a"]]) {
    const field = element("label", label);
    const input = element("input");
    input.name = name;
    input.maxLength = 40;
    input.required = true;
    field.append(element("br"), input);
    fields.append(field);
  }
  form.append(fields, button("Konto erstellen"));
  form.addEventListener("submit", event => {
    event.preventDefault();
    update("student", Object.fromEntries(new FormData(form)));
  });
  return form;
}

function teacherView(state) {
  const dashboard = element("div");
  if (lessonCatalog) dashboard.id = "lehrkraft";
  const funds = section("Klassentöpfe");
  const classRows = element("div", "", "fund-grid");
  for (const group of state.fundsByClass) {
    const tile = element("article", "", "fund-tile");
    tile.append(element("h3", "Klasse " + group.name));
    for (const fund of group.funds) {
      tile.append(element("p", fund.label), fundProgress(fund));
    }
    classRows.append(tile);
  }
  if (!state.fundsByClass.length) classRows.append(element("p", "Lege ein Schülerkonto an, um die Klassentöpfe zu sehen."));
  funds.append(classRows, refreshButton());
  dashboard.append(funds);
  const columns = element("div", "", "columns");
  const accounts = section("Schülerkonten");
  accounts.append(addStudentForm());
  if (state.students.length) {
    const wrap = element("div", "", "table-wrap");
    const table = element("table");
    const headers = table.createTHead().insertRow();
    for (const label of ["Name", "Klasse", "Verdient", "Verfügbar", "Anmeldung"]) {
      headers.append(element("th", label));
    }
    const body = table.createTBody();
    for (const student of state.students) {
      const row = body.insertRow();
      for (const value of [student.name, student.class_name, format.format(student.earned), format.format(student.balance)]) {
        row.append(element("td", value));
      }
      const codeCell = element("td");
      const reset = button("Neuer Code", () => {
        if (window.confirm("Neuen Code für " + student.name + " erstellen? Der bisherige Code wird ungültig.")) {
          update("student-code", { id: student.id, version: student.code_version });
        }
      }, { quiet: true });
      reset.setAttribute("aria-label", "Neuer Code für " + student.name);
      codeCell.append(reset);
      const issued = issuedStudentCodes.get(student.id);
      if (issued && issued.version === student.code_version) codeCell.append(codeDisplay(issued.code));
      row.append(codeCell);
    }
    wrap.append(table);
    accounts.append(wrap);
  }
  const requests = section("Einlösungen");
  if (!state.requests.length) requests.append(element("p", "Es gibt noch keine Anfragen.", "muted"));
  for (const request of state.requests) {
    const row = element("article", "", "request");
    const details = element("div");
    details.append(element("strong", request.name + " · " + request.class_name),
      element("small", request.label + " · " + request.cost + " XP"),
      element("small", statuses[request.status]));
    row.append(details);
    const actions = element("div", "", "actions");
    const transition = status => update("status", { id: request.id, status });
    if (request.status === "pending") {
      actions.append(button("Freigeben", () => transition("approved")),
        button("Ablehnen", () => transition("rejected"), { quiet: true }));
    }
    if (request.status === "approved") {
      actions.append(button("Als eingelöst markieren", () => transition("used")));
    }
    row.append(actions);
    requests.append(row);
  }
  requests.append(refreshButton());
  columns.append(accounts, requests);
  dashboard.append(columns);
  if (lessonCatalog) {
    const home = portalView(state);
    home.append(dashboard);
    return home;
  }
  return dashboard;
}

function render(state) {
  if (!state || state.role !== "teacher") {
    issuedStudentCodes.clear();
    document.querySelector("#student-code-dialog")?.remove();
  }
  login.hidden = Boolean(state);
  logout.hidden = !state;
  if (title) {
    title.textContent = page === "/shop" ? "XP-Shop" : selectedBook?.title || "Physik lernen";
    document.title = title.textContent + " · " + subject;
  }
  if (!state) {
    subtitle.textContent = "Melde dich mit deinem persönlichen Code an.";
    view.replaceChildren();
    return;
  }
  const teacher = state.role === "teacher";
  subtitle.textContent = teacher ? "Lehrkraftübersicht" : "Hallo " + state.name + " · " + state.class_name;
  if (!teacher && page === "/lesson" && selectedBook) {
    const replacement = lessonView(state, selectedBook);
    const currentTasks = view.querySelector("[data-lesson-tasks]");
    if (currentTasks?.dataset.lessonTasks === selectedBook.id) {
      currentTasks.replaceWith(replacement.querySelector("[data-lesson-tasks]"));
      view.firstElementChild.firstElementChild.replaceWith(replacement.firstElementChild);
      return;
    }
    view.replaceChildren(replacement);
    if (location.hash === "#xp-aufgaben") {
      requestAnimationFrame(() => view.querySelector("#xp-aufgaben")?.scrollIntoView());
    }
    return;
  }
  view.replaceChildren(teacher ? teacherView(state) : page === "/shop" ? shopView(state) : portalView(state));
}

login.addEventListener("submit", event => {
  event.preventDefault();
  run(async () => {
    const state = await api("login", Object.fromEntries(new FormData(login)));
    login.reset();
    render(state);
    notify("");
  });
});

if (chemistry && title) {
  const brand = document.querySelector(".site-header .subject");
  brand.textContent = "Chemie lernen";
  brand.href = home;
  const guest = login.querySelector(".page-link");
  guest.href = chemieUrl + "?ohne-xp=1";
}

logout.addEventListener("click", () => run(async () => {
  await api("logout", {});
  render(null);
  notify("Du bist abgemeldet.");
}));

run(async () => {
  try {
    render(await api("state"));
  } catch (error) {
    render(null);
    if (error.status !== 401) throw error;
    if (parameters.get("login") === "invalid") notify("Der Anmeldecode ist ungültig.", true);
    if (parameters.get("login") === "unavailable") notify("Die Anmeldung ist gerade nicht verfügbar.", true);
  }
});
