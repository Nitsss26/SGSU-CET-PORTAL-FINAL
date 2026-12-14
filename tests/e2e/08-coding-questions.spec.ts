import { expect, test } from "@playwright/test";
import { ADMIN, login } from "./helpers";

/** Phase 2: Coding bank (imported in 01), Coding Questions page, code rendering, export, coding exam generation. */
test.describe.configure({ mode: "serial" });

test.describe("Coding questions", () => {
  test("the Coding Questions page shows the verified bank, coverage and filters", async ({ page }) => {
    await login(page, ADMIN.email, ADMIN.password);
    await page.getByRole("link", { name: "Core Question Bank" }).first().click();
    // The "Coding & DSA tools" button was removed from the Question Bank; the page stays reachable directly.
    await expect(page.getByTestId("coding-tools-link")).toHaveCount(0);
    await page.goto("/admin/coding");
    const stats = page.getByTestId("coding-stats");
    await expect(stats).toContainText("1,000");
    await expect(page.getByTestId("coding-coverage")).toContainText("Dynamic Programming & Greedy");
    await expect(page.getByTestId("coding-coverage")).toContainText("100 / 100");

    await page.getByTestId("coding-language-filter").selectOption("java");
    await expect(page.getByTestId("coding-row").first()).toContainText("Java");
    await page.getByTestId("coding-row").first().click();
    const block = page.getByRole("dialog").getByTestId("code-block");
    await expect(block).toBeVisible();
    await expect(block).toHaveAttribute("data-language", "java");
    await expect(block.locator(".hljs-keyword").first()).toBeVisible();
    await expect(page.getByRole("dialog")).toContainText("Execution-verified");
  });

  test("export returns JSONL in the dataset format", async ({ page }) => {
    await login(page, ADMIN.email, ADMIN.password);
    const res = await page.request.get("/api/admin/coding/export?format=jsonl&topic=Graphs");
    expect(res.status()).toBe(200);
    const lines = (await res.text()).trim().split("\n");
    expect(lines).toHaveLength(90);
    expect(JSON.parse(lines[0])).toMatchObject({ subject: "Coding", topic: "Graphs", question_type: "single_correct" });
  });

  test("Quick Generate makes a Coding examination from the Coding preset", async ({ page }) => {
    await login(page, ADMIN.email, ADMIN.password);
    await page.goto("/admin/coding");
    await page.getByRole("link", { name: "Generate coding exam" }).click();
    await expect(page).toHaveURL(/subjects=Coding/);
    await expect(page.getByText(/Coding/).first()).toBeVisible();
  });
});
