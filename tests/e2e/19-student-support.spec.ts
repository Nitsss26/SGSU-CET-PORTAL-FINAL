import { test, expect } from "@playwright/test";
import { ADMIN, login, signupViaApi } from "./helpers";

const S = Date.now().toString(36);

test.describe.serial("Student help assistant and Help Desk", () => {
  const email = `help-${S}@e2e.sgsu`;

  test("login page: 'Need any help?' opens the assistant; guided login help; request without signing in", async ({ page }) => {
    await page.goto("/login");
    await page.getByTestId("support-open").click();
    const chat = page.getByRole("dialog", { name: "SGSU CET Student Support" });
    await expect(chat).toContainText("Welcome to SGSU CET Student Support");
    await chat.getByRole("button", { name: "Unable to Login" }).click();
    await chat.getByRole("button", { name: "My credentials are not working" }).click();
    await expect(chat).toContainText("registered email address instead of your Login ID");
    // Typed question → intent match.
    await chat.getByPlaceholder("Type your issue here...").fill("I forgot my password");
    await chat.getByRole("button", { name: "Send" }).click();
    await expect(chat).toContainText("cannot be reset by students");
    await chat.getByRole("button", { name: "Request new credentials" }).click();
    const form = chat.getByTestId("support-ticket-form");
    await form.getByLabel("Your name").fill("Help Tester");
    await form.getByLabel("Registered email").fill(`public-${S}@e2e.sgsu`);
    await form.getByLabel("Describe what happened").fill("I lost the email with my password.");
    await form.getByTestId("support-submit").click();
    await expect(chat).toContainText(/Ticket ID: CET-SUP-\d{4}-\d{5}/);
  });

  test("assistant is not shown on admin pages", async ({ page }) => {
    await login(page, ADMIN.email, ADMIN.password);
    await page.goto("/admin");
    await expect(page.getByTestId("support-open")).toHaveCount(0);
  });

  test("signed-in student raises an examination review; sees it under My Support Requests", async ({ page, request }) => {
    await signupViaApi(request, email);
    await login(page, email, "Student@123");
    await page.goto("/student/support");
    await expect(page.getByTestId("my-support")).toContainText("No support requests yet");
    await page.getByTestId("support-open").click();
    const chat = page.getByRole("dialog", { name: "SGSU CET Student Support" });
    await chat.getByRole("button", { name: "Examination Automatically Submitted" }).click();
    await expect(chat).toContainText("reattempt is not automatic");
    await chat.getByRole("button", { name: "Request examination review" }).click();
    const form = chat.getByTestId("support-ticket-form");
    await expect(form.getByLabel("Your name")).toHaveCount(0);
    await form.getByLabel("Describe what happened").fill("My camera stopped and the exam was submitted automatically.");
    await form.getByTestId("support-submit").click();
    await expect(chat).toContainText("submitted successfully");
    await page.reload();
    await expect(page.getByTestId("my-support")).toContainText("Examination automatically submitted");
    await expect(page.getByTestId("my-support")).toContainText("Open");
  });

  test("admin Help Desk: summary, reply (student sees it), internal note hidden, decision; support contact settings", async ({ page, browser }) => {
    await login(page, ADMIN.email, ADMIN.password);
    await page.goto("/admin");
    await page.getByRole("navigation").getByRole("link", { name: "Student Help Desk" }).click();
    const table = page.getByTestId("support-table");
    await expect(table).toContainText(email);
    await table.getByRole("row", { name: new RegExp(email) }).getByRole("link", { name: "View" }).click();
    const d = page.getByTestId("ticket-detail");
    await expect(d).toContainText("My camera stopped");
    await d.getByLabel("Message").fill("We are checking your camera logs.");
    await d.getByTestId("ticket-send").click();
    await expect(page.getByText(/Reply sent|could not be sent/)).toBeVisible();
    await d.getByLabel("Internal note").check();
    await d.getByLabel("Message").fill("Logs show camera disconnects – internal only.");
    await d.getByTestId("ticket-send").click();
    await expect(d.getByTestId("ticket-messages")).toContainText("internal only");
    await d.getByLabel("Decision").selectOption("technical_issue_confirmed");
    await d.getByLabel("Remarks for the student").fill("Camera fault confirmed.");
    await d.getByTestId("ticket-decide").click();
    await expect(d).toContainText("Decision: Technical issue confirmed");

    // Student sees the reply and decision, never the internal note.
    const ctx = await browser.newContext();
    const sp = await ctx.newPage();
    await login(sp, email, "Student@123");
    await sp.goto("/student/support");
    await sp.getByRole("button", { name: /Examination automatically submitted/ }).click();
    await expect(sp.getByTestId("my-support")).toContainText("We are checking your camera logs.");
    await expect(sp.getByTestId("my-support")).toContainText("Technical issue confirmed");
    await expect(sp.getByTestId("my-support")).not.toContainText("internal only");
    await ctx.close();

    // Contact details appear in the assistant only when switched on.
    await page.goto("/admin/support");
    await page.getByRole("tab", { name: "Support Contact Details" }).click();
    const st = page.getByTestId("support-settings");
    await st.getByLabel("Official contact number").fill("+91 755 400 0000");
    await st.getByLabel("Enable phone support").check();
    await st.getByTestId("support-settings-save").click();
    await expect(page.getByText("Support contact details saved.")).toBeVisible();
    const pub = await browser.newContext();
    const pp = await pub.newPage();
    await pp.goto("/login");
    await pp.getByTestId("support-open").click();
    await pp.getByRole("button", { name: "Contact Administrator" }).click();
    await expect(pp.getByTestId("support-contact")).toContainText("+91 755 400 0000");
    await expect(pp.getByRole("link", { name: /Call Administrator/ })).toHaveAttribute("href", "tel:+917554000000");
    await pub.close();
  });
});
