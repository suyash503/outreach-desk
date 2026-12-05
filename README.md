# Outreach Desk

A small local app for running a job search by email. It keeps every application in one place, finds who to write to at a company, drafts a follow-up from facts you've already verified, saves it to Gmail with the right tailored resume attached, and reads your inbox to file replies, rejections and bounces under the right application.

It runs on your own machine. Your applications, contacts and fact bank never leave it, and nothing is sent until you press **Send** in Gmail yourself.

## What it does

| Screen | What you get |
|---|---|
| **Today** | What to do now: bounced addresses, follow-ups due (5+ days, no reply), second nudges (7 days after a follow-up), applications with no contact yet. A search box answers "did I already apply here?" |
| **Applications** | Every application with source, date, contact and status. Adding one warns you if the company (by name or domain) is already in the list. |
| **Application page** | 1. **Find contacts**: reads the company's own home, contact, careers, about and privacy pages and lists the addresses it finds, ranked hiring inbox → named person → general inbox → support/sales, with the page each was on and whether the domain can receive mail. 2. **Follow-up email**: a draft built from your fact bank, the matching tailored resume pre-selected, saved to Gmail Drafts in one click. 3. **Timeline**: applied, drafts, follow-ups, replies, notes. |
| **Inbox sync** | Reads one or more Gmail inboxes over IMAP and files each relevant email as a reply, next step (interview/assignment), rejection, receipt or bounce. It also scans Sent, so a follow-up you send from Gmail marks the application "followed up". Read-only. |
| **Import** | Paste rows from a spreadsheet or CSV. Same-company-same-role rows are skipped. |

## How the parts work (and why)

**Drafts never invent claims.** The email is assembled, not generated. Each project sentence is copied word for word from `data/facts.json`, where every line is something a repo or document backs up. The drafter reads the role and job description, maps words to tags (with synonyms: "MERN" → react/node/mongodb, "Gen AI" → llm), and picks the 2–3 facts with the most tag overlap. The UI shows which tags matched, so you can see *why* a project was chosen. If nothing matches, it says "A few things I've built" instead of claiming a match. You edit the draft freely before saving.

**Greeting and opening adapt to the address.** `priya@company.com` gets "Hi Priya,"; `hello@` or `support@` gets "Hi Company team," plus "could you please pass this to whoever is hiring".

**Contact finding is polite.** It honours `robots.txt`, reads at most 12 pages (home first, then the contact/careers/privacy links it finds there), 4 at a time, with its own user agent. It undoes the usual hiding tricks (`[at]`, HTML entities, `@`) and drops junk such as `logo@2x.png` or tracking hashes.

**Inbox sync is cheap.** It first reads only headers (sender + subject) for the chosen period, then downloads the full email only for candidates: bounces, mail from a company domain you applied to, or a subject naming one of your companies. Job-alert digests (Indeed, Hirist, Naukri…) are ignored even when they name a company. Matching, in order: a bounce matches by the address that bounced; then the sender's domain; then the company named in the subject (for mail from Greenhouse, Lever, Ashby, Internshala and other ATS senders).

**Status moves forward only.** A reply moves *Applied* → *Replied*, an interview invite → *Interview*, a rejection → *Rejected*; nothing moves a rejected or closed application back.

## Stack

- **Next.js 16** (App Router, server actions, Cache Components) + **TypeScript** + **Tailwind CSS v4**
- **SQLite via Node's built-in `node:sqlite`**: no native package to compile, one file at `data/outreach.db`
- **imapflow** (IMAP), **mailparser** (reading mail), **nodemailer's MailComposer** (building the draft with the PDF attached)
- **zod** for form validation, **vitest** for tests

Why IMAP + an app password and not the Gmail API: this is a single-user local tool. The Gmail API needs a Google Cloud project, an OAuth consent screen and token refresh; an app password is one line in `.env.local` and can be revoked any time.

## Setup

Needs Node 22.13+ (for `node:sqlite`).

```bash
npm install
cp .env.example .env.local
cp data/profile.example.json data/profile.json
cp data/facts.example.json data/facts.json
npm run dev
```

Open http://localhost:3000.

1. **`data/profile.json`**: your name, phone, links and the one-line pitch that ends every email.
2. **`data/facts.json`**: your fact bank. One entry per project or role: the exact sentence to use, a link, tags, and a priority (used when nothing matches). Only write things you can back up.
3. **`RESUMES_DIR`** in `.env.local`: a folder of PDFs named like `Name_Resume_<Company>.pdf`. The app picks the one for each company (it handles `ExcellenceTech` ↔ "Excellence Technologies", `WadhwaniAI` ↔ "Wadhwani AI", and lists every version, e.g. `Weekday` and `WeekdayFO`).
4. **Gmail** (optional, for drafts and inbox sync): turn on 2-Step Verification, create an app password at <https://myaccount.google.com/apppasswords>, and add `MAIL_ACCOUNTS=you@gmail.com:yourapppassword` to `.env.local`. Add more inboxes with `;`. The first one gets the drafts. Google Workspace accounts (e.g. a college address) work if the admin allows app passwords.

## Tests

```bash
npm test
```

The classifier tests use real emails (trimmed): a Gmail "address not found" bounce, an Outlook "message blocked" bounce, a "hiring is on hold" reply, an ATS take-home invite that also says "thank you for applying", ATS receipts (including a company called *Interview* Kickstart, which must not count as an interview), and a job-alert digest that names a company.

## Limits (honest list)

- **The mail-server check proves the domain accepts email, not that the mailbox exists.** `hello@stairdata.com` bounced even though stairdata.com has mail servers. Checking a single mailbox needs an SMTP conversation on port 25, which home ISPs block and which mail providers treat as probing, so the app doesn't do it. Bounces are caught after the fact by inbox sync instead, and the application jumps to the top of **Today**.
- **Sites that build their pages with JavaScript** (some careers pages) show no addresses to a plain fetch. The finder says so; open the page in a browser.
- **The drafter is keyword-based.** It picks well when the job post names technologies; for roles your fact bank doesn't cover (e.g. content creation) it falls back to your strongest projects and says so.
- **Inbox classification is rule-based**, so an unusual rejection wording can come through as a "reply". You can always set the status by hand.
- Single user, local only: no login, no hosting.
