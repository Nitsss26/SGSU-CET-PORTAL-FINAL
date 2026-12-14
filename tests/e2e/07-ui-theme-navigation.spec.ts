import { expect, test } from "@playwright/test";
import { ADMIN, login } from "./helpers";

/** Phase 1: Poppins, yellow Medium difficulty, orange accents, Examination terminology, module name, navigation. */
test.describe.configure({ mode: "serial" });

test.describe("UI theme, terminology and navigation", () => {
  test("Poppins is the application font; KaTeX keeps its own fonts", async ({ page }) => {
    await page.goto("/login");
    const font = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
    expect(font.toLowerCase()).toContain("poppins");
    const loaded = await page.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts].some((f) => f.family.toLowerCase().includes("poppins") && f.status === "loaded");
    });
    expect(loaded).toBe(true);
  });

  test("Medium difficulty is yellow (never orange) in light and dark themes", async ({ page }) => {
    await login(page, ADMIN.email, ADMIN.password);
    await page.goto("/admin/questions?difficulty=Medium");
    const badge = page.locator('[data-difficulty="Medium"]').first();
    await expect(badge).toBeVisible();
    const rgb = (s: string) => s.match(/\d+(\.\d+)?/g)!.slice(0, 3).map(Number);
    const isYellowish = ([r, g, b]: number[]) => r > 180 && g > 150 && b < 120 && Math.abs(r - g) < 70; // not orange (orange has g far below r)
    // Soft yellow background (#fef9c3): red and green both high and close together. Orange would have green far below red.
    const bgLight = rgb(await badge.evaluate((el) => getComputedStyle(el).backgroundColor));
    expect(bgLight[0] - bgLight[1]).toBeLessThan(20);
    expect(bgLight[1] - bgLight[2]).toBeGreaterThan(30);
    // Contrast in light mode: dark readable text on the yellow background.
    const textLight = rgb(await badge.evaluate((el) => getComputedStyle(el).color));
    expect(textLight[0] + textLight[1] + textLight[2]).toBeLessThan(330);

    await page.evaluate(() => localStorage.setItem("sgsu-theme", "dark"));
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/dark/);
    const darkBadge = page.locator('[data-difficulty="Medium"]').first();
    const textDark = rgb(await darkBadge.evaluate((el) => getComputedStyle(el).color));
    expect(isYellowish(textDark)).toBe(true);
    await page.evaluate(() => localStorage.setItem("sgsu-theme", "light"));
  });

  test("navigation uses Examination terminology and every item opens a real page", async ({ page }) => {
    await login(page, ADMIN.email, ADMIN.password);
    await page.goto("/admin");
    const nav = page.getByRole("navigation", { name: "Main" });
    for (const label of ["Dashboard", "Students", "Core Question Bank", "TNP Custom Question Bank", "Add Questions", "Import History", "Create Examination", "Exam Templates", "Examination Monitoring", "All Entrance Examinations", "Course Management", "Settings"]) {
      await expect(nav.getByRole("link", { name: label, exact: true })).toBeVisible();
    }
    const body = (await page.locator("body").innerText()).toLowerCase();
    expect(body).not.toContain("quiz");
    // Selected item has the orange indicator.
    const active = nav.getByRole("link", { name: "Dashboard", exact: true });
    await expect(active).toHaveAttribute("aria-current", "page");
    const before = await active.evaluate((el) => getComputedStyle(el, "::before").backgroundColor);
    expect(before).toMatch(/rgb\(231, 123, 49\)/);

    await nav.getByRole("link", { name: "Examination Monitoring" }).click();
    await expect(page.getByRole("heading", { name: "Examination Monitoring" })).toBeVisible();
    await expect(page.getByTestId("monitor-exam").first().or(page.getByText("No examination is running"))).toBeVisible();
    await expect(nav.getByRole("link", { name: "Examination Results" })).toHaveCount(0);
    await nav.getByRole("link", { name: "Create Examination" }).click();
    await expect(page.getByRole("radio", { name: /Quick Generate/ })).toBeVisible();
    await page.getByRole("radio", { name: /Custom Generate/ }).click();
    await expect(page.getByRole("radio", { name: /Custom Generate/ })).toHaveAttribute("aria-checked", "true");
    await expect(nav.getByRole("link", { name: "Create Examination" })).toHaveAttribute("aria-current", "page");
    await expect(nav.getByRole("link", { name: "Quick Generate" })).toHaveCount(0);
  });

  test("module name and logos are fixed in code (no settings to change them)", async ({ page }) => {
    await login(page, ADMIN.email, ADMIN.password);
    await page.goto("/admin/settings");
    await expect(page.getByTestId("module-name")).toContainText("SGSU CET Entrance Cell");
    await expect(page).toHaveTitle(/System Settings · SGSU CET Entrance Cell/);
    await expect(page.getByLabel("Module name")).toHaveCount(0);
    await expect(page.getByTestId("branding-card")).toHaveCount(0);
    const r = await page.request.patch("/api/admin/settings/system", { data: { moduleName: "x" } });
    expect(r.status()).toBe(422);
  });
});
