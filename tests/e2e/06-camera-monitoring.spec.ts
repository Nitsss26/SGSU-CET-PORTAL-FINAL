import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { ADMIN, adminRequest, login, mockVisibilityHidden, publishExamViaApi, signupViaApi } from "./helpers";

/**
 * AI camera monitoring. Chrome runs with a fake camera (--use-fake-device-for-media-stream), and
 * face detection results come from a deterministic test sequence (window.__SGSU_FACE_TEST__), so
 * every warning is reproducible. Real-device camera behaviour needs separate manual checks.
 */
test.describe.configure({ mode: "serial" });

const FAST = { faceAbsenceGraceSeconds: 5, recoveryConfirmationSeconds: 1, minWarningIntervalSeconds: 5 };
const CAMERA = (over: Record<string, unknown> = {}) => ({ enabled: true, requireCamera: true, facePresenceDetection: true, maxWarnings: 3, autoSubmitOnWarningLimit: true, ...FAST, ...over });
const SECURITY = { fullscreen: false, tabSwitchWarnings: false, fullscreenExitWarnings: false };

type Kind = "face" | "no_face" | "unclear";

async function monitoredExam(browser: Browser, cameraMonitoring: Record<string, unknown>, security: Record<string, unknown> = SECURITY) {
  const admin = await adminRequest(browser);
  const r = await publishExamViaApi(admin.request, { settings: { security, cameraMonitoring } });
  await admin.close();
  return r;
}

async function studentContext(browser: Browser, opts: { kind?: Kind; unavailable?: boolean; deny?: boolean; dark?: boolean } = {}) {
  const ctx = await browser.newContext();
  await ctx.addInitScript((o) => {
    (window as unknown as { __SGSU_FACE_TEST__: unknown }).__SGSU_FACE_TEST__ = o.unavailable ? { unavailable: true } : { kind: o.kind ?? "face" };
    if (o.dark) localStorage.setItem("sgsu-theme", "dark");
    const md = navigator.mediaDevices;
    if (md) {
      const orig = md.getUserMedia.bind(md);
      (window as unknown as { __streams: MediaStream[] }).__streams = [];
      md.getUserMedia = async (c?: MediaStreamConstraints) => {
        if (o.deny) throw new DOMException("Permission denied", "NotAllowedError");
        const s = await orig(c);
        (window as unknown as { __streams: MediaStream[] }).__streams.push(s);
        return s;
      };
    }
  }, opts);
  const page = await ctx.newPage();
  const email = `cam-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@e2e.sgsu`;
  await signupViaApi(page.request, email);
  return { ctx, page };
}

const setFace = (page: Page, kind: Kind) => page.evaluate((k) => ((window as unknown as { __SGSU_FACE_TEST__: { kind: string } }).__SGSU_FACE_TEST__.kind = k), kind);

async function verifyAndStart(page: Page, token: string) {
  await page.goto(`/exam/${token}`);
  const v = page.getByTestId("camera-verification");
  await expect(v.getByText("Position yourself so your face is clearly visible in the camera.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue to Examination" })).toBeDisabled();
  await v.getByRole("button", { name: "Check Camera" }).click();
  await expect(page.getByTestId("perm-status")).toHaveText("Granted");
  await expect(page.getByTestId("face-check-status")).toHaveText("Face visible");
  await expect(page.getByTestId("camera-ready")).toHaveText("Ready");
  await page.getByText("I understand and agree to camera monitoring").click();
  await page.getByText("I have read and understood the instructions").click();
  await page.getByRole("button", { name: "Continue to Examination" }).click();
  await page.waitForURL(/\/attempt\/[a-f\d]{24}$/);
  await expect(page.getByText("Question 1", { exact: true })).toBeVisible();
  await expect(page.getByTestId("camera-status")).toHaveText("Active");
  await expect(page.getByTestId("face-status")).toHaveText("Visible");
  return page.url().split("/").pop()!;
}

async function acknowledgeWarning(page: Page, n: number, max: number, title: string) {
  const dlg = page.getByRole("dialog");
  await expect(dlg.getByTestId("camera-warning-number")).toHaveText(`Warning ${n} of ${max}`, { timeout: 20_000 });
  await expect(dlg.getByRole("heading", { name: title })).toBeVisible();
  await dlg.getByRole("button", { name: "I understand" }).click();
  await expect(page.getByTestId("camera-warnings")).toHaveText(`${n}/${max}`);
}

test.describe("AI camera monitoring", () => {
  test("admin settings: camera options live in the saved security profiles and are explained", async ({ page }) => {
    await login(page, ADMIN.email, ADMIN.password);
    await page.goto("/admin/settings/exam-defaults");
    const proctored = page.getByTestId("profile-editor-proctored");
    await expect(proctored.getByText("Camera monitoring", { exact: true })).toBeVisible();
    await expect(proctored.getByText(/No video is recorded or uploaded, and no face recognition is done/)).toBeVisible();
    await expect(proctored.getByRole("switch", { name: "Enable camera monitoring" })).toHaveAttribute("aria-checked", "true");
    await expect(proctored.getByRole("switch", { name: "Head direction (left/right) notes" })).toHaveAttribute("aria-checked", "true");
    await expect(proctored.getByLabel("Initial alert after")).toHaveValue("2");
    await expect(proctored.getByLabel("Sustained activity alert after")).toHaveValue("3");
    const standard = page.getByTestId("profile-editor-standard");
    await expect(standard.getByRole("switch", { name: "Enable camera monitoring" })).toHaveAttribute("aria-checked", "false");
  });

  test("camera permission denied blocks the start and offers an accommodation", async ({ browser }) => {
    const { token } = await monitoredExam(browser, CAMERA());
    const { ctx, page } = await studentContext(browser, { deny: true });
    await page.goto(`/exam/${token}`);
    await page.getByTestId("camera-verification").getByRole("button", { name: "Check Camera" }).click();
    await expect(page.getByTestId("perm-status")).toHaveText("Denied");
    await page.getByText("I understand and agree to camera monitoring").click();
    await page.getByText("I have read and understood the instructions").click();
    await expect(page.getByRole("button", { name: "Continue to Examination" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Request an accommodation" })).toBeVisible();
    await ctx.close();
  });

  test("unsupported device: face detection unavailable is handled, exam can continue", async ({ browser }) => {
    const { token } = await monitoredExam(browser, CAMERA());
    const { ctx, page } = await studentContext(browser, { unavailable: true });
    await page.goto(`/exam/${token}`);
    await page.getByTestId("camera-verification").getByRole("button", { name: "Check Camera" }).click();
    await expect(page.getByTestId("face-check-status")).toHaveText("Not supported on this device");
    await expect(page.getByText(/no face-visibility warnings will be issued/)).toBeVisible();
    await page.getByText("I understand and agree to camera monitoring").click();
    await page.getByText("I have read and understood the instructions").click();
    await expect(page.getByRole("button", { name: "Continue to Examination" })).toBeEnabled();
    await ctx.close();
  });

  test("warnings 1–3 with automatic submission; short absences and recovery do not count", async ({ browser }) => {
    const { id, token } = await monitoredExam(browser, CAMERA());
    const { ctx, page } = await studentContext(browser);
    const attemptId = await verifyAndStart(page, token);
    await page.getByRole("radio").nth(1).click();
    await expect(page.getByTestId("save-status")).toContainText("Saved");

    // Temporarily out of frame (shorter than the 5 s grace period): no warning.
    await setFace(page, "no_face");
    await expect(page.getByTestId("camera-banner")).toContainText("NO FACE DETECTED", { timeout: 8_000 });
    await expect(page.getByTestId("camera-banner")).toContainText("NO FACE DETECTED"); await expect(page.getByTestId("camera-banner")).toContainText("Please sit properly.");
    await setFace(page, "face");
    await expect(page.getByTestId("camera-banner")).toHaveCount(0, { timeout: 8_000 });
    await page.waitForTimeout(3_000);
    await expect(page.getByTestId("camera-warnings")).toHaveText("0/3");

    // Sustained absence: warning 1, 2, 3 (auto-submitted).
    await setFace(page, "no_face");
    await acknowledgeWarning(page, 1, 3, "No Face Detected");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    const dlg = page.getByRole("dialog");
    await expect(dlg.getByTestId("camera-warning-number")).toHaveText("Warning 2 of 3", { timeout: 20_000 });
    await expect(dlg.getByRole("heading", { name: "Face Not Visible" })).toBeVisible();
    await expect(dlg.getByText("Another confirmed violation may automatically end your examination.")).toBeVisible();
    await dlg.getByRole("button", { name: "I understand" }).click();
    await expect(page.getByText("Examination Automatically Submitted")).toBeVisible({ timeout: 25_000 });
    await expect(page.getByText("Your examination has been ended because the configured camera visibility warning limit was reached.", { exact: false })).toBeVisible();

    const s = await (await page.request.get(`/api/attempts/${attemptId}`)).json();
    expect(s.status).toBe("auto_submitted");
    expect(s.finalizationReason).toBe("camera_warning_limit");
    const res = await (await page.request.get(`/api/student/results/${attemptId}`)).json();
    expect(res.visible).toBe(true);
    expect(res.result.attempted ?? res.result.attemptedCount).toBe(1);
    await ctx.close();

    // Admin monitoring reflects it, with the event history.
    const admin = await browser.newPage();
    await login(admin, ADMIN.email, ADMIN.password);
    await admin.goto(`/admin/exams/${id}/monitor`);
    const row = admin.getByTestId("monitor-row").first();
    await expect(row.getByTestId("monitor-camera")).toHaveText("Examination Auto-Submitted");
    await expect(row.getByTestId("monitor-camera-warnings")).toHaveText("3/3");
    await row.getByRole("button", { name: /Details/ }).click();
    const actions = admin.getByTestId("event-history").getByTestId("event-action");
    await expect(actions.filter({ hasText: "Examination auto-submitted" })).toHaveCount(1);
    await expect(actions.filter({ hasText: "Warning issued" })).toHaveCount(2);
    await admin.close();
  });

  test("auto-submit off: exam continues at the limit; an admin withdraws an incorrect warning", async ({ browser }) => {
    const { id, token } = await monitoredExam(browser, CAMERA({ autoSubmitOnWarningLimit: false, maxWarnings: 1 }));
    const { ctx, page } = await studentContext(browser);
    const attemptId = await verifyAndStart(page, token);
    await setFace(page, "no_face");
    const dlg = page.getByRole("dialog");
    await expect(dlg.getByTestId("camera-warning-number")).toHaveText("Warning 1 of 1", { timeout: 20_000 });
    await dlg.getByRole("button", { name: "I understand" }).click();
    await setFace(page, "face");
    await expect(page.getByText("Question 1", { exact: true })).toBeVisible();
    expect((await (await page.request.get(`/api/attempts/${attemptId}`)).json()).status).toBe("in_progress");

    const admin = await adminRequest(browser);
    const events = (await (await admin.request.get(`/api/admin/exams/${id}/attempts/${attemptId}/events`)).json()).events as { id: string; countedAsWarning: boolean; actionTaken: string }[];
    const w = events.find((e) => e.countedAsWarning)!;
    expect(w.actionTaken).toBe("limit_reached_review");
    const r = await admin.request.patch(`/api/admin/exams/${id}/events/${w.id}`, { data: { reviewStatus: "dismissed", note: "Lighting problem" } });
    expect((await r.json()).warningWithdrawn).toBe(true);
    const mon = await (await admin.request.get(`/api/admin/exams/${id}/monitoring`)).json();
    expect(mon.rows.find((x: { attemptId: string }) => x.attemptId === attemptId).cameraWarningCount).toBe(0);
    await admin.close();
    await ctx.close();
  });

  test("camera disconnection and network failure are not counted as misconduct", async ({ browser }) => {
    const { token } = await monitoredExam(browser, CAMERA());
    const { ctx, page } = await studentContext(browser);
    const attemptId = await verifyAndStart(page, token);
    await page.evaluate(() => (window as unknown as { __streams: MediaStream[] }).__streams.at(-1)!.getVideoTracks()[0].dispatchEvent(new Event("ended")));
    await expect(page.getByTestId("camera-banner")).toContainText("CAMERA CONNECTION LOST");
    await expect(page.getByTestId("camera-banner")).toContainText("Your camera connection was interrupted. Please reconnect your camera.");
    await expect(page.getByTestId("camera-status")).toHaveText("Disconnected");
    await page.getByTestId("camera-banner").getByRole("button", { name: "Reconnect" }).click();
    await expect(page.getByTestId("camera-status")).toHaveText("Active");

    await page.getByRole("radio").nth(0).click();
    await ctx.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event("offline")));
    await page.waitForTimeout(3_000);
    await ctx.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect(page.getByTestId("save-status")).toContainText("Saved", { timeout: 20_000 });
    await expect(page.getByTestId("camera-warnings")).toHaveText("0/3");
    const s = await (await page.request.get(`/api/attempts/${attemptId}`)).json();
    expect(s.cameraWarningCount).toBe(0);
    expect(s.warningCount).toBe(0);
    expect(Object.values(s.answers as Record<string, { selectedOption: number | null }>).some((a) => a.selectedOption !== null)).toBe(true);
    await ctx.close();
  });

  test("shared limit: a tab switch and a camera warning add up and end the exam", async ({ browser }) => {
    const { token } = await monitoredExam(browser, CAMERA({ countTowardSharedLimit: true }), { ...SECURITY, tabSwitchWarnings: true, maxWarnings: 2, terminateOnMaxWarnings: true });
    const { ctx, page } = await studentContext(browser);
    await verifyAndStart(page, token);
    await mockVisibilityHidden(page);
    await expect(page.getByText(/Warning 1 of 2: you switched away/)).toBeVisible();
    await page.getByRole("button", { name: /I understand|Continue|OK/ }).first().click().catch(() => undefined);
    await expect(page.getByTestId("camera-warnings")).toHaveText("1/2");
    await setFace(page, "no_face");
    await expect(page.getByText("Examination Automatically Submitted")).toBeVisible({ timeout: 25_000 });
    await ctx.close();
  });

  test("students are monitored independently; dark theme renders the camera panel", async ({ browser }) => {
    const { id, token } = await monitoredExam(browser, CAMERA({ autoSubmitOnWarningLimit: false }));
    const a = await studentContext(browser, { dark: true });
    const b = await studentContext(browser);
    const [attA, attB] = await Promise.all([verifyAndStart(a.page, token), verifyAndStart(b.page, token)]);
    expect(await a.page.evaluate(() => document.documentElement.classList.contains("dark"))).toBe(true);
    await expect(a.page.getByTestId("camera-panel")).toBeVisible();
    await setFace(a.page, "unclear");
    await expect(a.page.getByTestId("camera-banner")).toContainText("CAMERA VIEW UNCLEAR", { timeout: 8_000 });
    await expect(a.page.getByRole("dialog").getByRole("heading", { name: "Camera View Unclear" })).toBeVisible({ timeout: 20_000 });
    await b.page.waitForTimeout(2_000);
    const admin = await adminRequest(browser);
    const mon = await (await admin.request.get(`/api/admin/exams/${id}/monitoring`)).json();
    const rowA = mon.rows.find((r: { attemptId: string }) => r.attemptId === attA);
    const rowB = mon.rows.find((r: { attemptId: string }) => r.attemptId === attB);
    expect(rowA.cameraWarningCount).toBe(1);
    expect(rowB.cameraWarningCount).toBe(0);
    expect(rowB.camera.face).toBe("Face Visible");
    await admin.close();
    await a.ctx.close();
    await b.ctx.close();
  });

  test("an approved camera accommodation removes the camera requirement for that student", async ({ browser }) => {
    const { id, token } = await monitoredExam(browser, CAMERA());
    const { ctx, page } = await studentContext(browser);
    await page.goto(`/exam/${token}`);
    const req = await page.request.post(`/api/exams/${token}/accommodation`, { data: { reason: "My laptop has no working camera.", camera: true, microphone: false, fullscreen: false } });
    expect(req.ok(), await req.text()).toBeTruthy();
    const admin = await adminRequest(browser);
    const mon = await (await admin.request.get(`/api/admin/exams/${id}/monitoring`)).json();
    const acc = mon.accommodations[0];
    expect((await admin.request.patch(`/api/admin/exams/${id}/accommodations/${acc.id ?? acc._id}`, { data: { approve: true } })).ok()).toBeTruthy();
    await admin.close();
    await page.reload();
    await expect(page.getByTestId("camera-verification")).toHaveCount(0);
    await page.getByText("I have read and understood the instructions").click();
    await page.getByRole("button", { name: "Start Examination" }).click();
    await page.waitForURL(/\/attempt\//);
    await expect(page.getByText("Question 1", { exact: true })).toBeVisible();
    await expect(page.getByTestId("camera-panel")).toHaveCount(0);
    await ctx.close();
  });
});

export type { BrowserContext };
