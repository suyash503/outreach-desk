// Decide what an incoming email means for an application, and which application it belongs to.
// Pure functions: the IMAP code feeds them plain fields.

import type { Application } from "./types";
import { bareAddress, companyKey, emailDomain, rootDomain } from "./text";

export type MailKind = "bounce" | "rejection" | "interview" | "ack" | "reply";

export interface MailFields {
  from: string;
  subject: string;
  text: string; // plain-text body (first few KB is enough)
}

const BOUNCE_SENDER = /^(mailer-daemon|postmaster|mail-daemon)@/;
const BOUNCE_SUBJECT = /(delivery status notification \(failure\)|undeliverable|undelivered mail|delivery has failed|mail delivery failed|returned mail|message blocked)/i;

const REJECTION = [
  /unfortunately/i,
  /not (be )?(moving|proceeding) forward/i,
  /decided (to move forward|to proceed) with other/i,
  /move forward with other candidates/i,
  /regret to inform/i,
  /position has (been|now been) filled/i,
  /(hiring|recruitment) (process )?(for this (position|role) )?is (currently )?on hold/i,
  /will not be (moving|taking)/i,
  /not (been )?selected/i,
  /no longer (accepting|considering)/i,
];

const INTERVIEW = [
  /schedule (a|an|your) (call|interview|chat)/i,
  /invite you (to|for) (an? )?(interview|call|chat|assessment|round)/i,
  /interview (with|on|at|slot|invite|invitation)/i,
  /next (round|steps? (in|of) (the|our) (process|hiring))/i,
  /(take-?home|assignment|assessment|coding (test|challenge))/i,
  /shortlisted/i,
  /calendly\.com|cal\.com\/|book a (slot|time)/i,
];

const ACK = [
  /thank(s| you) for (applying|your application|your interest)/i,
  /application (has been |was )?(received|submitted|landed)/i,
  /we('ve| have) received your application/i,
  /your application (to|for) .{1,80} (has been|was) (received|sent|submitted)/i,
];

/** Senders that send mail on behalf of many companies; the company is named in the subject instead. */
const ATS_DOMAINS = [
  "greenhouse-mail.io", "greenhouse.io", "lever.co", "ashbyhq.com", "workablemail.com", "workable.com",
  "recruitee-mail.com", "recruitee.com", "smartrecruiters.com", "myworkday.com", "icims.com",
  "internshala.com", "unstop.email", "unstop.events", "linkedin.com", "wellfound.com", "ceipalmail.com",
  "jobs2web.com", "zohorecruit.com", "keka.com", "darwinbox.in", "freshteam.com", "breezy.hr",
];

export function isBounce(f: MailFields): boolean {
  return BOUNCE_SENDER.test(bareAddress(f.from)) || BOUNCE_SUBJECT.test(f.subject);
}

/** The address a bounce says it couldn't deliver to. */
export function bouncedRecipient(f: MailFields): string | null {
  const body = f.text;
  const patterns = [
    /Final-Recipient:\s*rfc822;\s*<?([^\s>]+@[^\s>]+)>?/i,
    /wasn'?t delivered to\s+<?([^\s>]+@[^\s>]+?)>?\s/i,
    /Your message to\s+<?([^\s>]+@[^\s>]+?)>?\s+(has been|couldn'?t|could not)/i,
    /delivery to the following recipients? failed[^@]*?([^\s<>]+@[^\s<>]+)/i,
  ];
  for (const p of patterns) {
    const m = body.match(p);
    if (m) return m[1].toLowerCase().replace(/[.,;]+$/, "");
  }
  return null;
}

export function classifyMail(f: MailFields): MailKind {
  if (isBounce(f)) return "bounce";
  const hay = `${f.subject}\n${f.text.slice(0, 6000)}`;
  if (REJECTION.some((r) => r.test(hay))) return "rejection";
  if (INTERVIEW.some((r) => r.test(hay))) return "interview";
  if (ACK.some((r) => r.test(hay))) return "ack";
  return "reply";
}

function isAts(domain: string) {
  return ATS_DOMAINS.some((d) => domain === d || domain.endsWith("." + d));
}

/** Words in a subject, squashed the same way company names are, so "Thank you for applying to Konrad" finds "konrad". */
function mentions(text: string, app: Pick<Application, "company" | "company_key">): boolean {
  const key = app.company_key || companyKey(app.company);
  if (key.length < 3) return false;
  const squashed = text.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (squashed.includes(key)) return true;
  const raw = app.company.toLowerCase().replace(/[^a-z0-9]/g, "");
  return raw.length >= 4 && squashed.includes(raw);
}

/**
 * Which application an email is about, or null.
 * 1. A bounce matches the application whose contact address bounced.
 * 2. Mail from the company's own domain (or the contact's domain).
 * 3. Mail from a job site / ATS that names the company in the subject or opening lines.
 */
export function matchApplication<A extends Pick<Application, "id" | "company" | "company_key" | "domain" | "contact_email">>(
  f: MailFields,
  apps: A[],
): A | null {
  if (isBounce(f)) {
    const to = bouncedRecipient(f);
    return (to && apps.find((a) => a.contact_email?.toLowerCase() === to)) || null;
  }
  const sender = bareAddress(f.from);
  const senderRoot = rootDomain(emailDomain(sender));

  const byDomain = apps.filter(
    (a) =>
      (a.domain && rootDomain(a.domain) === senderRoot) ||
      (a.contact_email && (a.contact_email.toLowerCase() === sender || rootDomain(emailDomain(a.contact_email)) === senderRoot && !isFreeMail(senderRoot))),
  );
  if (byDomain.length === 1) return byDomain[0];
  if (byDomain.length > 1) return byDomain.find((a) => mentions(f.subject, a)) ?? byDomain[0];

  // Job-alert digests name dozens of companies; they are never about one application.
  if (isJobAlert(sender)) return null;

  const named = apps.filter((a) => mentions(f.subject, a));
  if (named.length === 1) return named[0];
  if (named.length > 1) return named.sort((a, b) => b.company_key.length - a.company_key.length)[0];
  if (isAts(senderRoot)) {
    const head = `${f.subject}\n${f.text.slice(0, 600)}`;
    const inBody = apps.filter((a) => mentions(head, a));
    if (inBody.length === 1) return inBody[0];
  }
  return null;
}

const JOB_ALERT = /(jobalert\.indeed\.com|@hirist\.com|monsterindia\.com|cutshort\.io|naukri\.com|foundit\.in|glassdoor\.|freelancer\.com|jobs-listings@linkedin\.com|jobalerts-noreply@linkedin\.com|@mail\.internshala\.com|jobnotification|instahyre\.com|apna\.co|shine\.com|timesjobs\.com)/;
export function isJobAlert(sender: string) {
  return JOB_ALERT.test(sender);
}

const FREE_MAIL = new Set(["gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "yahoo.com", "yahoo.co.in", "icloud.com", "proton.me", "protonmail.com", "rediffmail.com"]);
export function isFreeMail(domain: string) {
  return FREE_MAIL.has(domain);
}
