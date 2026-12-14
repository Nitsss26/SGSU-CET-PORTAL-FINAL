"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { BotMessageSquare, Mail, Minus, Phone, Send, X } from "lucide-react";
import { api, type ApiError } from "@/lib/client-api";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/* -------------------------------------------------------------------------- */
/*  Help flows (stored in the app – no paid AI needed)                         */
/* -------------------------------------------------------------------------- */

type Action =
  | { go: string }
  | { href: string; external?: boolean }
  | { ticket: { issueType: string; kind?: "support" | "review" | "reattempt"; title: string } }
  | { contact: true }
  | { slot: true }
  | { done: true };
interface Opt { label: string; action: Action }
interface Node { text: string[]; options: Opt[] }

const CONTACT: Opt = { label: "Connect to Administrator", action: { contact: true } };
const RESOLVED: Opt = { label: "Issue resolved 👍", action: { done: true } };
const MENU: Opt = { label: "Main menu", action: { go: "menu" } };

const FLOWS: Record<string, Node> = {
  menu: {
    text: ["Hello! Welcome to SGSU CET Student Support.", "Need any help with registration, login, examination, payment or technical issues? Please select your issue below."],
    options: [
      { label: "Unable to Login", action: { go: "login" } },
      { label: "Incorrect Password", action: { go: "password" } },
      { label: "Registration Issue", action: { go: "registration" } },
      { label: "Payment Issue", action: { go: "payment" } },
      { label: "Examination Link Not Working", action: { go: "link" } },
      { label: "Examination Slot Details", action: { slot: true } },
      { label: "Camera or Microphone Issue", action: { go: "devices" } },
      { label: "Examination Automatically Submitted", action: { go: "autosubmit" } },
      { label: "Cheating Warning / Termination Issue", action: { go: "warning" } },
      { label: "Contact Administrator", action: { contact: true } },
    ],
  },
  login: {
    text: ["Are you unable to log in to the SGSU CET Entrance Portal?"],
    options: [
      { label: "Yes, I cannot login", action: { go: "login_steps" } },
      { label: "My credentials are not working", action: { go: "login_alt" } },
      { label: "I have not received my credentials", action: { go: "credentials" } },
    ],
  },
  login_steps: {
    text: ["Please follow these steps:", "1. Open the official SGSU CET Entrance Portal.\n2. Click on Sign In.\n3. Enter the Login ID from your registration confirmation email.\n4. Enter your password.\n5. Click Sign in."],
    options: [{ label: "Open Login Page", action: { href: "/login" } }, { label: "Still unable to login", action: { go: "login_alt" } }, RESOLVED],
  },
  login_alt: {
    text: ["You can also sign in with your registered email address instead of your Login ID.", "Please use the same email address that you entered during registration."],
    options: [{ label: "Try login with email", action: { href: "/login" } }, { label: "Still not working", action: { go: "login_name" } }, RESOLVED],
  },
  login_name: {
    text: ["On the examination link page, please check that your name matches the full name entered during registration.", "Use your registered name rather than a nickname or a different name. Capital letters and extra spaces do not matter."],
    options: [{ label: "Still not working", action: { go: "login_basic" } }, RESOLVED],
  },
  login_basic: {
    text: ["Please try the following:", "1. Refresh the login page.\n2. Check your internet connection.\n3. Make sure your Login ID and password are typed correctly (Caps Lock off).\n4. Open the portal in a new browser tab.\n5. Try a private / incognito window for login.\n6. If you still cannot log in, contact the Administrator.", "Do not switch browsers or windows during an active examination."],
    options: [RESOLVED, CONTACT],
  },
  password: {
    text: ["Are you receiving an \"Incorrect email or password\" message while logging in?"],
    options: [{ label: "Yes", action: { go: "password_check" } }, { label: "Forgot password", action: { go: "password_forgot" } }],
  },
  password_check: {
    text: ["Please verify:", "• You are entering the correct Login ID or registered email.\n• Your password is typed exactly as in your registration email (use the 👁 button to see it).\n• Caps Lock is not on.\n• You are using the password from your latest SGSU CET email."],
    options: [{ label: "Forgot password", action: { go: "password_forgot" } }, RESOLVED, CONTACT],
  },
  password_forgot: {
    text: ["Student passwords are issued by the CET Entrance Cell and cannot be reset by students.", "Request new credentials below. The CET Entrance Cell will email a new password and examination link to your registered email.", "Never share your password with anyone, including this chat."],
    options: [{ label: "Request new credentials", action: { ticket: { issueType: "credentials", title: "Request new credentials" } } }, CONTACT],
  },
  credentials: {
    text: ["Your login credentials are emailed right after registration. Please check your Inbox, Spam and Promotions folders.", "Make sure you are checking the email address entered during registration."],
    options: [{ label: "Request credentials again", action: { ticket: { issueType: "credentials", title: "Credentials not received" } } }, CONTACT],
  },
  registration: {
    text: ["Registration is free: fill in your details and choose your course and branch on the CET registration page. Your Login ID and password are emailed immediately.", "Then log in, choose your examination date and slot and pay the fee within 15 minutes to confirm it. You can change your preferred course from your dashboard until your booking is confirmed."],
    options: [{ label: "Open registration page", action: { href: "/cet/register" } }, { label: "Raise a registration issue", action: { ticket: { issueType: "registration", title: "Registration issue" } } }, RESOLVED],
  },
  payment: {
    text: ["If money was deducted but your registration is not confirmed, do not pay again. Payments are confirmed automatically within a few minutes; otherwise the bank refunds them.", "Keep your application number and payment reference ready."],
    options: [{ label: "Report a payment issue", action: { ticket: { issueType: "payment", title: "Payment issue" } } }, CONTACT],
  },
  link: {
    text: ["Please open the examination link from your registration confirmation email.", "If your examination is on a future date, the link shows your examination date, slot and a live countdown."],
    options: [{ label: "Open My Examination", action: { href: "/student" } }, { label: "Link not working", action: { go: "link_fix" } }],
  },
  link_fix: {
    text: ["Please try:", "1. Check that the complete link was copied.\n2. Refresh the page.\n3. Check your internet connection.\n4. Sign in with your Login ID and password.\n5. Open the examination from your Student Dashboard.", "Links stop working after new credentials are issued – use the latest email."],
    options: [{ label: "Open Student Dashboard", action: { href: "/student" } }, { label: "Report the link problem", action: { ticket: { issueType: "exam_link", title: "Examination link not working" } } }, RESOLVED],
  },
  devices: {
    text: ["Which device is giving trouble?"],
    options: [{ label: "Camera not working", action: { go: "camera" } }, { label: "Microphone not working", action: { go: "mic" } }, { label: "Fullscreen problem", action: { go: "fullscreen" } }],
  },
  camera: {
    text: ["Please check the following:", "1. Allow camera permission in your browser (lock icon in the address bar → Camera → Allow).\n2. Make sure your camera is connected.\n3. Close other apps that may be using the camera (Zoom, Teams, WhatsApp).\n4. Check the selected camera device.\n5. Retry the camera check on your dashboard."],
    options: [RESOLVED, { label: "Report a camera issue", action: { ticket: { issueType: "camera_microphone", title: "Camera issue" } } }],
  },
  mic: {
    text: ["Please allow microphone permission in your browser settings and check that the correct microphone is selected.", "Then retry the microphone check on your dashboard."],
    options: [RESOLVED, { label: "Report a microphone issue", action: { ticket: { issueType: "camera_microphone", title: "Microphone issue" } } }],
  },
  fullscreen: {
    text: ["Please use the \"Return to fullscreen\" button shown by the examination portal and follow the on-screen instructions.", "During the examination, return within 10 seconds of leaving fullscreen."],
    options: [RESOLVED, CONTACT],
  },
  autosubmit: {
    text: ["We understand that your examination was submitted automatically.", "Automatic submission may happen because of the time limit, configured security actions or technical conditions.", "If you believe it was submitted incorrectly, you can request a review. A reattempt is not automatic – the CET Entrance Cell decides after checking the records."],
    options: [{ label: "Request examination review", action: { ticket: { issueType: "auto_submitted", kind: "review", title: "Examination review request" } } }, CONTACT],
  },
  warning: {
    text: ["If you believe an examination warning or termination was incorrect, you can request a review.", "Explain what happened (for example: camera stopped, background noise, internet disconnected). The Administrator checks the warning history and logs before deciding."],
    options: [
      { label: "Request warning review", action: { ticket: { issueType: "incorrect_warning", kind: "review", title: "Warning review request" } } },
      { label: "Request reattempt review", action: { ticket: { issueType: "reattempt", kind: "reattempt", title: "Reattempt request" } } },
      CONTACT,
    ],
  },
};

/** Lightweight intent matching for typed questions. */
const INTENTS: [RegExp, string | "slot" | "contact"][] = [
  [/(forgot|reset|change).*(pass|pwd)|(pass|pwd).*(forgot|reset)/i, "password_forgot"],
  [/wrong pass|incorrect pass|invalid pass|password (not|nahi)|pw (galat|wrong)/i, "password_check"],
  [/credential|login id|not (received|got)|mail nahi|email nahi/i, "credentials"],
  [/still|abhi bhi|phir bhi/i, "login_alt"],
  [/login|log in|sign ?in|cannot enter/i, "login_steps"],
  [/regist/i, "registration"],
  [/pay|money|deduct|refund|upi|card/i, "payment"],
  [/link|url|countdown/i, "link"],
  [/slot|date|time|kab|reporting|admit/i, "slot"],
  [/camera|webcam|cam\b/i, "camera"],
  [/mic|microphone|sound|noise|awaaz/i, "mic"],
  [/full ?screen/i, "fullscreen"],
  [/auto.?submit|submitted automatically|submit ho gaya/i, "autosubmit"],
  [/cheat|warning|terminat|reattempt|re-attempt|dobara/i, "warning"],
  [/admin|contact|call|phone|human|help desk/i, "contact"],
];

interface Msg { from: "bot" | "me"; text: string }
interface Ctx { signedIn: boolean; contact: { name: string; phone: string | null; email: string | null; workingHours: string; available: boolean }; exam: { applicationNumber: string; examination: string; date: string; slot: string; reportingTime: string; startAt: string | null; status: string } | null }

/** Shown on the student-facing pages only; never inside a running examination (/attempt) or on staff pages. */
const SHOW_ON = [/^\/login/, /^\/forgot-password/, /^\/student/, /^\/cet\//, /^\/exam\//];
const hidden = (path: string) => !SHOW_ON.some((r) => r.test(path)) || /^\/attempt/.test(path);

/** Floating "Need any help?" student support assistant. */
export function SupportChat() {
  const path = usePathname() ?? "";
  const [open, setOpen] = useState(false);
  const [hint, setHint] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [opts, setOpts] = useState<Opt[]>([]);
  const [input, setInput] = useState("");
  const [ctx, setCtx] = useState<Ctx | null>(null);
  const [form, setForm] = useState<{ issueType: string; kind?: "support" | "review" | "reattempt"; title: string } | null>(null);
  const [panel, setPanel] = useState<"contact" | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  // "Need any help?" cloud above the bot. Hidden for the rest of the session once dismissed; never during an examination.
  useEffect(() => {
    if (hidden(path)) return;
    let dismissed = false;
    try {
      dismissed = sessionStorage.getItem("sgsu-help-cloud-off") === "1";
    } catch {
      /* storage unavailable */
    }
    if (dismissed) return;
    const t = setTimeout(() => setHint(true), 1200);
    return () => clearTimeout(t);
  }, [path]);

  function dismissCloud() {
    setHint(false);
    try {
      sessionStorage.setItem("sgsu-help-cloud-off", "1");
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [msgs, opts, form, panel]);

  if (hidden(path)) return null;

  function bot(lines: string[], next: Opt[]) {
    setMsgs((m) => [...m, ...lines.map((text) => ({ from: "bot" as const, text }))]);
    setOpts(next);
  }

  async function loadCtx() {
    if (ctx) return ctx;
    try {
      const c = await api<Ctx>("/api/support/context");
      setCtx(c);
      return c;
    } catch {
      return null;
    }
  }

  function start() {
    setOpen(true);
    setHint(false);
    if (!msgs.length) bot(FLOWS.menu.text, FLOWS.menu.options);
    void loadCtx();
  }

  async function showSlot() {
    const c = await loadCtx();
    if (c?.exam) {
      bot(
        [
          `${c.exam.examination}\nApplication: ${c.exam.applicationNumber}\nDate: ${c.exam.date}\nSlot: ${c.exam.slot}\nReporting time: ${c.exam.reportingTime}\nStatus: ${c.exam.status.replace(/_/g, " ")}`,
          "The Start Examination button on your dashboard becomes active when your slot starts.",
        ],
        [{ label: "View My Examination", action: { href: "/student" } }, MENU],
      );
    } else if (c?.signedIn) {
      bot(["No confirmed CET registration was found for your account."], [{ label: "Raise a registration issue", action: { ticket: { issueType: "registration", title: "Registration issue" } } }, MENU]);
    } else {
      bot(["You can see your examination date, slot and countdown in your Student Dashboard after signing in, and on your examination link."], [{ label: "Open Login Page", action: { href: "/login" } }, MENU]);
    }
  }

  async function choose(o: Opt) {
    setMsgs((m) => [...m, { from: "me", text: o.label }]);
    setForm(null);
    setPanel(null);
    const a = o.action;
    if ("go" in a) bot(FLOWS[a.go].text, FLOWS[a.go].options);
    else if ("href" in a) {
      window.location.assign(a.href);
    } else if ("ticket" in a) {
      await loadCtx();
      setForm(a.ticket);
      setOpts([]);
    } else if ("contact" in a) {
      await loadCtx();
      setPanel("contact");
      setOpts([MENU]);
    } else if ("slot" in a) await showSlot();
    else bot(["Glad that helped! Anything else?"], [MENU]);
  }

  function typed(e: React.FormEvent) {
    e.preventDefault();
    const q = input.trim();
    if (!q) return;
    setInput("");
    setMsgs((m) => [...m, { from: "me", text: q }]);
    setForm(null);
    setPanel(null);
    const hit = INTENTS.find(([rx]) => rx.test(q));
    if (!hit) return bot(["I could not understand that fully. Please pick the closest option, or contact the Administrator."], [...FLOWS.menu.options.slice(0, 5), CONTACT]);
    if (hit[1] === "slot") return void showSlot();
    if (hit[1] === "contact") {
      setPanel("contact");
      void loadCtx();
      return setOpts([MENU]);
    }
    bot(FLOWS[hit[1]].text, FLOWS[hit[1]].options);
  }

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[55] flex flex-col items-end gap-2 print:hidden" data-testid="support-chat">
      {open && (
        <section role="dialog" aria-label="SGSU CET Student Support" className="pointer-events-auto flex h-[min(560px,calc(100vh-6rem))] w-[min(380px,calc(100vw-2rem))] flex-col overflow-hidden rounded-xl border bg-card shadow-2xl">
          <header className="flex items-center justify-between gap-2 bg-primary px-4 py-3 text-primary-foreground">
            <span className="flex items-center gap-2 font-semibold"><span className="grid size-7 place-items-center rounded-full bg-white/20"><BotMessageSquare className="size-[18px]" /></span> SGSU CET Student Support</span>
            <span className="flex gap-1">
              <button type="button" aria-label="Minimise" className="rounded p-1 hover:bg-white/15" onClick={() => setOpen(false)}><Minus className="size-4" /></button>
              <button type="button" aria-label="Close chat" className="rounded p-1 hover:bg-white/15" onClick={() => { setOpen(false); setMsgs([]); setOpts([]); setForm(null); setPanel(null); }}><X className="size-4" /></button>
            </span>
          </header>
          <div className="flex-1 space-y-2 overflow-y-auto bg-subtle p-3 text-sm" aria-live="polite">
            {msgs.map((m, i) => (
              <p key={i} className={cn("max-w-[88%] whitespace-pre-line rounded-lg px-3 py-2", m.from === "bot" ? "bg-card shadow-xs" : "ml-auto bg-primary text-primary-foreground")}>{m.text}</p>
            ))}
            {panel === "contact" && ctx && <ContactPanel c={ctx.contact} onTicket={() => { setPanel(null); setForm({ issueType: "other", title: "Support request" }); setOpts([]); }} />}
            {form && <TicketForm form={form} signedIn={!!ctx?.signedIn} exam={ctx?.exam ?? null} onDone={(tid) => { setForm(null); bot([`Your request has been submitted successfully. Ticket ID: ${tid}`, "Our examination support team will review your case. You will get an email when there is an update."], ctx?.signedIn ? [{ label: "My support requests", action: { href: "/student/support" } }, MENU] : [MENU]); }} onCancel={() => { setForm(null); bot(["No problem. Anything else?"], [MENU]); }} />}
            {!!opts.length && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {opts.map((o) => (
                  <button key={o.label} type="button" onClick={() => void choose(o)} className="rounded-full border border-primary/40 bg-card px-3 py-1.5 text-left text-[13px] font-medium text-primary hover:bg-primary-soft dark:text-primary-soft-foreground">{o.label}</button>
                ))}
              </div>
            )}
            <div ref={endRef} />
          </div>
          <form onSubmit={typed} className="flex gap-2 border-t p-2">
            <label htmlFor="support-q" className="sr-only">Type your issue</label>
            <input id="support-q" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Type your issue here..." maxLength={300} autoComplete="off" className="h-9 min-w-0 flex-1 rounded-md border border-input bg-card px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
            <Button type="submit" size="icon" aria-label="Send"><Send /></Button>
          </form>
        </section>
      )}
      {!open && hint && (
        <div className="pointer-events-auto relative mr-2 flex items-center gap-2 rounded-2xl border bg-card px-4 py-2.5 text-sm font-semibold shadow-lg" data-testid="support-cloud">
          <button type="button" onClick={start} className="text-foreground">Need any help? <span aria-hidden>👋</span></button>
          <button type="button" aria-label="Hide" className="text-muted-foreground hover:text-foreground" onClick={dismissCloud}><X className="size-3.5" /></button>
          {/* Speech-bubble tail pointing at the bot */}
          <span aria-hidden className="absolute -bottom-1.5 right-6 size-3 rotate-45 border-b border-r bg-card" />
        </div>
      )}
      {!open && (
        <button
          type="button"
          onClick={start}
          aria-label="Need any help? Open student support"
          data-testid="support-open"
          className="group pointer-events-auto relative grid size-14 place-items-center rounded-full bg-gradient-to-br from-neutral-800 to-black text-white shadow-xl ring-4 ring-accent/30 transition hover:scale-105 hover:ring-accent/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <BotMessageSquare className="size-7 transition group-hover:-rotate-6" />
          {/* "Online" dot */}
          <span aria-hidden className="absolute right-0.5 top-0.5 size-3.5 rounded-full border-2 border-white bg-success" />
        </button>
      )}
    </div>
  );
}

function ContactPanel({ c, onTicket }: { c: Ctx["contact"]; onTicket: () => void }) {
  return (
    <div className="space-y-2 rounded-lg border bg-card p-3" data-testid="support-contact">
      <p className="font-semibold">SGSU CET Examination Support</p>
      <p className="text-muted-foreground">{c.name}{c.workingHours ? ` · ${c.workingHours}` : ""}</p>
      {c.available ? (
        <div className="flex flex-col gap-1.5">
          {c.phone && <Button asChild size="sm"><a href={`tel:${c.phone.replace(/[^+0-9]/g, "")}`}><Phone /> Call Administrator · {c.phone}</a></Button>}
          {c.email && <Button asChild size="sm" variant="outline"><a href={`mailto:${c.email}`}><Mail /> Email Support · {c.email}</a></Button>}
        </div>
      ) : (
        <p className="text-muted-foreground">Administrator support is currently unavailable. Please submit a support request.</p>
      )}
      <Button size="sm" variant="outline" className="w-full" onClick={onTicket}>Raise Support Request</Button>
    </div>
  );
}

const CATEGORIES: [string, string][] = [
  ["auto_submitted", "Examination automatically submitted"],
  ["incorrect_warning", "Incorrect cheating warning"],
  ["camera_detection", "Camera detection error"],
  ["microphone_detection", "Microphone detection error"],
  ["internet", "Internet connection issue"],
  ["timer", "Examination timer issue"],
  ["terminated", "Examination terminated unexpectedly"],
  ["reattempt", "Reattempt request"],
  ["login", "Login issue"],
  ["credentials", "Credentials / new password"],
  ["registration", "Registration issue"],
  ["payment", "Payment issue"],
  ["exam_link", "Examination link"],
  ["camera_microphone", "Camera or microphone"],
  ["other", "Other issue"],
];

function TicketForm({ form, signedIn, exam, onDone, onCancel }: { form: { issueType: string; kind?: "support" | "review" | "reattempt"; title: string }; signedIn: boolean; exam: Ctx["exam"]; onDone: (ticketId: string) => void; onCancel: () => void }) {
  const [issueType, setIssueType] = useState(form.issueType);
  const [description, setDescription] = useState("");
  const [extra, setExtra] = useState("");
  const [contact, setContact] = useState({ name: "", email: "", mobile: "", applicationNumber: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ ticketId: string }>("/api/support/tickets", { method: "POST", json: { issueType, kind: form.kind, description, supportingInfo: extra || undefined, ...(signedIn ? {} : { contact }) } });
      onDone(r.ticketId);
    } catch (x) {
      setErr((x as ApiError).message);
    } finally {
      setBusy(false);
    }
  }
  const inp = "h-9 w-full rounded-md border border-input bg-card px-2.5 text-sm";
  return (
    <form onSubmit={submit} className="space-y-2 rounded-lg border bg-card p-3" data-testid="support-ticket-form">
      <p className="font-semibold">{form.title}</p>
      {signedIn && exam && <p className="rounded bg-muted px-2 py-1 text-xs">{exam.examination} · {exam.applicationNumber} · {exam.date} · {exam.slot}</p>}
      {!signedIn && (
        <div className="grid gap-2">
          <input aria-label="Your name" required placeholder="Your name" value={contact.name} onChange={(e) => setContact({ ...contact, name: e.target.value })} className={inp} />
          <input aria-label="Registered email" required type="email" placeholder="Registered email" value={contact.email} onChange={(e) => setContact({ ...contact, email: e.target.value })} className={inp} />
          <input aria-label="Application number (optional)" placeholder="Application number (optional)" value={contact.applicationNumber} onChange={(e) => setContact({ ...contact, applicationNumber: e.target.value })} className={inp} />
          <input aria-label="Mobile (optional)" placeholder="Mobile (optional)" value={contact.mobile} onChange={(e) => setContact({ ...contact, mobile: e.target.value })} className={inp} />
        </div>
      )}
      <label className="block text-xs font-medium" htmlFor="sup-cat">Issue category</label>
      <select id="sup-cat" value={issueType} onChange={(e) => setIssueType(e.target.value)} className={inp}>
        {CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      <label className="block text-xs font-medium" htmlFor="sup-desc">Describe what happened</label>
      <textarea id="sup-desc" required minLength={10} maxLength={3000} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. My camera stopped working at 11:05 and the exam was submitted." className="w-full rounded-md border border-input bg-card px-2.5 py-1.5 text-sm" />
      <input aria-label="Supporting information (optional)" placeholder="Supporting information (optional)" value={extra} maxLength={1000} onChange={(e) => setExtra(e.target.value)} className={inp} />
      <p className="text-xs text-muted-foreground">Do not write your password here. A reattempt is never automatic.</p>
      {err && <p className="text-xs text-danger">{err}</p>}
      <div className="flex gap-2">
        <Button type="submit" size="sm" loading={busy} data-testid="support-submit">Submit request</Button>
        <Button type="button" size="sm" variant="outline" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}