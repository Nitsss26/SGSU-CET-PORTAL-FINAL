/**
 * Security profiles saved in Settings → Examination Defaults. An exam copies the chosen profile's
 * values when it is created (a snapshot), so later edits never change existing exams or running attempts.
 */
import { z } from "zod";
import { cameraMonitoringSchema, securitySettingsSchema } from "@/lib/validation/exams";

export const PROFILE_KEYS = ["proctored", "standard", "practice"] as const;
export type ProfileKey = (typeof PROFILE_KEYS)[number];

export const securityProfileSchema = z.object({
  key: z.enum(PROFILE_KEYS),
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(300).default(""),
  security: securitySettingsSchema,
  cameraMonitoring: cameraMonitoringSchema,
});
export type SecurityProfile = z.infer<typeof securityProfileSchema>;

/** Initial values. Camera and microphone are only used after the student is told and grants permission. */
export function initialProfiles(): SecurityProfile[] {
  return [
    securityProfileSchema.parse({
      key: "proctored",
      name: "Proctored Examination",
      description: "Camera, microphone, fullscreen and network monitoring. Recommended for official examinations.",
      security: {
        fullscreen: true, tabSwitchWarnings: true, fullscreenExitWarnings: true, focusLossWarnings: true,
        camera: true, microphone: true, soundMonitoring: true,
        maxWarnings: 3, terminateOnMaxWarnings: true, oneAttempt: true, autoFinalizeOnTimeout: true,
        networkPolicy: "auto_submit", networkGraceSeconds: 120,
        cameraDisconnectPolicy: "auto_submit", cameraGraceSeconds: 5,
        microphoneDisconnectPolicy: "auto_submit", microphoneGraceSeconds: 5,
        audioAlertSeconds: 2, audioSustainSeconds: 3, watermark: true, requireVerifiedStudent: false,
      },
      cameraMonitoring: {
        enabled: true, requireCamera: true, facePresenceDetection: true, faceAbsenceGraceSeconds: 15,
        initialReminderSeconds: 2, sustainedAlertSeconds: 3, headOrientationMonitoring: true, headTurnSeconds: 2,
        visibilityWarnings: true, autoSubmitOnWarningLimit: false, countTowardSharedLimit: true, eventLoggingEnabled: true,
      },
    }),
    securityProfileSchema.parse({
      key: "standard",
      name: "Standard Examination",
      description: "Fullscreen and tab monitoring without camera or microphone.",
      security: { fullscreen: true, tabSwitchWarnings: true, fullscreenExitWarnings: true, focusLossWarnings: false, camera: false, microphone: false, soundMonitoring: false, maxWarnings: 3, terminateOnMaxWarnings: true, oneAttempt: true, networkPolicy: "resume", networkGraceSeconds: 90, watermark: true },
      cameraMonitoring: { enabled: false },
    }),
    securityProfileSchema.parse({
      key: "practice",
      name: "Practice Examination",
      description: "Relaxed rules for practice and mock tests: no fullscreen, no automatic submission for warnings.",
      security: { fullscreen: false, tabSwitchWarnings: false, fullscreenExitWarnings: false, focusLossWarnings: false, camera: false, microphone: false, soundMonitoring: false, maxWarnings: 3, terminateOnMaxWarnings: false, oneAttempt: false, networkPolicy: "resume", networkGraceSeconds: 90, watermark: true },
      cameraMonitoring: { enabled: false },
    }),
  ];
}

/**
 * Revision of the initial values. Saved profiles still holding an older revision's untouched defaults
 * are moved to the new defaults once; values an administrator changed are never overwritten.
 */
export const PROFILE_DEFAULTS_REVISION = 5;
export const REVISION_2_CHANGES = {
  proctored: {
    security: { cameraGraceSeconds: [10, 5], microphoneGraceSeconds: [10, 5], networkGraceSeconds: [60, 30] },
    cameraMonitoring: { countTowardSharedLimit: [false, true] },
  },
} as const;

/** Plain-language summary of what a profile turns on (used in the wizard, preview and settings). */
export function profileSummary(p: Pick<SecurityProfile, "security" | "cameraMonitoring">) {
  const s = p.security;
  const c = p.cameraMonitoring;
  const on = (b: boolean) => (b ? "Enabled" : "Disabled");
  return [
    { label: "Camera monitoring", value: on(!!c.enabled), informational: true },
    { label: "Face presence detection", value: on(!!c.enabled && !!c.facePresenceDetection) + (c.enabled && c.facePresenceDetection && c.countTowardSharedLimit ? " · counts in the warning limit" : ""), informational: !(c.enabled && c.facePresenceDetection && c.countTowardSharedLimit) },
    { label: "Head orientation monitoring", value: on(!!c.enabled && !!c.headOrientationMonitoring), informational: true },
    { label: "Initial alert", value: `${c.initialReminderSeconds ?? 2} seconds`, informational: true },
    { label: "Sustained activity alert", value: `${c.sustainedAlertSeconds ?? 3} seconds`, informational: true },
    { label: "Microphone monitoring", value: on(!!s.microphone && !!s.soundMonitoring), informational: true },
    { label: "Fullscreen requirement", value: on(!!s.fullscreen), informational: false },
    { label: "Tab visibility monitoring", value: on(!!s.tabSwitchWarnings), informational: false },
    { label: "Window focus monitoring", value: on(!!s.focusLossWarnings), informational: false },
    { label: "Confirmed warning limit", value: `${s.maxWarnings}${s.terminateOnMaxWarnings ? " (exam submitted at the limit)" : " (alerts only)"} · one count for fullscreen, tab, window${c.enabled && c.countTowardSharedLimit ? " and face not visible" : ""}`, informational: false },
    { label: "Network loss", value: s.networkPolicy === "auto_submit" ? `Submit after ${s.networkGraceSeconds}s without connection` : "Resume after reconnecting", informational: false },
    { label: "Camera turned off", value: s.camera ? (s.cameraDisconnectPolicy === "auto_submit" ? `Submit after ${s.cameraGraceSeconds}s` : "Reminder only") : "Not used", informational: false },
    { label: "Microphone turned off", value: s.microphone ? (s.microphoneDisconnectPolicy === "auto_submit" ? `Submit after ${s.microphoneGraceSeconds}s` : "Reminder only") : "Not used", informational: false },
    { label: "Student watermark", value: on(s.watermark !== false), informational: true },
    { label: "One attempt per student", value: on(!!s.oneAttempt), informational: false },
    { label: "Student verification required", value: s.requireVerifiedStudent ? "Yes" : "No (optional)", informational: false },
  ];
}
