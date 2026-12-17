import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { withInstitution } from "@/lib/branding";
import {
  ArrowRight, Atom, BadgeCheck, BookText, Brain, Building2, CalendarClock, Calculator, ChevronDown, Clock, CreditCard, FileCheck2, FlaskConical, GraduationCap,
  Handshake, Laptop, LockKeyhole, Mail, MonitorCheck, Phone, ShieldCheck, Sigma, Sparkles, Timer, Trophy, UserPlus, Users, Zap,
} from "lucide-react";
import { getSessionUser } from "@/lib/auth";
import { homeFor } from "@/lib/guards";
import { Logo } from "@/components/layout/logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Button } from "@/components/ui/button";
import { getBranding } from "@/services/system-settings.service";
import { landingInfo } from "@/services/landing.service";

const COLLABORATORS = [
  { name: "Reliance Animation", src: "/collaborators/reliance-animation.png", w: 418, h: 160 },
  { name: "Institute of Translational Health Science (iThs)", src: "/collaborators/iths.png", w: 268, h: 160 },
  { name: "International Institute of Sports & Management (IISM)", src: "/collaborators/iism.png", w: 350, h: 160 },
  { name: "International Institute of Cosmetology and Aesthetics (IICA)", src: "/collaborators/iica.png", w: 244, h: 160 },
  { name: "MSEED – Management School of Events & Experience Design, Bhavan's College", src: "/collaborators/mseed.png", w: 282, h: 108, dark: true },
  { name: "Roaring Minds", src: "/collaborators/roaring-minds.png", w: 172, h: 160 },
  { name: "Geeks of Gurukul", src: "/collaborators/geeks-of-gurukul.png", w: 529, h: 160 },
  { name: "National Restaurant Association of India (NRAI)", src: "/collaborators/nrai.png", w: 290, h: 160 },
];

const STEPS = [
  { icon: UserPlus, title: "Register free", text: "Fill in your details and choose your programme. Your Login ID and password are emailed to you right away.", note: "Takes about 2 minutes" },
  { icon: CalendarClock, title: "Log in & book a slot", text: "Pick an examination date and time slot on your dashboard. Your seat is held for 15 minutes while you pay.", note: "Live seat availability" },
  { icon: CreditCard, title: "Pay the examination fee", text: "Pay securely by UPI, debit / credit card or net banking. Your slot is confirmed and your exam link is emailed.", note: "Secure online payment" },
  { icon: Trophy, title: "Take the exam & see your result", text: "Upload your live photo and Aadhaar, then take the exam from home in your slot. Your result appears on your dashboard.", note: "Online, from home" },
];

const SUBJECTS = [
  { group: "Entrance (PCM)", items: [{ icon: Atom, name: "Physics" }, { icon: FlaskConical, name: "Chemistry" }, { icon: Sigma, name: "Mathematics" }] },
  { group: "Aptitude", items: [{ icon: Calculator, name: "Quantitative Aptitude" }, { icon: Brain, name: "Logical Reasoning" }, { icon: BookText, name: "Verbal Ability" }] },
];

const WHY = [
  { icon: GraduationCap, title: "A skills university", text: "Scope Global Skills University, Bhopal focuses on practical, career-oriented learning across technical and non-technical programmes." },
  { icon: Handshake, title: "Industry & academic partners", text: "Programmes are supported by a growing network of industry and academic collaborators." },
  { icon: Laptop, title: "Exam from anywhere", text: "Take the entrance test from home on your phone, laptop or desktop — no travel to an exam centre." },
  { icon: ShieldCheck, title: "Fair & transparent", text: "Server-timed papers, auto-save on every answer, one attempt per student and identity checks before the exam." },
];

const FAQ = [
  { q: "Who can appear for SGSU-CET?", a: "Students who are appearing for or have passed Class 12 (and college students or graduates where a programme allows it) can register. You must be at least 15 years old. The eligibility for each programme is checked when you choose it on the registration form." },
  { q: "Is registration free? How do I pay the examination fee?", a: "Registration is free. The examination fee is shown when you book your slot after logging in, along with any discount that applies. You pay online by UPI, debit / credit card or net banking, and your slot is confirmed immediately." },
  { q: "Which documents do I need?", a: "To register you only need your personal and academic details, a valid email address and mobile number. Before you start the exam, you take a live photograph with your camera and upload your Aadhaar card (masked copy). The exam cannot start until both are uploaded." },
  { q: "What device and internet do I need?", a: "You can take the exam on a smartphone, laptop or desktop. Use the latest Chrome (Safari on iPhone), Edge or Firefox, allow the camera and microphone, keep the phone charged and on a stable internet connection, and do not switch apps or tabs during the exam. Sign in 10 minutes before your slot." },
  { q: "What happens if my internet disconnects during the exam?", a: "Every answer is saved automatically and the timer runs on the server. Sign in again during your slot to continue from where you stopped — the timer keeps running while you are away." },
  { q: "Can I change my examination slot?", a: "Before paying you can choose a different slot from your dashboard. After payment, contact the CET Entrance Cell through the Help Desk on your dashboard." },
  { q: "When and where will I see my result?", a: "Your result appears on your student dashboard once it is released, and you are informed by email. Shortlisted candidates are then called for the personal interview." },
];

const serif = "font-serif";
/** SGSU logo colours as a text gradient: solid orange for the first part, then purple (no muddy middle). */
const brandGradient = "bg-gradient-to-r from-accent from-40% to-primary to-60% bg-clip-text text-transparent dark:to-primary-soft-foreground";

export const metadata: Metadata = {
  title: "Home",
};

export default async function Home() {
  const [{ moduleName }, user, info] = await Promise.all([getBranding(), getSessionUser(), landingInfo()]);
  const signIn = "/login";
  const closes = info.registrationCloses ? new Date(info.registrationCloses).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }) : null;
  const contact = info.contact?.available ? info.contact : null;

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="sticky top-0 z-30 border-b bg-card/90 backdrop-blur supports-[backdrop-filter]:bg-card/80">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" aria-label={`${withInstitution(moduleName)} home`} className="min-w-0 shrink"><Logo height={22} className="sm:hidden" /><Logo height={32} className="hidden sm:inline-flex" /></Link>
          <nav className="hidden items-center gap-6 text-sm font-medium text-muted-foreground lg:flex" aria-label="Page sections">
            <a href="#how-it-works" className="hover:text-foreground">How it works</a>
            <a href="#subjects" className="hover:text-foreground">Exam pattern</a>
            <a href="#faq" className="hover:text-foreground">FAQ</a>
            <a href="#contact" className="hover:text-foreground">Contact</a>
          </nav>
          <div className="flex shrink-0 items-center gap-2">
            <ThemeToggle />
            {user ? (
              <Button asChild size="sm"><Link href={homeFor(user.role)}>Go to dashboard</Link></Button>
            ) : (
              <>
                <Button asChild variant="outline" size="sm"><Link href={signIn}>Sign in</Link></Button>
                <Button asChild size="sm" className="hidden sm:inline-flex"><Link href="/cet/register"><Sparkles /> Register for SGSU-CET</Link></Button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* ---------------------------------------------------------------- Hero */}
        <section className="relative overflow-hidden border-b bg-card">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,var(--color-border)_1px,transparent_0)] [background-size:22px_22px] opacity-60" aria-hidden />
          <div className="pointer-events-none absolute -right-40 -top-40 size-[620px] rounded-full bg-accent-soft opacity-70 blur-3xl dark:opacity-30" aria-hidden />
          <div className="pointer-events-none absolute -bottom-48 -left-40 size-[520px] rounded-full bg-primary/10 blur-3xl" aria-hidden />
          <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 py-14 sm:px-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:py-20">
            <div>
              <p className="inline-flex items-center rounded-full border border-primary/20 bg-gradient-to-r from-accent/15 to-primary/15 px-5 py-1.5 backdrop-blur-sm"><span className={`${brandGradient} text-base font-extrabold uppercase tracking-[0.18em] sm:text-lg`}>SGSU-CET</span></p>
              <h1 className={`${serif} mt-4 text-[38px] font-bold leading-[1.08] tracking-tight text-primary sm:text-[52px] dark:text-primary-soft-foreground`}>
                Your path to SGSU <span className="text-accent">starts here.</span>
              </h1>
              <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-muted-foreground">
                The official online Common Entrance Test of Scope Global Skills University, Bhopal — for degree, engineering, management and professional skill programmes. Register free, book your slot and take the exam from home.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                {user ? (
                  <Button asChild size="lg"><Link href={homeFor(user.role)}>Continue to dashboard <ArrowRight /></Link></Button>
                ) : (
                  <>
                    <Button asChild size="lg" className="shadow-lg shadow-primary/20"><Link href="/cet/register"><Sparkles /> Register Free</Link></Button>
                    <Button asChild size="lg" variant="outline"><Link href={signIn}>Sign in to Portal <ArrowRight /></Link></Button>
                  </>
                )}
              </div>
              <ul className="mt-7 flex flex-wrap gap-2 text-xs font-medium">
                {[{ icon: Laptop, label: "Online exam from home" }, { icon: Timer, label: "Server-timed & auto-saved" }, { icon: LockKeyhole, label: "Secure & proctored" }].map(({ icon: Icon, label }) => (
                  <li key={label} className="flex items-center gap-1.5 rounded-full border bg-background px-3 py-1.5 text-muted-foreground"><Icon className="size-3.5 text-primary dark:text-primary-soft-foreground" aria-hidden /> {label}</li>
                ))}
              </ul>
              {info.open && (closes || info.minFee != null) && (
                <p className="mt-5 text-sm text-muted-foreground">
                  {closes && <>Registration closes <strong className="text-foreground">{closes}</strong></>}
                  {closes && info.minFee != null && " · "}
                  {info.minFee != null && <>Exam fee {info.discount > 0 && info.originalFee != null && <s className="mr-1">₹{info.originalFee}</s>}<strong className="text-foreground">₹{info.minFee}</strong>{info.discount > 0 && <span className="ml-1 font-semibold text-success">({info.discount}% off)</span>}</>}
                </p>
              )}
            </div>

            <div className="relative">
              <div className="relative overflow-hidden rounded-3xl border bg-muted shadow-2xl shadow-primary/15">
                <Image src="/landing/students.jpg" alt="Students on the SGSU campus" width={1200} height={896} priority className="aspect-[4/3] h-auto w-full object-cover" sizes="(min-width: 1024px) 560px, 100vw" />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" aria-hidden />
              </div>
              <div className="absolute -top-4 right-4 flex items-center gap-2 rounded-xl border bg-card/95 px-3 py-2 text-xs font-semibold shadow-lg backdrop-blur sm:right-6">
                <Zap className="size-4 text-accent" aria-hidden />
                {info.nextSlot ? <span>Next slot: <span className="text-primary dark:text-primary-soft-foreground">{info.nextSlot}</span></span> : "New exam slots announced soon"}
              </div>
              {/* SGSU CET: free registration → Login ID by email → book a slot and pay after logging in. */}
              <div className="relative mx-3 -mt-14 rounded-2xl border bg-card/95 p-4 shadow-xl backdrop-blur sm:mx-6 sm:p-5" data-testid="home-cet-card">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold">SGSU-CET Examination</p>
                  <span className="hidden text-xs text-muted-foreground sm:inline">Your application journey</span>
                </div>
                <ol className="mt-4 grid grid-cols-4 gap-1 text-center text-[11px] font-medium sm:text-xs">
                  {["Register", "Book slot", "Pay fee", "Exam & result"].map((t, i) => (
                    <li key={t} className="relative flex flex-col items-center gap-1.5">
                      {i < 3 && <span className="absolute left-1/2 top-4 h-0.5 w-full bg-border" aria-hidden />}
                      <span className={`relative grid size-8 place-items-center rounded-full text-xs font-bold ${i === 0 ? "bg-accent text-white" : "bg-primary text-primary-foreground"}`}>{i + 1}</span>
                      <span>{t}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        </section>

        <Collaborators />

        {/* ---------------------------------------------------------------- How it works */}
        <section id="how-it-works" className="scroll-mt-20 bg-card">
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
            <SectionTitle eyebrow="Candidate admission flow" title={<>How <span className={brandGradient}>SGSU-CET</span> works</>} text="Your complete entrance journey in four simple steps — all from home." />
            <ol className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map((s, i) => (
                <li key={s.title} className="group relative flex flex-col rounded-2xl border bg-background p-6 transition-all hover:-translate-y-1 hover:shadow-lg">
                  <div className="flex items-center justify-between">
                    <span className={`grid size-11 place-items-center rounded-full text-base font-bold ${i === 2 ? "bg-accent text-white" : "bg-primary text-primary-foreground"}`}>{i + 1}</span>
                    <s.icon className="size-6 text-muted-foreground/60 transition-colors group-hover:text-accent" aria-hidden />
                  </div>
                  <p className={`${serif} mt-5 text-lg font-bold`}>{s.title}</p>
                  <p className="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground">{s.text}</p>
                  <p className="mt-4 flex items-center gap-1.5 text-xs font-semibold text-primary dark:text-primary-soft-foreground"><BadgeCheck className="size-3.5" aria-hidden /> {s.note}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ---------------------------------------------------------------- Exam pattern */}
        <section id="subjects" className="scroll-mt-20 border-y bg-background">
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
            <SectionTitle eyebrow="Exam pattern" title="What the test covers" text="Class 11–12 and JEE-level entrance papers, and aptitude assessments — depending on your programme." />
            <div className="mt-10 grid gap-5 md:grid-cols-2">
              {SUBJECTS.map((g) => (
                <div key={g.group} className="rounded-2xl border bg-card p-6 shadow-sm">
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-accent">{g.group}</p>
                  <ul className="mt-4 grid gap-3 sm:grid-cols-3">
                    {g.items.map(({ icon: Icon, name }) => (
                      <li key={name} className="flex items-center gap-3 rounded-xl border bg-background px-3 py-3 text-[15px] font-medium transition-colors hover:border-accent/50 hover:bg-accent-soft/40 sm:flex-col sm:items-start sm:gap-2">
                        <Icon className="size-5 text-primary dark:text-primary-soft-foreground" aria-hidden /> {name}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ---------------------------------------------------------------- Why SGSU */}
        <section className="bg-card">
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
            <SectionTitle eyebrow="Scope Global Skills University · Bhopal" title={<>Why <span className={brandGradient}>SGSU</span>?</>} text="Skill-focused education with a simple, fair and fully online admission test." />
            <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {WHY.map(({ icon: Icon, title, text }, i) => (
                <li key={title} className="rounded-2xl border bg-background p-6 transition-all hover:-translate-y-1 hover:shadow-lg">
                  <span className={`grid size-11 place-items-center rounded-xl ${i % 2 ? "bg-accent-soft text-accent-soft-foreground" : "bg-primary-soft text-primary-soft-foreground"}`}><Icon className="size-5" aria-hidden /></span>
                  <p className={`${serif} mt-4 text-lg font-bold`}>{title}</p>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ---------------------------------------------------------------- FAQ */}
        <section id="faq" className="scroll-mt-20 border-y bg-background">
          <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
            <SectionTitle eyebrow="Candidate support" title="Frequently asked questions" text="Straight answers about eligibility, fees, documents, devices and results." />
            <div className="mt-10 space-y-3">
              {FAQ.map((f) => (
                <details key={f.q} className="group rounded-xl border bg-card px-5 py-4 shadow-sm open:shadow-md">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold [&::-webkit-details-marker]:hidden">
                    {f.q}
                    <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
                  </summary>
                  <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* ---------------------------------------------------------------- Final call to action */}
        <section className="relative overflow-hidden bg-gradient-to-br from-[#2e1252] via-primary to-[#5b2a86] text-white">
          <div className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full bg-accent/30 blur-3xl" aria-hidden />
          <div className="relative mx-auto max-w-4xl px-4 py-16 text-center sm:px-6">
            <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold"><Sparkles className="size-3.5" aria-hidden /> {info.open ? "Registrations are open" : "Admissions at SGSU"}</p>
            <h2 className={`${serif} mt-4 text-3xl font-bold sm:text-4xl`}>Ready to begin your journey at SGSU?</h2>
            <p className="mx-auto mt-3 max-w-2xl text-white/80">Register free for SGSU-CET, choose your slot and take the exam safely from home.</p>
            {!user && <AuthButtons signIn={signIn} light />}
            {user && <div className="mt-8"><Button asChild size="lg" className="bg-white text-primary hover:bg-white/90"><Link href={homeFor(user.role)}>Go to dashboard <ArrowRight /></Link></Button></div>}
          </div>
        </section>
      </main>

      <footer id="contact" className="scroll-mt-20 border-t bg-card">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <Logo height={28} />
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted-foreground">Scope Global Skills University, Bhopal — SGSU-CET. The official portal for entrance and aptitude examinations.</p>
          </div>
          <div>
            <p className={`${serif} font-bold`}>{contact?.name ?? "SGSU-CET"}</p>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              {contact?.phone && <li><a href={`tel:${contact.phone.replace(/\s/g, "")}`} className="flex items-center gap-2 hover:text-foreground"><Phone className="size-4 text-accent" aria-hidden /> {contact.phone}</a></li>}
              {contact?.email && <li><a href={`mailto:${contact.email}`} className="flex items-center gap-2 break-all hover:text-foreground"><Mail className="size-4 text-accent" aria-hidden /> {contact.email}</a></li>}
              {contact?.workingHours && <li className="flex items-center gap-2"><Clock className="size-4 text-accent" aria-hidden /> {contact.workingHours}</li>}
              {!contact && <li>Registered students can reach us through the Help Desk on their dashboard.</li>}
              <li className="flex items-center gap-2"><Building2 className="size-4 text-accent" aria-hidden /> Bhopal, Madhya Pradesh</li>
            </ul>
          </div>
          <div>
            <p className={`${serif} font-bold`}>Quick links</p>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              <li><a href="#how-it-works" className="hover:text-foreground">How it works</a></li>
              <li><a href="#subjects" className="hover:text-foreground">Exam pattern</a></li>
              <li><a href="#faq" className="hover:text-foreground">FAQ</a></li>
              <li className="flex items-center gap-2"><MonitorCheck className="size-4" aria-hidden /> Phone, laptop or desktop with camera</li>
              <li className="flex items-center gap-2"><FileCheck2 className="size-4" aria-hidden /> Live photo + Aadhaar before the exam</li>
            </ul>
          </div>
        </div>
        <div className="border-t">
          <p className="mx-auto max-w-7xl px-4 py-5 text-xs text-muted-foreground sm:px-6">© {new Date().getFullYear()} Scope Global Skills University, Bhopal · CET Entrance Cell</p>
        </div>
      </footer>
    </div>
  );
}

function SectionTitle({ eyebrow, title, text }: { eyebrow: string; title: React.ReactNode; text: string }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">{eyebrow}</p>
      <h2 className={`${serif} mt-2 text-3xl font-bold tracking-tight text-primary sm:text-[34px] dark:text-primary-soft-foreground`}>{title}</h2>
      <p className="mt-3 text-muted-foreground">{text}</p>
    </div>
  );
}

/** Register (students, SGSU CET) and Sign in (students and administrators use the same sign-in). */
function AuthButtons({ signIn, light }: { signIn: string; light?: boolean }) {
  return (
    <div className="mt-8 flex flex-wrap items-center justify-center gap-3" data-testid="home-auth-buttons">
      <Button asChild size="lg" className={light ? "bg-white text-primary hover:bg-white/90" : undefined}><Link href="/cet/register">Register <ArrowRight /></Link></Button>
      <Button asChild size="lg" variant="outline" className={light ? "border-white/40 bg-transparent text-white hover:bg-white/10 hover:text-white" : undefined}><Link href={signIn}>Sign in</Link></Button>
    </div>
  );
}

/** "Our Collaborators & Partners": logos in a slow running strip (pauses on hover; stands still for reduced-motion users). */
function Collaborators() {
  const tile = (c: (typeof COLLABORATORS)[number], hidden = false) => (
    <li key={`${c.src}-${hidden}`} aria-hidden={hidden || undefined} className={`flex h-24 w-48 shrink-0 items-center justify-center rounded-xl border px-5 py-3 shadow-sm sm:h-28 sm:w-56 ${c.dark ? "border-transparent bg-[#1a1a1a]" : "bg-white"}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={c.src} alt={hidden ? "" : c.name} title={c.name} width={c.w} height={c.h} loading="lazy" className="max-h-full max-w-full object-contain" />
    </li>
  );
  return (
    <section id="collaborators" aria-labelledby="collaborators-title" className="scroll-mt-20 border-b bg-background py-12" data-testid="home-collaborators">
      <style>{`
        @keyframes sgsu-marquee { from { transform: translateX(0) } to { transform: translateX(-50%) } }
        .sgsu-marquee { animation: sgsu-marquee 36s linear infinite; }
        .sgsu-marquee-wrap:hover .sgsu-marquee { animation-play-state: paused; }
        @media (prefers-reduced-motion: reduce) { .sgsu-marquee { animation: none; flex-wrap: wrap; justify-content: center; width: 100% } .sgsu-marquee [aria-hidden] { display: none } }
      `}</style>
      <div className="mx-auto max-w-6xl px-4 text-center sm:px-6">
        <p className="flex items-center justify-center gap-3 text-xs font-semibold uppercase tracking-[0.16em] text-accent"><span className="h-px w-8 bg-accent" aria-hidden /><Users className="size-3.5" aria-hidden /> Industry &amp; academic network<span className="h-px w-8 bg-accent" aria-hidden /></p>
        <h2 id="collaborators-title" className={`${serif} mt-2 text-2xl font-bold tracking-tight text-primary dark:text-primary-soft-foreground`}>Our Collaborators &amp; Partners</h2>
      </div>
      <div className="sgsu-marquee-wrap relative mt-8 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]">
        <ul className="sgsu-marquee flex w-max gap-5 px-2.5">
          {COLLABORATORS.map((c) => tile(c))}
          {COLLABORATORS.map((c) => tile(c, true))}
        </ul>
      </div>
    </section>
  );
}