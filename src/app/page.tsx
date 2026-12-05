import { ArrowRight, Search } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Empty, EventPill, PageTitle, Pill, SectionTitle, Skeleton } from "@/components/ui";
import { shortDate, todayIST } from "@/lib/dates";
import { dueItems, FOLLOW_UP_AFTER_DAYS, NUDGE_AFTER_DAYS, recentEvents, statusCounts, type DueItem } from "@/lib/store";
import { STATUS_LABEL, STATUSES } from "@/lib/types";

export default function TodayPage() {
  return (
    <Suspense fallback={<Skeleton />}>
      <Today />
    </Suspense>
  );
}

const REASON: Record<DueItem["reason"], { label: string; tone: "warn" | "info" | "neutral" | "bad"; hint: (d: number) => string }> = {
  bounced: { label: "Bounced", tone: "bad", hint: () => "Your email didn't arrive. Find another address." },
  follow_up: { label: "Follow up", tone: "warn", hint: (d) => `Applied ${d} days ago, no reply yet.` },
  nudge: { label: "Nudge", tone: "info", hint: (d) => `Followed up ${d} days ago, still quiet.` },
  needs_contact: { label: "No contact", tone: "neutral", hint: (d) => `Applied ${d} day${d === 1 ? "" : "s"} ago. Find who to write to.` },
};

async function Today() {
  await connection(); // live data: always read fresh
  const today = todayIST();
  const due = dueItems(today);
  const counts = statusCounts();
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const signals = recentEvents(8, ["reply", "interview", "rejection", "bounce"]);

  return (
    <>
      <PageTitle
        sub={`${new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" }).format(new Date())} · ${total} application${total === 1 ? "" : "s"} tracked`}
        aside={
          <form action="/applications" className="relative w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
            <input name="q" placeholder="Already applied? Type a company" className="field pl-9" aria-label="Search applications" />
          </form>
        }
      >
        Today
      </PageTitle>

      <section className="mb-6 grid grid-cols-4 gap-3 lg:grid-cols-8">
        {STATUSES.map((s) => (
          <Link key={s} href={`/applications?status=${s}`} className="card px-3 py-2.5 transition hover:border-muted/40">
            <p className="text-xl font-semibold tabular-nums">{counts[s] ?? 0}</p>
            <p className="text-xs text-muted">{STATUS_LABEL[s]}</p>
          </Link>
        ))}
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <section>
          <SectionTitle aside={`follow up after ${FOLLOW_UP_AFTER_DAYS} days, nudge ${NUDGE_AFTER_DAYS} days later`}>Do today ({due.length})</SectionTitle>
          {due.length === 0 ? (
            <Empty>
              Nothing due.{" "}
              {total === 0 && (
                <>
                  Start by{" "}
                  <Link href="/import" className="font-medium text-accent underline-offset-2 hover:underline">
                    importing
                  </Link>{" "}
                  or{" "}
                  <Link href="/applications/new" className="font-medium text-accent underline-offset-2 hover:underline">
                    adding
                  </Link>{" "}
                  an application.
                </>
              )}
            </Empty>
          ) : (
            <ul className="card divide-y divide-line">
              {due.map(({ app, reason, days }) => (
                <li key={app.id}>
                  <Link href={`/applications/${app.id}`} className="group flex items-center gap-3 px-4 py-3 transition hover:bg-card-2/60">
                    <Pill tone={REASON[reason].tone} className="w-20 justify-center">
                      {REASON[reason].label}
                    </Pill>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {app.company} <span className="font-normal text-muted">· {app.role || "role not set"}</span>
                      </span>
                      <span className="block truncate text-xs text-muted">{REASON[reason].hint(days)}</span>
                    </span>
                    <ArrowRight className="size-4 text-muted opacity-0 transition group-hover:opacity-100" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <SectionTitle
            aside={
              <Link href="/inbox" className="hover:text-ink">
                Sync inbox →
              </Link>
            }
          >
            Latest from companies
          </SectionTitle>
          {signals.length === 0 ? (
            <Empty>No replies, next steps or bounces yet. Sync your inbox to check.</Empty>
          ) : (
            <ul className="card divide-y divide-line">
              {signals.map((e) => (
                <li key={e.id} className="px-4 py-3">
                  <div className="mb-1 flex items-center gap-2">
                    <EventPill kind={e.kind} />
                    <span className="truncate text-sm font-medium">
                      {e.application_id ? (
                        <Link href={`/applications/${e.application_id}`} className="hover:underline">
                          {e.company}
                        </Link>
                      ) : (
                        <span className="text-muted">Not matched</span>
                      )}
                    </span>
                    <span className="ml-auto shrink-0 text-xs text-muted">{shortDate(e.at, today)}</span>
                  </div>
                  <p className="truncate text-xs text-muted">{e.subject}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
