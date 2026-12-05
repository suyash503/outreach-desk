import "server-only";
import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";

// node:sqlite ships inside Node 22, so there is no native package to install.
// Loading it with getBuiltinModule keeps Next's bundler from trying to resolve it.
const { DatabaseSync: Database } = process.getBuiltinModule("node:sqlite") as typeof import("node:sqlite");

const SCHEMA = `
CREATE TABLE IF NOT EXISTS applications (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  company        TEXT NOT NULL,
  company_key    TEXT NOT NULL,
  domain         TEXT,
  role           TEXT NOT NULL DEFAULT '',
  source         TEXT NOT NULL DEFAULT '',
  job_url        TEXT,
  location       TEXT,
  jd             TEXT,
  applied_on     TEXT,
  resume_file    TEXT,
  status         TEXT NOT NULL DEFAULT 'applied',
  contact_email  TEXT,
  contact_note   TEXT,
  followed_up_on TEXT,
  notes          TEXT,
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS applications_company_key ON applications(company_key);

CREATE TABLE IF NOT EXISTS events (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  application_id INTEGER REFERENCES applications(id) ON DELETE CASCADE,
  kind           TEXT NOT NULL,
  at             TEXT NOT NULL,
  account        TEXT,
  from_addr      TEXT,
  subject        TEXT,
  snippet        TEXT,
  message_id     TEXT UNIQUE,
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS events_application ON events(application_id);
`;

const globalForDb = globalThis as unknown as { outreachDb?: DatabaseSync };

export function dbPath() {
  return process.env.OUTREACH_DB ?? path.join(process.cwd(), "data", "outreach.db");
}

export function getDb(): DatabaseSync {
  if (!globalForDb.outreachDb) {
    const file = dbPath();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const db = new Database(file);
    db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
    db.exec(SCHEMA);
    globalForDb.outreachDb = db;
  }
  return globalForDb.outreachDb;
}
