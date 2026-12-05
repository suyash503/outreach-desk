import { connection } from "next/server";
import { Suspense } from "react";
import { AppForm } from "@/components/app-form";
import { PageTitle, Skeleton } from "@/components/ui";
import { todayIST } from "@/lib/dates";

export default function NewApplicationPage() {
  return (
    <Suspense fallback={<Skeleton />}>
      <NewApplication />
    </Suspense>
  );
}

async function NewApplication() {
  await connection(); // "today" must be the real today
  return (
    <div className="max-w-3xl">
      <PageTitle sub="Log a job you applied to (or want to). It warns you if you've applied to the company before.">Add application</PageTitle>
      <div className="card p-5">
        <AppForm today={todayIST()} mode="new" />
      </div>
    </div>
  );
}
