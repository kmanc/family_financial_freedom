import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS households (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS people (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT 'Person',
  position INTEGER NOT NULL CHECK (position IN (1,2)),
  gross_income_cents_monthly INTEGER NOT NULL DEFAULT 0,
  gross_income_cents_yearly INTEGER NOT NULL DEFAULT 0,
  state_tax_rate REAL NOT NULL DEFAULT 0,
  employer_match_percent REAL NOT NULL DEFAULT 0,
  employer_match_limit_percent REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(household_id, position)
);
CREATE INDEX IF NOT EXISTS idx_people_household ON people(household_id);

CREATE TABLE IF NOT EXISTS line_items (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  person_id TEXT REFERENCES people(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('income_extra','investment','saving','fixed_expense','joint_expense','discretionary_expense')),
  name TEXT NOT NULL,
  amount_cents INTEGER NOT NULL DEFAULT 0,
  cadence TEXT NOT NULL DEFAULT 'monthly' CHECK (cadence IN ('monthly','yearly')),
  meta TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_line_items_household_cat ON line_items(household_id, category);
CREATE INDEX IF NOT EXISTS idx_line_items_person ON line_items(person_id);

CREATE TABLE IF NOT EXISTS assumptions (
  household_id TEXT PRIMARY KEY REFERENCES households(id) ON DELETE CASCADE,
  current_investment_value_cents INTEGER NOT NULL DEFAULT 0,
  expected_return_rate REAL NOT NULL DEFAULT 0.07,
  desired_retirement_income_cents_yearly INTEGER NOT NULL DEFAULT 0,
  withdrawal_rate REAL NOT NULL DEFAULT 0.04,
  tax_year INTEGER NOT NULL DEFAULT (CAST(strftime('%Y','now') AS INTEGER))
);
`;

const DB_PATH = process.env.DB_PATH ?? "./data/app.db";
mkdirSync(dirname(DB_PATH), { recursive: true });

export const db = new Database(DB_PATH, { create: true });
db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA foreign_keys = ON;");
db.exec(SCHEMA_SQL);
