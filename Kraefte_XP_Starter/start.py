"""Lokaler Pilot für das Kräfte-Lernheft. Start mit python3 start.py."""
import argparse
import hashlib
import json
import os
import re
import secrets
import sqlite3
import time
from contextlib import contextmanager
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
TASKS = json.loads((ROOT / "aufgaben.json").read_text(encoding="utf-8"))["aufgaben"]
TASK_BY_ID = {task["id"]: task for task in TASKS}
REWARDS = {
    "stundenplus": {"label": "Stundenplus", "cost": 40,
                    "description": "Bitte Frau Meyer um ein Plus für eine Unterrichtsstunde."},
    "hausaufgabenjoker": {"label": "Hausaufgabenjoker", "cost": 65,
                         "description": "Bitte Frau Meyer darum, einmal eine vereinbarte Hausaufgabe auszulassen."},
}
ASSETS = {"/": ("index.html", "text/html"), "/app.js": ("app.js", "text/javascript"),
          "/style.css": ("style.css", "text/css")}
SESSION_AGE = 8 * 3600

SCHEMA = """
CREATE TABLE IF NOT EXISTS accounts (
    id INTEGER PRIMARY KEY, code_hash TEXT NOT NULL UNIQUE,
    role TEXT NOT NULL CHECK (role IN ('teacher','student')),
    name TEXT NOT NULL, class_name TEXT NOT NULL,
    UNIQUE (name, class_name)
);
CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY, account_id INTEGER NOT NULL REFERENCES accounts(id),
    expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS progress (
    account_id INTEGER NOT NULL REFERENCES accounts(id), task_id TEXT NOT NULL,
    hints INTEGER NOT NULL DEFAULT 0, revealed INTEGER NOT NULL DEFAULT 0,
    solved INTEGER NOT NULL DEFAULT 0, earned INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (account_id, task_id)
);
CREATE TABLE IF NOT EXISTS redemptions (
    id INTEGER PRIMARY KEY, account_id INTEGER NOT NULL REFERENCES accounts(id),
    reward_id TEXT NOT NULL, label TEXT NOT NULL, cost INTEGER NOT NULL CHECK (cost > 0),
    status TEXT NOT NULL CHECK (status IN ('pending','approved','used','rejected')),
    created INTEGER NOT NULL DEFAULT (CAST(strftime('%s','now') AS INTEGER)), updated INTEGER NOT NULL DEFAULT (CAST(strftime('%s','now') AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS active_redemption
ON redemptions(account_id, reward_id) WHERE status IN ('pending','approved');
"""


class Problem(Exception):
    def __init__(self, message, status=400):
        self.message = message
        self.status = status


def digest(value):
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


@contextmanager
def database(path, *, write=False):
    conn = sqlite3.connect(path, timeout=5)
    conn.row_factory = sqlite3.Row
    try:
        conn.execute("PRAGMA foreign_keys = ON")
        conn.execute("BEGIN IMMEDIATE" if write else "BEGIN")
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def create_account(conn, role, name, class_name):
    code = secrets.token_urlsafe(16)
    conn.execute(
        "INSERT INTO accounts (code_hash, role, name, class_name) VALUES (?, ?, ?, ?)",
        (digest(code), role, name, class_name),
    )
    return code


def replace_code(conn, account_id):
    code = secrets.token_urlsafe(16)
    conn.execute("UPDATE accounts SET code_hash=? WHERE id=?", (digest(code), account_id))
    conn.execute("DELETE FROM sessions WHERE account_id=?", (account_id,))
    return code


def totals(conn, account_id):
    earned = conn.execute("SELECT COALESCE(SUM(earned), 0) FROM progress WHERE account_id=?",
                          (account_id,)).fetchone()[0]
    spent = conn.execute(
        "SELECT COALESCE(SUM(cost), 0) FROM redemptions WHERE account_id=? AND status <> 'rejected'",
        (account_id,),
    ).fetchone()[0]
    return earned, earned - spent


def award(task, progress):
    if progress["revealed"]:
        return 0
    return task["xp"] * (100, 70, 40)[progress["hints"]] // 100


def task_view(task, progress):
    state = progress or {"hints": 0, "revealed": 0, "solved": 0, "earned": 0}
    view = {key: task[key] for key in ("id", "titel", "frage", "auswahl", "xp")}
    return {**view, "hints": task["hilfen"][:state["hints"]],
            "solution": task["loesung"] if state["revealed"] or state["solved"] else None,
            "solved": bool(state["solved"]), "earned": state["earned"],
            "possible": award(task, state)}


def snapshot(conn, account):
    if account["role"] == "teacher":
        students = [dict(row) for row in conn.execute(
            "SELECT id, name, class_name FROM accounts WHERE role='student' ORDER BY class_name, name")]
        for student in students:
            student["earned"], student["balance"] = totals(conn, student["id"])
        requests = [dict(row) for row in conn.execute(
            """SELECT r.id, r.label, r.cost, r.status, a.name, a.class_name
               FROM redemptions r JOIN accounts a ON a.id=r.account_id
               ORDER BY r.status <> 'pending', r.id DESC""")]
        return {"role": "teacher", "students": students, "requests": requests}

    account_id = account["id"]
    progress = {row["task_id"]: row for row in conn.execute(
        "SELECT * FROM progress WHERE account_id=?", (account_id,))}
    earned, balance = totals(conn, account_id)
    requests = [dict(row) for row in conn.execute(
        "SELECT id, reward_id, label, cost, status FROM redemptions WHERE account_id=? ORDER BY id DESC",
        (account_id,))]
    return {"role": "student", "name": account["name"], "class_name": account["class_name"],
            "earned": earned, "balance": balance, "requests": requests,
            "tasks": [task_view(task, progress.get(task["id"])) for task in TASKS],
            "rewards": [{"id": key, **reward} for key, reward in REWARDS.items()]}


def task_action(conn, account_id, body):
    task_id, action = body.get("task"), body.get("action")
    if not isinstance(task_id, str) or task_id not in TASK_BY_ID:
        raise Problem("Diese Aufgabe gibt es nicht.", 404)
    if action not in ("hint", "reveal", "answer"):
        raise Problem("Unbekannte Aktion.")
    task = TASK_BY_ID[task_id]
    answer = body.get("answer")
    if action == "answer" and (type(answer) is not int or not 0 <= answer < len(task["auswahl"])):
        raise Problem("Wähle eine Antwort aus.")
    conn.execute("INSERT OR IGNORE INTO progress (account_id, task_id) VALUES (?, ?)",
                 (account_id, task_id))
    params = (account_id, task_id)
    progress = conn.execute("SELECT * FROM progress WHERE account_id=? AND task_id=?", params).fetchone()
    if progress["solved"]:
        return "Du hast diese Aufgabe bereits gelöst."
    if action == "hint":
        if progress["revealed"] or progress["hints"] == len(task["hilfen"]):
            raise Problem("Für diese Aufgabe ist kein weiterer Tipp verfügbar.", 409)
        conn.execute("UPDATE progress SET hints=hints+1 WHERE account_id=? AND task_id=?", params)
        return "Tipp geöffnet."
    if action == "reveal":
        conn.execute("UPDATE progress SET revealed=1 WHERE account_id=? AND task_id=?", params)
        return "Musterlösung geöffnet. Du kannst diese Aufgabe weiter üben."
    if answer != task["richtig"]:
        return "Versuch es noch einmal. Für diesen Versuch wurden 0 XP gebucht."
    xp = award(task, progress)
    conn.execute("UPDATE progress SET solved=1, earned=? WHERE account_id=? AND task_id=?",
                 (xp, *params))
    return f"Richtig! +{xp} XP." if xp else "Richtig! Diese Aufgabe war im Übungsmodus."


def request_reward(conn, account_id, body):
    key = body.get("reward")
    if not isinstance(key, str) or key not in REWARDS:
        raise Problem("Diese Prämie gibt es nicht.", 404)
    reward = REWARDS[key]
    if conn.execute(
        """SELECT 1 FROM redemptions WHERE account_id=? AND reward_id=?
           AND status IN ('pending','approved')""", (account_id, key),
    ).fetchone():
        raise Problem("Du hast für diese Prämie bereits eine offene Einlösung.", 409)
    if totals(conn, account_id)[1] < reward["cost"]:
        raise Problem("Dein XP-Guthaben reicht dafür noch nicht.", 409)
    conn.execute(
        """INSERT INTO redemptions (account_id, reward_id, label, cost, status)
           VALUES (?, ?, ?, ?, 'pending')""",
        (account_id, key, reward["label"], reward["cost"]),
    )
    return "Anfrage gesendet. Die XP sind reserviert."


def set_redemption_status(conn, body):
    request_id, status = body.get("id"), body.get("status")
    allowed = {"approved": "pending", "rejected": "pending", "used": "approved"}
    if type(request_id) is not int or not isinstance(status, str) or status not in allowed:
        raise Problem("Ungültige Einlösung.")
    changed = conn.execute(
        """UPDATE redemptions SET status=?, updated=CAST(strftime('%s','now') AS INTEGER)
           WHERE id=? AND status=?""", (status, request_id, allowed[status]),
    ).rowcount
    if not changed:
        raise Problem("Diese Einlösung wurde bereits bearbeitet. Lade die Übersicht neu.", 409)
    return {"approved": "Prämie freigegeben.", "rejected": "Anfrage abgelehnt und XP zurückgebucht.",
            "used": "Prämie als eingelöst markiert."}[status]


class Handler(BaseHTTPRequestHandler):
    def send_payload(self, status, data, mime, *, cookie=None):
        self.send_response(status)
        self.send_header("Content-Type", f"{mime}; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy",
                         "default-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'")
        if cookie is not None:
            self.send_header("Set-Cookie", cookie)
        self.end_headers()
        self.wfile.write(data)

    def json_response(self, payload, status=200, *, cookie=None):
        self.send_payload(status, json.dumps(payload, ensure_ascii=False).encode("utf-8"),
                          "application/json", cookie=cookie)

    def session_key(self):
        cookies = SimpleCookie(self.headers.get("Cookie", ""))
        return digest(cookies["kraefte_session"].value) if "kraefte_session" in cookies else ""

    def account(self, conn):
        account = conn.execute(
            """SELECT a.* FROM sessions s JOIN accounts a ON a.id=s.account_id
               WHERE s.token_hash=? AND s.expires>?""", (self.session_key(), int(time.time())),
        ).fetchone()
        if account is None:
            raise Problem("Bitte melde dich mit deinem persönlichen Code an.", 401)
        return account

    def do_GET(self):
        path = urlsplit(self.path).path
        if path in ASSETS:
            filename, mime = ASSETS[path]
            self.send_payload(200, (ROOT / filename).read_bytes(), mime)
        elif path == "/api/state":
            try:
                with database(self.server.db_path) as conn:
                    data = snapshot(conn, self.account(conn))
                self.json_response(data)
            except Problem as exc:
                self.json_response({"error": exc.message}, exc.status)
        else:
            self.json_response({"error": "Seite nicht gefunden."}, 404)

    def read_body(self):
        if self.headers.get("Origin") != self.server.origin:
            raise Problem("Öffne die Anwendung über die angezeigte Adresse.", 403)
        if self.headers.get_content_type() != "application/json":
            raise Problem("Ungültiges Anfrageformat.")
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 4096:
                raise ValueError()
            body = json.loads(self.rfile.read(length))
            if not isinstance(body, dict):
                raise ValueError()
        except (ValueError, UnicodeError, RecursionError):
            raise Problem("Ungültige Eingabe.") from None
        return body

    def login(self, conn, body):
        code = body.get("code")
        if not isinstance(code, str) or not re.fullmatch(r"[A-Za-z0-9_-]{22}", code.strip()):
            raise Problem("Der Anmeldecode ist ungültig.", 401)
        account = conn.execute("SELECT * FROM accounts WHERE code_hash=?", (digest(code.strip()),)).fetchone()
        if account is None:
            raise Problem("Der Anmeldecode ist ungültig.", 401)
        token = secrets.token_urlsafe(32)
        conn.execute("DELETE FROM sessions WHERE token_hash=? OR expires<=?",
                     (self.session_key(), int(time.time())))
        conn.execute("INSERT INTO sessions VALUES (?, ?, ?)",
                     (digest(token), account["id"], int(time.time()) + SESSION_AGE))
        return snapshot(conn, account), self.cookie(token, SESSION_AGE)

    def cookie(self, value, age):
        return f"kraefte_session={value}; Path=/; HttpOnly; SameSite=Strict; Max-Age={age}"

    def mutate(self, conn, account, path, body):
        if account["role"] == "student":
            if path == "/api/task":
                return {"message": task_action(conn, account["id"], body)}
            if path == "/api/redeem":
                return {"message": request_reward(conn, account["id"], body)}
        if account["role"] == "teacher":
            if path == "/api/student":
                name, class_name = body.get("name"), body.get("class_name")
                if not all(isinstance(value, str) and 0 < len(value.strip()) <= 40 and
                           value.strip().isprintable() for value in (name, class_name)):
                    raise Problem("Gib einen Anzeigenamen und eine Klasse mit je maximal 40 Zeichen ein.")
                taken = conn.execute(
                    "SELECT 1 FROM accounts WHERE LOWER(name)=LOWER(?) AND LOWER(class_name)=LOWER(?)",
                    (name.strip(), class_name.strip()),
                ).fetchone()
                if taken:
                    raise Problem("Dieser Anzeigename ist in dieser Klasse schon vergeben.", 409)
                code = create_account(conn, "student", name.strip(), class_name.strip())
                return {"code": code, "message": "Konto erstellt."}
            if path == "/api/student-code":
                student_id = body.get("id")
                if type(student_id) is not int or not conn.execute(
                    "SELECT 1 FROM accounts WHERE id=? AND role='student'", (student_id,),
                ).fetchone():
                    raise Problem("Dieses Schülerkonto gibt es nicht.", 404)
                return {"code": replace_code(conn, student_id), "message": "Neuer Code erstellt."}
            if path == "/api/status":
                return {"message": set_redemption_status(conn, body)}
        raise Problem("Für diese Aktion fehlt die Berechtigung.", 403)

    def do_POST(self):
        path = urlsplit(self.path).path
        try:
            body = self.read_body()
            cookie = None
            with database(self.server.db_path, write=True) as conn:
                if path == "/api/login":
                    data, cookie = self.login(conn, body)
                elif path == "/api/logout":
                    conn.execute("DELETE FROM sessions WHERE token_hash=?", (self.session_key(),))
                    data, cookie = {}, self.cookie("", 0)
                else:
                    account = self.account(conn)
                    data = self.mutate(conn, account, path, body)
                    data["state"] = snapshot(conn, account)
            self.json_response(data, cookie=cookie)
        except Problem as exc:
            self.json_response({"error": exc.message}, exc.status)
        except sqlite3.Error:
            self.json_response({"error": "Speichern gerade nicht möglich. Lade die Übersicht neu."}, 503)


def serve(db_path, port, reset_teacher_code=False):
    with sqlite3.connect(db_path) as conn:
        conn.executescript(SCHEMA)
    with database(db_path, write=True) as conn:
        teacher = conn.execute("SELECT id FROM accounts WHERE role='teacher'").fetchone()
        code = None
        if teacher is None:
            code = create_account(conn, "teacher", "Frau Meyer", "")
        elif reset_teacher_code:
            code = replace_code(conn, teacher["id"])
    if code:
        print(f"Lehrkraft-Code (privat aufbewahren): {code}", flush=True)

    with ThreadingHTTPServer(("127.0.0.1", port), Handler) as server:
        server.db_path = db_path
        server.origin = f"http://127.0.0.1:{server.server_port}"
        print(f"Kräfte-Lernheft öffnen: {server.origin}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db", type=Path, default=ROOT / "fortschritt.sqlite3")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--reset-teacher-code", action="store_true")
    options = parser.parse_args()
    serve(options.db, options.port, options.reset_teacher_code)
