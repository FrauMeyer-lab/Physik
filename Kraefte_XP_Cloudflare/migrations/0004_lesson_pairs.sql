CREATE TABLE lesson_pairs (
    session_hash TEXT PRIMARY KEY REFERENCES sessions(token_hash) ON DELETE CASCADE,
    partner_id INTEGER NOT NULL REFERENCES accounts(id),
    partner_credential TEXT NOT NULL,
    book_id TEXT NOT NULL
);
