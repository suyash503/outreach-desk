export const STATUSES = [
  "saved", // found, not applied yet
  "applied",
  "followed_up",
  "replied",
  "interview",
  "offer",
  "rejected",
  "closed",
] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_LABEL: Record<Status, string> = {
  saved: "Saved",
  applied: "Applied",
  followed_up: "Followed up",
  replied: "Replied",
  interview: "Interview",
  offer: "Offer",
  rejected: "Rejected",
  closed: "Closed",
};

export interface Application {
  id: number;
  company: string;
  company_key: string;
  domain: string | null;
  role: string;
  source: string;
  job_url: string | null;
  location: string | null;
  jd: string | null;
  applied_on: string | null;
  resume_file: string | null;
  status: Status;
  contact_email: string | null;
  contact_note: string | null;
  followed_up_on: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export const EVENT_KINDS = [
  "applied",
  "draft_saved",
  "follow_up_sent",
  "reply",
  "interview",
  "rejection",
  "ack",
  "bounce",
  "note",
  "status",
] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

export interface OutreachEvent {
  id: number;
  application_id: number | null;
  kind: EventKind;
  at: string;
  account: string | null;
  from_addr: string | null;
  subject: string | null;
  snippet: string | null;
  message_id: string | null;
}

/** One project or experience line the drafter may quote. Only put things a repo or document backs up. */
export interface Fact {
  id: string;
  title: string;
  /** The sentence that goes into an email, written in first person. */
  line: string;
  url?: string;
  tags: string[];
  /** Higher = used as a filler when nothing in the job matches. */
  priority?: number;
}

export interface Profile {
  name: string;
  firstName: string;
  phone?: string;
  links: string[];
  /** e.g. "I'm a final-year B.Tech IT student (2027 batch) and can start immediately." */
  pitch: string;
}
