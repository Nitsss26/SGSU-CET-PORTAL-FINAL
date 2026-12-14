/**
 * Turns per-frame observations into stable face-presence states and confirmed violations.
 * Pure and deterministic (time is passed in), so it can be unit-tested with exact sequences.
 *
 * Rules
 * - A single failed frame never matters: an episode starts only after problem frames have
 *   continued for `confirmMs` without a face in between. It is shown after `displayDelayMs` and
 *   becomes a violation after `graceMs` (both measured from the first problem frame).
 * - A problem ends only after the face has been visible continuously for `recoveryMs`
 *   (short flickers of detection do not reset the timer either way).
 * - While a problem continues, further violations need both another full grace period and at
 *   least `minIntervalMs` since the previous violation. One episode can therefore not produce a
 *   burst of warnings, but a student who stays away keeps receiving them.
 */

export type FrameKind = "face" | "no_face" | "unclear";
export type PresenceStatus = "visible" | "checking" | "no_face" | "unclear";
export type ViolationType = "face_absent" | "camera_unclear";

export interface PresenceConfig {
  graceMs: number;
  recoveryMs: number;
  minIntervalMs: number;
  displayDelayMs?: number;
  confirmMs?: number;
}

export interface Violation {
  type: ViolationType;
  startedAt: number;
  durationMs: number;
}

export interface PresenceState {
  status: PresenceStatus;
  /** Start of the current problem episode (null when the face is visible). */
  problemSince: number | null;
  /** Start of a run of problem frames not yet confirmed as an episode. */
  pendingSince: number | null;
  /** Kind of the most recent problem frame in this episode. */
  problemKind: "no_face" | "unclear" | null;
  /** Start of the current run of face-visible frames inside a problem episode. */
  visibleSince: number | null;
  lastViolationAt: number | null;
  /** Number of unclear vs no-face frames in the episode, to name the violation fairly. */
  unclearFrames: number;
  noFaceFrames: number;
}

export const initialPresence = (): PresenceState => ({ status: "checking", problemSince: null, pendingSince: null, problemKind: null, visibleSince: null, lastViolationAt: null, unclearFrames: 0, noFaceFrames: 0 });

export interface PresenceUpdate {
  state: PresenceState;
  violation: Violation | null;
  /** Emitted once when a problem episode ends (face confirmed visible again). */
  recovered: { durationMs: number; kind: "no_face" | "unclear" } | null;
}

export function updatePresence(prev: PresenceState, kind: FrameKind, now: number, cfg: PresenceConfig): PresenceUpdate {
  const displayDelay = cfg.displayDelayMs ?? 3000;
  const confirm = cfg.confirmMs ?? 2000;
  const s: PresenceState = { ...prev };
  let violation: Violation | null = null;
  let recovered: PresenceUpdate["recovered"] = null;

  if (kind === "face") {
    if (s.problemSince === null) {
      s.status = "visible";
      s.visibleSince = null;
      s.pendingSince = null;
      s.unclearFrames = 0;
      s.noFaceFrames = 0;
      return { state: s, violation, recovered };
    }
    s.visibleSince ??= now;
    if (now - s.visibleSince >= cfg.recoveryMs) {
      recovered = { durationMs: s.visibleSince - s.problemSince, kind: s.problemKind ?? "no_face" };
      s.problemSince = null;
      s.pendingSince = null;
      s.problemKind = null;
      s.visibleSince = null;
      s.unclearFrames = 0;
      s.noFaceFrames = 0;
      s.status = "visible";
    }
    return { state: s, violation, recovered };
  }

  // A problem frame.
  s.visibleSince = null;
  s.problemKind = kind;
  if (kind === "unclear") s.unclearFrames++;
  else s.noFaceFrames++;
  if (s.problemSince === null) {
    s.pendingSince ??= now;
    if (now - s.pendingSince < confirm) {
      return { state: s, violation, recovered };
    }
    s.problemSince = s.pendingSince;
    s.pendingSince = null;
  }

  const elapsed = now - s.problemSince;
  if (elapsed >= displayDelay) s.status = kind === "unclear" && s.unclearFrames >= s.noFaceFrames ? "unclear" : "no_face";
  else if (prev.status === "visible" || prev.status === "checking") s.status = prev.status;

  const since = Math.max(s.problemSince, s.lastViolationAt ?? -Infinity);
  const intervalOk = s.lastViolationAt === null || now - s.lastViolationAt >= cfg.minIntervalMs;
  if (now - since >= cfg.graceMs && intervalOk) {
    violation = { type: s.unclearFrames > s.noFaceFrames ? "camera_unclear" : "face_absent", startedAt: s.problemSince, durationMs: now - s.problemSince };
    s.lastViolationAt = now;
    s.status = violation.type === "camera_unclear" ? "unclear" : "no_face";
  }
  return { state: s, violation, recovered };
}

/** Image statistics used to tell a covered/dark/blocked camera apart from "no face in view". */
export function classifyLuminance(mean: number, std: number): "ok" | "unclear" {
  // Very dark (lens covered) or almost uniform (blocked, frozen or pointing at a wall up close).
  if (mean < 28 || std < 7) return "unclear";
  return "ok";
}
