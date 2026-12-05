import { Plus, Search } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Empty, PageTitle, Skeleton, StatusPill } from "@/components/ui";
import { shortDate, todayIST } from "@/lib/dates";
import { listApplications } from "@/lib/store";
import { STATUS_LABEL, STATUSES } from "@/lib/types";

export default function ApplicationsPage({ searchParams }: PageProps<"/applications">) {
  return (
    <Suspense fallback={<Skeleton />}>
      <Applications searchParams={searchParams} />
    </Suspense>
  );
}

async function Applications({ searchParams }: Pick<PageProps<"/applications">, "searchParams">) {
  await connection();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const status = typeof sp.status === "string" && (STATUSES as readonly string[]).includes(sp.status) ? sp.status : "";
  const apps = listApplications({ q, status });
  const today = todayIST();

  return (
    <>
      <PageTitle
        sub={q ? (apps.length ? `${apps.length} match "${q}"` : `No application matches "${q}". You haven't applied there yet.`) : `${apps.length} shown`}
        aside={
          <Link href="/applications/new" className="btn-primary">
            <Plus className="size-4" /> Add
          </Link>
        }
      >
        Applications
      </PageTitle>

      <form className="mb-4 flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <input name="q" defaultValue={q} placeholder="Company, role or email" className="field pl-9" aria-label="Search" />
        </div>
        <select name="status" defaultValue={status} className="field w-44" aria-label="Status">
          <option value="">Any status</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </select>
        <button className="btn-ghost">Filter</button>
      </form>

      {apps.length === 0 ? (
        <Empty>{q || status ? "Nothing here with those filters." : "No applications yet. Add one or import a list."}</Empty>
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="border-b border-line bg-card-2/60 text-left text-xs text-muted">
              <tr>
                <th className="px-4 py-2.5 font-medium">Company</th>
                <th className="px-4 py-2.5 font-medium">Role</th>
                <th className="px-4 py-2.5 font-medium">Source</th>
                <th className="px-4 py-2.5 font-medium">Applied</th>
                <th className="px-4 py-2.5 font-medium">Contact</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {apps.map((a) => (
                <tr key={a.id} className="transition hover:bg-card-2/50">
                  <td className="px-4 py-2.5 font-medium">
                    <Link href={`/applications/${a.id}`} className="hover:underline">
                      {a.company}
                    </Link>
                  </td>
                  <td className="max-w-64 truncate px-4 py-2.5 text-muted">{a.role || "—"}</td>
                  <td className="px-4 py-2.5 text-muted">{a.source || "—"}</td>
                  <td className="px-4 py-2.5 text-muted tabular-nums">{a.applied_on ? shortDate(a.applied_on, today) : "—"}</td>
                  <td className="max-w-56 truncate px-4 py-2.5 text-muted">{a.contact_email ?? "—"}</td>
                  <td className="px-4 py-2.5">
                    <StatusPill status={a.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
