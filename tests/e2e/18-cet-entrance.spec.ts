import { expect, test } from "@playwright/test";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { E2E_DB } from "../../playwright.config";
import { ADMIN, adminRequest, login } from "./helpers";

const S = Date.now().toString(36).toUpperCase();
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const email = `cet.${S}@e2e.sgsu`.toLowerCase();

let conn: mongoose.Connection;
test.beforeAll(async () => {
  conn = await mongoose.createConnection(E2E_DB).asPromise();
});
test.afterAll(async () => {
  await conn.collection("systemsettings").updateOne({ key: "system" }, { $set: { normalExamCreationLocked: false, publicSignupDisabled: false } });
  await conn.close();
});

test.describe.serial("SGSU CET: entrance examination end to end", () => {
  let entranceId = "";
  let loginId = "";
  let payUrl = "";

  test("Create Examination: Normal is locked (UI and API); Entrance is the default tab", async ({ page, browser }) => {
    await conn.collection("systemsettings").updateOne({ key: "system" }, { $set: { normalExamCreationLocked: true } }, { upsert: true });
    await login(page, "admin@e2e.sgsu", "Admin@12345");
    await page.goto("/admin/exams/new");
    await expect(page.getByTestId("exam-type-entrance")).toHaveAttribute("aria-selected", "true");
    await expect(page.getByTestId("exam-type-normal")).toContainText("Locked");
    await page.getByTestId("exam-type-normal").click();
    await expect(page.getByTestId("normal-locked-dialog")).toContainText("This has been locked by the company.");
    await page.getByRole("button", { name: "OK" }).click();
    // The existing builder (Quick / Template / Custom) is available in the Entrance tab.
    await expect(page.getByRole("radio", { name: /Quick Generate/ })).toBeVisible();
    await expect(page.getByRole("radio", { name: /Custom Generate/ })).toBeVisible();
    // Entrance is always for 12th-passed students: "Examination For" is not asked.
    await expect(page.getByText("Examination For")).toHaveCount(0);
    // The paper duration is asked while creating (default 2 hours).
    await expect(page.getByTestId("qg-duration")).toContainText("= 120 minutes");
    // Coding & Computer Science are not offered (only PCM and Aptitude); they appear only, locked, in the question bank.
    await expect(page.getByRole("checkbox", { name: /^Coding/ })).toHaveCount(0);
    await expect(page.getByRole("checkbox", { name: /Physics/ })).toBeVisible();
    // …and in the question bank: Coding / Computer Science are locked, their questions are not listed.
    await page.goto("/admin/questions");
    await expect(page.getByTestId("subject-locked")).toHaveCount(2);
    const coding = await (await page.request.get("/api/admin/questions?subject=Coding")).json();
    expect(coding.total).toBe(0);
    await page.goto("/admin/exams/new");
    // The lock cannot be bypassed through the API.
    const admin = await adminRequest(browser);
    const body = { title: `Normal ${S}`, durationMinutes: 30, totalQuestions: 3, startDate: new Date().toISOString(), endDate: new Date(Date.now() + 3_600_000).toISOString(), subjectDistribution: [{ subject: "Physics", count: 3 }] };
    const r = await admin.request.post("/api/admin/exams", { data: body });
    expect(r.status()).toBe(403);
    expect(await r.text()).toContain("locked by the company");
    expect((await admin.request.post("/api/admin/exams/quick-generate", { data: { subjects: ["Physics"] } })).status()).toBe(403);
    // Self sign-up is closed: accounts come only from CET registration + payment.
    await conn.collection("systemsettings").updateOne({ key: "system" }, { $set: { publicSignupDisabled: true } });
    const su = await browser.newContext();
    const sr = await su.request.post("/api/auth/signup", { headers: { "x-forwarded-for": "10.98.1.1" }, data: { fullName: "No Signup", email: `nosignup.${S}@e2e.sgsu`.toLowerCase(), mobile: "9876543210", password: "Student@123", confirmPassword: "Student@123", academicCategory: "12th_passed", passingYear12: 2025 } });
    expect(sr.status()).toBe(403);
    const sp = await su.newPage();
    await sp.goto("/signup");
    await expect(sp).toHaveURL(/\/cet\/register/);
    await sp.goto("/login");
    await expect(sp.getByRole("link", { name: "Register for SGSU CET" })).toBeVisible();
    await su.close();
    // No Safe Exam Browser anywhere.
    await expect(page.getByText("Safe Exam Browser")).toHaveCount(0);
    expect((await admin.request.get("/api/exams/x/seb-config")).status()).toBe(404);
  });

  test("admin: entrance blueprint → setup (courses, dates, slots) → slot-wise papers → publish", async ({ page, browser }) => {
    const admin = await adminRequest(browser);
    const c = await admin.request.post("/api/admin/exams", {
      data: { title: `SGSU CET ${S}`, durationMinutes: 60, totalQuestions: 3, startDate: new Date().toISOString(), endDate: new Date(Date.now() + 3_600_000).toISOString(), subjectDistribution: [{ subject: "Physics", count: 1 }, { subject: "Chemistry", count: 1 }, { subject: "Mathematics", count: 1 }], settings: { security: { fullscreen: false } }, examinationType: "entrance" },
    });
    expect(c.status(), await c.text()).toBe(201);
    const { id } = await c.json();
    await login(page, "admin@e2e.sgsu", "Admin@12345");
    await page.goto(`/admin/exams/${id}`);
    const card = page.getByTestId("entrance-setup");
    await expect(card).toBeVisible();
    await expect(page.getByRole("button", { name: /^Publish$/ })).toHaveCount(0);
    await card.getByTestId("cet-target").getByRole("button", { name: "12th Passed" }).click();
    // Only 12th-Passed courses of the chosen track are offered.
    await expect(card.getByTestId("cet-courses")).not.toContainText("M.Tech");
    await card.getByLabel("Examination category").selectOption("technical");
    await card.getByText("B.Tech", { exact: true }).click();
    await card.getByLabel("Examination start date").fill(day(1));
    await card.getByLabel("Examination end date").fill(day(1));
    await card.getByTestId("add-slot").click();
    await expect(card.getByTestId("slot-editor").getByText(/^Slot \d$/)).toHaveCount(4);
    await card.getByRole("button", { name: "Remove slot 4" }).click();
    await card.getByRole("button", { name: "Remove slot 3" }).click();
    await expect(card.getByTestId("slot-preview")).toContainText("1 day(s) × 2 slot(s) = 2 slot-wise papers");
    // Seat limit is optional.
    await card.getByTestId("slot-0-nolimit").check();
    await expect(card.locator("#slot-0-cap")).toHaveCount(0);
    await card.getByRole("button", { name: "Save setup" }).click();
    await expect(page.getByText("Entrance setup saved.")).toBeVisible();
    const setup = await (await admin.request.get(`/api/admin/exams/${id}/entrance`)).json();
    entranceId = setup.entrance.id;
    // Generate (approving reuse if the shared E2E bank is small), then publish.
    const g = await admin.request.post(`/api/admin/cet/entrance/${entranceId}/generate`, { data: { allowReuse: true } });
    expect(g.ok(), await g.text()).toBeTruthy();
    await page.reload();
    await expect(card.getByTestId("slot-card")).toHaveCount(2);
    await card.getByTestId("publish-entrance").click();
    await expect(card.getByText("Published", { exact: true }).first()).toBeVisible();
    await page.goto("/admin/entrance");
    await expect(page.getByTestId("entrance-list")).toContainText(`SGSU CET ${S}`);
    await page.goto(`/admin/entrance/${entranceId}`);
    await expect(page.getByTestId("slot-card")).toHaveCount(2);
    await page.getByTestId("slot-card").first().click();
    await expect(page.getByRole("dialog")).toContainText("No student has booked this slot yet.");
    await page.getByRole("button", { name: "Close" }).first().click();
  });

  test("student: public registration → course & branch → Technical → slot → review → test payment", async ({ page }) => {
    await page.goto("/cet/register");
    await page.locator("#fullName").fill("Kavya Iyer");
    await page.getByLabel("Father's Name").fill("Suresh Iyer");
    await page.getByLabel("Date of Birth").fill("2007-03-14");
    await page.getByLabel("Mobile Number").fill("9876501234");
    await page.locator("#email").fill(email);
    await page.locator("#confirmEmail").fill(email);
    await page.getByLabel("Residential Address").fill("21 Arera Colony");
    await page.locator("#state").selectOption("Madhya Pradesh");
    await page.locator("#city").selectOption("Bhopal");
    await page.getByLabel("PIN Code").fill("462016");
    await page.getByLabel("Current Academic Qualification").selectOption("12th_passed");
    await page.getByLabel("School Name").fill("KV Bhopal");
    await page.getByLabel("Board").selectOption({ label: "CBSE (Central Board of Secondary Education)" });
    await page.getByLabel("Passing Year").fill("2025");
    // Only courses open to 12th-passed students are offered (no M.Tech / MBA / MCA / M.Com / MA).
    const courseOptions = await page.getByLabel("Select Your Preferred Course").locator("option").allInnerTexts();
    expect(courseOptions).toContain("B.Tech");
    for (const pg of ["M.Tech", "MBA", "MCA", "M.Com", "MA"]) expect(courseOptions).not.toContain(pg);
    await page.getByLabel("Select Your Preferred Course").selectOption({ label: "B.Tech" });
    await page.getByLabel("Preferred Branch / Specialization").selectOption("Computer Science Engineering");
    await expect(page.getByTestId("exam-assignment")).toContainText("Technical");
    const examSelect = page.getByLabel("Entrance examination");
    if (await examSelect.isVisible()) await examSelect.selectOption({ label: `SGSU CET ${S}` });
    await expect(page.getByTestId("exam-assignment")).toContainText(`SGSU CET ${S}`);
    await expect(page.getByTestId("slot-card").first()).toContainText("Seats open");
    await page.getByTestId("slot-card").first().click();
    await page.getByTestId("confirm-slot").click();
    await expect(page.getByTestId("cet-review")).toContainText("Computer Science Engineering");
    await page.getByTestId("proceed-to-payment").click();
    await page.waitForURL(/\/cet\/pay\//);
    payUrl = page.url();
    await expect(page.getByTestId("payment-status")).toContainText("Pending");
    await page.getByTestId("mock-pay-failed").click();
    await expect(page.getByTestId("payment-status")).toContainText("failed");
    expect(await conn.collection("users").countDocuments({ email })).toBe(0);
    await page.getByTestId("mock-pay-success").click();
    await expect(page.getByTestId("payment-success")).toBeVisible();
    loginId = (await page.getByTestId("login-id").innerText()).trim();
    expect(loginId).toMatch(/^SGSUCET\d{9}$/);
    // Password stored only as a hash; the email log never contains it.
    const u = await conn.collection("users").findOne({ email });
    expect(u?.passwordHash).toMatch(/^\$2/);
    expect(u?.passwordResetRequired).toBe(false);
    const log = await conn.collection("emailnotifications").find({ to: email }).toArray();
    expect(log.map((l) => l.type)).toEqual(expect.arrayContaining(["registration", "credentials"]));
  });

  test("student: Login ID login (password fixed, cannot be changed) → dashboard shows the application and admit card", async ({ page }) => {
    // The real password only exists in the email; the test sets a known one.
    await conn.collection("users").updateOne({ email }, { $set: { passwordHash: await bcrypt.hash("Kavya@2026", 10) } });
    await page.goto("/login");
    await page.getByLabel("Email").fill(loginId);
    await page.getByLabel("Password", { exact: true }).fill("Kavya@2026");
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(/\/student$/);
    const app = page.getByTestId("cet-applications");
    // CET mode: no sidebar; only the booked exam with a countdown and an inactive Start button until the slot starts.
    await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
    await expect(app.getByTestId("cet-countdown")).toBeVisible();
    await expect(app.getByTestId("cet-start")).toBeDisabled();
    await expect(app.getByTestId("readiness-check")).toBeVisible();
    await expect(app).toContainText("B.Tech");
    await expect(app).toContainText("Computer Science Engineering");
    const [download] = await Promise.all([page.waitForEvent("download"), app.getByTestId("download-admit-card").click()]);
    expect(download.suggestedFilename()).toMatch(/SGSU-CET-Admit-Card-CET\d+\.pdf/);
  });

  test("examination link: countdown before the slot, name + Login ID verification, entry when live", async ({ page, browser }) => {
    // The raw link token is only emailed (the database keeps a keyed hash), so the test sets one with a known value.
    const reg = await conn.collection("cetregistrations").findOne({ email });
    const crypto = await import("node:crypto");
    const token = crypto.randomBytes(32).toString("base64url");
    await conn.collection("cetregistrations").updateOne({ _id: reg!._id }, { $set: { entryTokenHash: crypto.createHmac("sha256", "e2e-secret-e2e-secret-e2e-secret-0123456789").update(token).digest("hex") } });
    await page.goto(`/cet/exam/${token}`);
    await expect(page.getByTestId("entry-status")).toHaveText("Upcoming");
    await expect(page.getByTestId("countdown-value")).toContainText("Day");
    await expect(page.getByTestId("cet-entry")).not.toContainText("Kavya");
    await page.getByLabel("Full Name").fill("Someone Else");
    await page.getByLabel("Login ID or Email").fill(loginId);
    await page.getByLabel("Password", { exact: true }).fill("Kavya@2026");
    await page.getByRole("button", { name: "Verify & Continue" }).click();
    await expect(page.getByText(/Full name does not match your registration/)).toBeVisible();
    await page.getByLabel("Full Name").fill("Kavya Iyer");
    await page.getByRole("button", { name: "Verify & Continue" }).click();
    await expect(page.getByText("Identity verified.")).toBeVisible();
    await expect(page.getByTestId("enter-examination")).toBeDisabled();

    // Make the booked slot live, then enter.
    const now = Date.now();
    await conn.collection("exams").updateOne({ _id: reg!.examId }, { $set: { startDate: new Date(now - 60_000), endDate: new Date(now + 3 * 3_600_000) } });
    await conn.collection("examinationslots").updateOne({ _id: reg!.slotId }, { $set: { startAt: new Date(now - 60_000), endAt: new Date(now + 3 * 3_600_000) } });
    // Student home shows the live slot with an active Start Examination button.
    await page.goto("/student");
    await expect(page.getByTestId("cet-start")).toBeVisible();
    await expect(page.getByTestId("cet-exam-card")).not.toContainText("slot has ended");
    await page.goto(`/cet/exam/${token}`);
    await expect(page.getByTestId("entry-status")).toHaveText("Live");
    await page.getByTestId("enter-examination").click();
    await page.waitForURL(/\/exam\//);
    await expect(page.getByText("Begin your exam")).toBeVisible();
    await expect(page.getByRole("button", { name: "Check camera" })).toBeVisible(); // camera check is mandatory for entrance exams

    // Another student cannot use the slot paper.
    const other = await browser.newContext();
    await conn.collection("systemsettings").updateOne({ key: "system" }, { $set: { publicSignupDisabled: false } });
    const so = await other.request.post("/api/auth/signup", { headers: { "x-forwarded-for": "10.99.1.1" }, data: { fullName: "Other Student", email: `other.${S}@e2e.sgsu`.toLowerCase(), mobile: "9876543210", password: "Student@123", confirmPassword: "Student@123", academicCategory: "12th_passed", passingYear12: 2025 } });
    expect(so.status()).toBe(201);
    const slotExam = await conn.collection("exams").findOne({ _id: reg!.examId });
    const st = await other.request.post(`/api/exams/${slotExam!.shareToken}/start`, { data: { acknowledged: true } });
    expect(st.ok()).toBeFalsy();
    expect(await st.text()).toContain("not booked");
  });

  test("admin: Student Registrations shows payment, Login ID, emails; resend; export; course management", async ({ page }) => {
    await login(page, "admin@e2e.sgsu", "Admin@12345");
    await page.goto("/admin/entrance/registrations");
    const table = page.getByTestId("registrations-table");
    await expect(table).toContainText("Kavya Iyer");
    await expect(table).toContainText(loginId);
    await expect(table).toContainText("Paid");
    await expect(table).not.toContainText("Temp@2026x");
    await table.getByRole("button", { name: "View" }).first().click();
    await expect(page.getByText("Email log")).toBeVisible();
    await page.getByRole("button", { name: "Close" }).first().click();
    await table.getByTestId("resend-credentials").first().click();
    await expect(page.getByText(/New credentials (emailed|were issued)/)).toBeVisible();
    // Reschedule opens with the later slots of the same examination.
    await table.getByTestId("reschedule").first().click();
    const dlg = page.getByRole("dialog", { name: /Reschedule/ });
    await expect(dlg).toContainText("Current slot");
    await expect(dlg.getByLabel("New slot").or(dlg.getByText("No later slot is available"))).toBeVisible();
    await dlg.getByRole("button", { name: "Cancel" }).click();
    const [csv] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "CSV" }).click()]);
    expect(csv.suggestedFilename()).toBe("sgsu-cet-registrations.csv");
    // Academic Management → Students: full CET details, slot and exam status.
    const u = await conn.collection("users").findOne({ email });
    await page.goto(`/admin/students/${String(u!._id)}`);
    const cetCard = page.getByTestId("student-cet-card");
    await expect(cetCard).toContainText("Suresh Iyer");
    await expect(cetCard).toContainText("KV Bhopal");
    await expect(cetCard).toContainText("462016");
    await expect(cetCard).toContainText(loginId);
    await expect(cetCard).toContainText("Exam:");
    await page.goto("/admin/entrance/courses");
    await expect(page.getByTestId("course-table")).toContainText("B.Tech");
    await page.getByTestId("add-course").click();
    await page.getByLabel("Course name").fill(`B.Des ${S}`);
    await page.getByLabel("Course code").fill(`BD${S}`.slice(0, 12));
    await page.getByLabel("Examination category").selectOption("non_technical");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByTestId("course-table")).toContainText(`B.Des ${S}`);
    void payUrl;
  });

  test("admin: deletes a test entrance examination with all its data", async ({ page }) => {
    await login(page, ADMIN.email, ADMIN.password);
    await page.goto(`/admin/entrance/${entranceId}`);
    await page.getByTestId("delete-entrance").click();
    const confirm = page.getByTestId("confirm-delete-entrance");
    await expect(confirm).toBeDisabled();
    await page.getByLabel("Type DELETE to confirm").fill("DELETE");
    await confirm.click();
    await page.waitForURL(/\/admin\/entrance$/);
    await expect(page.getByTestId("entrance-list").or(page.getByText("No entrance examinations yet"))).not.toContainText(`SGSU CET ${S}`);
    expect(await conn.collection("cetregistrations").countDocuments({ email })).toBe(0);
    expect(await conn.collection("users").countDocuments({ email })).toBe(0);
  });
});
