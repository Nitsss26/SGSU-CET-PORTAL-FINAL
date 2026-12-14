import { expect, test, type Page } from "@playwright/test";
import { ADMIN, login, signupViaApi } from "./helpers";

/** Opens every page and fails on a browser error, a server error (5xx) or an error screen. */
async function visitAll(page: Page, urls: string[]) {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(`${page.url()} → ${e.message}`));
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const t = m.text();
    // Expected in tests: blocked media / fullscreen prompts, aborted fetches during navigation, 4xx we test on purpose.
    if (/Failed to load resource: the server responded with a status of 4\d\d|NotAllowedError|AbortError|net::ERR_ABORTED|favicon/i.test(t)) return;
    problems.push(`${page.url()} → console: ${t.slice(0, 200)}`);
  });
  page.on("response", (r) => {
    if (r.status() >= 500) problems.push(`${r.url()} → HTTP ${r.status()}`);
  });
  for (const u of urls) {
    await page.goto(u);
    await page.waitForLoadState("networkidle");
    await expect(page.locator("h1").first(), u).toBeVisible();
    await expect(page.getByText(/Something went wrong|Application error|Unhandled Runtime Error/i), u).toHaveCount(0);
  }
  expect(problems, problems.join("\n")).toEqual([]);
}

test("every admin page opens without errors", async ({ page }) => {
  test.setTimeout(180_000);
  await login(page, ADMIN.email, ADMIN.password);
  await visitAll(page, [
    "/admin", "/admin/students", "/admin/branches", "/admin/questions", "/admin/placement", "/admin/questions/new", "/admin/import/upload", "/admin/import/api", "/admin/import/history",
    "/admin/contributors", "/admin/exams", "/admin/exams/new", "/admin/exams/new?mode=custom", "/admin/exam-templates", "/admin/monitoring", "/admin/results", "/admin/rankings", "/admin/analytics",
    "/admin/settings", "/admin/settings/exam-defaults", "/admin/coding",
  ]);
  // Every exam page of the first published exam.
  const exams = (await (await page.request.get("/api/admin/results-overview")).json()).exams as { id: string; results: number }[];
  const ex = exams.find((e) => e.results > 0) ?? exams[0];
  if (ex) await visitAll(page, [`/admin/exams/${ex.id}`, `/admin/exams/${ex.id}/results`, `/admin/exams/${ex.id}/monitor`, `/admin/rankings/${ex.id}`]);
});

test("every student page opens without errors", async ({ page }) => {
  await signupViaApi(page.request, `smoke.${Date.now()}@e2e.sgsu`);
  await visitAll(page, ["/student", "/student/exams", "/student/results", "/student/history", "/student/profile"]);
});

test("dialogs work every time they are opened (not only the first time)", async ({ page }) => {
  await login(page, ADMIN.email, ADMIN.password);
  await page.goto("/admin/questions/new");
  for (let i = 0; i < 3; i++) {
    await page.getByTestId("open-math-keyboard").click();
    await expect(page.getByTestId("math-field")).toBeFocused();
    await page.keyboard.type(`x+${i}`);
    await expect(page.getByTestId("math-insert")).toBeEnabled();
    await page.getByTestId("math-insert").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
  await expect(page.getByLabel("Question text")).toHaveValue(/x\+0[\s\S]*x\+1[\s\S]*x\+2/);
});
