"use client";

import { useActionState } from "react";
import { runSync, type SyncState } from "@/app/actions";
import { SubmitButton } from "./buttons";
import { ErrorNote, EventPill } from "./ui";

export function SyncForm({ accounts }: { accounts: string[] }) {
  const [state, action] = useActionState<SyncState, FormData>(runSync, undefined);

  return (
    <div className="space-y-4">
      <form action={action} className="flex flex-wrap items-end gap-3">
        <div>
          <label className="label" htmlFor="days">
            Look back
          </label>
          <select id="days" name="days" defaultValue="14" className="field w-36">
            <option value="3">3 days</option>
            <option value="7">7 days</option>
            <option value="14">14 days</option>
            <option value="30">30 days</option>
            <option value="60">60 days</option>
          </select>
        </div>
        <SubmitButton pending="Reading mail…">Sync {accounts.length} inbox{accounts.length === 1 ? "" : "es"}</SubmitButton>
      </form>

      {state?.error && <ErrorNote>{state.error}</ErrorNote>}
      {state?.report && (
        <div className="space-y-3">
          <ul className="space-y-1 text-sm">
            {state.report.accounts.map((a) => (
              <li key={a.user} className={a.error ? "text-bad" : "text-muted"}>
                <span className="font-mono text-[13px]">{a.user}</span>:{" "}
                {a.error ? a.error : `read ${a.scanned} inbox headers, ${a.matched} new event${a.matched === 1 ? "" : "s"}`}
              </li>
            ))}
          </ul>
          {state.report.added.length > 0 && (
            <ul className="divide-y divide-line rounded-lg border border-line">
              {state.report.added.map((e, i) => (
                <li key={i} className="flex items-center gap-2 px-3 py-2 text-sm">
                  <EventPill kind={e.kind} />
                  <span className="font-medium">{e.company ?? "Not matched"}</span>
                  <span className="truncate text-muted">{e.subject}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
