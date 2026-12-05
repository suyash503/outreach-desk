import { describe, expect, it } from "vitest";
import { classifyLocalPart, contactLinks, extractEmails, rankEmails, type FoundEmail } from "./emails";
import { isAllowed, parseRobots } from "./robots";
import { cleanDomain, companyKey, rootDomain } from "./text";

describe("extractEmails", () => {
  it("finds mailto links and plain text, de-duplicated and lowercased", () => {
    const html = `<a href="mailto:Careers@Konrad.com">Jobs</a> <p>Write to careers@konrad.com or hello@konrad.com.</p>`;
    expect(extractEmails(html).sort()).toEqual(["careers@konrad.com", "hello@konrad.com"]);
  });
  it("undoes [at]/(dot) and HTML-entity hiding", () => {
    expect(extractEmails("hr [at] foo (dot) in")).toEqual(["hr@foo.in"]);
    expect(extractEmails("jobs&#64;bar.io")).toEqual(["jobs@bar.io"]);
  });
  it("decodes JS string escapes around addresses (seen on mlh.io)", () => {
    expect(extractEmails('{"email":"\\u003chi@mlh.io\\u003e"}')).toEqual(["hi@mlh.io"]);
    expect(extractEmails("contact u003chi@mlh.io")).toEqual(["hi@mlh.io"]);
  });
  it("skips image names, tracking hashes and placeholder domains", () => {
    const html = `<img src="logo@2x.png"> a8f9e0b1c2d3e4f5a6b7@sentry.io you@example.com real@company.co.in`;
    expect(extractEmails(html)).toEqual(["real@company.co.in"]);
  });
});

describe("classifyLocalPart", () => {
  it("sorts inboxes into hiring, person, general and support", () => {
    expect(classifyLocalPart("careers")).toBe("hiring");
    expect(classifyLocalPart("hr.in")).toBe("hiring");
    expect(classifyLocalPart("talent")).toBe("hiring");
    expect(classifyLocalPart("priya")).toBe("person");
    expect(classifyLocalPart("rahul")).toBe("person");
    expect(classifyLocalPart("hello")).toBe("general");
    expect(classifyLocalPart("info")).toBe("general");
    expect(classifyLocalPart("support")).toBe("support");
    expect(classifyLocalPart("sales")).toBe("support");
    expect(classifyLocalPart("privacy")).toBe("support");
    // team inboxes are not people (seen on mlh.io)
    expect(classifyLocalPart("incidents")).toBe("general");
    expect(classifyLocalPart("community")).toBe("general");
    expect(classifyLocalPart("sponsorships")).toBe("general");
  });
});

describe("rankEmails", () => {
  const e = (email: string, kind: FoundEmail["kind"], sameDomain = true): FoundEmail => ({ email, kind, sameDomain, pages: ["x"] });
  it("puts the company's hiring inbox first and support last", () => {
    const ranked = rankEmails([e("support@a.com", "support"), e("hello@a.com", "general"), e("ravi@a.com", "person"), e("careers@a.com", "hiring"), e("founder@gmail.com", "person", false)]);
    expect(ranked.map((r) => r.email)).toEqual(["careers@a.com", "ravi@a.com", "hello@a.com", "support@a.com", "founder@gmail.com"]);
  });
});

describe("contactLinks", () => {
  it("keeps same-site contact/careers/privacy links only", () => {
    const html = `<a href="/careers">Careers</a><a href="https://www.acme.com/privacy-policy">Privacy</a><a href="https://twitter.com/acme">X</a><a href="/blog/post">Blog</a>`;
    expect(contactLinks(html, "https://acme.com/").sort()).toEqual(["https://acme.com/careers", "https://www.acme.com/privacy-policy"]);
  });
});

describe("robots.txt", () => {
  const rules = parseRobots("User-agent: *\nDisallow: /admin\nDisallow: /private*\nAllow: /private/contact\n\nUser-agent: GPTBot\nDisallow: /");
  it("blocks disallowed paths and allows the rest", () => {
    expect(isAllowed(rules, "/contact")).toBe(true);
    expect(isAllowed(rules, "/admin/users")).toBe(false);
    expect(isAllowed(rules, "/private-area")).toBe(false);
  });
  it("lets a longer Allow rule win", () => {
    expect(isAllowed(rules, "/private/contact")).toBe(true);
  });
  it("uses the * group, not another bot's group", () => {
    expect(isAllowed(rules, "/about")).toBe(true);
  });
});

describe("text helpers", () => {
  it("normalises company names so duplicates are caught", () => {
    expect(companyKey("Konrad Group")).toBe("konrad");
    expect(companyKey("Excellence Technologies Pvt. Ltd.")).toBe("excellence");
    expect(companyKey("Irth Labs")).toBe("irth");
    expect(companyKey("AI Labs")).toBe("ailabs"); // all filler words: keep the whole name
  });
  it("cleans URLs to a bare domain and finds the registrable root", () => {
    expect(cleanDomain("https://www.Konrad.com/careers?x=1")).toBe("konrad.com");
    expect(rootDomain("us.greenhouse-mail.io")).toBe("greenhouse-mail.io");
    expect(rootDomain("careers.foo.co.in")).toBe("foo.co.in");
  });
});
