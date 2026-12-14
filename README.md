# SGSU Smart Assessment Portal

Online examination and assessment platform for **Scope Global Skills University (SGSU), Bhopal**.
Built with Next.js 16 (App Router), TypeScript, Tailwind CSS v4, Radix/shadcn-style components, MongoDB (Mongoose 9) and Zod.

Workflow: **Local JSONL datasets → MongoDB question bank → Admin verification → exam generator → publish & share link → student signs up once → exam with autosave and a server-side timer → automatic evaluation → results, monitoring, analytics and Excel/CSV/PDF exports.**

---

## 1. Features

| Area | What it does |
|---|---|
| **Question import** | Local JSONL import from `src/data/` (preview → confirm, idempotent, change detection), CSV/JSON/JSONL upload with column mapping, optional API import (Hugging Face datasets-server) with SSRF protection, import history. |
| **Question bank** | Filters (subject, difficulty, type, source, status, images, issues), KaTeX rendering, diagram lightbox, review drawer, edit with live preview, verify/reject/archive, bulk actions. |
| **Validation** | Safe parsing of `"True"`, `"None"` and `"['images/x.png']"` (no `eval`); difficulty synonyms (Moderate→Medium, Tough/Difficult→Hard, unknown→Unclassified); answer-key checks; missing-image detection; duplicate detection by content hash. |
| **Exam generator** | 5-step wizard: exact subject counts, per-subject topics, overall and/or per-subject difficulty split (solved exactly with max-flow), sources, numerical toggle, manual selection, marking scheme, shuffling, result release, security policy. Preview with answers, replace a question, regenerate, publish. Never fabricates questions. |
| **Sharing** | Unique link (`/exam/<slug>-<random>`), copy, Web Share, QR download, close, duplicate, archive. |
| **Students** | Permanent accounts (unique Student ID), signup/login that returns to the original exam link, password reset (email or Admin-issued link), profile, dashboard, history, results. |
| **Exam workspace** | Server-authoritative timer, autosave queue (survives refresh/offline), question palette with 5 states, mark for review, clear response, keyboard shortcuts, KaTeX, zoomable diagrams, submit confirmation. |
| **Integrity** | Configurable fullscreen, tab-switch and fullscreen-exit warnings (deduplicated, 3rd confirmed violation finalises), optional camera (local preview only), microphone and relative sound level (computed in the browser, nothing recorded), accommodation requests, network events. All events are reviewable, and informational events are never treated as misconduct. |
| **Evaluation** | Idempotent finalisation (concurrent submits create one result), configurable +/− marking, subject and difficulty breakdown, timeout auto-submit, Admin finalise/reset with audit log. |
| **Admin** | Dashboard KPIs and charts, monitoring (15 s refresh), results with search/sort/filter/pagination, attempt detail, analytics, student management, settings (system status, admins, audit log). |
| **UX** | Light/dark theme (persisted), collapsible sidebar, breadcrumbs, skeletons, empty and error states, confirmation dialogs, responsive layouts, keyboard and screen-reader friendly. |

## 2. Project structure

```text
sgsu-exam-portal/
├── public/
│   ├── branding/                 # SGSU logo (light/dark variants, mark)
│   └── questions/{physics,chemistry,mathematics}/images/   # browser-safe diagrams only
├── src/
│   ├── app/                      # App Router pages + /api route handlers
│   ├── components/               # ui primitives, layout, admin, student, exam, question, charts
│   ├── data/{subject}/{train,test}.jsonl   # read-only datasets (contain answers → NOT in public/)
│   ├── data/DATASET_INFO.json    # dataset name / licence / attribution
│   ├── hooks/  lib/  models/  services/
│   └── proxy.ts                  # Next 16 "proxy" (formerly middleware): optimistic auth gate
├── scripts/                      # create-admin, import-local-questions, generate-asset-manifest, load-test
├── tests/{unit,integration,e2e}/
└── docs/TESTING_REPORT.md
```

## 3. Local setup

Requirements: **Node.js ≥ 20.19** (tested on 22) and a MongoDB server (Atlas, or local MongoDB 7/8).

```bash
npm install
cp .env.example .env.local           # then fill in the values (see §5)
npm run seed:admin                   # creates the first administrator from ADMIN_EMAIL / ADMIN_PASSWORD
npm run dev                          # http://localhost:3000
```

Sign in with the admin account, then go to **Import Questions → Local dataset → Select all → Preview import → Import**.

## 4. MongoDB Atlas configuration

1. Create a cluster (the free M0 tier is fine for evaluation). The app does not need multi-document transactions; atomicity comes from conditional updates and unique indexes.
2. **Database Access** → add a database user with *readWrite* on the app database.
3. **Network Access** → allow your IP for local development. For Vercel, allow `0.0.0.0/0` (Vercel has no fixed egress IPs) or use Vercel's Atlas integration / private networking.
4. Copy the connection string with the database name, e.g.
   `mongodb+srv://user:pass@cluster0.xxxxx.mongodb.net/sgsu_exam_portal?retryWrites=true&w=majority`
5. Indexes, including the unique indexes that enforce one attempt per exam, one result per attempt and duplicate-free imports, are created automatically on first connection.

## 5. Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `MONGODB_URI` | ✔ | MongoDB connection string including the database name |
| `AUTH_SECRET` | ✔ | 32+ random characters; keys the HMAC of session and reset tokens. Generate: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` |
| `APP_URL` | ✔ (prod) | Public base URL, used in reset links (exam links use the browser origin) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | for `seed:admin` | Initial administrator |
| `MONGODB_DNS_SERVERS` | optional | DNS used for Atlas `mongodb+srv://` lookups (default `1.1.1.1,8.8.8.8`; `off` = system DNS). Fixes `querySrv ECONNREFUSED` on some networks |
| `APPROVED_IMPORT_HOSTS` | optional | Comma-separated HTTPS hosts allowed for API import (default `datasets-server.huggingface.co`) |
| `IMPORT_API_TOKEN` | optional | Bearer token sent to approved import hosts (server-side only) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | optional | Password-reset email. Without SMTP, reset links are logged on the server and Admins can issue a reset link from **Students → student → Generate reset link**. |
| `CRON_SECRET` | optional | Protects `/api/cron/finalize-attempts` (Vercel Cron sends it as a Bearer token) |
| `MONGODB_POOL_SIZE` | optional | Connection pool size (default 10) |
| `NEXT_PUBLIC_UNIVERSITY_TIMEZONE` | optional | Default time zone for new exams and templates (default `Asia/Kolkata`) |

Secrets are only read on the server; nothing is exposed to the browser.

## 6. Dataset import

**Website (recommended):** Admin → Import Questions → Local dataset. Files in `src/data/{physics,chemistry,mathematics}/` are detected automatically; subjects with no files are shown as *Not yet imported*. The preview shows files detected, total records, valid MCQs, numerical questions, missing answer keys, missing images, duplicates, already-imported and changed records. Confirming adds valid records to the Question Bank, where they can be used in exams straight away (no separate review step). Questions with open issues are kept out of exams automatically, and an Admin can **Reject** or **Archive** any question.

**CLI (optional, e.g. for initial production seeding):**

```bash
npm run import:local -- --dry-run            # statistics only
npm run import:local                         # all files
npm run import:local -- physics/train.jsonl  # selected files
npm run import:local -- --update-existing    # apply changes from the source files
```

Imports are idempotent. Questions are identified by a content hash (subject + type + normalised text + options) plus a stable source key (file + question id + occurrence). Re-importing inserts nothing new. Changes in the source are reported and applied only when *Update existing* is chosen; a change to the answer key, text or images resets verification to *pending*.

**Adding images:** place them in `public/questions/{subject}/images/` and reference them as `images/<file>` in the dataset. `npm run build` regenerates `src/data/asset-manifest.json` so serverless functions can validate image references.

### Findings from the provided `JEE_PCM_Complete.zip` (please read)

| Finding | Count | Handling |
|---|---|---|
| Records | 2,307 (Physics 768, Chemistry 738, Maths 801) | — |
| Empty question text | 8 | Rejected (listed in import history) |
| Exact duplicate questions | 61 | Imported once |
| **Image file names shared across different source papers** | **1,296 questions** | Each source `.docx` numbered its images `image1…imageN`, and they were flattened into one folder per subject, so e.g. `physics/images/image17.png` is referenced by 18 papers but only one file survived. For example, P-20-Q7 (a circuit) currently shows a double-slit formula. These questions are flagged **“ambiguous image”** and cannot be verified until an Admin opens the review drawer, checks the diagram and ticks *“I have checked the diagram(s)…”*. **Recommended fix:** re-export the images with paper-specific folders or names and re-import with *Update existing*. |
| Missing image files (`chemistry/images/image1,10,11,12.png`) | 24 questions | Flagged; excluded from exams |
| `[IMAGE]` placeholders inside options | 66 | Flagged (option images are not in the dataset) |
| MCQs with fewer than 4 options | 482 | Flagged |
| Out-of-range answer keys (e.g. `5`) / missing keys | 316 / 127 | Flagged; never guessed |
| Unrecognised difficulty (`""`, `Easy / Moderate/ Tough`, `Modertae`) | 252 | Set to *Unclassified*; the Admin sets it while reviewing |
| Garbled legacy Hindi-font text (Kruti Dev) mixed into some questions | not auto-detected | Visible during review; edit or reject |
| **Usable immediately after review** (without curation) | **768 (577 MCQs: Physics 80, Chemistry 214, Maths 283; 191 numerical)** | Superseded by the curation policy and generated questions below |

### Curation policy and generated questions (applied by default)

The Local dataset page has **Apply curation policy (recommended)**, ticked by default (CLI: on unless `--no-curation`). With it on:

- **AI-solved answer keys (22)** and **AI-assigned difficulty (263)** come from `src/data/curation.json`, keyed by `file#question_id#occurrence`. Every such question carries a *Reviewer notes* box in the review drawer ("Answer key solved by AI reviewer — please confirm"), so an Admin still confirms it before verifying. Keys that could not be solved with certainty (placeholder text, flawed or figure-dependent questions) were not invented; those questions are removed.
- **Unusable questions are removed** rather than imported: missing or unverifiable question figures (shared image names), option images that don't exist, fewer than four options, no or invalid answer key, placeholder text. The preview lists every removed question with its reason. Solution figures that can't be verified are stripped, and the text solution is kept.
- **Original generated questions:** `src/data/{subject}/sgsu_generated.jsonl` holds 520 Easy/Medium questions per subject, and `sgsu_generated_2.jsonl` holds 160 more per subject (110 Hard, 30 Medium, 20 Easy). The Hard set is multi-step JEE Main level (friction on inclines, collisions, LCR, buffers, Nernst, Arrhenius, Bayes, skew lines, onto functions…), from `scripts/generator/hard.ts`. Together they come to 680 per subject (Class 11–12 / JEE Main level, Easy and Medium, with step solutions). They come from `npm run generate:questions` (`scripts/generator/`): seeded, parameterised templates where the **answer is computed from the same numbers shown in the question**, so the key is correct by construction. Distractors are typical mistakes (wrong formula, missed factor, sign error). There are 66 Physics, 43 Chemistry and 65 Mathematics templates spanning the syllabus. The source paper is labelled *SGSU Question Generator v1 (computed answers)*. Like everything else, they can be used in exams immediately.

Bank after a full curated import: **3,235 questions — Physics 896, Chemistry 1,136, Mathematics 1,203** (2,901 MCQs, 334 numerical), with 0 open issues.

To change the generated bank: `npm run generate:questions -- --per-subject 600 --seed 7`, then re-import.

### Aptitude subjects (added 16 Nov 2026)

Three more subjects: **Quantitative Aptitude, Logical Reasoning, Verbal Ability** (`src/data/{quantitative-aptitude,logical-reasoning,verbal-ability}/`).

- `aptitude_platform.jsonl` comes from the uploaded *aptitude-test-platform* `question_bank.json` (600 MCQs), converted by `scripts/data/convert_aptitude_platform.py`. Here is what happened to them:
  - **46 dropped**: their options were single placeholder letters.
  - **554 imported**. Currency `$` is escaped, inline "Options: A) …" stems got real options, and wrong-unit distractors (e.g. "4 workers" for a days answer) were replaced.
  - **392 of the 554 are usable in exams.**
  - **162 stay in the bank as *Rejected*, with the reason shown.** These are answers the source itself marks "requires re-solving", wrong blood relations, inconsistent coding rules, and option sets that are unrelated or repeat the same choice. An admin can fix and restore any of them.
- `sgsu_generated.jsonl` holds **545 original questions**:
  - Quant 200, Reasoning 200, Verbal 145, in Easy, Medium and Hard.
  - Numeric answers are computed from the question; verbal items come from hand-checked tables.
- Bank after a full import: **4,334 questions**, of which 4,172 are usable in exams.

### Create Examination: Quick Generate and Custom Generate

- **Quick Generate** (default): select subjects and click *Generate examination*. Everything else comes from **Admin → Default Exam Settings** (stored in MongoDB, model `ExamDefaultConfiguration`):
  - Total, duration, difficulty %, PCM and Aptitude subject presets (other combinations are split evenly), marking, pass %, shuffling, security rules, result visibility and validity days.
  - Counts use largest-remainder rounding, so they always add up to the total.
  - The exam stores a snapshot of the settings it used. Later changes never alter existing exams.
  - If the bank is short, nothing is created and the exact shortage is shown, with a switch to Custom Generate.
- **Custom Generate**: the full wizard. It **auto-saves as a draft** to MongoDB (`WizardDraft`, one per admin) while you work, and offers *Resume draft / Discard* on the next visit.

### Sharing: link and access code (QR codes removed)

- Publishing creates a permanent link and a permanent **access code** (`SGSU-XXXXXX`, crypto-random, unique index).
- Admins can copy both at any time from the exam page or **All Examinations → ⋯ → Share / Copy link / Copy exam code**. The same values are shown after refresh, logout or redeploy.
- Students can use either:
  - open the link, or
  - sign in and go to **Examinations → Have an examination code?** (also on the home page). Code lookups are rate-limited.
- Both resolve to the same exam page, so login and the one-attempt rule are enforced in one place. A student who used the link and then the code resumes the same attempt.
- Closed or expired exams accept no new attempts. Their code is kept for reference.
- QR generation, display, download and the `qrcode` package have been removed.

### Exam templates, scheduling and network recovery (added 17 Nov 2026)

- **Exam Templates** (*Examination Management → Exam Templates*, model `ExamTemplate`):
  - Save subjects and counts, difficulty, topic filters, shuffling, marking and pass %, duration, security, result settings and scheduling defaults. A template never stores questions, attempts, links or codes.
  - Start from the PCM, Aptitude or Semester example, or from blank. All values stay editable.
  - Actions: edit, duplicate, set as default, archive and restore. Archived templates are not offered for new exams.
  - **Create Examination → Create from Template**: pick a template, adjust, then *Generate examination*. The paper is drawn from the question bank and opens as a draft for review. Nothing is published without confirmation.
  - Each exam keeps `appliedTemplateSnapshot`, so later template edits never change it.
- **Scheduling**:
  - Choose *Start immediately* (open for a validity period after publishing) or *Schedule examination* (start/end date and time with a time zone, Asia/Kolkata by default).
  - Times are stored in UTC and shown in the exam's zone.
  - States: Draft → Scheduled → Active → Expired, plus Closed and Archived. They are calculated from server time on every request (no cron needed). The start API enforces the same rules, so calling it directly cannot bypass them.
  - *Exam Details → Schedule & availability → Edit schedule* changes the window. A start time can no longer move once the exam has opened. Link and code never change.
  - **Attempt deadline policy**: by default, a student who starts before the end time gets the full duration. With **Hard end time** on, attempts end at the end time.
  - Students who opened an exam get in-app notices on their dashboard: upcoming, available, closing soon and expired.
- **Network recovery**:
  - Every answer change gets a client sequence number and is queued on the device (`localStorage`, owner-checked, no answer keys) until the server confirms it.
  - The server ignores older or duplicate updates and uses optimistic concurrency (`serverRevision`), so retries and out-of-order requests cannot overwrite a newer answer.
  - On reconnect, `POST /api/attempts/[id]/sync` verifies the session, applies queued changes and returns the authoritative status, deadline, answers and warnings.
  - Refresh or reopen restores the same attempt, answers, question and timer.
  - A Submit made while offline stays *pending* and is sent once the connection returns.
  - Network loss is never counted as a warning.

The dataset's licence is not stated in the provided files. `DATASET_INFO.json` records this, and each question keeps its original source paper in `originalSource`.

## 7. Scripts

| Command | Description |
|---|---|
| `npm run dev` / `npm run build` / `npm start` | Develop / production build (generates the asset manifest) / serve |
| `npm run lint` · `npm run typecheck` | ESLint (flat config) · `tsc --noEmit` |
| `npm test` | Vitest unit + integration tests; integration tests need MongoDB at `MONGODB_TEST_URI` (default `mongodb://127.0.0.1:27017`) and create and drop their own databases |
| `npm run test:e2e` | Playwright against `next start` on port 3100 with database `sgsu_e2e` (dropped at start). Set `CHROME_PATH` if Chrome is not at `/usr/bin/google-chrome`; run `npm run build` first. |
| `npm run seed:admin` · `npm run import:local` | CLI admin creation · CLI dataset import (`--dry-run`, `--no-curation`, `--show-removed`) |
| `npm run generate:questions` | Regenerates the generated question files for all six subjects (PCM files are byte-for-byte stable) |
| `python3 scripts/data/convert_aptitude_platform.py <question_bank.json> src/data` | Re-converts the external aptitude bank with the review rules |
| `npm run load-test` | `BASE_URL=… EXAM_TOKEN=<share token> STUDENTS=50 npm run load-test` |

## 8. Production build & Vercel deployment

1. Push the repository to GitHub, then **Vercel → New Project → Import**. The framework preset is detected as Next.js.
2. Add the environment variables from §5 (Production and Preview). `APP_URL` = your Vercel domain.
3. Deploy. `next.config.ts` traces `src/data/**` into the import routes, and `prebuild` writes the image manifest. Datasets are read-only; nothing writes to the filesystem at runtime.
4. After the first deploy: run `npm run seed:admin` locally against the production `MONGODB_URI` (or temporarily set the env vars and run it once), sign in, and import the local dataset from the Admin UI.
5. **Cron:** `vercel.json` schedules `/api/cron/finalize-attempts` daily, which is valid on the Hobby plan. Expired attempts are also finalised lazily whenever monitoring, results or the attempt itself is loaded, and the student's browser auto-submits at zero. On Pro you can change the schedule to `*/5 * * * *`.
6. Limits to know: Vercel request bodies are capped at about 4.5 MB, so the upload UI accepts files up to 4 MB (use the CLI for larger files). Long imports declare `maxDuration = 60`.
7. Camera, microphone and fullscreen need HTTPS (Vercel provides it). `Permissions-Policy` allows them only for this origin.

## 9. Security notes

- Passwords: bcrypt (cost 11). Sessions: random 256-bit tokens in `httpOnly`, `SameSite=Lax`, `Secure` (prod) cookies, stored only as HMAC-SHA256 hashes, 14-day expiry, revoked on password reset or account disable.
- Every API route checks role and ownership on the server (`requireAdmin` / `requireStudent` plus attempt ownership). `proxy.ts` is only an optimistic redirect.
- Answer keys live in `answerKeySnapshot`, which student endpoints never select; they are released only through the result endpoint after the configured release.
- Rate limits (MongoDB-backed, so they work across serverless instances): login 10/15 min per email+IP, signup 20/h per IP, password reset 10/h per IP. They rely on `x-forwarded-for`, which Vercel sets; behind another proxy, make sure it overwrites that header.
- API import: HTTPS only, approved hosts only, no IP literals, credentials or custom ports, DNS results checked against private ranges, redirects not followed, 15 s timeout, 10 MB cap. The host allowlist also mitigates DNS rebinding.
- CSV exports escape formula injection. PDF/Excel are generated server-side.
- Proctoring is browser-based and **not foolproof**. Events are technical signals for human review. No video or audio is recorded or uploaded, and no biometrics are used.

## 10. Design decisions

- **Exam versions:** generating a paper creates a new version with frozen `ExamQuestion` snapshots; publishing freezes it, so later question-bank edits never change a live exam.
- **One attempt:** partial unique index on `(examId, studentId)` where `isCurrent = true`. Admin reset flips the old attempt to `isCurrent: false` (kept for audit, its result marked `superseded`).
- **Deadline:** `min(start + duration, exam end)`, with a 5-second grace for in-flight autosaves.
- **Question shuffling** happens within subject sections (Physics → Chemistry → Mathematics); option shuffling is per attempt, and option ids are the original indices.
- **Warning coalescing:** a unique `clientEventId` makes delivery idempotent, and a 2-second window counts one browser action (e.g. tab switch + fullscreen exit) as a single warning. Refreshing the page is not a violation.

## Update — 19 Nov 2026: SGSU CET Entrance Examination system

- **Safe Exam Browser removed** completely (settings, `.seb` files, checks, routes, UI). Exams run in normal browsers; camera, microphone, fullscreen, tab-switch warnings, watermark, autosave and auto-submit are unchanged.
- **Create Examination** has two tabs: **Normal Examination 🔒** ("This has been locked by the company", also enforced in the create / quick-generate / duplicate APIs) and **Entrance Examination** (default) with the complete existing builder (Quick Generate, templates, Custom Generate). The lock is `SystemSettings.normalExamCreationLocked` (default `true`). Existing exams keep working.
- **Entrance setup** (on the exam page of an entrance draft): Technical / Non-Technical, eligible courses, academic categories, exam date range, registration window, slots (add / remove / edit / capacity, applied to every date, validated against the duration), fee, reminder hour, freeze durations. **Generate slot-wise papers** creates one paper per date × slot with the existing generator, avoiding questions used by earlier slots; a shortage is reported and reuse needs explicit approval (overlap shown per slot). **Publish** publishes every slot paper. Camera, fullscreen and microphone are always on for entrance exams. Courses and registration are for 12th-passed students.
- **Sidebar → Entrance Examinations:** CET Dashboard (entrances, slots, seats, attempts, links to paper / monitor / results per slot), Student Registrations (filters, payment, account, Login ID, credential-email status, email log, exam status, admit card, *Resend* new credentials, CSV / Excel), Course Management (courses, codes, Technical / Non-Technical, branches, eligible qualifications; 10 courses seeded once).
- **Public registration** `/cet/register`: personal, academic (12th / college / graduate), preferred course → branch, automatic Technical / Non-Technical track, eligible exam, bookable slots (server time, seats), review, then `/cet/pay/<token>`. Seats are reserved atomically for 15 minutes; failed / cancelled payments release them.
- **Mock payment** (`PAYMENT_MODE=mock`; on a production build only with `MOCK_PAYMENTS_ALLOWED=true`). Success: slot confirmed, account activated, Login ID `SGSUCET<year><no.>`, single-use temporary password (hash only, 72 h, change forced at first login), personal examination link (hash only), admit card, credentials email. Repeated requests never activate twice.
- **Emails** are logged in `emailnotifications` (type, subject, status, failure reason, retries) — never passwords or links. Exam-day reminder: `GET /api/cron/cet-reminders` (Bearer `CRON_SECRET`; Vercel cron 08:00 IST), one per registration.
- **Examination link** `/cet/exam/<token>`: schedule and live countdown on server time (Upcoming / Reporting Open (10 min before) / Live / Completed / Expired); nothing personal before sign-in; *Verify & Continue* with registered name + Login ID + password (one generic error, rate-limited); readiness check (camera + microphone); entry only while live. Slot papers can only be started by the student who booked that slot.
- **Score email:** as soon as the result is visible on the portal (by default when the slot ends), every student who appeared gets "SGSU CET – Your Examination Score" (score and percentage only; answers are never shown to CET students). Sent by `GET /api/cron/cet-reminders` (Bearer `CRON_SECRET`) — schedule it **every 5 minutes** (the email then arrives within 5 minutes) (Vercel Pro cron `*/5 * * * *`, or a free external scheduler such as cron-job.org; the Vercel Hobby plan only allows daily crons). Exam submission and admin / student page visits also trigger it.
- **Login** accepts email or Login ID. Student dashboard shows *My Application / My Examination* with admit card download.
- **Entrance warning policy:** 1st violation warning · 2nd 15-minute screen freeze · 3rd warning · 4th 20-minute freeze · 5th termination (answers kept, admin can review/restore). During a freeze questions are hidden and answers cannot change (server-enforced); the timer keeps running. Every slot paper ends at its slot end time (hard end): attempts are submitted automatically then.

## Update — November 2026

**UI.** Poppins font; difficulty colours Easy green / Medium yellow / Hard red; orange accents; "Examination" terminology; configurable module name (default "HCSO Examination", Settings → System Settings); reorganised navigation.

**Coding bank (Coding subject).** `src/data/coding/sgsu_coding_verified.jsonl` holds 1,000 original multiple-choice questions across 12 topics (Easy 300 / Medium 400 / Hard 300). Every answer key was machine-verified: output questions by compiling and running the program (Python 3, GCC C11, G++ C++17, OpenJDK), complexity questions by measuring operation counts, debugging questions by running each option against tests. Regenerate with `python3 scripts/coding/build.py`; re-check with `python3 scripts/coding/reverify.py`. Report: `docs/CODING_BANK_REPORT.json`. Admin page: Question Management → Coding Questions (coverage, filters, JSONL/CSV export, AI drafts).

**AI drafts (optional).** Set `AI_PROVIDER` (`anthropic` or `openai`), `AI_API_KEY` and optionally `AI_MODEL`. Drafts are stored as pending and are never used in an examination until an administrator verifies them.

**Repeat control.** Exam wizard / Quick Generate defaults: skip questions used in other papers during the last N days (optionally only papers for the same branch/year/semester). If too few remain, generation stops with: "Not enough eligible unique questions are available for the selected examination configuration."

**Branches, years, semesters.** Academic Management → Branches (add, edit, deactivate, import list). Students choose branch, year and semester at sign-up or on their profile; the examination cell confirms profiles (Students page → select → Confirm academic profiles). Examinations can be open to all or assigned to branches/years/semesters/sections; eligibility is enforced on the server, so a link or access code does not admit a non-matching student.

**Question types.** Single-correct (3 or 4 options), multiple-correct (exact or partial marking, chosen per examination), numerical (decimals, negatives, scientific notation, tolerance) and paragraph-based questions (questions sharing a passage stay together in the paper). Manual editor: Save as draft / Save & add another / Save & verify. Sample upload files: `public/samples/` (Question Management → Sample Formats).

**Question Contributors.** Admin → Contributors creates contributor accounts. Contributors (sign in at `/login`, land on `/contributor`) can add, upload and edit their own questions; everything they submit waits in the admin's verification queue and is never used in an examination until verified.

### Math tools in the question editor
- **Math keyboard:** the "Math keyboard" button above the question text opens a MathLive field (fractions, powers, roots, Greek letters, integrals, matrices). "Insert" puts the formula at the cursor as `$…$` (or `$$…$$` for a display formula) in the question, an option or the explanation, whichever field was last focused. MathLive fonts are copied to `public/vendor/mathlive` by `postinstall`.

### Security settings (grouped)
The wizard's security step is grouped into **Browser** (fullscreen, tab visibility, focus-loss warnings, maximum warnings), **Camera** (preview only, 2-second first reminder, optional head-direction notes), **Microphone** (mic required, sound level), **Network** and **Submission**.
- **Focus loss:** when enabled, switching to another window counts as a warning, like leaving the tab.
- **Head direction:** with the camera on, a head turned left/right or out of frame for the configured seconds is logged as an informational note for the reviewer. It never counts as a warning or submits the exam. Nothing is recorded.
- **Audio status:** students see "Microphone Active / Disconnected" and "Audio Level Normal / High Background Audio Level".
- **Network policy:** `resume` (default; the student continues after reconnecting) or `auto_submit`: if no heartbeat arrives for the grace period (default 90 s, minimum 45 s), the attempt is submitted with the answers saved so far (reason "network disconnected"). The exam start page states the policy to students.

### Dashboard in plain language
Every dashboard and analytics chart has plain axis names, the value printed on each bar, and a one-line takeaway below it (for example "Best subject: Physics (72%). Needs the most attention: Chemistry (48%)."). The admin dashboard opens with an "At a glance" summary, and long exam names are shown as horizontal bars so they stay readable. Each chart can still be switched to a table.

**Not included:** code-writing (programming) questions were dropped on request. Exams use multiple-choice (single or multiple correct) and numerical questions only.

### Update — 17 Nov 2026 (evening)
- **Built-in questions load automatically.** The first time an administrator opens the dashboard or Question Bank, every question set in `src/data/` (including the 1,000 Coding & DSA MCQs) that is not in the bank yet is imported. Set `AUTO_IMPORT_BUNDLED=false` to turn this off. The "Local dataset" tab was removed; `npm run import:local` still works from the command line.
- **No separate verify step for admin imports.** Clean questions imported by an administrator are Verified straight away. Questions with a problem (for example a missing answer key), contributor uploads and AI drafts still wait for review.
- **Diagrams in the editor.** "Upload diagram" for the question and the solution (PNG/JPG/WebP/GIF, up to 2 MB). Images are stored in MongoDB (`QuestionImage`) and served from `/api/images/<id>`, so they work on serverless hosting too.
- **Simpler screens.** Coding & DSA lives inside the Question Bank. There is one "Create Examination" menu item (Quick, Template and Custom are inside it). Sample formats (view and download) are on the Import page. Branch form: program, code and name only. The default module name is "SGSU Examination Cell".

## Update — 18 Nov 2026 (6)

- **Background sound:** microphone opened with automatic gain and noise suppression (quiet laptop microphones now pick up speech; steady fan noise is removed); slightly more sensitive (about 6 dB above the room); a small live level meter next to the microphone status. A restarted microphone replaces the previous sound check (no duplicate loop).
- **Bluetooth earphones (wired allowed):** before starting an exam that uses the microphone, connected Bluetooth earphones / earbuds / headsets (recognised by device name) block the start until disconnected; connecting one during the exam is a warning in the shared count. Detection is by name only, so an unnamed device may not be recognised.
- **Add Questions (sidebar):** one item with two tabs — Manually (the existing form) and Import questions.
- **Tests:** a smoke test opens every admin and student page and fails on any browser or server error; dialogs are checked when opened several times.

## Update — 18 Nov 2026 (5)

- **Students page:** tabs All / 12th Passed / 1st–4th Year / Details missing with counts; report cards (students, took an exam, attempts, average) for the chosen group and filters; branch, 12th passing-year and confirmation filters; roll / enrollment, category, branch and year columns; export (Excel / CSV) follows the group; student page shows category, roll no., branch / year or 12th year; **delete** one or many students (with their attempts and results; students in the middle of an exam are skipped; audited).
- **Head turns:** looking left / right for more than 2 seconds counts; the first 3 are reminders ("Reminder 1 of 3" …); from the 4th each is a warning in the shared limit.
- **Background sound:** talking or loud sound for 3+ seconds above the room level; the first 3 are reminders; from the 4th each is a warning in the shared limit (at least 20 seconds between two). Counted on the server. Microphone status is now at the top of the side panel.
- **Monitoring page:** stat cards four per row so every label is readable.
- **Rankings (sidebar):** every exam with its topper; open one for the full ranking (rank, name, roll no., category, branch / year, marks, %, result) with filters (search, 12th / 1st–4th Year, branch, pass / fail). Ranks stay overall when filtered; equal marks share a rank. Downloads: PDF, Word, Excel, CSV.
- **Exam results:** Rank column and a "Top performers" card (click → attempt details). Downloads now include Word.
- **Show ranking to students (Yes / No, default No)** in Quick, Custom and Template: after the exam closes students see "Your rank: X of N" and the ranking list.
- **Students page downloads:** PDF and Word added (Excel / CSV already there), following the chosen group.
- **All Examinations:** larger tabs; column headings stay visible while rows scroll; subjects shown as compact tags.
- **Math keyboard:** Insert works every time the dialog is opened (it previously stayed disabled on the second opening).

## Update — 18 Nov 2026 (4)

- **Fullscreen rule:** leaving fullscreen hides the questions behind a solid screen with a warning and a 10-second countdown (`security.fullscreenGraceSeconds`, default 10). Not back in time → submitted (`fullscreen_not_restored`, checked on the server against the stored exit time).
- **Answer key:** hidden by default. Quick Generate asks "Show answer key to students?" (No / Yes) and, for Yes, when (after the exam closes / right after submission / when the admin releases).
- **Student Dashboard:** "Live Examinations" cards for the student's category; Enter Examination asks for the exam code.
- **Background sound:** detection fixed (audio context resumed after the first click, threshold relative to the room level, short pauses in speech no longer reset it). Logic in `src/lib/exam/sound-detector.ts` with unit tests.
- **Branches:** 14 standard B.Tech branches are added once (CSE, CSE-AIML, CSE-DS, CSE-CY, AIDS, IT, ECE, EE, EEE, ME, CE, CHE, BT, MTE); deleted ones are not re-created.
- **Branding:** clearer Geeks of Gurukul logo, shown larger; full Scope Global Skills University logo in the sidebar, exam header and watermark. Watermark shows "Name: …", roll / enrollment number and exam code.
- **Removed:** the "Coding & DSA tools" button on the Question Bank page.

## Update — 18 Nov 2026 (3): banks, quick difficulty, head turns, math keyboard

- **Bank names:** "Core Question Bank" (was Database) and "TNP Custom Question Bank" (was Training & Placement).
- **Add question:** first choose the bank; TNP needs Technical / Non-Technical, then a matching subject. Saved TNP questions appear in the TNP bank.
- **Quick Generate:** order is Name → Examination For → Question bank (TNP: Technical / Non-Technical) → Subjects → Counts → Difficulty. Easy / Medium / Hard start at 0 and must be chosen by the admin (they must add up to the total).
- **Timings:** Proctored profile is 5 s camera, 5 s microphone, 30 s internet. Saved defaults and exams that have not finished yet are moved to these values once.
- **Results:** released after the exam closes by default (can still be changed per exam).
- **One warning count:** fullscreen, tab, window focus and face-not-visible share the limit (3). **Head turns:** 1–4 are reminders (the 4th says the next one counts); from the 5th each is a warning. Counted on the server.
- **Watermark:** student name, roll / enrollment number (if any), exam code and the GoG × SGSU logos.
- **Math keyboard:** stays open while typing; tabs for Numbers, Symbols, Calculus, Functions, Sets & Logic, Physics, Chemistry, ABC, Greek. Runs fully inside the portal (no API).
- **Removed:** equation-from-image (needed an external API).
- **Exam start page:** shorter, titled rules; full-width permission buttons; camera preview above its status list.

## Update — 18 Nov 2026 (2): 12th Passed / College examinations and exam-code entry

**Sign-up.** "Academic Category" with exactly two options:
- **12th Passed** — 12th passing year (required); school name and roll number optional.
- **College Student (1st–4th Year)** — enrollment number, Branch (from Academic Management → Branches) and Current Year 1–4 required; college name and admission year optional. No semester.
Stored on the user as `academicCategory`, `passingYear12`, `academicProfile.{category, branchId, academicYear}`.

**Creating an examination** (Quick Generate, Custom, From Template): field 1 *Examination Name*, field 2 *Examination For* (12th Passed / College Student). College needs Branch and Academic Year; Semester is optional and only shown on the card. Stored in `exam.audience.{category, branchIds, years, semesters}`. Older exams keep `category: "any"` and their old rules.

**Visibility (server-side).** Student Portal → Examinations → *Available Examinations* lists only LIVE exams: 12th-passed students see 12th-passed exams; college students see exams for their branch **and** year. **Semester never restricts.** No code or link token is ever in this list (`GET /api/student/exams/live`).

**Entry.** *Enter Examination* opens a dialog asking for the exam code. `POST /api/student/exams/:id/enter` checks the code belongs to THIS exam, login, category/branch/year, live status and the one-attempt rule, then opens the instructions page. Messages: invalid code / "no longer available" / "not assigned to your academic category". The secure link (`/exam/<token>`) is an alternative to the code and applies the same checks after sign-in; a plain exam id opens nothing. Admin exam page: **Copy Exam Code** and **Copy Examination Link**.

**Existing students** without a category see a one-time "Complete your academic details" card. After that, category/branch/year changes are made only by the examination cell (audited with before/after values).

**Violation timings (proctored default):** camera or microphone off → 5 s, internet lost → 30 s; camera "face not visible" warnings count in the same 3-warning limit as tab/fullscreen. Older saved defaults that were never edited move to these values automatically.

## Update — 18 Nov 2026: GoG × SGSU, Training & Placement bank, security profiles

### Features completed
- **Geeks of Gurukul × SGSU branding.** The official GoG logo (supplied by the organisation, `public/branding/gog-logo.png`) appears beside the SGSU logo in the sidebar, login/sign-up, landing page, exam start page and exam header. System Settings → Branding can replace it with another official file (stored in MongoDB) or return to the original. Excel report headers read “Geeks of Gurukul × Scope Global Skills University”.
- **Student-specific watermark.** Repeated diagonal pattern over the question area with the GoG and SGSU marks, “SGSU | GEEKS OF GURUKUL”, the student's own enrollment number (portal student ID if none) and the exam code. `pointer-events: none` (never blocks clicks), low opacity (readable in light and dark). The notice “Examination content is personalized and must not be shared.” is shown. It identifies the account a screenshot came from; it cannot stop screenshots, photos or AI tools.
- **Centralised Examination Defaults with security profiles** (Settings → Examination Defaults): Proctored, Standard and Practice profiles, each grouped into Camera, Microphone, Browser rules, Network/attempts/students. Stored in MongoDB (`ExamDefaultConfiguration.profiles`, `defaultProfile`, `defaultBanks`, `settingsVersion`); initialised once, never overwritten. New exams copy the chosen profile (snapshot + `securityProfile` + `settingsVersion`); later edits never change existing exams or running attempts. The exam wizard only lets the admin *choose* a profile and shows a read-only summary (rule vs alert-only); thresholds are edited only in Settings.
- **Initial Proctored profile:** camera, face presence, head left/right notes, microphone + background audio, fullscreen, tab and focus monitoring, 2 s initial alert, 3 s sustained alert, 3 confirmed warnings, network auto-submit after 60 s, camera / microphone auto-submit after 10 s off, watermark, one attempt, verification optional.
- **Camera / microphone turned off.** The browser reports a stopped stream (never silence) with every heartbeat; the server keeps its own clock and finalises after the grace period (`camera_disconnected` / `microphone_disconnected`), also from the scheduled reconciliation if the browser goes quiet. Students see “Camera Disconnected – please turn it back on…” with a countdown. Admins can **Restore** an attempt ended by a network, camera or microphone failure from the monitoring page: same attempt, saved answers kept, remaining time given back, earlier result withdrawn.
- **Alerts vs warnings.** Face, head direction and audio produce reminders and informational events only (“No Face Detected. Please sit properly.”, “Please face the examination screen.”, “Please keep your face within the camera frame.”, “Background Audio Detected.”, “Please reduce background noise.”). Only fullscreen exit, tab hidden and focus loss count toward the single warning counter. Audio alerts use an adaptive baseline.
- **Student verification is optional** per profile (default off). Restricted exams still require a matching branch/year/semester; authentication, schedule, link/code and one-attempt rules are unchanged.
- **Training & Placement Question Bank** (sidebar → Question Banks): Technical / Non-Technical tabs, subject → topic groups with Easy/Medium/Hard counts, each question with options, correct answer, explanation, difficulty, topic and source file. Upload Word (.docx), Excel (.xlsx), CSV, JSON or JSONL (several at once): category from the file name (Non-Tech checked before Tech; Physics/Chemistry/Maths/PCM/JEE → Non-Technical), subject/chapter/topic and difficulty per question, answer keys read from text or tables (a “working” column becomes the explanation), figures attached, reading passages kept together, duplicates skipped. No approval step: questions with an answer are exam-ready at once; questions without a reliable answer stay out of scored exams. With `AI_PROVIDER`/`AI_API_KEY` set, missing answers, topics and difficulty are refined by AI; an AI answer is saved only when an independent second solve agrees (“Solve with AI” button for stored ones). Without AI, rule-based classification is used.
- **Bundled papers.** The six supplied papers (`src/data/placement/`) load automatically on the administrator's first visit: 569 questions (100 Technical, 469 Non-Technical). Answer keys from the files are used unchanged. `JEE_100_Questions_PCM.docx` had no key: its answers and explanations were worked out by Claude while preparing the portal (`src/data/placement/answer-overlays/`), with numerical checks for Q68, Q71, Q72 and Q91. Four of its questions had no single correct option (Q37, Q70, Q71, Q99); one option in each was corrected so exactly one option is right, and this is recorded on the question. `JEE_100_Questions_PCM_1.docx` is identical to it and was not bundled twice.
- **Exam generation from both banks.** Quick and Custom Generate can use the database bank, the Training & Placement bank (Technical / Non-Technical) or both; only answer-complete questions are used; the same text is never picked twice across banks; real shortages are reported.
- **Quick Generate**: examination name (required), subjects, per-subject counts, Easy/Medium/Hard counts (must add up), question banks; everything else comes from Settings. **Examination name** is required in the wizard as well; the exam keeps its own internal ID.
- **Exam preview** shows the question banks, profile, settings version and the full applied security table.

### Models / APIs
- Models: `Question` (+`bank`, `placementCategory`, `answerStatus`, `answerSource`, `topicConfidence`; new subject “Computer Science”), `Exam` (+security fields, `securityProfile`, `settingsVersion`, `selection.banks`, `selection.placementCategories`), `ExamDefaultConfiguration` (+profiles), `Attempt` (+`deviceOff`, `remainingMsAtFinalize`, restore fields), `SystemSettings` (+`gogLogoPath`), `QuestionImage`.
- APIs: `POST /api/admin/placement/upload`, `PATCH /api/admin/placement/questions/[id]`, `POST /api/admin/placement/resolve`, `POST /api/admin/exams/[id]/attempts/[attemptId]/restore`, `POST|DELETE /api/admin/settings/logo`; `PATCH /api/attempts/[id]/answers` accepts `devices`; question list/stats accept `bank`, `placementCategory`, `answerStatus`.

### Limitations (honest)
- Rule-based topic/difficulty classification is approximate (about 20% of questions get a general topic such as “General Verbal Ability”); configure AI for finer results. Difficulty is an estimate and editable.
- Camera/microphone/face/audio checks run in the browser and can be wrong in poor light or noisy rooms; they are alerts, not proof. Browser pages cannot block screenshots, other devices, screen recorders or AI assistants.
- Automated camera/microphone tests use simulated devices; check on real devices before an official exam.
