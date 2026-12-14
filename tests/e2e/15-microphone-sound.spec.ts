import { expect, test } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { adminRequest, publishExamViaApi, signupViaApi } from "./helpers";

/** A speech-like sample (400 ms sound / 300 ms pause), fed to Chrome as the microphone. */
function speechWav() {
  const sr = 16000;
  const n = sr * 21;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write("WAVE", 8); buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write("data", 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const on = i >= sr && ((i * 1000) / sr) % 700 < 400;
    // Soft speech (about −28 dBFS, like talking a little away from a laptop microphone).
    const v = on ? 0.03 * Math.sin((2 * Math.PI * 220 * i) / sr) + 0.012 * Math.sin((2 * Math.PI * 660 * i) / sr) : 0.0015 * Math.sin((2 * Math.PI * 50 * i) / sr);
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  const file = join(tmpdir(), "sgsu-e2e-speech.wav");
  writeFileSync(file, buf);
  return file;
}
const WAV = speechWav();

test.use({ launchOptions: { executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-audio-capture=${WAV}`, "--no-sandbox"] } });

/** Real audio through the browser: talking near the microphone must show "Background Audio Detected". */
test("microphone: soft talking is detected, shown to the student and moves the level meter", async ({ page, browser }) => {
  const admin = await adminRequest(browser);
  const { token } = await publishExamViaApi(admin.request, { settings: { security: { fullscreen: false, tabSwitchWarnings: false, camera: false, microphone: true, soundMonitoring: true, soundThreshold: 60, audioAlertSeconds: 2, audioSustainSeconds: 3 } } });
  await admin.close();
  await signupViaApi(page.request, `mic.${Date.now()}@e2e.sgsu`);
  await page.goto(`/exam/${token}`);
  await page.getByRole("button", { name: "Allow microphone" }).click();
  await page.getByText("I have read and understood the instructions").click();
  await page.getByRole("button", { name: "Start exam" }).click();
  const status = page.getByTestId("audio-status");
  await expect(status).toContainText("Microphone Active");
  // The small level meter moves while the student talks.
  await expect.poll(async () => parseFloat((await page.getByTestId("mic-meter").locator("span").getAttribute("style")) ?? "0".replace(/[^0-9.]/g, "")) || Number(((await page.getByTestId("mic-meter").locator("span").getAttribute("style")) ?? "").replace(/[^0-9.]/g, "")), { timeout: 10_000 }).toBeGreaterThan(20);
  await expect(status).toContainText(/Background Audio Detected|reduce background noise/, { timeout: 20_000 });
});

test("Bluetooth earphones block the start until disconnected (wired are fine)", async ({ page, browser }) => {
  const admin = await adminRequest(browser);
  const { token } = await publishExamViaApi(admin.request, { settings: { security: { fullscreen: false, tabSwitchWarnings: false, camera: false, microphone: true, soundMonitoring: true } } });
  await admin.close();
  // Pretend AirPods are connected until the test removes them.
  await page.addInitScript(() => {
    const w = window as unknown as { __bt: boolean };
    w.__bt = true;
    const orig = navigator.mediaDevices.enumerateDevices.bind(navigator.mediaDevices);
    navigator.mediaDevices.enumerateDevices = async () => {
      const list = await orig();
      return w.__bt ? [...list, { kind: "audiooutput", label: "AirPods Pro", deviceId: "bt1", groupId: "g", toJSON() { return this; } } as MediaDeviceInfo] : list;
    };
  });
  await signupViaApi(page.request, `bt.${Date.now()}@e2e.sgsu`);
  await page.goto(`/exam/${token}`);
  await page.getByRole("button", { name: "Allow microphone" }).click();
  await page.getByText("I have read and understood the instructions").click();
  await expect(page.getByTestId("bluetooth-block")).toContainText("AirPods Pro");
  await expect(page.getByRole("button", { name: /Start exam/i })).toBeDisabled();
  await page.evaluate(() => ((window as unknown as { __bt: boolean }).__bt = false));
  await page.getByTestId("bluetooth-recheck").click();
  await expect(page.getByTestId("bluetooth-block")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Start exam/i })).toBeEnabled();
});
