"use client";

import { Inbox, LayoutList, Plus, Sun, Upload } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Today", icon: Sun },
  { href: "/applications", label: "Applications", icon: LayoutList },
  { href: "/applications/new", label: "Add", icon: Plus },
  { href: "/inbox", label: "Inbox sync", icon: Inbox },
  { href: "/import", label: "Import", icon: Upload },
];

function isActive(href: string, path: string) {
  if (href === "/") return path === "/";
  if (href === "/applications") return path === "/applications" || /^\/applications\/\d+/.test(path);
  return path.startsWith(href);
}

function Links({ path }: { path: string | null }) {
  return (
    <ul className="space-y-0.5">
      {LINKS.map(({ href, label, icon: Icon }) => (
        <li key={href}>
          <Link
            href={href}
            className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition ${
              path && isActive(href, path) ? "bg-card font-medium text-ink shadow-sm ring-1 ring-line" : "text-muted hover:bg-card/70 hover:text-ink"
            }`}
          >
            <Icon className="size-4" strokeWidth={2} />
            {label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function LiveLinks() {
  return <Links path={usePathname()} />;
}

/** Pass path={null} for the static fallback (no highlight); leave it out to follow the URL. */
export function NavLinks({ path }: { path?: null }) {
  return path === null ? <Links path={null} /> : <LiveLinks />;
}
