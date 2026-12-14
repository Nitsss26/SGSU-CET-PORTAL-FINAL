import { expect, test } from "@playwright/test";
import { ADMIN, login } from "./helpers";

/** Math keyboard in the question editor, new question types and grouped security settings. */
test.describe("Question editor and security settings", () => {
  test("math keyboard inserts a formula that the live preview renders", async ({ page }) => {
    await login(page, ADMIN.email, ADMIN.password);
    await page.goto("/admin/questions/new");
    await page.getByLabel("Question text").fill("Evaluate ");
    await page.getByTestId("open-math-keyboard").click();
    const field = page.getByTestId("math-field");
    await expect(field).toBeVisible();
    await field.click();
    // Pressing keys on the on-screen keyboard (outside the dialog) must not close it; Calculus, Functions,
    // Sets, Physics and Chemistry tabs are offered.
    const kb = page.locator(".ML__keyboard");
    await expect(kb).toBeVisible();
    for (const tab of ["Calculus", "Functions", "Sets", "Physics", "Chemistry"]) await expect(kb.getByText(tab, { exact: false }).first()).toBeAttached();
    await kb.getByText("Calculus", { exact: false }).first().click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await field.click();
    await page.keyboard.type("x^2");
    await page.getByTestId("math-insert").click();
    await expect(page.getByLabel("Question text")).toHaveValue(/Evaluate \$x\^\{?2\}?\$/);
    // A second opening still works (Insert becomes active after typing).
    await page.getByTestId("open-math-keyboard").click();
    await expect(page.getByTestId("math-insert")).toBeDisabled();
    await expect(page.getByTestId("math-field")).toBeFocused(); // the field takes focus when the dialog opens
    await page.keyboard.type("y+1");
    await expect(page.getByTestId("math-insert")).toBeEnabled();
    await page.getByTestId("math-insert").click();
    await expect(page.getByLabel("Question text")).toHaveValue(/y\+1/);
    await expect(page.locator(".katex").first()).toBeVisible();

    await page.getByLabel("Answer type").selectOption("multiple_correct");
    await page.getByLabel("How many options?").selectOption("3");
    await expect(page.getByLabel("Option D")).toHaveCount(0);
    await expect(page.getByText("Correct options (select all that are correct)")).toBeVisible();

    // Diagrams upload straight from the editor and show in the live preview.
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
    await page.locator("#qimg").setInputFiles({ name: "diagram.png", mimeType: "image/png", buffer: png });
    await expect(page.getByTestId("qimg-uploader").locator("img")).toHaveCount(1);
    const src = await page.getByTestId("qimg-uploader").locator("img").getAttribute("src");
    expect(src).toMatch(/^\/api\/images\/[a-f0-9]{24}$/);
    expect((await page.request.get(src!)).headers()["content-type"]).toBe("image/png");
    await page.locator("#simg").setInputFiles({ name: "sol.png", mimeType: "image/png", buffer: png });
    await expect(page.getByTestId("simg-uploader").locator("img")).toHaveCount(1);
    // Image-to-equation extraction is gone.
    await expect(page.getByRole("button", { name: /Equation from image/ })).toHaveCount(0);
  });

  test("a new question asks for the bank first; TNP Custom needs Technical / Non-Technical and offers matching subjects", async ({ page }) => {
    await login(page, ADMIN.email, ADMIN.password);
    await page.goto("/admin/questions/new");
    await expect(page.getByTestId("qbank-database")).toHaveAttribute("aria-checked", "true");
    await page.getByTestId("qbank-training_placement").click();
    await expect(page.locator("#subject")).toBeDisabled();
    await page.getByTestId("qtnp-non_technical").click();
    await expect(page.locator("#subject option")).toHaveText(["Quantitative Aptitude", "Logical Reasoning", "Verbal Ability"]);
    await page.locator("#subject").selectOption("Logical Reasoning");
    const text = `If all bloops are razzies and all razzies are lazzies, are all bloops lazzies? ${Date.now()}`;
    await page.getByLabel("Question text").fill(text);
    await page.getByLabel("Option A").fill("Yes");
    await page.getByLabel("Option B").fill("No");
    await page.getByLabel("Option C").fill("Cannot say");
    await page.getByLabel("Option D").fill("Only some");
    await page.locator("#correctOption").selectOption("1");
    await page.getByTestId("question-submit").click();
    await expect(page).toHaveURL(/\/admin\/placement/);
    const list = await (await page.request.get(`/api/admin/questions?bank=training_placement&placementCategory=non_technical&search=${encodeURIComponent("bloops are razzies")}`)).json();
    expect(list.items.length).toBeGreaterThanOrEqual(1);
    expect(list.items[0]).toMatchObject({ subject: "Logical Reasoning", placementCategory: "non_technical" });
  });

  test("selecting a topic offers 'Add a question to this topic' with subject and topic filled in", async ({ page }) => {
    await login(page, ADMIN.email, ADMIN.password);
    await page.goto("/admin/questions?subject=Physics");
    await page.getByRole("complementary", { name: "Topics" }).getByRole("button").nth(1).click();
    const bar = page.getByTestId("topic-add-bar");
    await expect(bar).toBeVisible();
    const topic = (await bar.locator("span.font-semibold").textContent())!.trim();
    await page.getByTestId("topic-add-question").click();
    await expect(page).toHaveURL(/\/admin\/questions\/new\?/);
    await expect(page.locator("#subject")).toHaveValue("Physics");
    await expect(page.locator("#topic")).toHaveValue(topic);
  });

});

test.describe("Import page samples and merged navigation", () => {
  test("import page offers view and download for every sample, and the sidebar has a single Create Examination entry", async ({ page }) => {
    await login(page, ADMIN.email, ADMIN.password);
    await page.goto("/admin/import/upload");
    for (const f of ["json", "jsonl", "csv"]) await expect(page.getByTestId(`sample-${f}`)).toHaveAttribute("href", `/samples/sgsu-sample-questions.${f}`);
    await page.getByTestId("sample-view-csv").click();
    await expect(page.getByTestId("sample-preview")).toContainText("questionType");
    await page.keyboard.press("Escape");
    const nav = page.getByRole("navigation").first();
    await expect(nav.getByRole("link", { name: "Sample Formats" })).toHaveCount(0);
    await expect(nav.getByRole("link", { name: "Coding Questions" })).toHaveCount(0);
    await expect(nav.getByRole("link", { name: "Custom Generate" })).toHaveCount(0);
  });
});
