import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { SyncForm } from "@/components/sync-form";
import { Empty, EventPill, PageTitle, SectionTitle, Skeleton } from "@/components/ui";
import { shortDate, todayIST } from "@/lib/dates";
import { mailAccounts } from "@/lib/mail";
import { recentEvents } from "@/lib/store";

export default function InboxPage() {
  return (
    <Suspense fallback={<Skeleton />}>
      <Inbox />
    </Suspense>
  );
}

async function Inbox() {
  await connection();
  const accounts = mailAccounts().map((a) => a.user);
  const events = recentEvents(40, ["reply", "interview", "rejection", "bounce", "ack", "follow_up_sent"]);
  const today = todayIST();

  return (
    <>
      <PageTitle sub="Reads your mail over IMAP and files replies, next steps, rejections, receipts and bounces under the right application. Read-only: it never sends or deletes anything.">
        Inbox sync
      </PageTitle>

      <section className="card mb-6 p-5">
        {accounts.length === 0 ? (
          <div className="space-y-2 text-sm">
            <p className="font-medium">Connect Gmail first (two minutes):</p>
            <ol className="list-decimal space-y-1 pl-5 text-muted">
              <li>
                Turn on 2-Step Verification, then open{" "}
                <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer" className="text-accent hover:underline">
                  myaccount.google.com/apppasswords
                </a>{" "}
                and create one called &quot;Outreach Desk&quot;.
              </li>
              <li>
                Put it in <code className="rounded bg-card-2 px-1">.env.local</code>:{" "}
                <code className="rounded bg-card-2 px-1">MAIL_ACCOUNTS=you@gmail.com:abcdefghijklmnop</code> (add more accounts with <code>;</code>).
              </li>
              <li>Restart the app.</li>
            </ol>
          </div>
        ) : (
          <SyncForm accounts={accounts} />
        )}
      </section>

      <SectionTitle>Recent mail about your applications</SectionTitle>
      {events.length === 0 ? (
        <Empty>Nothing filed yet.</Empty>
      ) : (
        <ul className="card divide-y divide-line">
          {events.map((e) => (
            <li key={e.id} className="flex items-start gap-3 px-4 py-3">
              <EventPill kind={e.kind} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">
                  {e.application_id ? (
                    <Link href={`/applications/${e.application_id}`} className="font-medium hover:underline">
                      {e.company}
                    </Link>
                  ) : (
                    <span className="font-medium text-muted">Not matched</span>
                  )}
                  <span className="text-muted"> · {e.subject}</span>
                </p>
                {e.snippet && <p className="truncate text-xs text-muted">{e.snippet}</p>}
              </div>
              <span className="shrink-0 text-xs text-muted">{shortDate(e.at, today)}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
