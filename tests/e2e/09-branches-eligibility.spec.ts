import { expect, test } from "@playwright/test";
import { ADMIN, adminRequest, login, publishExamViaApi } from "./helpers";

/** Phase 3: branches, year/semester assignment, student academic profile and server-side eligibility. */
test.describe.configure({ mode: "serial" });

const SUFFIX = Date.now().toString(36).slice(-4).toUpperCase();
const CODE = `ECE${SUFFIX}`;

test.describe("Branches, academic profiles and eligibility", () => {
  test("admin adds a branch and it appears in assignment pickers", async ({ page }) => {
    await login(page, ADMIN.email, ADMIN.password);
    // Branches is no longer in the sidebar (CET uses courses); the page itself still works.
    await page.goto("/admin/branches");
    await page.getByTestId("branch-add").click();
    await page.getByLabel("Branch name").fill("Electronics & Communication");
    await page.getByLabel("Branch code").fill(CODE);
    await page.getByLabel("Program").selectOption("B.Tech");
    await page.getByTestId("branch-save").click();
    await expect(page.getByTestId("branches-table")).toContainText(CODE);

    await page.goto("/admin/exams/new?mode=custom");
    // "Examination For" has exactly two options; College shows branch (from MongoDB), year and optional semester.
    await expect(page.getByRole("radiogroup", { name: "Examination For" }).getByRole("radio")).toHaveCount(2);
    await page.getByTestId("exam-for-12th_passed").click();
    await expect(page.getByTestId("exam-for")).not.toContainText("Academic Year");
    await page.getByTestId("exam-for-college").click();
    await expect(page.getByTestId("exam-for")).toContainText("Electronics & Communication");
    await expect(page.getByText("Choose the branch for this college examination.")).toBeVisible();
    await expect(page.getByText("Choose the academic year for this college examination.")).toBeVisible();
    await page.getByRole("checkbox", { name: "Second Year", exact: true }).click();
    await expect(page.getByTestId("exam-for")).toContainText("Semester 3");
    await expect(page.getByTestId("exam-for")).not.toContainText("Semester 1");
  });

  test("a restricted examination is refused for an unmatched student even with the code; a confirmed profile admits", async ({ browser }) => {
    const admin = await adminRequest(browser);
    const branches = (await (await admin.request.get(`/api/admin/branches?search=${CODE}`)).json()).items as { id: string }[];
    const branchId = branches[0].id;
    const { id: examId, token } = await publishExamViaApi(admin.request, { audience: { mode: "restricted", branchIds: [branchId], semesters: [3] }, settings: { security: { requireVerifiedStudent: true, fullscreen: false } } });
    const share = await (await admin.request.get(`/api/admin/exams/${examId}`)).json();
    const accessCode = share.exam.accessCode as string;

    const email = `elig${SUFFIX.toLowerCase()}@e2e.sgsu`;
    const ctx = await browser.newContext();
    // College student of this branch, 2nd year; the exam also requires a profile confirmed by the cell.
    const su = await ctx.request.post("/api/auth/signup", { headers: { "x-forwarded-for": "10.88.1.1" }, data: { fullName: `Test elig${SUFFIX.toLowerCase()}`, email, mobile: "9876543210", password: "Student@123", confirmPassword: "Student@123", academicCategory: "college", enrollmentNumber: `EL${SUFFIX}`, branchId, academicYear: 2 } });
    expect(su.status(), await su.text()).toBe(201);
    const page = await ctx.newPage(); // signing up also signs the student in

    // Link: the start panel is replaced by the eligibility message.
    await page.goto(`/exam/${token}`);
    await expect(page.getByTestId("eligibility-message")).toContainText("confirmed by the CET Entrance Cell");
    // Code: the lookup does not hand out the exam link.
    const r = await ctx.request.post("/api/student/exams/resolve-code", { data: { code: accessCode } });
    const body = await r.json();
    expect(body.state).toBe("not_eligible");
    expect(body.exam.token).toBeNull();
    // Direct API start is refused.
    const start = await ctx.request.post(`/api/exams/${token}/start`, { data: { acknowledged: true } });
    expect(start.status()).toBe(403);

    // Student fills in the profile; the admin confirms it; now the exam opens.
    await page.goto("/student/profile");
    await page.getByLabel("Branch").selectOption({ label: `Electronics & Communication (${CODE})` });
    await page.getByLabel("Academic year").selectOption({ label: "Second Year" });
    await page.getByLabel("Semester").selectOption({ label: "Second Year – Third Semester" });
    await page.getByTestId("academic-profile-save").click();
    await expect(page.getByText("Not confirmed yet")).toBeVisible();

    const adminPage = await admin.newPage();
    await adminPage.goto("/admin/students");
    await adminPage.getByTestId("students-profile-filter").selectOption("unverified");
    await adminPage.getByRole("checkbox", { name: new RegExp(`Select Test elig${SUFFIX.toLowerCase()}`, "i") }).click();
    await adminPage.getByTestId("students-confirm-profiles").click();
    await expect(adminPage.getByText(/1 profile\(s\) confirmed/)).toBeVisible();

    await page.goto(`/exam/${token}`);
    await expect(page.getByTestId("eligibility-message")).toHaveCount(0);
    const start2 = await ctx.request.post(`/api/exams/${token}/start`, { data: { acknowledged: true } });
    expect(start2.ok(), await start2.text()).toBeTruthy();
    await page.goto("/student/profile");
    await expect(page.getByText("Confirmed by the CET Entrance Cell")).toBeVisible();
    await expect(page.getByTestId("academic-profile-save")).toHaveCount(0);
    await ctx.close();
    await admin.close();
  });

  test("college sign-up needs branch (from MongoDB) and year, and the account works after logout/login", async ({ page }) => {
    await page.goto("/signup");
    await expect(page.getByLabel("Academic Category").locator("option:not([disabled])")).toHaveText(["12th Passed", "College Student (1st–4th Year)"]);
    await page.getByLabel("Academic Category").selectOption("college");
    await page.getByLabel("Full name").fill("Branch Signup");
    await page.getByLabel("Email").fill(`bs${SUFFIX.toLowerCase()}@e2e.sgsu`);
    await page.getByLabel("Mobile number").fill("9876543210");
    await page.getByLabel("Enrollment / Roll number").fill(`ENR${Date.now().toString(36)}`);
    await page.locator("#password").fill("Student@123");
    await page.locator("#confirmPassword").fill("Student@123");
    await page.getByRole("button", { name: /create/i }).click();
    await expect(page.getByText("Select your branch.")).toBeVisible();
    await expect(page.getByText("Select your current year.")).toBeVisible();
    await expect(page.getByLabel("Semester")).toHaveCount(0);
    await page.getByLabel("Branch").selectOption({ label: `Electronics & Communication (${CODE})` });
    await expect(page.getByLabel("Current Year").locator("option")).toHaveText(["Select year", "1st Year", "2nd Year", "3rd Year", "4th Year"]);
    await page.getByLabel("Current Year").selectOption("1");
    await page.getByRole("button", { name: /create/i }).click();
    await expect(page).toHaveURL(/\/student/);
    await page.goto("/student/profile");
    await expect(page.getByText("Not confirmed yet")).toBeVisible();
    await page.context().clearCookies();
    await login(page, `bs${SUFFIX.toLowerCase()}@e2e.sgsu`, "Student@123");
    const me = await (await page.request.get("/api/student/academic-profile")).json();
    expect(me.profile).toMatchObject({ category: "college", academicYear: 1 });
  });
});
