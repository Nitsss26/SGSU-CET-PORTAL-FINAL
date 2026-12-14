/**
 * Approximate head orientation from the six face keypoints of MediaPipe Face Detection
 * (right eye, left eye, nose tip, mouth, right ear, left ear), in normalised image coordinates.
 *
 * This is a rough estimate, not gaze tracking. Results are informational only: a sustained turn
 * (longer than `sustainMs`) produces one event per episode for an administrator to review; it is
 * never a warning and never ends an examination. Natural, short movements produce nothing.
 */

export type HeadPose = "facing" | "left" | "right" | "outside";

export interface Keypoint {
  x: number;
  y: number;
}

/** Yaw threshold as a share of the eye distance (nose offset from the eye midpoint). */
const YAW_RATIO = 0.45;

/**
 * `left`/`right` are from the student's point of view. The camera image is not mirrored, so a
 * student turning to their left moves the nose to the image's right (larger x).
 */
export function estimatePose(keypoints: Keypoint[] | undefined, box?: { xmin: number; ymin: number; width: number; height: number }): HeadPose {
  if (box && (box.xmin < -0.02 || box.ymin < -0.02 || box.xmin + box.width > 1.02 || box.ymin + box.height > 1.02)) return "outside";
  if (!keypoints || keypoints.length < 3) return "facing";
  const [re, le, nose] = keypoints;
  const eyeDist = Math.hypot(le.x - re.x, le.y - re.y);
  if (eyeDist < 0.01) return "facing";
  const midX = (re.x + le.x) / 2;
  const ratio = (nose.x - midX) / eyeDist;
  if (ratio > YAW_RATIO) return "left";
  if (ratio < -YAW_RATIO) return "right";
  return "facing";
}

export interface HeadState {
  pose: HeadPose;
  since: number;
  reported: boolean;
}

export const initialHead = (now = 0): HeadState => ({ pose: "facing", since: now, reported: false });

export type HeadEvent = { type: "head_turned_left" | "head_turned_right" | "face_outside_frame"; durationMs: number } | null;

/** Feeds one observation; returns an event once when a non-facing pose has lasted `sustainMs`. */
export function updateHead(prev: HeadState, pose: HeadPose, now: number, sustainMs: number): { state: HeadState; event: HeadEvent } {
  if (pose !== prev.pose) return { state: { pose, since: now, reported: false }, event: null };
  if (pose === "facing" || prev.reported || now - prev.since < sustainMs) return { state: prev, event: null };
  const type = pose === "left" ? "head_turned_left" : pose === "right" ? "head_turned_right" : "face_outside_frame";
  return { state: { ...prev, reported: true }, event: { type, durationMs: now - prev.since } };
}
