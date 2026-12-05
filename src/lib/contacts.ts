import "server-only";
import { promises as dns } from "node:dns";
import { contactLinks, extractEmails, classifyLocalPart, rankEmails, type FoundEmail } from "./emails";
import { isAllowed, parseRobots, type RobotsRules } from "./robots";
import { cleanDomain, emailDomain, rootDomain } from "./text";

const UA = "OutreachDesk/0.1 (personal job-search tool; reads public contact pages)";
const GUESSED_PATHS = ["/", "/contact", "/contact-us", "/careers", "/jobs", "/about", "/about-us", "/team", "/privacy", "/privacy-policy"];
const MAX_PAGES = 12;

async function get(url: string, ms = 6000): Promise<{ ok: boolean; status: number; text: string; finalUrl: string }> {
  try {
    const res = await fetch(url, {
      headers: { "user-agent": UA, accept: "text/html,text/plain;q=0.9,*/*;q=0.5" },
      redirect: "follow",
      signal: AbortSignal.timeout(ms),
    });
    const type = res.headers.get("content-type") ?? "";
    const text = res.ok && /text|html|xml/.test(type) ? (await res.text()).slice(0, 2_000_000) : "";
    return { ok: res.ok, status: res.status, text, finalUrl: res.url || url };
  } catch {
    return { ok: false, status: 0, text: "", finalUrl: url };
  }
}

/** Does the domain have mail servers at all? A domain with no MX record cannot receive email. */
export async function mxStatus(domain: string): Promise<"ok" | "none" | "unknown"> {
  try {
    const mx = await dns.resolveMx(domain);
    return mx.length > 0 ? "ok" : "none";
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    return code === "ENOTFOUND" || code === "ENODATA" ? "none" : "unknown";
  }
}

export interface ContactSearch {
  domain: string;
  pagesRead: string[];
  pagesBlocked: string[];
  emails: FoundEmail[];
  mx: "ok" | "none" | "unknown";
  error?: string;
}

/**
 * Read a company's own public pages (home, contact, careers, about, privacy) and list the addresses on them.
 * Honours robots.txt and reads at most a dozen pages, one at a time.
 */
export async function findContacts(input: string): Promise<ContactSearch> {
  const domain = cleanDomain(input);
  const result: ContactSearch = { domain, pagesRead: [], pagesBlocked: [], emails: [], mx: "unknown" };
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain)) return { ...result, error: "That doesn't look like a domain (try konrad.com)" };

  result.mx = await mxStatus(rootDomain(domain));
  const origin = `https://${domain}`;

  let rules: RobotsRules = { allow: [], disallow: [] };
  const robots = await get(`${origin}/robots.txt`, 5000);
  if (robots.ok) rules = parseRobots(robots.text);

  const byEmail = new Map<string, Set<string>>();
  const seen = new Set<string>();

  const read = async (url: string) => {
    const page = await get(url);
    if (!page.ok || !page.text) return null;
    result.pagesRead.push(page.finalUrl);
    for (const email of extractEmails(page.text)) {
      if (!byEmail.has(email)) byEmail.set(email, new Set());
      byEmail.get(email)!.add(page.finalUrl);
    }
    return page;
  };

  // Keep only allowed, unseen URLs (robots.txt is checked per path).
  const admit = (urls: string[]) =>
    urls.filter((url) => {
      const key = url.replace(/\/$/, "");
      if (seen.has(key)) return false;
      seen.add(key);
      if (!isAllowed(rules, new URL(url).pathname)) {
        result.pagesBlocked.push(url);
        return false;
      }
      return true;
    });

  // 1) Home page first: it links to the real contact/careers/privacy pages.
  const links: string[] = [];
  const [home] = admit([`${origin}/`]);
  if (home) {
    const page = await read(home);
    if (page) links.push(...contactLinks(page.text, page.finalUrl));
  }

  // 2) Those links plus the usual paths, four at a time (polite, but not slow).
  const queue = admit([...links, ...GUESSED_PATHS.slice(1).map((p) => origin + p)]).slice(0, MAX_PAGES - 1);
  for (let i = 0; i < queue.length; i += 4) {
    await Promise.all(queue.slice(i, i + 4).map(read));
  }

  if (result.pagesRead.length === 0) {
    result.error = result.pagesBlocked.length
      ? "robots.txt asks tools not to read these pages, so nothing was read."
      : "Couldn't open the site (it may block tools or need JavaScript). Try its contact page in the browser.";
  }

  const company = rootDomain(domain);
  const found: FoundEmail[] = [...byEmail].map(([email, pages]) => ({
    email,
    kind: classifyLocalPart(email.split("@")[0]),
    sameDomain: rootDomain(emailDomain(email)) === company,
    pages: [...pages],
  }));

  // Check MX for any address on a different domain (a founder's gmail, a parent company).
  for (const f of found) {
    f.mx = f.sameDomain ? result.mx : await mxStatus(rootDomain(emailDomain(f.email)));
  }
  result.emails = rankEmails(found);
  return result;
}
