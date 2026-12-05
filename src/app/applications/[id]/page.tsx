import { ArrowUpRight, Trash2 } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { addNote, markFollowedUp, removeApplication, setStatus } from "@/app/actions";
import { AppForm } from "@/components/app-form";
import { ConfirmSubmit, SubmitButton } from "@/components/buttons";
import { ContactFinder } from "@/components/contact-finder";
import { DraftPanel } from "@/components/draft-panel";
import { EventPill, PageTitle, Pill, SectionTitle, Skeleton, StatusPill } from "@/components/ui";
import { shortDate, todayIST } from "@/lib/dates";
import { composeDraft } from "@/lib/draft";
import { mailAccounts } from "@/lib/mail";
import { matchResumes } from "@/lib/resume-match";
import { eventsFor, findDuplicates, getApplication, getFacts, getProfile, listResumeFiles } from "@/lib/store";
import { STATUS_LABEL, STATUSES } from "@/lib/types";

export default function ApplicationPage({ params }: PageProps<"/applications/[id]">) {
  return (
    <Suspense fallback={<Skeleton />}>
      <ApplicationView params={params} />
    </Suspense>
  );
}

async function ApplicationView({ params }: Pick<PageProps<"/applications/[id]">, "params">) {
  await connection();
  const { id: raw } = await params;
  const id = Number(raw);
  const app = Number.isInteger(id) ? getApplication(id) : null;
  if (!app) notFound();

  const today = todayIST();
  const events = eventsFor(app.id);
  const others = findDuplicates(app.company, app.domain, app.id);
  const bounced = events.some((e) => e.kind === "bounce");

  const draft = composeDraft(
    {
      company: app.company,
      role: app.role,
      source: app.source,
      appliedOn: app.applied_on,
      jd: app.jd,
      contactEmail: app.contact_email,
      today,
    },
    getProfile(),
    getFacts(),
  );
  const allResumes = listResumeFiles();
  const suggested = matchResumes(app.company, allResumes);
  const defaultResume = app.resume_file && allResumes.includes(app.resume_file) ? app.resume_file : (suggested[0] ?? "");

  return (
    <>
      <PageTitle
        sub={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {app.role || "Role not set"}
            {app.source && <span>· {app.source}</span>}
            {app.applied_on ? <span>· applied {shortDate(app.applied_on, today)}</span> : <span>· not applied yet</span>}
            {app.location && <span>· {app.location}</span>}
            {app.job_url && (
              <a href={app.job_url} target="_blank" rel="noreferrer" className="inline-flex items-center text-accent hover:underline">
                job post <ArrowUpRight className="size-3.5" />
              </a>
            )}
          </span>
        }
        aside={
          <div className="flex items-center gap-2">
            <StatusPill status={app.status} />
            <form action={setStatus} className="flex gap-1.5">
              <input type="hidden" name="id" value={app.id} />
              <select name="status" defaultValue={app.status} className="field !w-36 !py-1.5" aria-label="Change status">
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABEL[s]}
                  </option>
                ))}
              </select>
              <SubmitButton className="btn-ghost !py-1.5">Set</SubmitButton>
            </form>
          </div>
        }
      >
        {app.company}
      </PageTitle>

      {others.length > 0 && (
        <p className="mb-4 rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn">
          Also in your list:{" "}
          {others.map((o, i) => (
            <span key={o.id}>
              {i > 0 && ", "}
              <Link href={`/applications/${o.id}`} className="underline">
                {o.role || "no role"} ({o.applied_on ?? "not applied"})
              </Link>
            </span>
          ))}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.55fr_1fr]">
        <div className="space-y-6">
          <section className="card p-5">
            <SectionTitle aside={app.contact_email ? <span className="font-mono">{app.contact_email}</span> : "no contact yet"}>
              1 · Who to write to
            </SectionTitle>
            {bounced && (
              <p className="mb-3 rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">
                Mail to {app.contact_email ?? "this company"} bounced. Pick another address below.
              </p>
            )}
            {app.contact_note && <p className="mb-3 text-xs text-muted">Current: {app.contact_note}</p>}
            <ContactFinder appId={app.id} domain={app.domain} current={app.contact_email} />
          </section>

          <section className="card p-5">
            <SectionTitle
              aside={
                app.followed_up_on ? (
                  <Pill tone="info">followed up {shortDate(app.followed_up_on, today)}</Pill>
                ) : (
                  <form action={markFollowedUp}>
                    <input type="hidden" name="id" value={app.id} />
                    <button className="text-xs text-muted underline-offset-2 hover:text-ink hover:underline">I sent it another way → mark sent</button>
                  </form>
                )
              }
            >
              2 · Follow-up email
            </SectionTitle>
            <DraftPanel
              key={`${app.contact_email}|${app.role}|${app.jd?.length ?? 0}`}
              appId={app.id}
              to={draft.to}
              subject={draft.subject}
              body={draft.body}
              picked={draft.picked.map((p) => ({ title: p.fact.title, matched: p.matched }))}
              resumes={{ suggested, all: allResumes }}
              defaultResume={defaultResume}
              gmailReady={mailAccounts().length > 0}
            />
          </section>
        </div>

        <div className="space-y-6">
          <section className="card p-5">
            <SectionTitle>Timeline</SectionTitle>
            <form action={addNote} className="mb-4 flex gap-2">
              <input type="hidden" name="id" value={app.id} />
              <input name="note" placeholder="Add a note (call, DM, referral…)" className="field" aria-label="Note" />
              <SubmitButton className="btn-ghost">Add</SubmitButton>
            </form>
            {events.length === 0 ? (
              <p className="text-sm text-muted">Nothing yet.</p>
            ) : (
              <ol className="space-y-3">
                {events.map((e) => (
                  <li key={e.id} className="text-sm">
                    <div className="flex items-center gap-2">
                      <EventPill kind={e.kind} />
                      <span className="text-xs text-muted">{shortDate(e.at, today)}</span>
                      {e.account && <span className="truncate text-[11px] text-muted">· {e.account}</span>}
                    </div>
                    {e.subject && <p className="mt-1 font-medium">{e.subject}</p>}
                    {e.snippet && <p className="mt-0.5 line-clamp-3 text-xs text-muted">{e.snippet}</p>}
                  </li>
                ))}
              </ol>
            )}
          </section>

          <details className="card group p-5">
            <summary className="cursor-pointer list-none text-[15px] font-semibold tracking-tight">
              Details <span className="text-xs font-normal text-muted group-open:hidden">(edit)</span>
            </summary>
            <div className="mt-4">
              <AppForm initial={app} today={today} mode="edit" />
            </div>
            <form action={removeApplication} className="mt-4 border-t border-line pt-4">
              <input type="hidden" name="id" value={app.id} />
              <ConfirmSubmit message={`Delete ${app.company} and its timeline? This can't be undone.`} className="btn text-bad hover:bg-bad-soft">
                <Trash2 className="size-4" /> Delete application
              </ConfirmSubmit>
            </form>
          </details>
        </div>
      </div>
    </>
  );
}
