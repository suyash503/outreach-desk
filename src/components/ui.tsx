import type { ReactNode } from "react";
import { STATUS_LABEL, type EventKind, type Status } from "@/lib/types";

type Tone = "neutral" | "accent" | "warn" | "bad" | "info";

const TONES: Record<Tone, string> = {
  neutral: "bg-card-2 text-muted",
  accent: "bg-accent-soft text-accent",
  warn: "bg-warn-soft text-warn",
  bad: "bg-bad-soft text-bad",
  info: "bg-info-soft text-info",
};

export function Pill({ tone = "neutral", children, className = "" }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${TONES[tone]} ${className}`}>{children}</span>;
}

const STATUS_TONE: Record<Status, Tone> = {
  saved: "neutral",
  applied: "neutral",
  followed_up: "info",
  replied: "accent",
  interview: "accent",
  offer: "accent",
  rejected: "bad",
  closed: "neutral",
};

export function StatusPill({ status }: { status: Status }) {
  return <Pill tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Pill>;
}

export const EVENT_LABEL: Record<EventKind, { label: string; tone: Tone }> = {
  applied: { label: "Applied", tone: "neutral" },
  draft_saved: { label: "Draft saved", tone: "info" },
  follow_up_sent: { label: "Follow-up sent", tone: "info" },
  reply: { label: "Reply", tone: "accent" },
  interview: { label: "Next step", tone: "accent" },
  rejection: { label: "Rejection", tone: "bad" },
  ack: { label: "Receipt", tone: "neutral" },
  bounce: { label: "Bounced", tone: "warn" },
  note: { label: "Note", tone: "neutral" },
  status: { label: "Status", tone: "neutral" },
};

export function EventPill({ kind }: { kind: EventKind }) {
  const e = EVENT_LABEL[kind];
  return <Pill tone={e.tone}>{e.label}</Pill>;
}

export function PageTitle({ children, aside, sub }: { children: ReactNode; aside?: ReactNode; sub?: ReactNode }) {
  return (
    <header className="mb-6 flex items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{children}</h1>
        {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
      </div>
      {aside}
    </header>
  );
}

export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <h2 className="text-[15px] font-semibold tracking-tight">{children}</h2>
      {aside && <div className="text-xs text-muted">{aside}</div>}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-lg border border-dashed border-line px-4 py-6 text-center text-sm text-muted">{children}</p>;
}

export function Skeleton() {
  return (
    <div className="animate-pulse space-y-4">
      <div className="h-8 w-56 rounded-lg bg-card-2" />
      <div className="h-40 rounded-xl bg-card-2" />
      <div className="h-64 rounded-xl bg-card-2" />
    </div>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return <p className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{children}</p>;
}

export function OkNote({ children }: { children: ReactNode }) {
  return <p className="rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent">{children}</p>;
}
