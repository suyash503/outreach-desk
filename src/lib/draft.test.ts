import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { composeDraft, jobTags, nameFromAddress, pickFacts, sourcePhrase } from "./draft";
import { matchResumes } from "./resume-match";
import type { Fact, Profile } from "./types";

const facts: Fact[] = JSON.parse(fs.readFileSync(path.join(__dirname, "../../data/facts.example.json"), "utf8"));
const profile: Profile = JSON.parse(fs.readFileSync(path.join(__dirname, "../../data/profile.example.json"), "utf8"));

describe("jobTags", () => {
  it("maps job-post words to fact tags", () => {
    const tags = jobTags("Gen AI Engineer Intern: build RAG pipelines with LangChain");
    expect(tags.has("ai")).toBe(true);
    expect(tags.has("rag")).toBe(true);
    expect(jobTags("MERN Stack Developer Intern").has("mongodb")).toBe(true);
  });
});

describe("pickFacts", () => {
  it("prefers the facts whose tags match the job, and says which tags matched", () => {
    const picked = pickFacts(facts, "AI Engineer intern, RAG and evals");
    expect(picked[0].fact.id).toBe("my-rag-project");
    expect(picked[0].matched).toEqual(expect.arrayContaining(["ai", "rag", "eval"]));
  });
  it("still picks the strongest facts when nothing matches", () => {
    const picked = pickFacts(facts, "Chartered Accountant");
    expect(picked.length).toBe(2);
    expect(picked.every((p) => p.matched.length === 0)).toBe(true);
  });
});

describe("composeDraft", () => {
  const base = { company: "Acme", role: "AI Engineer Intern", source: "LinkedIn", appliedOn: "2026-12-04", jd: "RAG, evals", today: "2026-12-05" };

  it("only uses sentences from the fact bank", () => {
    const d = composeDraft({ ...base, contactEmail: "careers@acme.com" }, profile, facts);
    const factLines = facts.map((f) => f.line);
    const bulletLines = d.body.split("\n").filter((l) => l.startsWith("- ")).map((l) => l.slice(2));
    expect(bulletLines.length).toBeGreaterThan(0);
    for (const line of bulletLines) expect(factLines).toContain(line);
  });
  it("asks a shared inbox to forward, and speaks directly to a person", () => {
    expect(composeDraft({ ...base, contactEmail: "hello@acme.com" }, profile, facts).body).toContain("Could you please pass this to whoever is hiring");
    const direct = composeDraft({ ...base, contactEmail: "ravi@acme.com", contactName: "Ravi Kumar" }, profile, facts);
    expect(direct.body.startsWith("Hi Ravi,")).toBe(true);
    expect(direct.body).toContain("applied for the AI Engineer Intern role on LinkedIn on 4 Dec");
  });
  it("greets a person by the name in their address, and a shared inbox as a team", () => {
    expect(composeDraft({ ...base, contactEmail: "priya@acmelabs.io" }, profile, facts).body.startsWith("Hi Priya,")).toBe(true);
    expect(nameFromAddress("rahul.mehta@acme.com")).toBe("Rahul");
    expect(nameFromAddress("careers@acme.com")).toBeNull();
    expect(nameFromAddress("incidents@mlh.io")).toBeNull();
    expect(nameFromAddress("hr.in@castsoftware.com")).toBeNull();
    expect(composeDraft({ ...base, contactEmail: "careers@acme.com" }, profile, facts).body.startsWith("Hi Acme team,")).toBe(true);
  });
  it("words the source naturally", () => {
    expect(composeDraft({ ...base, source: "Company site", contactEmail: "ravi@acme.com" }, profile, facts).body).toContain(
      "applied for the AI Engineer Intern role through your careers page on 4 Dec",
    );
    expect(sourcePhrase("Cold email")).toBe(" by email");
    expect(sourcePhrase("")).toBe("");
  });
  it("doesn't claim a match when nothing in the job matched", () => {
    const d = composeDraft({ ...base, role: "Technical Content Streamer", jd: null, contactEmail: "hi@acme.com" }, profile, facts);
    expect(d.body).toContain("A few things I've built:");
    expect(d.body).not.toContain("match the role");
  });
  it("puts the role and name in the subject", () => {
    expect(composeDraft({ ...base, contactEmail: null }, profile, facts).subject).toBe("AI Engineer Intern application - Your Name");
  });
});

describe("matchResumes", () => {
  const files = [
    "Suyash_Singh_Resume.pdf",
    "Suyash_Singh_Resume_ARK.pdf",
    "Suyash_Singh_Resume_ExcellenceTech.pdf",
    "Suyash_Singh_Resume_WadhwaniAI.pdf",
    "Suyash_Singh_Resume_Weekday.pdf",
    "Suyash_Singh_Resume_WeekdayFO.pdf",
    "Suyash_Singh_Canibuild_Answers.pdf",
  ];
  it("finds the tailored file for differently written names", () => {
    expect(matchResumes("Excellence Technologies", files)[0]).toBe("Suyash_Singh_Resume_ExcellenceTech.pdf");
    expect(matchResumes("Wadhwani AI", files)[0]).toBe("Suyash_Singh_Resume_WadhwaniAI.pdf");
    expect(matchResumes("ARK Solutions", files)[0]).toBe("Suyash_Singh_Resume_ARK.pdf");
  });
  it("lists every version for a company, closest first", () => {
    expect(matchResumes("Weekday", files)).toEqual(["Suyash_Singh_Resume_Weekday.pdf", "Suyash_Singh_Resume_WeekdayFO.pdf"]);
  });
  it("doesn't let a short name match by prefix", () => {
    expect(matchResumes("Arkham", files)).toEqual([]);
  });
});
