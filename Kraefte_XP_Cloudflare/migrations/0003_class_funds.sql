CREATE TABLE donations (
    id INTEGER PRIMARY KEY,
    account_id INTEGER NOT NULL REFERENCES accounts(id),
    class_key TEXT NOT NULL,
    fund_id TEXT NOT NULL CHECK (fund_id IN ('kuchen', 'suessigkeiten')),
    reference TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK (amount > 0),
    created INTEGER NOT NULL DEFAULT (unixepoch()),
    UNIQUE (account_id, reference)
);
CREATE INDEX donations_account ON donations(account_id);
CREATE INDEX donations_fund ON donations(class_key, fund_id);
