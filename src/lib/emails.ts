// Pure helpers for pulling email addresses out of web pages and ranking them.
// No network here, so it is easy to test.

export type ContactKind = "hiring" | "person" | "general" | "support";

const KIND_ORDER: Record<ContactKind, number> = { hiring: 0, person: 1, general: 2, support: 3 };

const HIRING = /^(careers?|jobs?|hr|hiring|talent|recruit(ing|ment|er)?|people|join(us)?|work(withus)?|internships?|apply)([._-].*)?$/;
const GENERAL = /^(hello|hi|hey|contact(us)?|info|team|founders?|office|admin|mail|enquir(y|ies)|inquir(y|ies)|connect|general|business|partnerships?)([._-].*)?$/;
const SUPPORT = /^(support|help|care|customercare|service|sales|billing|accounts?|privacy|legal|abuse|security|dpo|grievance|compliance|press|media|marketing|no-?reply|donotreply|notifications?|feedback|complaints?)([._-].*)?$/;

const JUNK_DOMAINS = /(example\.(com|org)|sentry\.io|wixpress\.com|sentry-next\.wixpress\.com|domain\.com|email\.com|yourcompany|godaddy\.com|cloudflare\.com|w3\.org|schema\.org)$/;
const FILE_LIKE = /\.(png|jpe?g|gif|webp|svg|avif|ico|css|js|mjs|json|woff2?|ttf|mp4|pdf)$/;

// Team/department words: an inbox like incidents@ or community@ is not a person.
const TEAM_WORDS = new RegExp(
  "^(" +
    [
      "incidents?", "events?", "sponsors?(hips?)?", "partners?", "community", "hackathons?", "dev(elopers?|rel)?", "api", "status", "alerts?",
      "ops", "operations", "finance", "invoices?", "orders?", "bookings?", "reservations?", "studio", "design", "product", "engineering",
      "tech", "it", "data", "research", "education", "students?", "campus", "ambassadors?", "newsletters?", "news", "blog", "editor(ial)?",
      "content", "social", "membership", "members", "donations?", "donate", "investors?", "ir", "trust", "safety", "webmaster",
      "hostmaster", "root", "reception", "desk", "growth", "community", "academy", "learning", "training", "school", "courses?", "orders",
      "shop", "store", "returns?", "refunds?", "payments?", "payroll", "procurement", "vendors?", "suppliers?", "outreach", "events",
    ].join("|") +
    ")([._-].*)?$",
);

export function classifyLocalPart(local: string): ContactKind {
  const l = local.toLowerCase();
  if (HIRING.test(l)) return "hiring";
  if (SUPPORT.test(l)) return "support";
  if (GENERAL.test(l) || TEAM_WORDS.test(l)) return "general";
  // Something like "priya", "rahul.m" or "neha": probably a person.
  if (/^[a-z]{2,}([._][a-z]{1,})?$/.test(l)) return "person";
  return "general";
}

/** Undo the usual ways sites hide addresses: HTML entities, "[at]" / "(dot)". */
export function deobfuscate(html: string): string {
  return html
    // JSON/JS string escapes inside scripts: "<hi@mlh.io>" -> "<hi@mlh.io>"
    .replace(/\\u([0-9a-f]{4})/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&(commat|#64);/gi, "@")
    .replace(/&period;/gi, ".")
    .replace(/\s*[[(]\s*at\s*[\])]\s*/gi, "@")
    .replace(/\s*[[(]\s*dot\s*[\])]\s*/gi, ".");
}

const EMAIL_RE = /[a-z0-9][a-z0-9._%+-]{0,63}@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,24}/gi;

/** Every plausible address on a page, lowercased and de-duplicated. */
export function extractEmails(html: string): string[] {
  const text = deobfuscate(html);
  const found = new Set<string>();
  for (const m of text.matchAll(EMAIL_RE)) {
    // Escapes that survived as plain text ("u003chi@…" when the backslash was stripped upstream).
    const email = m[0].toLowerCase().replace(/^(mailto:|u00[0-9a-f]{2}|x3c|x3e)/, "").replace(/[.]+$/, "");
    const [local, domain] = email.split("@");
    if (!local || !domain) continue;
    if (FILE_LIKE.test(email) || /@\d+x\./.test(email)) continue; // logo@2x.png
    if (JUNK_DOMAINS.test(domain)) continue;
    if (/^[0-9a-f]{16,}$/.test(local)) continue; // hashes from tracking scripts
    found.add(email);
  }
  return [...found];
}

/** Same-host links that usually hold contact details (contact, careers, about, privacy, team). */
export function contactLinks(html: string, baseUrl: string): string[] {
  const base = new URL(baseUrl);
  const out = new Set<string>();
  for (const m of html.matchAll(/href\s*=\s*["']([^"'#]+)["']/gi)) {
    let url: URL;
    try {
      url = new URL(m[1], base);
    } catch {
      continue;
    }
    if (url.hostname.replace(/^www\./, "") !== base.hostname.replace(/^www\./, "")) continue;
    if (!/^https?:$/.test(url.protocol)) continue;
    if (/(contact|career|jobs|join|hiring|about|team|people|privacy|legal|imprint|terms)/i.test(url.pathname)) {
      url.hash = "";
      out.add(url.toString());
    }
  }
  return [...out];
}

export interface FoundEmail {
  email: string;
  kind: ContactKind;
  sameDomain: boolean;
  pages: string[];
  mx?: "ok" | "none" | "unknown";
}

/** Hiring inbox first, then a named person, then hello@/info@, then support/sales. Same-domain before others. */
export function rankEmails(list: FoundEmail[]): FoundEmail[] {
  return [...list].sort(
    (a, b) =>
      Number(b.sameDomain) - Number(a.sameDomain) ||
      KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
      b.pages.length - a.pages.length ||
      a.email.localeCompare(b.email),
  );
}
