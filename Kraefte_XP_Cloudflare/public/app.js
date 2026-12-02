const view = document.querySelector("#view");
const login = document.querySelector("#login");
const logout = document.querySelector("#logout");
const message = document.querySelector("#message");
const subtitle = document.querySelector("#subtitle");
let busy = false;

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

function update(path, payload) {
  run(async () => {
    const data = await api(path, payload);
    render(data.state);
    notify(data.message);
    if (data.code) {
      message.append(" Persönlicher Code zum Weitergeben: ", element("code", data.code));
    }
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
  const heading = element("div", "", "card-top");
  heading.append(
    element("h3", task.titel),
    element("span", (task.solved ? task.earned : task.possible) + " XP", "points")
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
      update("task", { task: task.id, action: "answer", answer });
    });
    card.append(form);

    if (!task.solution) {
      const actions = element("div", "", "actions");
      if (task.hints.length < 2) {
        const nextHint = task.hints.length + 1;
        const percent = nextHint === 1 ? 70 : 40;
        actions.append(button("Tipp " + nextHint + " · " + Math.floor(task.xp * percent / 100) + " XP möglich",
          () => update("task", { task: task.id, action: "hint", level: nextHint }), { quiet: true }));
      }
      actions.append(button("Musterlösung ansehen", () => {
        if (window.confirm("Mit der Musterlösung wird diese Aufgabe zum Üben. Für diese Aufgabe gibt es dann 0 XP. Fortfahren?")) {
          update("task", { task: task.id, action: "reveal" });
        }
      }, { quiet: true }));
      card.append(actions);
    }
  }
  task.hints.forEach((hint, index) => card.append(element("p", "Tipp " + (index + 1) + " · " + hint, "hint")));
  if (task.solution) card.append(element("p", "Musterlösung · " + task.solution, "solution"));
  return card;
}

function studentView(state) {
  const columns = element("div", "", "columns");
  const learning = section("Aufgaben", "");
  const done = state.tasks.filter(task => task.solved).length;
  const progress = element("progress", "", "progress");
  progress.max = state.tasks.length;
  progress.value = done;
  progress.setAttribute("aria-label", "Gelöste Aufgaben");
  learning.append(element("p", done + " von " + state.tasks.length + " Aufgaben gelöst"), progress);
  learning.append(...state.tasks.map(taskCard));

  const side = element("aside");
  const wallet = section("Dein XP-Konto");
  const metrics = element("div", "", "wallet");
  for (const [label, score] of [["Verdient", state.earned], ["Verfügbar", state.balance]]) {
    const item = element("div", label, "metric");
    item.append(element("strong", score + " XP"));
    metrics.append(item);
  }
  wallet.append(metrics);
  const shop = section("XP-Shop");
  for (const reward of state.rewards) {
    const item = element("article", "", "reward");
    const active = state.requests.some(request => request.reward_id === reward.id &&
      ["pending", "approved"].includes(request.status));
    const label = active ? "Einlösung läuft" : state.balance < reward.cost ?
      (reward.cost - state.balance) + " XP fehlen" : "Für " + reward.cost + " XP anfragen";
    item.append(element("h3", reward.label + " · " + reward.cost + " XP"),
      element("p", reward.description),
      button(label, () => {
        if (window.confirm(reward.cost + " XP für „" + reward.label + "“ reservieren?")) {
          update("redeem", { reward: reward.id });
        }
      }, { disabled: active || state.balance < reward.cost }));
    shop.append(item);
  }
  const history = section("Deine Einlösungen");
  if (!state.requests.length) history.append(element("p", "Du hast bisher keine Prämie angefragt.", "muted"));
  for (const request of state.requests) {
    const row = element("div", "", "request");
    row.append(element("strong", request.label + " · " + request.cost + " XP"),
      element("span", statuses[request.status], "muted"));
    history.append(row);
  }
  history.append(refreshButton());
  side.append(wallet, shop, history);
  columns.append(learning, side);
  return columns;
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
      for (const value of [student.name, student.class_name, student.earned, student.balance]) {
        row.append(element("td", value));
      }
      const codeCell = element("td");
      const reset = button("Neuer Code", () => {
        if (window.confirm("Neuen Code für " + student.name + " erstellen? Der bisherige Code wird ungültig.")) {
          update("student-code", { id: student.id });
        }
      }, { quiet: true });
      reset.setAttribute("aria-label", "Neuer Code für " + student.name);
      codeCell.append(reset);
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
  return columns;
}

function render(state) {
  login.hidden = Boolean(state);
  logout.hidden = !state;
  if (!state) {
    subtitle.textContent = "Löse Aufgaben, sammle XP und löse sie für Prämien ein.";
    view.replaceChildren();
    return;
  }
  const teacher = state.role === "teacher";
  subtitle.textContent = teacher ? "Lehrkraftübersicht" : "Hallo " + state.name + " · " + state.class_name;
  view.replaceChildren(teacher ? teacherView(state) : studentView(state));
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
  }
});
