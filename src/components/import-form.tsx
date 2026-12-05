"use client";

import { useActionState } from "react";
import { importRows, type ImportState } from "@/app/actions";
import { SubmitButton } from "./buttons";
import { ErrorNote, OkNote } from "./ui";

const EXAMPLE = `company,role,source,applied_on,domain,contact_email,resume_file,location,job_url
Konrad Group,MERN Developer,Company site,2026-12-04,konrad.com,,Suyash_Singh_Resume.pdf,Gurugram,https://www.konrad.com/careers
Acme Labs,Full Stack Engineer,LinkedIn,2026-12-04,acmelabs.io,priya@acmelabs.io,Suyash_Singh_Resume_AcmeLabs.pdf,Remote,`;

export function ImportForm() {
  const [state, action] = useActionState<ImportState, FormData>(importRows, undefined);
  return (
    <form action={action} className="space-y-3">
      <p className="text-xs text-muted">
        Columns it understands: <code>company</code> (required), <code>role</code>, <code>source</code>, <code>applied_on</code> (YYYY-MM-DD),{" "}
        <code>domain</code>, <code>contact_email</code>, <code>resume_file</code>, <code>location</code>, <code>job_url</code>, <code>jd</code>,{" "}
        <code>notes</code>.
      </p>
      <textarea name="rows" rows={14} placeholder={EXAMPLE} className="field resize-y font-mono text-[12px]" aria-label="Rows to import" />
      {state?.error && <ErrorNote>{state.error}</ErrorNote>}
      {state?.added !== undefined && <OkNote>Added {state.added}.</OkNote>}
      {state?.skipped && state.skipped.length > 0 && (
        <details className="text-sm text-muted">
          <summary className="cursor-pointer">Skipped {state.skipped.length}</summary>
          <ul className="mt-1 list-disc pl-5">
            {state.skipped.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </details>
      )}
      <SubmitButton pending="Importing…">Import</SubmitButton>
    </form>
  );
}
