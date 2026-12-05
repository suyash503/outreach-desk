import { describe, expect, it } from "vitest";
import { bouncedRecipient, classifyMail, matchApplication } from "./classify";
import { companyKey } from "./text";

const app = (id: number, company: string, extra: Partial<{ domain: string; contact_email: string }> = {}) => ({
  id,
  company,
  company_key: companyKey(company),
  domain: extra.domain ?? null,
  contact_email: extra.contact_email ?? null,
});

const apps = [
  app(1, "StairData", { domain: "stairdata.com", contact_email: "hello@stairdata.com" }),
  app(2, "ARK Solutions", { domain: "arksolutionsinc.com", contact_email: "ARKIndia@arksolutionsinc.com" }),
  app(3, "Excellence Technologies", { domain: "excellencetechnologies.in", contact_email: "jobs@excellencetechnologies.in" }),
  app(4, "Konrad Group", { domain: "konrad.com" }),
  app(5, "MLH", { domain: "mlh.io" }),
  app(6, "Interview Kickstart", { domain: "interviewkickstart.com" }),
];

// Real messages from the inbox (trimmed).
const stairBounce = {
  from: "Mail Delivery Subsystem <mailer-daemon@googlemail.com>",
  subject: "Delivery Status Notification (Failure)",
  text: "** Address not found **\n\nYour message wasn't delivered to hello@stairdata.com because the address couldn't be found, or is unable to receive mail.\nFinal-Recipient: rfc822; hello@stairdata.com\nAction: failed",
};
const arkBlocked = {
  from: "mailer-daemon@googlemail.com",
  subject: "Delivery Status Notification (Failure)",
  text: "** Message blocked **\n\nYour message to ARKIndia@arksolutionsinc.com has been blocked. See technical details below.\n550 5.4.1 Recipient address rejected: Access denied.",
};
const excellenceOnHold = {
  from: "jobs@excellencetechnologies.in",
  subject: "Re: Application for AI/ML Fresher",
  text: "Dear Candidate,\n\nThank you for showing interest in the AI Developer position at Excellence Technologies.\n\nWe would like to inform you that the hiring process for this position is currently on hold.",
};
const mlhTakeHome = {
  from: "MLH Careers <careers.majorleaguehacking@recruitee-mail.com>",
  subject: "MLH Streamer: Take-Home Assignment",
  text: "Hey, Suyash -- Thank you for applying to be an MLH Streamer! The first step in the process is to complete a take-home assignment (see attached).",
};
const konradAck = {
  from: "no-reply@us.greenhouse-mail.io",
  subject: "Thank you for applying to Konrad",
  text: "Thanks for applying to Konrad Group. Your application has been received.",
};
const ikAck = {
  from: "no-reply@ashbyhq.com",
  subject: "Your application to Interview Kickstart has landed - Thank you!",
  text: "Thanks for applying. We will review your application.",
};
const indeedAlert = {
  from: "donotreply@jobalert.indeed.com",
  subject: "Software Engineer at Konrad Group. 24 more jobs in Gurugram",
  text: "New jobs for you",
};

describe("classifyMail", () => {
  it("spots both kinds of bounce", () => {
    expect(classifyMail(stairBounce)).toBe("bounce");
    expect(classifyMail(arkBlocked)).toBe("bounce");
  });
  it("treats 'hiring is on hold' as a rejection", () => {
    expect(classifyMail(excellenceOnHold)).toBe("rejection");
  });
  it("treats a take-home as an interview step, even though it thanks you for applying", () => {
    expect(classifyMail(mlhTakeHome)).toBe("interview");
  });
  it("treats ATS receipts as acknowledgements", () => {
    expect(classifyMail(konradAck)).toBe("ack");
    // "Interview" in the company name must not make it an interview.
    expect(classifyMail(ikAck)).toBe("ack");
  });
  it("calls anything else a reply", () => {
    expect(classifyMail({ from: "priya@acmelabs.io", subject: "Re: Full Stack Engineer", text: "Hi Suyash, can you share your availability?" })).toBe("reply");
  });
});

describe("bouncedRecipient", () => {
  it("reads the failed address from Gmail and Outlook bounces", () => {
    expect(bouncedRecipient(stairBounce)).toBe("hello@stairdata.com");
    expect(bouncedRecipient(arkBlocked)).toBe("arkindia@arksolutionsinc.com");
  });
});

describe("matchApplication", () => {
  it("matches a bounce by the contact address, ignoring case", () => {
    expect(matchApplication(stairBounce, apps)?.id).toBe(1);
    expect(matchApplication(arkBlocked, apps)?.id).toBe(2);
  });
  it("matches mail from the company's own domain", () => {
    expect(matchApplication(excellenceOnHold, apps)?.id).toBe(3);
  });
  it("matches ATS mail by the company named in the subject", () => {
    expect(matchApplication(konradAck, apps)?.id).toBe(4);
    expect(matchApplication(ikAck, apps)?.id).toBe(6);
    expect(matchApplication(mlhTakeHome, apps)?.id).toBe(5);
  });
  it("ignores job-alert digests even when they name a company", () => {
    expect(matchApplication(indeedAlert, apps)).toBeNull();
  });
  it("returns null for unrelated mail", () => {
    expect(matchApplication({ from: "noreply@zomato.com", subject: "Your Zomato order", text: "" }, apps)).toBeNull();
  });
});
