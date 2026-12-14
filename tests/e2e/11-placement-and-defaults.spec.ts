import { expect, test } from "@playwright/test";
import { ADMIN, login } from "./helpers";
import { makeDocx } from "../helpers/docx";

/** Training & Placement bank upload, profile-based Examination Defaults, GoG branding slot. */
test.describe("Training & Placement bank and examination defaults", () => {
  test("uploads a Technical and a Non-Technical Word file and shows them in separate tabs with answers", async ({ page }) => {
    await login(page, ADMIN.email, ADMIN.password);
    await page.goto("/admin/placement");
    await expect(page.getByRole("heading", { name: "TNP Custom Question Bank" })).toBeVisible();
    await page.getByTestId("placement-upload-open").click();
    const tech = Buffer.from(await makeDocx(["SECTION B: SQL", "1. Which SQL clause filters groups after aggregation in E2E?", "A. WHERE", "B. HAVING", "C. ORDER BY", "D. JOIN", "2. Which data structure follows LIFO in E2E?", "A. Queue", "B. Stack", "C. Tree", "D. Graph", "ANSWER KEY", "1. B   2. B"]));
    const nontech = Buffer.from(await makeDocx(["SECTION B — QUANTITATIVE APTITUDE", "1. What is 20% of 150 in E2E?", "(A) 20     (B) 25     (C) 30     (D) 35", "2. A train covers 120 km in 2 hours in E2E. Its speed is:", "(A) 50 km/h", "(B) 60 km/h", "(C) 70 km/h", "(D) 80 km/h", "ANSWER KEY", "1-C  2-B"]));
    await page.getByTestId("placement-files").setInputFiles([
      { name: "e2e_technical.docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", buffer: tech },
      { name: "e2e_Non_Tech.docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", buffer: nontech },
    ]);
    await page.getByTestId("placement-upload-run").click();
    const sum = page.getByTestId("placement-summary");
    await expect(sum).toContainText("4 new questions saved from 2 files", { timeout: 60_000 });
    await expect(sum).toContainText("e2e_technical.docx · Technical");
    await expect(sum).toContainText("e2e_Non_Tech.docx · Non-Technical");
    await page.getByRole("button", { name: "Done" }).click();

    await page.getByTestId("placement-tab-technical").click();
    const list = page.getByTestId("placement-list");
    await expect(list).toContainText("filters groups after aggregation in E2E");
    await expect(list).not.toContainText("20% of 150 in E2E");
    await expect(list.getByLabel("Correct answer").first()).toBeVisible();
    await page.getByTestId("placement-tab-non_technical").click();
    await expect(list).toContainText("20% of 150 in E2E");
    await expect(page.getByRole("complementary", { name: "Topics" })).toContainText("Percentages");

    // Re-uploading the same file adds nothing.
    await page.getByTestId("placement-upload-open").click();
    await page.getByTestId("placement-files").setInputFiles([{ name: "e2e_technical.docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", buffer: tech }]);
    await page.getByTestId("placement-upload-run").click();
    await expect(page.getByTestId("placement-summary")).toContainText("0 new questions", { timeout: 60_000 });

    // The database bank does not list placement questions.
    await page.goto("/admin/questions?search=E2E");
    await expect(page.getByText("filters groups after aggregation in E2E")).toHaveCount(0);
  });

  test("Examination Defaults show the Proctored profile, persist a change, and Custom Generate offers the profiles", async ({ page }) => {
    await login(page, ADMIN.email, ADMIN.password);
    await page.goto("/admin/settings/exam-defaults");
    const proctored = page.getByTestId("profile-editor-proctored");
    await expect(proctored).toBeVisible();
    const grace = proctored.getByLabel("Camera turned off: grace period");
    await expect(grace).toHaveValue("5");
    await grace.fill("15");
    await page.getByRole("button", { name: "Save as default" }).click();
    await expect(page.getByText(/Default examination settings saved/)).toBeVisible();
    await page.reload();
    await expect(page.getByTestId("profile-editor-proctored").getByLabel("Camera turned off: grace period")).toHaveValue("15");
    await page.getByTestId("profile-editor-proctored").getByLabel("Camera turned off: grace period").fill("5");
    await page.getByRole("button", { name: "Save as default" }).click();
    await expect(page.getByText(/Default examination settings saved/).first()).toBeVisible();

    await page.goto("/admin/exams/new?mode=custom");
    const discard = page.getByRole("button", { name: "Discard and start new" });
    if (await discard.isVisible().catch(() => false)) await discard.click();
    await page.getByRole("button", { name: /Selection & rules/ }).click();
    // Preselected: the default profile from Settings (this suite made "Standard" the default in test 04).
    await expect(page.getByTestId("profile-standard")).toHaveAttribute("aria-checked", "true");
    await page.getByTestId("profile-proctored").click();
    await expect(page.getByTestId("security-summary")).toContainText("Camera turned off");
    await page.getByTestId("profile-practice").click();
    await expect(page.getByTestId("security-summary")).toContainText(/Fullscreen requirement\s*Disabled/);
    await expect(page.getByTestId("bank-picker")).toBeVisible();
  });

  test("Geeks of Gurukul × SGSU logos show on the login page and in the portal", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByAltText("Geeks of Gurukul").first()).toBeVisible();
    await login(page, ADMIN.email, ADMIN.password);
    await page.goto("/admin");
    await expect(page.getByTestId("gog-logo").first()).toHaveAttribute("src", "/branding/gog-logo.png");
  });
});
