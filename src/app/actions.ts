"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { findContacts, type ContactSearch } from "@/lib/contacts";
import { isISODate, todayIST } from "@/lib/dates";
import { saveGmailDraft, syncMail, type SyncReport } from "@/lib/mail";
import {
  addEvent,
  createApplication,
  deleteApplication,
  findDuplicates,
  getApplication,
  listResumeFiles,
  updateApplication,
} from "@/lib/store";
import { cleanDomain, companyKey } from "@/lib/text";
import { STATUSES } from "@/lib/types";

export type FormState =
  | {
      error?: string;
      duplicates?: { id: number; company: string; role: string; applied_on: string | null }[];
      /** What was typed, so the form can refill itself (React resets a form after every action). */
      values?: Record<string, string>;
      savedAt?: number;
    }
  | undefined;

const optional = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional();

const appSchema = z.object({
  company: z.string().trim().min(1, "Company is required").max(120),
  domain: optional.transform((v) => (v ? cleanDomain(v) : null)),
  role: z.string().trim().max(160).default(""),
  source: z.string().trim().max(60).default(""),
  job_url: optional.refine((v) => !v || /^https?:\/\//.test(v), "Job link should start with http"),
  location: optional,
  jd: optional,
  applied_on: optional.refine((v) => !v || isISODate(v), "Pick a valid date"),
  contact_email: optional.refine((v) => !v || z.email().safeParse(v).success, "That email address looks wrong"),
  resume_file: optional,
  notes: optional,
});

function formObject(fd: FormData) {
  const o: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string") o[k] = v;
  return o;
}

function refresh(id?: number) {
  revalidatePath("/", "layout");
  if (id) revalidatePath(`/applications/${id}`);
}

// ---------- applications ----------

export async function addApplication(_: FormState, fd: FormData): Promise<FormState> {
  const values = formObject(fd);
  const parsed = appSchema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0].message, values };
  const data = parsed.data;

  if (fd.get("confirmDuplicate") !== "yes") {
    const dups = findDuplicates(data.company, data.domain);
    if (dups.length) {
      return {
        error: `You already have ${dups.length === 1 ? "an application" : `${dups.length} applications`} to ${data.company}.`,
        duplicates: dups.map((d) => ({ id: d.id, company: d.company, role: d.role, applied_on: d.applied_on })),
        values,
      };
    }
  }

  const id = createApplication(data);
  refresh(id);
  redirect(`/applications/${id}`);
}

export async function saveDetails(_: FormState, fd: FormData): Promise<FormState> {
  const id = Number(fd.get("id"));
  if (!getApplication(id)) return { error: "Application not found" };
  const values = formObject(fd);
  const parsed = appSchema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0].message, values };
  updateApplication(id, parsed.data);
  refresh(id);
  return { savedAt: Date.now() };
}

const statusSchema = z.enum(STATUSES);

export async function setStatus(fd: FormData) {
  const id = Number(fd.get("id"));
  const status = statusSchema.parse(fd.get("status"));
  const app = getApplication(id);
  if (!app || app.status === status) return;
  const patch: Record<string, string> = { status };
  if (status === "applied" && !app.applied_on) patch.applied_on = todayIST();
  updateApplication(id, patch);
  addEvent({ application_id: id, kind: "status", at: new Date().toISOString(), subject: `Status: ${status.replace("_", " ")}` });
  refresh(id);
}

export async function addNote(fd: FormData) {
  const id = Number(fd.get("id"));
  const text = String(fd.get("note") ?? "").trim();
  if (!text || !getApplication(id)) return;
  addEvent({ application_id: id, kind: "note", at: new Date().toISOString(), snippet: text.slice(0, 2000) });
  refresh(id);
}

export async function removeApplication(fd: FormData) {
  const id = Number(fd.get("id"));
  deleteApplication(id);
  refresh();
  redirect("/applications");
}

// ---------- contacts ----------

export async function lookupContacts(domain: string): Promise<ContactSearch> {
  return findContacts(domain);
}

export async function chooseContact(id: number, email: string, note: string, domain?: string) {
  const app = getApplication(id);
  if (!app) return;
  const patch: Record<string, string> = { contact_email: email.toLowerCase(), contact_note: note };
  if (domain && !app.domain) patch.domain = cleanDomain(domain);
  updateApplication(id, patch);
  refresh(id);
}

// ---------- drafts ----------

const draftSchema = z.object({
  id: z.coerce.number().int().positive(),
  to: z.email("Add a valid To address first"),
  subject: z.string().trim().min(1, "Subject is empty"),
  body: z.string().trim().min(20, "The email is too short"),
  resume: z.string().optional(),
});

export type DraftState = { error?: string; ok?: string } | undefined;

export async function saveDraftToGmail(_: DraftState, fd: FormData): Promise<DraftState> {
  const parsed = draftSchema.safeParse(formObject(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id, to, subject, body, resume } = parsed.data;
  if (resume && !listResumeFiles().includes(resume)) return { error: "That resume isn't in the resumes folder" };
  try {
    const { account } = await saveGmailDraft({ to, subject, text: body, resumeFile: resume || null });
    addEvent({ application_id: id, kind: "draft_saved", at: new Date().toISOString(), account, subject, snippet: `To ${to}${resume ? ` with ${resume}` : ""}` });
    const app = getApplication(id);
    if (app && !app.contact_email) updateApplication(id, { contact_email: to });
    if (app && resume && app.resume_file !== resume) updateApplication(id, { resume_file: resume });
    refresh(id);
    return { ok: `Saved in ${account} â†’ Drafts. Open Gmail, read it once, then press Send.` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't save the draft" };
  }
}

export async function markFollowedUp(fd: FormData) {
  const id = Number(fd.get("id"));
  const app = getApplication(id);
  if (!app) return;
  const today = todayIST();
  updateApplication(id, { followed_up_on: today, status: app.status === "applied" ? "followed_up" : app.status });
  addEvent({ application_id: id, kind: "follow_up_sent", at: new Date().toISOString(), subject: "Marked as sent by hand" });
  refresh(id);
}

// ---------- inbox ----------

export type SyncState = { report?: SyncReport; error?: string } | undefined;

export async function runSync(_: SyncState, fd: FormData): Promise<SyncState> {
  const days = Math.min(60, Math.max(1, Number(fd.get("days") ?? 14) || 14));
  try {
    const report = await syncMail(days);
    refresh();
    return { report };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Sync failed" };
  }
}

// ---------- import ----------

export type ImportState = { error?: string; added?: number; skipped?: string[] } | undefined;

/** Split one CSV/TSV line, honouring double quotes. */
function splitLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else quoted = !quoted;
    } else if (ch === sep && !quoted) {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

export async function importRows(_: ImportState, fd: FormData): Promise<ImportState> {
  const text = String(fd.get("rows") ?? "").trim();
  if (!text) return { error: "Paste some rows first" };
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const sep = lines[0].includes("\t") ? "\t" : ",";
  const header = splitLine(lines[0], sep).map((h) => h.toLowerCase().replace(/\s+/g, "_"));
  if (!header.includes("company")) return { error: 'The first row must be a header with at least a "company" column' };

  let added = 0;
  const skipped: string[] = [];
  const seen = new Set<string>();
  for (const line of lines.slice(1)) {
    const cells = splitLine(line, sep);
    const row = Object.fromEntries(header.map((h, i) => [h, cells[i] ?? ""]));
    const parsed = appSchema.safeParse(row);
    if (!parsed.success) {
      skipped.push(`${row.company || "(no company)"}: ${parsed.error.issues[0].message}`);
      continue;
    }
    const key = `${companyKey(parsed.data.company)}|${parsed.data.role.toLowerCase()}`;
    const exists = findDuplicates(parsed.data.company, parsed.data.domain).some((d) => d.role.toLowerCase() === parsed.data.role.toLowerCase());
    if (exists || seen.has(key)) {
      skipped.push(`${parsed.data.company} (${parsed.data.role || "no role"}): already in the list`);
      continue;
    }
    seen.add(key);
    createApplication(parsed.data);
    added++;
  }
  refresh();
  return { added, skipped };
}
