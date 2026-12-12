"""
database.py
SQLite database: one file, plain SQL, parameterised queries (never string-formatted)
so user input cannot change a query (prevents SQL injection).
"""

import os
import sqlite3

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB_PATH = os.getenv("DB_PATH", os.path.join(BASE_DIR, "data", "opportune.db"))

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    role            TEXT NOT NULL CHECK (role IN ('student', 'admin')),
    name            TEXT NOT NULL,
    email           TEXT NOT NULL UNIQUE,
    password_hash   TEXT NOT NULL,
    salt            TEXT NOT NULL,
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    -- students
    roll_no         TEXT UNIQUE,
    programme       TEXT,
    department      TEXT,
    admission_year  INTEGER,
    cgpa            REAL,
    -- admins
    designation     TEXT,
    unit            TEXT,
    about           TEXT,
    verified        INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS sessions (
    token       TEXT PRIMARY KEY,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS opportunities (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    title       TEXT NOT NULL,
    category    TEXT NOT NULL CHECK (category IN ('hackathon', 'internship', 'event')),
    organizer   TEXT NOT NULL,
    description TEXT NOT NULL,
    location    TEXT,
    stipend     TEXT,
    eligibility TEXT,
    deadline    TEXT NOT NULL,          -- YYYY-MM-DD
    link        TEXT,                  -- optional official page
    posted_by   INTEGER NOT NULL REFERENCES users(id),
    created_at  TEXT NOT NULL DEFAULT (datetime('now')),
    views       INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS bookmarks (
    user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    opportunity_id INTEGER NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
    created_at     TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (user_id, opportunity_id)
);

CREATE TABLE IF NOT EXISTS opportunity_applications (
    opportunity_id INTEGER NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
    student_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    phone          TEXT NOT NULL,
    resume_link    TEXT,
    team_name      TEXT,
    team_size      INTEGER,
    message        TEXT,
    applied_at     TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (opportunity_id, student_id)
);

CREATE TABLE IF NOT EXISTS announcements (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    title       TEXT NOT NULL,
    body        TEXT NOT NULL,
    departments TEXT NOT NULL DEFAULT 'ALL',   -- 'ALL' or comma-separated list
    years       TEXT NOT NULL DEFAULT 'ALL',   -- 'ALL' or e.g. '3,4'
    posted_by   INTEGER NOT NULL REFERENCES users(id),
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS drives (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    company     TEXT NOT NULL,
    role        TEXT NOT NULL,
    ctc         TEXT NOT NULL,
    location    TEXT,
    description TEXT NOT NULL,
    deadline    TEXT NOT NULL,
    programmes  TEXT NOT NULL DEFAULT 'ALL',
    departments TEXT NOT NULL DEFAULT 'ALL',
    min_cgpa    REAL NOT NULL DEFAULT 0,
    posted_by   INTEGER NOT NULL REFERENCES users(id),
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS applications (
    drive_id    INTEGER NOT NULL REFERENCES drives(id) ON DELETE CASCADE,
    student_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    resume_link TEXT NOT NULL,
    note        TEXT,
    applied_at  TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (drive_id, student_id)
);
"""


def connect() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def get_db():
    """FastAPI dependency: one connection per request, committed if the request succeeds."""
    conn = connect()
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_db():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    with connect() as conn:
        conn.executescript(SCHEMA)


def row_to_dict(row) -> dict | None:
    return dict(row) if row else None
