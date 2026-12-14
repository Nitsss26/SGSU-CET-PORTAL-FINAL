import { expect, test } from "@playwright/test";
import { ADMIN, login } from "./helpers";

test("Rankings: exams listed with topper; an exam opens its full ranking with filters and downloads", async ({ page }) => {
  await login(page, ADMIN.email, ADMIN.password);
  const overview = (await (await page.request.get("/api/admin/results-overview")).json()).exams as { id: string; title: string; results: number; topper: { name: string } | null }[];
  const exam = overview.find((e) => e.results > 0)!;
  expect(exam.topper?.name).toBeTruthy();

  await page.goto("/admin/rankings");
  const row = page.getByTestId("ranking-exam").filter({ hasText: exam.title }).first();
  await expect(row).toContainText(exam.topper!.name);
  await row.getByRole("link", { name: exam.title }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/rankings/${exam.id}$`));
  await expect(page.getByTestId("ranking-row").first()).toContainText("1");
  for (const k of ["all", "12th", "y1", "y2", "y3", "y4"]) await expect(page.getByTestId(`rank-seg-${k}`)).toBeVisible();
  await page.getByLabel("Pass / fail").selectOption("failed");
  await page.getByLabel("Pass / fail").selectOption("all");
  for (const [f, type] of [["pdf", "application/pdf"], ["docx", "wordprocessingml"], ["xlsx", "spreadsheetml"], ["csv", "text/csv"]] as const) {
    const r = await page.request.get(`/api/admin/exams/${exam.id}/ranking?format=${f}`);
    expect(r.status()).toBe(200);
    expect(r.headers()["content-type"]).toContain(type);
  }

  // Exam results: rank column and top performers; a performer opens the attempt details.
  await page.goto(`/admin/exams/${exam.id}/results`);
  await expect(page.getByTestId("top-performers")).toBeVisible();
  await expect(page.getByTestId("result-rank").first()).toHaveText("1");
  await page.getByTestId("top-performer").first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect((await page.request.get(`/api/admin/exams/${exam.id}/export?format=docx`)).headers()["content-type"]).toContain("wordprocessingml");

  // Students export in every format.
  for (const [f, type] of [["pdf", "application/pdf"], ["docx", "wordprocessingml"]] as const) {
    const r = await page.request.get(`/api/admin/students/export?format=${f}&segment=12th`);
    expect(r.status()).toBe(200);
    expect(r.headers()["content-type"]).toContain(type);
  }
});

test("All Examinations: large tabs and headings that stay visible while rows scroll", async ({ page }) => {
  await login(page, ADMIN.email, ADMIN.password);
  await page.goto("/admin/exams");
  const tab = page.getByRole("tab", { name: "Drafts" });
  await expect(tab).toBeVisible();
  expect((await tab.boundingBox())!.height).toBeGreaterThanOrEqual(38);
  await expect(page.locator("thead").first()).toHaveCSS("position", "sticky");
});

test("Quick Generate asks whether students see the ranking (No by default)", async ({ page }) => {
  await login(page, ADMIN.email, ADMIN.password);
  await page.goto("/admin/exams/new");
  await page.getByRole("button", { name: "Select all" }).first().click();
  await expect(page.getByLabel("Show ranking to students")).toHaveValue("no");
});
