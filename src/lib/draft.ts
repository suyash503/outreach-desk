// Builds a follow-up email from the fact bank. It never writes new claims:
// every sentence about the sender's work is copied from a Fact, so a draft can't invent numbers.

import type { Fact, Profile } from "./types";
import { shortDate } from "./dates";
import { classifyLocalPart } from "./emails";

/** Words in a job post -> the tags facts use. */
const SYNONYMS: [RegExp, string[]][] = [
  [/\bfull[\s-]?stack\b|\bmern\b|\bmean\b/i, ["fullstack", "react", "node", "backend", "frontend"]],
  [/\bmern\b/i, ["mongodb", "express"]],
  [/\bfront[\s-]?end\b|\bui\b|\bweb developer\b/i, ["frontend", "react", "ui"]],
  [/\bback[\s-]?end\b|\bapis?\b|\brest\b|\bserver\b/i, ["backend", "api"]],
  [/\breact\b|\bnext\.?js\b/i, ["react", "frontend"]],
  [/\bnext\.?js\b/i, ["nextjs"]],
  [/\btypescript\b|\bts\b/i, ["typescript"]],
  [/\bnode(\.?js)?\b|\bexpress\b|\bnest(js)?\b/i, ["node"]],
  [/\bpython\b|\bdjango\b|\bfastapi\b|\bflask\b/i, ["python"]],
  [/\bfastapi\b/i, ["fastapi"]],
  [/\bdjango\b/i, ["django"]],
  [/\bpostgre(s|sql)?\b|\bsql\b|\bmysql\b|\bdatabase\b/i, ["sql", "postgres"]],
  [/\bmongo(db)?\b/i, ["mongodb"]],
  [/\breact native\b|\bexpo\b|\bmobile\b|\bandroid\b|\bios\b|\bapp developer\b/i, ["mobile", "react-native", "expo"]],
  [/\bkotlin\b|\bktor\b|\bjava\b|\bspring\b/i, ["kotlin", "backend"]],
  [/\bgen[\s-]?ai\b|\bllms?\b|\bgpt\b|\bopenai\b|\bclaude\b|\bgemini\b|\blarge language/i, ["ai", "llm"]],
  [/\bai\b|\bml\b|\bmachine learning\b|\bartificial intelligence\b/i, ["ai"]],
  [/\bagent(s|ic)?\b|\blanggraph\b|\bautogen\b|\bcrewai\b|\btool[\s-]?(use|calling)\b/i, ["agent", "ai"]],
  [/\bmcp\b|model context protocol/i, ["mcp", "agent"]],
  [/\brag\b|\bretrieval\b|\bvector\b|\bembedding|\bsemantic search\b|\blangchain\b|\bllamaindex\b/i, ["rag", "retrieval", "ai"]],
  [/\beval(s|uation)?\b|\bbenchmark|\bguardrail/i, ["eval", "testing"]],
  [/\bvoice\b|\bspeech\b|\bstt\b|\btts\b|\btelephony\b|\bcall(ing)? agent/i, ["voice", "latency"]],
  [/\blatency\b|\bperformance\b|\breal[\s-]?time\b/i, ["latency"]],
  [/\btest(s|ing)?\b|\bqa\b|\bquality\b|\bautomation\b|\bpytest\b|\bjest\b|\bselenium\b/i, ["testing"]],
  [/\bscrap(e|ing|er)\b|\bcrawl|\bdata (pipeline|engineer)|\betl\b|\bpipelines?\b/i, ["scraping", "data", "pipeline"]],
  [/\bdata (analyst|science|engineer)|\banalytics\b|\bdashboard/i, ["data", "dashboard"]],
  [/\bfintech\b|\bpayments?\b|\blending\b|\bledger\b|\bbank/i, ["fintech", "payments"]],
  [/\bhealth(care)?\b|\bclinic|\bmedical\b|\bpatient/i, ["health"]],
  [/\bfigma\b|\bpixel\b|\bdesign system\b|\bcss\b|\btailwind\b/i, ["ui", "figma"]],
  [/\bfounder'?s office\b|\boperations\b|\bops\b|\bgtm\b|\bgrowth\b|\bcoordinat/i, ["ops", "communication"]],
  [/\bsales\b|\bsdr\b|\bbusiness development\b|\bcustomer success\b|\bclient/i, ["communication", "sales"]],
  [/\bhiring\b|\brecruit|\bhr tech\b|\bcareers? platform\b|\bjobs? platform\b/i, ["hiring"]],
  [/\bconcurren|\brace condition|\bscal(e|ing|able)\b|\bload test/i, ["concurrency"]],
  [/\bwebhooks?\b|\bidempoten/i, ["webhooks"]],
  [/\blocal (llm|model)s?\b|\bollama\b|\bon[\s-]?device\b|\bwhisper\b/i, ["local-llm"]],
];

export function jobTags(text: string): Set<string> {
  const tags = new Set<string>();
  for (const [re, add] of SYNONYMS) if (re.test(text)) add.forEach((t) => tags.add(t));
  return tags;
}

export interface PickedFact {
  fact: Fact;
  matched: string[];
}

/** The facts that best fit the job, with the tags that made each one fit. */
export function pickFacts(facts: Fact[], jobText: string, count = 3): PickedFact[] {
  const tags = jobTags(jobText);
  const scored = facts
    .filter((f) => !f.tags.includes("experience-only"))
    .map((fact) => {
      const matched = fact.tags.filter((t) => tags.has(t));
      return { fact, matched, score: matched.length * 10 + (fact.priority ?? 0) };
    })
    .sort((a, b) => b.score - a.score);

  const picked = scored.filter((s) => s.matched.length > 0).slice(0, count);
  // Nothing (or too little) matched: fill with the strongest general facts.
  for (const s of scored) {
    if (picked.length >= Math.min(count, 2)) break;
    if (!picked.includes(s)) picked.push(s);
  }
  return picked.map(({ fact, matched }) => ({ fact, matched }));
}

export interface DraftInput {
  company: string;
  role: string;
  source: string;
  appliedOn: string | null;
  jd: string | null;
  contactEmail: string | null;
  contactName?: string | null;
  today: string;
}

export interface Draft {
  to: string;
  subject: string;
  body: string;
  picked: PickedFact[];
}

/** "priya@acmelabs.io" -> "Priya"; "careers@…", "hello@…" -> null. */
export function nameFromAddress(email: string | null): string | null {
  const local = email?.split("@")[0]?.toLowerCase() ?? "";
  if (!/^[a-z]{3,15}([._][a-z]{1,15})?$/.test(local) || classifyLocalPart(local) !== "person") return null;
  const first = local.split(/[._]/)[0];
  return first.charAt(0).toUpperCase() + first.slice(1);
}

function greeting(input: DraftInput): string {
  const name = input.contactName?.trim().split(/\s+/)[0] || nameFromAddress(input.contactEmail);
  return name ? `Hi ${name},` : `Hi ${input.company} team,`;
}

/** "Company site" -> " through your careers page", "LinkedIn" -> " on LinkedIn" (leading space included). */
export function sourcePhrase(source: string): string {
  const s = source.trim();
  if (!s) return "";
  if (/company|careers?|website|ats|form/i.test(s)) return " through your careers page";
  if (/cold email|email/i.test(s)) return " by email";
  if (/referr/i.test(s)) return " through a referral";
  if (/work at a startup|^yc/i.test(s)) return " on Work at a Startup";
  if (/^x\b|twitter/i.test(s)) return "";
  if (/^other$/i.test(s)) return "";
  return ` on ${s}`;
}

function opening(input: DraftInput): string {
  const role = input.role ? `the ${input.role} role` : "an open role";
  if (!input.appliedOn) return `I'd like to be considered for ${role} at ${input.company}.`;
  const when = input.appliedOn === input.today ? "today" : `on ${shortDate(input.appliedOn, input.today)}`;
  const where = sourcePhrase(input.source);
  const generic = input.contactEmail && /^(hello|hi|info|contact|support|team|sales)@/.test(input.contactEmail);
  return generic
    ? `Could you please pass this to whoever is hiring for ${role}? I applied${where} ${when}.`
    : `I applied for ${role}${where} ${when} and wanted to reach you directly as well.`;
}

export function composeDraft(input: DraftInput, profile: Profile, facts: Fact[]): Draft {
  const jobText = `${input.role}\n${input.jd ?? ""}`;
  const picked = pickFacts(facts, jobText);
  const bullets = picked.map(({ fact }) => `- ${fact.line}${fact.url ? `\n  ${fact.url}` : ""}`).join("\n");

  const body = [
    greeting(input),
    "",
    opening(input),
    "",
    // Only say "match" when the job text actually matched a fact.
    picked.some((p) => p.matched.length > 0) ? "A few things I've built that match the role:" : "A few things I've built:",
    bullets,
    "",
    `${profile.pitch} Resume attached.`,
    "",
    "Thank you,",
    profile.name,
    [profile.phone, ...profile.links].filter(Boolean).join(" | "),
  ].join("\n");

  const subject = `${input.role || "Application"} application - ${profile.name}`;
  return { to: input.contactEmail ?? "", subject, body, picked };
}
