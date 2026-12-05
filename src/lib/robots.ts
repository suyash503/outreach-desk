// A small robots.txt reader: enough to honour "Disallow" rules for our user agent or "*".

export interface RobotsRules {
  disallow: string[];
  allow: string[];
}

export function parseRobots(txt: string, agent = "outreachdesk"): RobotsRules {
  const groups: { agents: string[]; allow: string[]; disallow: string[] }[] = [];
  let current: (typeof groups)[number] | null = null;
  let lastWasAgent = false;

  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    if (!line) continue;
    const idx = line.indexOf(":");
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();
    if (key === "user-agent") {
      if (!current || !lastWasAgent) {
        current = { agents: [], allow: [], disallow: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!current) continue;
    if (key === "disallow" && value) current.disallow.push(value);
    if (key === "allow" && value) current.allow.push(value);
  }

  const mine = groups.filter((g) => g.agents.some((a) => a !== "*" && agent.includes(a)));
  const chosen = mine.length ? mine : groups.filter((g) => g.agents.includes("*"));
  return {
    disallow: chosen.flatMap((g) => g.disallow),
    allow: chosen.flatMap((g) => g.allow),
  };
}

function matches(rule: string, path: string): number {
  // Supports the common "*" wildcard and "$" end anchor. Returns the rule length on a match, -1 otherwise.
  const re = new RegExp("^" + rule.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$|\$$/, "$"));
  return re.test(path) ? rule.length : -1;
}

/** Longest matching rule wins; Allow wins a tie (Google's behaviour). */
export function isAllowed(rules: RobotsRules, path: string): boolean {
  const d = Math.max(-1, ...rules.disallow.map((r) => matches(r, path)));
  const a = Math.max(-1, ...rules.allow.map((r) => matches(r, path)));
  return d === -1 || a >= d;
}
