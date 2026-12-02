CREATE TABLE accounts (
    id INTEGER PRIMARY KEY,
    code_hash TEXT UNIQUE,
    role TEXT NOT NULL CHECK (role IN ('teacher', 'student')),
    name TEXT NOT NULL,
    class_name TEXT NOT NULL,
    identity_key TEXT NOT NULL UNIQUE,
    CHECK (role = 'teacher' OR code_hash IS NOT NULL)
);
INSERT INTO accounts (id, role, name, class_name, identity_key)
VALUES (1, 'teacher', 'Frau Meyer', '', 'teacher');

CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    account_id INTEGER NOT NULL REFERENCES accounts(id),
    credential_hash TEXT NOT NULL,
    expires INTEGER NOT NULL
);
CREATE INDEX sessions_expiry ON sessions(expires);
CREATE INDEX sessions_account ON sessions(account_id);

CREATE TABLE progress (
    account_id INTEGER NOT NULL REFERENCES accounts(id),
    task_id TEXT NOT NULL,
    hints INTEGER NOT NULL DEFAULT 0 CHECK (hints BETWEEN 0 AND 2),
    revealed INTEGER NOT NULL DEFAULT 0 CHECK (revealed IN (0, 1)),
    solved INTEGER NOT NULL DEFAULT 0 CHECK (solved IN (0, 1)),
    earned INTEGER NOT NULL DEFAULT 0 CHECK (earned >= 0),
    PRIMARY KEY (account_id, task_id)
);

CREATE TABLE redemptions (
    id INTEGER PRIMARY KEY,
    account_id INTEGER NOT NULL REFERENCES accounts(id),
    reward_id TEXT NOT NULL,
    label TEXT NOT NULL,
    cost INTEGER NOT NULL CHECK (cost > 0),
    status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'used', 'rejected')),
    created INTEGER NOT NULL DEFAULT (unixepoch()),
    updated INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX redemptions_account ON redemptions(account_id);
CREATE UNIQUE INDEX active_redemption ON redemptions(account_id, reward_id)
WHERE status IN ('pending', 'approved');
