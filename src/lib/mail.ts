import "server-only";
import fs from "node:fs";
import path from "node:path";
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import MailComposer from "nodemailer/lib/mail-composer";
import { classifyMail, isBounce, isJobAlert, matchApplication, type MailFields } from "./classify";
import { addEvent, getApplication, knownMessageIds, listApplications, resumesDir, updateApplication } from "./store";
import { bareAddress, emailDomain, rootDomain } from "./text";
import type { Application, EventKind } from "./types";

export interface MailAccount {
  user: string;
  pass: string;
}

/** MAIL_ACCOUNTS="you@gmail.com:abcd efgh ijkl mnop;you@college.ac.in:...." — the first one gets the drafts. */
export function mailAccounts(): MailAccount[] {
  return (process.env.MAIL_ACCOUNTS ?? "")
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const i = s.indexOf(":");
      return { user: s.slice(0, i).trim(), pass: s.slice(i + 1).replace(/\s+/g, "") };
    })
    .filter((a) => a.user.includes("@") && a.pass);
}

function client(acc: MailAccount) {
  return new ImapFlow({
    host: process.env.MAIL_IMAP_HOST ?? "imap.gmail.com",
    port: 993,
    secure: true,
    auth: { user: acc.user, pass: acc.pass },
    logger: false,
  });
}

async function specialFolder(c: ImapFlow, use: "\\Drafts" | "\\Sent"): Promise<string | null> {
  const boxes = await c.list();
  return boxes.find((b) => b.specialUse === use)?.path ?? null;
}

// ---------- drafts ----------

export interface DraftRequest {
  to: string;
  subject: string;
  text: string;
  resumeFile?: string | null;
}

/** Saves the email into Gmail's Drafts (with the resume attached). It is never sent from here. */
export async function saveGmailDraft(req: DraftRequest): Promise<{ account: string }> {
  const [acc] = mailAccounts();
  if (!acc) throw new Error("No mail account set. Add MAIL_ACCOUNTS to .env.local (see README).");

  const attachments = [];
  if (req.resumeFile) {
    const dir = resumesDir();
    const file = dir ? path.join(dir, path.basename(req.resumeFile)) : null;
    if (!file || !fs.existsSync(file)) throw new Error(`Resume not found: ${req.resumeFile}`);
    attachments.push({ filename: path.basename(file), path: file, contentType: "application/pdf" });
  }

  const raw = await new MailComposer({ from: acc.user, to: req.to, subject: req.subject, text: req.text, attachments }).compile().build();

  const c = client(acc);
  await c.connect();
  try {
    const drafts = (await specialFolder(c, "\\Drafts")) ?? "[Gmail]/Drafts";
    await c.append(drafts, raw, ["\\Draft", "\\Seen"]);
  } finally {
    await c.logout().catch(() => {});
  }
  return { account: acc.user };
}

// ---------- sync ----------

export interface SyncReport {
  accounts: { user: string; scanned: number; matched: number; error?: string }[];
  added: { kind: EventKind; company: string | null; subject: string }[];
}

const KIND_TO_EVENT: Record<ReturnType<typeof classifyMail>, EventKind> = {
  bounce: "bounce",
  rejection: "rejection",
  interview: "interview",
  ack: "ack",
  reply: "reply",
};

/** Does this header look like it could be about one of the applications? (cheap check before downloading) */
function worthDownloading(from: string, subject: string, apps: Application[]): boolean {
  const sender = bareAddress(from);
  if (isBounce({ from, subject, text: "" })) return true;
  if (isJobAlert(sender)) return false;
  const root = rootDomain(emailDomain(sender));
  const squashed = subject.toLowerCase().replace(/[^a-z0-9]/g, "");
  return apps.some(
    (a) =>
      (a.domain && rootDomain(a.domain) === root) ||
      (a.contact_email && a.contact_email.toLowerCase() === sender) ||
      (a.company_key.length >= 3 && squashed.includes(a.company_key)),
  );
}

function applyStatus(app: Application, kind: EventKind, when: string) {
  const rank: Record<string, number> = { saved: 0, applied: 1, followed_up: 2, replied: 3, interview: 4, offer: 5, rejected: 6, closed: 7 };
  const next: Partial<Record<EventKind, Application["status"]>> = {
    reply: "replied",
    interview: "interview",
    rejection: "rejected",
    follow_up_sent: "followed_up",
  };
  const to = next[kind];
  const patch: Record<string, string> = {};
  if (to && rank[to] > rank[app.status] && app.status !== "rejected" && app.status !== "closed") patch.status = to;
  if (kind === "follow_up_sent" && !app.followed_up_on) patch.followed_up_on = when;
  if (Object.keys(patch).length) updateApplication(app.id, patch);
}

export async function syncMail(days = 14): Promise<SyncReport> {
  const accounts = mailAccounts();
  if (!accounts.length) throw new Error("No mail account set. Add MAIL_ACCOUNTS to .env.local (see README).");

  const report: SyncReport = { accounts: [], added: [] };
  const seen = knownMessageIds();
  const since = new Date(Date.now() - days * 86_400_000);

  for (const acc of accounts) {
    const stat = { user: acc.user, scanned: 0, matched: 0 } as SyncReport["accounts"][number];
    report.accounts.push(stat);
    const c = client(acc);
    try {
      await c.connect();
      const apps = listApplications();

      // 1) Inbox: replies, interviews, rejections, receipts, bounces.
      const lock = await c.getMailboxLock("INBOX");
      try {
        const uids = (await c.search({ since }, { uid: true })) || [];
        const candidates: { uid: number; messageId: string }[] = [];
        for await (const m of c.fetch(uids, { uid: true, envelope: true }, { uid: true })) {
          stat.scanned++;
          const env = m.envelope;
          if (!env) continue;
          const from = env.from?.[0]?.address ?? "";
          const id = env.messageId ?? `${acc.user}:${m.uid}`;
          if (seen.has(id)) continue;
          if (worthDownloading(from, env.subject ?? "", apps)) candidates.push({ uid: m.uid, messageId: id });
        }
        for (const cand of candidates) {
          const msg = await c.fetchOne(String(cand.uid), { source: true }, { uid: true });
          if (!msg || !msg.source) continue;
          const parsed = await simpleParser(msg.source);
          const fields: MailFields = {
            from: parsed.from?.value?.[0]?.address ?? "",
            subject: parsed.subject ?? "",
            text: (parsed.text ?? "").slice(0, 20_000),
          };
          const app = matchApplication(fields, apps);
          const kind = KIND_TO_EVENT[classifyMail(fields)];
          if (!app && kind !== "bounce") continue; // only keep unmatched mail if it's a bounce
          const at = (parsed.date ?? new Date()).toISOString();
          const added = addEvent({
            application_id: app?.id ?? null,
            kind,
            at,
            account: acc.user,
            from_addr: fields.from,
            subject: fields.subject,
            snippet: fields.text.replace(/\s+/g, " ").slice(0, 280),
            message_id: cand.messageId,
          });
          if (added) {
            stat.matched++;
            report.added.push({ kind, company: app?.company ?? null, subject: fields.subject });
            if (app) applyStatus(getApplication(app.id)!, kind, at.slice(0, 10));
          }
        }
      } finally {
        lock.release();
      }

      // 2) Sent: notice follow-ups you sent from Gmail.
      const sentPath = await specialFolder(c, "\\Sent");
      const withContact = apps.filter((a) => a.contact_email);
      if (sentPath && withContact.length) {
        const sentLock = await c.getMailboxLock(sentPath);
        try {
          const uids = (await c.search({ since }, { uid: true })) || [];
          for await (const m of c.fetch(uids, { uid: true, envelope: true }, { uid: true })) {
            const env = m.envelope;
            if (!env) continue;
            const id = `sent:${env.messageId ?? `${acc.user}:${m.uid}`}`;
            if (seen.has(id)) continue;
            const to = [...(env.to ?? []), ...(env.cc ?? [])].map((t) => (t.address ?? "").toLowerCase());
            const app = withContact.find((a) => to.includes(a.contact_email!.toLowerCase()));
            if (!app) continue;
            const at = new Date(env.date ?? Date.now()).toISOString();
            if (addEvent({ application_id: app.id, kind: "follow_up_sent", at, account: acc.user, from_addr: acc.user, subject: env.subject ?? "", message_id: id })) {
              stat.matched++;
              report.added.push({ kind: "follow_up_sent", company: app.company, subject: env.subject ?? "" });
              applyStatus(getApplication(app.id)!, "follow_up_sent", at.slice(0, 10));
            }
          }
        } finally {
          sentLock.release();
        }
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      stat.error = /auth|credentials|login/i.test(msg)
        ? "Gmail refused the login. Use an app password (not your normal password); see README."
        : msg;
    } finally {
      await c.logout().catch(() => {});
    }
  }
  return report;
}
