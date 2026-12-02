CREATE TABLE teacher_setup (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    token_hash TEXT NOT NULL,
    expires INTEGER NOT NULL
);
