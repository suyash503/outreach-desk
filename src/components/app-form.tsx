"use client";

import Link from "next/link";
import { useActionState } from "react";
import { addApplication, saveDetails, type FormState } from "@/app/actions";
import type { Application } from "@/lib/types";
import { SubmitButton } from "./buttons";
import { ErrorNote, OkNote } from "./ui";

const SOURCES = ["LinkedIn", "YC Work at a Startup", "Internshala", "Wellfound", "Company site", "Unstop", "Naukri", "Referral", "Cold email", "X / Twitter", "Other"];

export function AppForm({ initial, today, mode }: { initial?: Application; today: string; mode: "new" | "edit" }) {
  const [state, action] = useActionState<FormState, FormData>(mode === "new" ? addApplication : saveDetails, undefined);
  // After an error, refill with what was typed (React clears a form after each action).
  const typed = state?.values;
  const v = typed ? ({ ...initial, ...typed, id: initial?.id } as unknown as Application) : initial;

  return (
    <form key={typed ? JSON.stringify(typed) : "initial"} action={action} className="space-y-4">
      {v && <input type="hidden" name="id" value={v.id} />}

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="company">
            Company *
          </label>
          <input id="company" name="company" required defaultValue={v?.company} className="field" placeholder="Konrad Group" />
        </div>
        <div>
          <label className="label" htmlFor="domain">
            Website
          </label>
          <input id="domain" name="domain" defaultValue={v?.domain ?? ""} className="field" placeholder="konrad.com" />
        </div>
        <div>
          <label className="label" htmlFor="role">
            Role
          </label>
          <input id="role" name="role" defaultValue={v?.role} className="field" placeholder="MERN Developer" />
        </div>
        <div>
          <label className="label" htmlFor="source">
            Where you applied
          </label>
          <input id="source" name="source" list="sources" defaultValue={v?.source ?? "LinkedIn"} className="field" />
          <datalist id="sources">
            {SOURCES.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </div>
        <div>
          <label className="label" htmlFor="applied_on">
            Applied on (empty = not applied yet)
          </label>
          <input id="applied_on" name="applied_on" type="date" defaultValue={v ? (v.applied_on ?? "") : today} max={today} className="field" />
        </div>
        <div>
          <label className="label" htmlFor="location">
            Location / pay
          </label>
          <input id="location" name="location" defaultValue={v?.location ?? ""} className="field" placeholder="Remote · ₹25k" />
        </div>
        <div className="col-span-2">
          <label className="label" htmlFor="job_url">
            Job link
          </label>
          <input id="job_url" name="job_url" defaultValue={v?.job_url ?? ""} className="field" placeholder="https://…" />
        </div>
        <div className="col-span-2">
          <label className="label" htmlFor="jd">
            Job description (paste the key parts; the drafter matches your projects to it)
          </label>
          <textarea id="jd" name="jd" rows={mode === "new" ? 5 : 4} defaultValue={v?.jd ?? ""} className="field resize-y" />
        </div>
        <div>
          <label className="label" htmlFor="contact_email">
            Contact email
          </label>
          <input id="contact_email" name="contact_email" defaultValue={v?.contact_email ?? ""} className="field" placeholder="careers@konrad.com" />
        </div>
        <div>
          <label className="label" htmlFor="resume_file">
            Resume sent
          </label>
          <input id="resume_file" name="resume_file" defaultValue={v?.resume_file ?? ""} className="field" placeholder="Suyash_Singh_Resume_Konrad.pdf" />
        </div>
        <div className="col-span-2">
          <label className="label" htmlFor="notes">
            Notes
          </label>
          <textarea id="notes" name="notes" rows={2} defaultValue={v?.notes ?? ""} className="field resize-y" />
        </div>
      </div>

      {state?.error && (
        <div className="space-y-2">
          <ErrorNote>{state.error}</ErrorNote>
          {state.duplicates && (
            <ul className="space-y-1 text-sm">
              {state.duplicates.map((d) => (
                <li key={d.id}>
                  <Link href={`/applications/${d.id}`} className="text-accent hover:underline">
                    {d.company} · {d.role || "no role"} {d.applied_on ? `· applied ${d.applied_on}` : "· not applied"}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {state.duplicates && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="confirmDuplicate" value="yes" /> It&apos;s a different role, save it anyway
            </label>
          )}
        </div>
      )}
      {mode === "edit" && state?.savedAt && !state.error && <OkNote>Saved.</OkNote>}

      <SubmitButton pending="Saving…">{mode === "new" ? "Save application" : "Save changes"}</SubmitButton>
    </form>
  );
}
