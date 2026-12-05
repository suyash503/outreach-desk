"use client";

import { Check, Globe, Loader2, MailCheck, MailX } from "lucide-react";
import { useState, useTransition } from "react";
import { chooseContact, lookupContacts } from "@/app/actions";
import type { ContactSearch } from "@/lib/contacts";
import { ErrorNote, Pill } from "./ui";

const KIND_TONE = { hiring: "accent", person: "info", general: "neutral", support: "warn" } as const;
const KIND_LABEL = { hiring: "hiring inbox", person: "a person", general: "general inbox", support: "support / sales" };

export function ContactFinder({ appId, domain, current }: { appId: number; domain: string | null; current: string | null }) {
  const [input, setInput] = useState(domain ?? "");
  const [result, setResult] = useState<ContactSearch | null>(null);
  const [searching, startSearch] = useTransition();
  const [saving, startSave] = useTransition();
  const [chosen, setChosen] = useState<string | null>(current);

  const search = () =>
    startSearch(async () => {
      setResult(await lookupContacts(input));
    });

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Globe className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), search())}
            placeholder="company.com"
            className="field pl-9"
            aria-label="Company website"
          />
        </div>
        <button type="button" onClick={search} disabled={searching || !input.trim()} className="btn-ghost">
          {searching && <Loader2 className="size-4 animate-spin" />}
          {searching ? "Reading site…" : "Find contacts"}
        </button>
      </div>

      {result?.error && <ErrorNote>{result.error}</ErrorNote>}

      {result && !result.error && (
        <div className="space-y-2">
          <p className="text-xs text-muted">
            Read {result.pagesRead.length} page{result.pagesRead.length === 1 ? "" : "s"} on {result.domain}
            {result.pagesBlocked.length > 0 && ` · skipped ${result.pagesBlocked.length} that robots.txt asks tools to leave alone`}
            {" · "}
            {result.mx === "ok" ? "domain accepts email" : result.mx === "none" ? "domain has NO mail server" : "mail server check failed"}
          </p>
          {result.emails.length === 0 ? (
            <p className="rounded-lg bg-card-2 px-3 py-2 text-sm text-muted">
              No addresses on those pages. Try the founder on LinkedIn, or the email in the job post.
            </p>
          ) : (
            <ul className="divide-y divide-line rounded-lg border border-line">
              {result.emails.map((e) => (
                <li key={e.email} className="flex items-center gap-3 px-3 py-2">
                  {e.mx === "none" ? <MailX className="size-4 shrink-0 text-bad" /> : <MailCheck className="size-4 shrink-0 text-accent" />}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-mono text-[13px]">{e.email}</span>
                    <span className="block truncate text-[11px] text-muted">
                      on {e.pages.map((p) => new URL(p).pathname).join(", ")}
                      {!e.sameDomain && " · different domain"}
                      {e.mx === "none" && " · this domain can't receive mail"}
                    </span>
                  </span>
                  <Pill tone={KIND_TONE[e.kind]}>{KIND_LABEL[e.kind]}</Pill>
                  <button
                    type="button"
                    disabled={saving || e.mx === "none"}
                    onClick={() =>
                      startSave(async () => {
                        await chooseContact(appId, e.email, `${KIND_LABEL[e.kind]}, found on ${e.pages[0]}`, result.domain);
                        setChosen(e.email);
                      })
                    }
                    className={chosen === e.email ? "btn bg-accent-soft text-accent" : "btn-ghost !py-1"}
                  >
                    {chosen === e.email ? (
                      <>
                        <Check className="size-3.5" /> Using
                      </>
                    ) : (
                      "Use"
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
