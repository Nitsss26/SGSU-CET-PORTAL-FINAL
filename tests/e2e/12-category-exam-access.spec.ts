import { expect, test, type APIRequestContext } from "@playwright/test";
import { adminRequest, login, publishExamViaApi } from "./helpers";

const S = Date.now().toString(36).toUpperCase();
let seq = 0;

async function signup(request: APIRequestContext, email: string, extra: Record<string, unknown>) {
  seq++;
  const r = await request.post("/api/auth/signup", {
    headers: { "x-forwarded-for": `10.77.${seq}.9` },
    data: { fullName: `Cat ${seq}`, email, mobile: "9876543210", password: "Student@123", confirmPassword: "Student@123", ...extra },
  });
  expect(r.status(), await r.text()).toBe(201);
}

test.describe.serial("12th Passed / College examinations: visibility and exam-code entry", () => {
  const ex: Record<string, { id: string; token: string; code: string }> = {};
  const emails = { s12: `s12.${S}@e2e.sgsu`.toLowerCase(), cse1: `cse1.${S}@e2e.sgsu`.toLowerCase(), it1: `it1.${S}@e2e.sgsu`.toLowerCase(), cse2: `cse2.${S}@e2e.sgsu`.toLowerCase() };

  test("setup: branches, exams and four controlled students", async ({ browser }) => {
    const admin = await adminRequest(browser);
    const mk = async (name: string, code: string) => {
      const r = await admin.request.post("/api/admin/branches", { data: { name, code, program: "B.Tech", durationYears: 4, semestersPerYear: 2 } });
      expect(r.status(), await r.text()).toBe(201);
      return (await r.json()).branch.id as string;
    };
    const cse = await mk(`CSE ${S}`, `C${S}`.slice(0, 10));
    const it = await mk(`IT ${S}`, `I${S}`.slice(0, 10));
    const pub = async (key: string, title: string, audience: Record<string, unknown>) => {
      const e = await publishExamViaApi(admin.request, { title: `${title} ${S}`, audience, settings: { security: { fullscreen: false } } });
      const d = await (await admin.request.get(`/api/admin/exams/${e.id}`)).json();
      ex[key] = { ...e, code: d.exam.accessCode };
    };
    await pub("t12", "12th Passed Exam", { category: "12th_passed" });
    await pub("c1s1", "First Year CSE Semester 1", { category: "college", branchIds: [cse], years: [1], semesters: [1] });
    await pub("c1s2", "First Year CSE Semester 2", { category: "college", branchIds: [cse], years: [1], semesters: [2] });
    await pub("it1", "First Year IT", { category: "college", branchIds: [it], years: [1] });
    await pub("c2", "Second Year CSE", { category: "college", branchIds: [cse], years: [2] });
    // A college exam without branch/year is refused by the server.
    expect((await admin.request.post("/api/admin/exams", { data: { title: "Bad college", durationMinutes: 30, totalQuestions: 3, startDate: new Date().toISOString(), endDate: new Date(Date.now() + 3_600_000).toISOString(), subjectDistribution: [{ subject: "Physics", count: 3 }], audience: { category: "college" } } })).status()).toBe(422);
    const ctx = await browser.newContext();
    await signup(ctx.request, emails.s12, { academicCategory: "12th_passed", passingYear12: 2025 });
    await signup(ctx.request, emails.cse1, { academicCategory: "college", enrollmentNumber: `CS1${S}`, branchId: cse, academicYear: 1 });
    await signup(ctx.request, emails.it1, { academicCategory: "college", enrollmentNumber: `IT1${S}`, branchId: it, academicYear: 1 });
    await signup(ctx.request, emails.cse2, { academicCategory: "college", enrollmentNumber: `CS2${S}`, branchId: cse, academicYear: 2 });
    // College sign-up without branch / year is rejected.
    const bad = await ctx.request.post("/api/auth/signup", { headers: { "x-forwarded-for": "10.77.200.9" }, data: { fullName: "No branch", email: `nb.${S}@e2e.sgsu`.toLowerCase(), mobile: "9876543210", password: "Student@123", confirmPassword: "Student@123", academicCategory: "college", enrollmentNumber: `NB${S}` } });
    expect(bad.status()).toBe(422);
    await ctx.close();
    await admin.close();
  });

  const visible = async (request: APIRequestContext) => ((await (await request.get("/api/student/exams/live")).json()).exams as { title: string }[]).map((e) => e.title.replace(` ${S}`, "")).filter((t) => !t.startsWith("E2E")).sort();

  test("each student sees only the matching live examinations (semester never hides one)", async ({ browser }) => {
    const see = async (email: string) => {
      const ctx = await browser.newContext();
      await ctx.request.post("/api/auth/login", { data: { email, password: "Student@123" } });
      const v = await visible(ctx.request);
      const raw = JSON.stringify(await (await ctx.request.get("/api/student/exams/live")).json());
      for (const e of Object.values(ex)) {
        expect(raw).not.toContain(e.token);
        expect(raw).not.toContain(e.code);
      }
      await ctx.close();
      return v;
    };
    expect(await see(emails.s12)).toContain("12th Passed Exam");
    expect((await see(emails.s12)).filter((t) => /Year/.test(t))).toEqual([]);
    expect(await see(emails.cse1)).toEqual(["First Year CSE Semester 1", "First Year CSE Semester 2"]);
    expect(await see(emails.it1)).toEqual(["First Year IT"]);
    expect(await see(emails.cse2)).toEqual(["Second Year CSE"]);
  });

  test("the student Dashboard lists live examinations; Enter Examination asks for the code and opens the instructions", async ({ page }) => {
    await login(page, emails.cse1, "Student@123");
    await page.goto("/student");
    const live = page.getByTestId("dashboard-live-exams");
    await expect(live).toContainText(`First Year CSE Semester 1 ${S}`);
    await expect(live).not.toContainText(`Second Year CSE ${S}`);
    await live.getByTestId("live-exam-card").filter({ hasText: `First Year CSE Semester 1 ${S}` }).getByTestId("enter-exam").click();
    await expect(page.getByRole("dialog")).toContainText("Enter Exam Access Code");
    await page.getByPlaceholder("Enter Exam Code").fill(ex.c1s1.code);
    await page.getByRole("button", { name: "Verify & Continue" }).click();
    await page.waitForURL(new RegExp(`/exam/${ex.c1s1.token}$`));
    await expect(page.getByText("I have read and understood the instructions")).toBeVisible();
  });

  test("Enter Examination opens the code dialog; wrong code is refused; right code opens the instructions", async ({ page }) => {
    await login(page, emails.cse1, "Student@123");
    await page.goto("/student/exams");
    const card = page.getByTestId("live-exam-card").filter({ hasText: `First Year CSE Semester 2 ${S}` });
    await expect(card).toContainText("LIVE");
    await expect(card).toContainText("Semester 2");
    await card.getByTestId("enter-exam").click();
    await expect(page.getByRole("dialog")).toContainText("Please enter the examination access code provided by your administrator.");
    await page.getByPlaceholder("Enter Exam Code").fill("WRONG99");
    await page.getByRole("button", { name: "Verify & Continue" }).click();
    await expect(page.getByTestId("enter-error")).toHaveText("Invalid examination access code. Please check the code and try again.");
    // The code of a different exam does not open this one.
    await page.getByPlaceholder("Enter Exam Code").fill(ex.c1s1.code);
    await page.getByRole("button", { name: "Verify & Continue" }).click();
    await expect(page.getByTestId("enter-error")).toContainText("Invalid examination access code");
    await page.getByPlaceholder("Enter Exam Code").fill(ex.c1s2.code);
    await page.getByRole("button", { name: "Verify & Continue" }).click();
    await page.waitForURL(new RegExp(`/exam/${ex.c1s2.token}$`));
    await expect(page.getByText("I have read and understood the instructions")).toBeVisible();
    // Questions load only after authorization: start, answer nothing, submit, result.
    await page.getByText("I have read and understood the instructions").click();
    await page.getByRole("button", { name: "Start exam" }).click();
    await expect(page).toHaveURL(/\/attempt\/[a-f\d]{24}$/);
    await expect(page.getByText("Question 1")).toBeVisible();
    const attemptId = page.url().split("/").pop()!;
    const sub = await page.request.post(`/api/attempts/${attemptId}/submit`);
    expect(sub.ok(), await sub.text()).toBeTruthy();
    // One attempt only.
    await page.goto("/student/exams");
    await expect(page.getByTestId("live-exam-card").filter({ hasText: `First Year CSE Semester 2 ${S}` })).toContainText("Already Attempted");
    const again = await page.request.post(`/api/student/exams/${ex.c1s2.id}/enter`, { data: { code: ex.c1s2.code } });
    expect(again.status()).toBe(409);
  });

  test("wrong branch, year and category are refused even with the right code; ids and links do not bypass checks", async ({ browser }) => {
    const as = async (email: string) => {
      const ctx = await browser.newContext();
      await ctx.request.post("/api/auth/login", { data: { email, password: "Student@123" } });
      return ctx;
    };
    const it1 = await as(emails.it1);
    const enter = (ctx: typeof it1, k: string) => ctx.request.post(`/api/student/exams/${ex[k].id}/enter`, { data: { code: ex[k].code } });
    let r = await enter(it1, "c1s1");
    expect(r.status()).toBe(403);
    expect((await r.json()).error.message).toBe("This examination is not assigned to your academic category.");
    // The secure link applies the same rule.
    const start = await it1.request.post(`/api/exams/${ex.c1s1.token}/start`, { data: { acknowledged: true } });
    expect(start.status()).toBe(403);
    // A raw exam id is not a link and opens nothing.
    expect((await it1.request.get(`/api/exams/${ex.c1s1.id}`)).status()).toBe(404);
    expect((await it1.request.post(`/api/exams/${ex.c1s1.id}/start`, { data: { acknowledged: true } })).status()).toBe(404);
    await it1.close();

    const cse2 = await as(emails.cse2);
    r = await enter(cse2, "c1s1");
    expect(r.status()).toBe(403);
    await cse2.close();
    const s12 = await as(emails.s12);
    r = await enter(s12, "c1s1");
    expect(r.status()).toBe(403);
    // The 12th-passed student enters with the secure link (no code needed).
    const page = await s12.newPage();
    await page.goto(`/exam/${ex.t12.token}`);
    await expect(page.getByText("I have read and understood the instructions")).toBeVisible();
    await s12.close();
  });

  test("not logged in: the secure link asks for sign-in first", async ({ page }) => {
    await page.goto(`/exam/${ex.c1s1.token}`);
    await expect(page.getByRole("link", { name: "Register for CET" })).toBeVisible();
  });

  test("expired examinations disappear and are blocked", async ({ browser }) => {
    const admin = await adminRequest(browser);
    const now = Date.now();
    const e = await publishExamViaApi(admin.request, { title: `Short ${S}`, audience: { category: "12th_passed" }, startDate: new Date(now - 120_000).toISOString(), endDate: new Date(now + 4_000).toISOString() });
    const code = (await (await admin.request.get(`/api/admin/exams/${e.id}`)).json()).exam.accessCode;
    await new Promise((r) => setTimeout(r, 5_000));
    const ctx = await browser.newContext();
    await ctx.request.post("/api/auth/login", { data: { email: emails.s12, password: "Student@123" } });
    expect(await visible(ctx.request)).not.toContain("Short");
    const r = await ctx.request.post(`/api/student/exams/${e.id}/enter`, { data: { code } });
    expect((await r.json()).error.message).toBe("This examination is no longer available.");
    await ctx.close();
    await admin.close();
  });
});
