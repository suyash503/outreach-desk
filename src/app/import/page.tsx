import { ImportForm } from "@/components/import-form";
import { PageTitle } from "@/components/ui";

export default function ImportPage() {
  return (
    <div className="max-w-4xl">
      <PageTitle sub="Paste rows from a spreadsheet (tab-separated) or CSV. The first row names the columns. Rows for a company + role you already have are skipped.">
        Import applications
      </PageTitle>
      <div className="card p-5">
        <ImportForm />
      </div>
    </div>
  );
}
