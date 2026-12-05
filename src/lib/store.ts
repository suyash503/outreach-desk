import "server-only";
import fs from "node:fs";
import path from "node:path";
import { getDb } from "./sqlite";
import { daysBetween, todayIST } from "./dates";
import { companyKey } from "./text";
import type { Application, EventKind, Fact, OutreachEvent, Profile, Status } from "./types";

type Row = Record<string, unknown>;
// node:sqlite rows have a null prototype, which React won't pass to client components: copy into plain objects.
const plain = <T,>(r: Row) => ({ ...r }) as unknown as T;
const asApp = (r: Row) => plain<Application>(r);
const asEvent = (r: Row) => plain<OutreachEvent>(r);

// ---------- applications ----------

export function listApplications(opts: { q?: string; status?: string } = {}): Application[] {
  const where: string[] = [];
  const args: (string | number)[] = [];
  if (opts.q) {
    where.push("(company_key LIKE ? OR lower(company) LIKE ? OR lower(role) LIKE ? OR lower(coalesce(contact_email,'')) LIKE ?)");
    const like = `%${opts.q.toLowerCase()}%`;
    args.push(`%${companyKey(opts.q)}%`, like, like, like);
  }
  if (opts.status) {
    where.push("status = ?");
    args.push(opts.status);
  }
  const sql = `SELECT * FROM applications ${where.length ? "WHERE " + where.join(" AND ") : ""}
               ORDER BY coalesce(applied_on, created_at) DESC, id DESC`;
  return getDb().prepare(sql).all(...args).map(asApp);
}

export function getApplication(id: number): Application | null {
  const row = getDb().prepare("SELECT * FROM applications WHERE id = ?").get(id);
  return row ? asApp(row) : null;
}

/** Earlier applications to the same company (by normalised name or domain). */
export function findDuplicates(company: string, domain?: string | null, exceptId?: number): Application[] {
  const key = companyKey(company);
  return getDb()
    .prepare("SELECT * FROM applications WHERE (company_key = ? OR (? IS NOT NULL AND domain = ?)) AND id != ? ORDER BY applied_on DESC")
    .all(key, domain ?? null, domain ?? null, exceptId ?? -1)
    .map(asApp);
}

export interface AppInput {
  company: string;
  domain?: string | null;
  role?: string;
  source?: string;
  job_url?: string | null;
  location?: string | null;
  jd?: string | null;
  applied_on?: string | null;
  resume_file?: string | null;
  status?: Status;
  contact_email?: string | null;
  contact_note?: string | null;
  notes?: string | null;
}

export function createApplication(input: AppInput): number {
  const db = getDb();
  const res = db
    .prepare(
      `INSERT INTO applications (company, company_key, domain, role, source, job_url, location, jd, applied_on, resume_file, status, contact_email, contact_note, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.company,
      companyKey(input.company),
      input.domain ?? null,
      input.role ?? "",
      input.source ?? "",
      input.job_url ?? null,
      input.location ?? null,
      input.jd ?? null,
      input.applied_on ?? null,
      input.resume_file ?? null,
      input.status ?? (input.applied_on ? "applied" : "saved"),
      input.contact_email ?? null,
      input.contact_note ?? null,
      input.notes ?? null,
    );
  const id = Number(res.lastInsertRowid);
  if (input.applied_on) addEvent({ application_id: id, kind: "applied", at: input.applied_on, subject: input.source || null });
  return id;
}

const EDITABLE = ["company", "domain", "role", "source", "job_url", "location", "jd", "applied_on", "resume_file", "status", "contact_email", "contact_note", "followed_up_on", "notes"] as const;
type Editable = (typeof EDITABLE)[number];

export function updateApplication(id: number, patch: Partial<Record<Editable, string | null>>) {
  const keys = Object.keys(patch).filter((k): k is Editable => (EDITABLE as readonly string[]).includes(k));
  if (!keys.length) return;
  const sets = keys.map((k) => `${k} = ?`);
  const values = keys.map((k) => patch[k] ?? null);
  if (patch.company) {
    sets.push("company_key = ?");
    values.push(companyKey(patch.company));
  }
  getDb()
    .prepare(`UPDATE applications SET ${sets.join(", ")}, updated_at = datetime('now') WHERE id = ?`)
    .run(...values, id);
}

export function deleteApplication(id: number) {
  getDb().prepare("DELETE FROM applications WHERE id = ?").run(id);
}

// ---------- events ----------

export function addEvent(e: {
  application_id: number | null;
  kind: EventKind;
  at: string;
  account?: string | null;
  from_addr?: string | null;
  subject?: string | null;
  snippet?: string | null;
  message_id?: string | null;
}): boolean {
  const res = getDb()
    .prepare(
      `INSERT OR IGNORE INTO events (application_id, kind, at, account, from_addr, subject, snippet, message_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(e.application_id, e.kind, e.at, e.account ?? null, e.from_addr ?? null, e.subject ?? null, e.snippet ?? null, e.message_id ?? null);
  return res.changes > 0;
}

export function eventsFor(applicationId: number): OutreachEvent[] {
  return getDb().prepare("SELECT * FROM events WHERE application_id = ? ORDER BY at DESC, id DESC").all(applicationId).map(asEvent);
}

export function recentEvents(limit = 30, kinds?: EventKind[]): (OutreachEvent & { company: string | null; role: string | null })[] {
  const filter = kinds?.length ? `WHERE e.kind IN (${kinds.map(() => "?").join(",")})` : "";
  return getDb()
    .prepare(
      `SELECT e.*, a.company AS company, a.role AS role FROM events e
       LEFT JOIN applications a ON a.id = e.application_id
       ${filter} ORDER BY e.at DESC, e.id DESC LIMIT ?`,
    )
    .all(...(kinds ?? []), limit)
    .map((r) => plain<OutreachEvent & { company: string | null; role: string | null }>(r));
}

export function knownMessageIds(): Set<string> {
  const rows = getDb().prepare("SELECT message_id FROM events WHERE message_id IS NOT NULL").all() as { message_id: string }[];
  return new Set(rows.map((r) => r.message_id));
}

// ---------- the "today" view ----------

export const FOLLOW_UP_AFTER_DAYS = 5;
export const NUDGE_AFTER_DAYS = 7;

export interface DueItem {
  app: Application;
  reason: "follow_up" | "nudge" | "needs_contact" | "bounced";
  days: number;
}

/** What needs doing today: first follow-ups, second nudges, missing contacts and bounced addresses. */
export function dueItems(today = todayIST()): DueItem[] {
  const apps = getDb().prepare("SELECT * FROM applications WHERE status IN ('applied','followed_up')").all().map(asApp);
  const bounced = new Set(
    (getDb().prepare("SELECT DISTINCT application_id FROM events WHERE kind = 'bounce' AND application_id IS NOT NULL").all() as { application_id: number }[]).map(
      (r) => r.application_id,
    ),
  );
  const items: DueItem[] = [];
  for (const app of apps) {
    if (!app.applied_on) continue;
    const since = daysBetween(app.applied_on, today);
    if (bounced.has(app.id) && !app.followed_up_on) {
      items.push({ app, reason: "bounced", days: since });
    } else if (app.status === "applied" && !app.contact_email) {
      if (since >= 1) items.push({ app, reason: "needs_contact", days: since });
    } else if (app.status === "applied" && !app.followed_up_on && since >= FOLLOW_UP_AFTER_DAYS) {
      items.push({ app, reason: "follow_up", days: since });
    } else if (app.status === "followed_up" && app.followed_up_on) {
      const after = daysBetween(app.followed_up_on, today);
      if (after >= NUDGE_AFTER_DAYS) items.push({ app, reason: "nudge", days: after });
    }
  }
  const order = { bounced: 0, follow_up: 1, nudge: 2, needs_contact: 3 };
  return items.sort((a, b) => order[a.reason] - order[b.reason] || b.days - a.days);
}

export function statusCounts(): Record<string, number> {
  const rows = getDb().prepare("SELECT status, count(*) AS n FROM applications GROUP BY status").all() as { status: string; n: number }[];
  return Object.fromEntries(rows.map((r) => [r.status, r.n]));
}

// ---------- profile, facts, resumes ----------

function readJson<T>(name: string, fallback: string): T {
  const dir = path.join(process.cwd(), "data");
  const file = fs.existsSync(path.join(dir, name)) ? path.join(dir, name) : path.join(dir, fallback);
  return JSON.parse(fs.readFileSync(file, "utf8")) as T;
}

export const getProfile = () => readJson<Profile>("profile.json", "profile.example.json");
export const getFacts = () => readJson<Fact[]>("facts.json", "facts.example.json");

export function resumesDir(): string | null {
  const dir = process.env.RESUMES_DIR;
  return dir && fs.existsSync(dir) ? dir : null;
}

export function listResumeFiles(): string[] {
  const dir = resumesDir();
  if (!dir) return [];
  return fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith(".pdf")).sort();
}
