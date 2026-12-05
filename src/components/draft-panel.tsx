"use client";

import { Copy, ExternalLink, Paperclip } from "lucide-react";
import { useActionState, useState } from "react";
import { saveDraftToGmail, type DraftState } from "@/app/actions";
import { SubmitButton } from "./buttons";
import { ErrorNote, OkNote, Pill } from "./ui";

export interface DraftProps {
  appId: number;
  to: string;
  subject: string;
  body: string;
  picked: { title: string; matched: string[] }[];
  resumes: { suggested: string[]; all: string[] };
  defaultResume: string;
  gmailReady: boolean;
}

export function DraftPanel(p: DraftProps) {
  const [state, action] = useActionState<DraftState, FormData>(saveDraftToGmail, undefined);
  const [to, setTo] = useState(p.to);
  const [subject, setSubject] = useState(p.subject);
  const [body, setBody] = useState(p.body);
  const [copied, setCopied] = useState(false);

  const composeUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  const others = p.resumes.all.filter((f) => !p.resumes.suggested.includes(f));

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={p.appId} />

      <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
        Picked from your fact bank:
        {p.picked.map((f) => (
          <Pill key={f.title} tone={f.matched.length ? "accent" : "neutral"}>
            <span title={f.matched.length ? `matched: ${f.matched.join(", ")}` : "no keyword match; one of your strongest projects"}>
              {f.title}
              {f.matched.length > 0 && <span className="opacity-60"> · {f.matched.slice(0, 3).join(", ")}</span>}
            </span>
          </Pill>
        ))}
      </div>

      <div className="grid grid-cols-[1fr_1fr] gap-3">
        <div>
          <label className="label" htmlFor="to">
            To
          </label>
          <input id="to" name="to" value={to} onChange={(e) => setTo(e.target.value)} className="field font-mono text-[13px]" placeholder="find a contact first" />
        </div>
        <div>
          <label className="label" htmlFor="resume">
            <Paperclip className="mr-1 inline size-3" />
            Resume to attach
          </label>
          <select id="resume" name="resume" defaultValue={p.defaultResume} className="field">
            <option value="">No attachment</option>
            {p.resumes.suggested.length > 0 && (
              <optgroup label="Tailored for this company">
                {p.resumes.suggested.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </optgroup>
            )}
            <optgroup label="All resumes">
              {others.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </optgroup>
          </select>
        </div>
      </div>
      <div>
        <label className="label" htmlFor="subject">
          Subject
        </label>
        <input id="subject" name="subject" value={subject} onChange={(e) => setSubject(e.target.value)} className="field" />
      </div>
      <div>
        <label className="label" htmlFor="body">
          Email (edit freely; the project lines come word for word from your fact bank)
        </label>
        <textarea id="body" name="body" value={body} onChange={(e) => setBody(e.target.value)} rows={16} className="field resize-y font-mono text-[12.5px] leading-relaxed" />
      </div>

      {state?.error && <ErrorNote>{state.error}</ErrorNote>}
      {state?.ok && <OkNote>{state.ok}</OkNote>}

      <div className="flex flex-wrap items-center gap-2">
        {p.gmailReady ? (
          <SubmitButton pending="Saving to Gmail…">Save to Gmail drafts</SubmitButton>
        ) : (
          <span className="text-xs text-muted">Add MAIL_ACCOUNTS to .env.local to save drafts with the resume attached.</span>
        )}
        <a href={composeUrl} target="_blank" rel="noreferrer" className="btn-ghost">
          <ExternalLink className="size-4" /> Open in Gmail
        </a>
        <button
          type="button"
          className="btn-ghost"
          onClick={async () => {
            await navigator.clipboard.writeText(`Subject: ${subject}\n\n${body}`);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          <Copy className="size-4" /> {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <p className="text-[11px] text-muted">&quot;Open in Gmail&quot; can&apos;t attach files; attach the resume there yourself.</p>
    </form>
  );
}
