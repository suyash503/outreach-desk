import { Suspense } from "react";
import Link from "next/link";
import { NavLinks } from "./nav-links";

/** The sidebar frame is static; only the active-link highlight depends on the URL, so it streams in. */
export function Nav() {
  return (
    <nav className="sticky top-0 flex h-screen w-52 shrink-0 flex-col border-r border-line bg-card-2/60 px-3 py-6">
      <Link href="/" className="mb-7 px-2.5 text-[17px] font-semibold tracking-tight">
        Outreach<span className="text-accent">desk</span>
      </Link>
      <Suspense fallback={<NavLinks path={null} />}>
        <NavLinks />
      </Suspense>
      <p className="mt-auto px-2.5 text-[11px] leading-relaxed text-muted">Runs on your machine. Nothing is sent without you pressing Send in Gmail.</p>
    </nav>
  );
}
