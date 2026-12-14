import { expect, test } from "@playwright/test";
import { ADMIN, adminRequest, login } from "./helpers";

const S = Date.now().toString(36).toUpperCase();

test("Students page: 12th / 1st–4th Year groups with counts and report, export per group, details and delete", async ({ page, browser }) => {
  const admin = await adminRequest(browser);
  const br = await admin.request.post("/api/admin/branches", { data: { name: `Grp ${S}`, code: `G${S}`.slice(0, 10), program: "B.Tech", durationYears: 4, semestersPerYear: 2 } });
  const branchId = (await br.json()).branch.id as string;
  await admin.close();
  const ctx = await browser.newContext();
  let n = 0;
  const sign = async (extra: Record<string, unknown>, name: string) => {
    n++;
    const r = await ctx.request.post("/api/auth/signup", { headers: { "x-forwarded-for": `10.99.${n}.1` }, data: { fullName: name, email: `grp${n}.${S}@e2e.sgsu`.toLowerCase(), mobile: "9876543210", password: "Student@123", confirmPassword: "Student@123", ...extra } });
    expect(r.status(), await r.text()).toBe(201);
  };
  await sign({ academicCategory: "12th_passed", passingYear12: 2024 }, `Twelve ${S}`);
  await sign({ academicCategory: "college", enrollmentNumber: `Y3${S}`, branchId, academicYear: 3 }, `Third ${S}`);
  await ctx.close();

  await login(page, ADMIN.email, ADMIN.password);
  await page.goto("/admin/students");
  for (const k of ["all", "12th", "y1", "y2", "y3", "y4", "missing"]) await expect(page.getByTestId(`segment-${k}`)).toBeVisible();

  await page.getByTestId("segment-y3").click();
  await page.getByLabel("Search students").fill(S);
  const rows = page.getByTestId("student-row");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText(`Third ${S}`);
  await expect(rows.first()).toContainText(`Y3${S}`);
  await expect(rows.first()).toContainText("3rd Year");
  await expect(page.getByTestId("students-report")).toContainText("3rd Year");
  // Export follows the chosen group.
  await page.getByTestId("students-export").click();
  await expect(page.getByRole("menuitem", { name: /Excel/ })).toHaveAttribute("href", /segment=y3/);
  await page.keyboard.press("Escape");

  await page.getByTestId("segment-12th").click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText(`Twelve ${S}`);
  await expect(rows.first()).toContainText("2024");

  // Details page shows category and roll number; delete from the list removes the student.
  await page.getByTestId("segment-y3").click();
  await rows.first().getByRole("link").click();
  await expect(page.getByText("College Student")).toBeVisible();
  await expect(page.getByText(`Y3${S}`)).toBeVisible();
  await page.goto("/admin/students");
  await page.getByTestId("segment-12th").click();
  await page.getByLabel("Search students").fill(S);
  await expect(rows).toHaveCount(1);
  await rows.first().getByTestId("student-delete").click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete permanently" }).click();
  await expect(page.getByText(/1 student\(s\) deleted/)).toBeVisible();
  await expect(rows).toHaveCount(0);
});
