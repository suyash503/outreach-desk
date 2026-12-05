// Pick the tailored resume for a company from a folder of "Suyash_Singh_Resume_<Company>.pdf" files.

import { companyKey } from "./text";

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** "Suyash_Singh_Resume_WadhwaniAI.pdf" -> "wadhwaniai"; non-resume files -> null. */
export function resumeSuffix(file: string): string | null {
  const m = file.match(/resume[_-]?(.+)\.pdf$/i);
  return m ? squash(m[1]) : null;
}

/**
 * Best matches first: exact company match, then one name starting with the other
 * (ExcellenceTech <-> Excellence Technologies). Short names (ARK) need an exact match.
 */
export function matchResumes(company: string, files: string[]): string[] {
  const key = companyKey(company);
  const raw = squash(company);
  const scored: { file: string; score: number }[] = [];
  for (const file of files) {
    const suffix = resumeSuffix(file);
    if (!suffix) continue;
    let score = 0;
    if (suffix === key || suffix === raw) score = 3;
    else if (suffix.length >= 4 && key.length >= 4 && (suffix.startsWith(key) || key.startsWith(suffix) || raw.startsWith(suffix)))
      score = 2;
    if (score) scored.push({ file, score: score * 100 - Math.abs(suffix.length - key.length) });
  }
  return scored.sort((a, b) => b.score - a.score).map((s) => s.file);
}
