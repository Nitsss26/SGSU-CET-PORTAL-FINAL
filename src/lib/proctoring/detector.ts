"use client";

import { classifyLuminance, type FrameKind } from "./presence";
import { estimatePose, type HeadPose, type Keypoint } from "./head";

/**
 * On-device face *presence* detection with MediaPipe Face Detection (BlazeFace short-range).
 * The model and WebAssembly runtime are served by this application from /vendor/face-detection
 * (copied from the @mediapipe/face_detection package), so frames are processed entirely in the
 * browser and nothing is uploaded. It answers one question only, "is a face visible?" — no
 * recognition, identity matching, landmarks for emotion, or demographic inference.
 *
 * Browser face detection is not perfectly accurate: lighting, angle, glasses and camera quality
 * all affect it. That is why decisions use sustained results (see presence.ts) and every counted
 * warning can be reviewed and withdrawn by an administrator.
 */

const BASE = "/vendor/face-detection/";
const SAMPLE_W = 32;
const SAMPLE_H = 24;

export interface FrameResult {
  kind: FrameKind;
  /** Mean luminance 0–255 and its standard deviation, from a 32×24 thumbnail. */
  brightness: number;
  contrast: number;
  /** Approximate head orientation when a face is visible (informational only). */
  pose?: HeadPose;
}

export interface PresenceDetector {
  readonly source: "mediapipe" | "test";
  observe(video: HTMLVideoElement): Promise<FrameResult>;
  close(): void;
}

/**
 * Deterministic detector for automated tests. Playwright installs it with addInitScript:
 * `window.__SGSU_FACE_TEST__ = { frames: ["face", "no_face", ...] }` (the last value repeats) or
 * `{ kind: "face" }` changed at runtime. It cannot weaken enforcement: violations are still
 * validated by the server, and a student able to inject scripts could equally block requests.
 */
interface TestHook {
  frames?: FrameKind[];
  kind?: FrameKind;
  unavailable?: boolean;
  pose?: HeadPose;
}
declare global {
  interface Window {
    __SGSU_FACE_TEST__?: TestHook;
    FaceDetection?: new (cfg: { locateFile: (f: string) => string }) => MpFaceDetection;
  }
}
interface MpFaceDetection {
  setOptions(o: { model: "short" | "full"; minDetectionConfidence: number; selfieMode?: boolean }): void;
  onResults(cb: (r: { detections: MpDetection[] }) => void): void;
  initialize(): Promise<void>;
  send(i: { image: HTMLVideoElement | HTMLCanvasElement }): Promise<void>;
  close(): Promise<void>;
}

interface MpDetection {
  boundingBox?: { xCenter: number; yCenter: number; width: number; height: number };
  landmarks?: Keypoint[];
}

let scriptPromise: Promise<void> | null = null;
function loadScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  if (window.FaceDetection) return Promise.resolve();
  scriptPromise ??= new Promise<void>((resolve, reject) => {
    const el = document.createElement("script");
    el.src = `${BASE}face_detection.js`;
    el.async = true;
    el.crossOrigin = "anonymous";
    el.onload = () => resolve();
    el.onerror = () => {
      scriptPromise = null;
      reject(new Error("Face detection files could not be loaded."));
    };
    document.head.appendChild(el);
  });
  return scriptPromise;
}

function luminance(video: HTMLVideoElement, canvas: HTMLCanvasElement) {
  const g = canvas.getContext("2d", { willReadFrequently: true });
  if (!g || !video.videoWidth) return { mean: 0, std: 0 };
  g.drawImage(video, 0, 0, SAMPLE_W, SAMPLE_H);
  const d = g.getImageData(0, 0, SAMPLE_W, SAMPLE_H).data;
  let sum = 0;
  let sq = 0;
  const n = SAMPLE_W * SAMPLE_H;
  for (let i = 0; i < d.length; i += 4) {
    const y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    sum += y;
    sq += y * y;
  }
  const mean = sum / n;
  return { mean, std: Math.sqrt(Math.max(0, sq / n - mean * mean)) };
}

function testDetector(hook: TestHook): PresenceDetector {
  let i = 0;
  return {
    source: "test",
    async observe() {
      const h = window.__SGSU_FACE_TEST__ ?? hook;
      const kind = h.kind ?? h.frames?.[Math.min(i, (h.frames?.length ?? 1) - 1)] ?? "face";
      i++;
      return { kind, brightness: kind === "unclear" ? 5 : 120, contrast: kind === "unclear" ? 2 : 40, pose: kind === "face" ? (h.pose ?? "facing") : undefined };
    },
    close() {},
  };
}

/** Returns null when face detection cannot run on this device (handled as a technical condition). */
export async function createPresenceDetector(): Promise<PresenceDetector | null> {
  if (typeof window === "undefined") return null;
  const hook = window.__SGSU_FACE_TEST__;
  if (hook) return hook.unavailable ? null : testDetector(hook);
  if (typeof WebAssembly === "undefined") return null;
  try {
    await loadScript();
    if (!window.FaceDetection) return null;
    const fd = new window.FaceDetection({ locateFile: (f) => `${BASE}${f}` });
    fd.setOptions({ model: "short", minDetectionConfidence: 0.5 });
    let pending: ((r: { n: number; pose?: HeadPose }) => void) | null = null;
    fd.onResults((r) => {
      const d = r.detections?.[0];
      const b = d?.boundingBox;
      const pose = d ? estimatePose(d.landmarks, b ? { xmin: b.xCenter - b.width / 2, ymin: b.yCenter - b.height / 2, width: b.width, height: b.height } : undefined) : undefined;
      pending?.({ n: r.detections?.length ?? 0, pose });
      pending = null;
    });
    await fd.initialize();
    const canvas = document.createElement("canvas");
    canvas.width = SAMPLE_W;
    canvas.height = SAMPLE_H;
    let busy = false;
    return {
      source: "mediapipe",
      async observe(video) {
        const { mean, std } = luminance(video, canvas);
        if (classifyLuminance(mean, std) === "unclear") return { kind: "unclear", brightness: mean, contrast: std };
        if (busy || video.readyState < 2) return { kind: "face", brightness: mean, contrast: std }; // skip, never penalise
        busy = true;
        try {
          const res = await new Promise<{ n: number; pose?: HeadPose }>((resolve, reject) => {
            pending = resolve;
            fd.send({ image: video }).catch(reject);
            setTimeout(() => resolve({ n: -1 }), 3000);
          });
          // -1: the model did not answer in time (slow device). Treat as "face" so it never counts against the student.
          return { kind: res.n === 0 ? "no_face" : "face", brightness: mean, contrast: std, pose: res.n > 0 ? res.pose : undefined };
        } finally {
          busy = false;
        }
      },
      close() {
        void fd.close().catch(() => undefined);
      },
    };
  } catch {
    return null;
  }
}
