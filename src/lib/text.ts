/** "Konrad Group Pvt. Ltd." -> "konradgroup". Used to spot duplicates and match resumes and emails. */
export function companyKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(private|pvt|ltd|limited|inc|llc|llp|technologies|technology|solutions|labs?|ai|india|group|the|co)\b\.?/g, " ")
    .replace(/[^a-z0-9]/g, "")
    .trim() || name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** "https://www.Konrad.com/careers" -> "konrad.com" */
export function cleanDomain(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/^[a-z]+:\/\//, "")
    .replace(/^www\./, "")
    .replace(/[/?#].*$/, "")
    .replace(/:\d+$/, "");
}

const TWO_PART_SUFFIXES = new Set(["co.in", "co.uk", "com.sg", "com.au", "org.in", "net.in", "ac.in", "edu.in", "gov.in", "co.jp"]);

/** "mail.jobs.konrad.com" -> "konrad.com"; "careers.foo.co.in" -> "foo.co.in" */
export function rootDomain(host: string): string {
  const parts = cleanDomain(host).split(".").filter(Boolean);
  if (parts.length <= 2) return parts.join(".");
  const lastTwo = parts.slice(-2).join(".");
  return TWO_PART_SUFFIXES.has(lastTwo) ? parts.slice(-3).join(".") : lastTwo;
}

export function emailDomain(email: string): string {
  return email.split("@")[1]?.toLowerCase() ?? "";
}

/** "Konrad Group <no-reply@us.greenhouse-mail.io>" -> "no-reply@us.greenhouse-mail.io" */
export function bareAddress(from: string): string {
  const m = from.match(/<([^>]+)>/);
  return (m ? m[1] : from).trim().toLowerCase();
}
