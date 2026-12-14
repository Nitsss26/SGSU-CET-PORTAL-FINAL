"use client";

import { HEAD_TURN_SECONDS } from "@/lib/constants";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Camera, CameraOff, EyeOff, RefreshCw, ScanFace, ShieldAlert } from "lucide-react";
import { api } from "@/lib/client-api";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { createPresenceDetector, type PresenceDetector } from "@/lib/proctoring/detector";
import { initialPresence, updatePresence, type PresenceState } from "@/lib/proctoring/presence";
import { initialHead, updateHead, type HeadPose, type HeadState } from "@/lib/proctoring/head";

export interface CameraMonitoringConfig {
  enabled: boolean;
  requireCamera: boolean;
  facePresenceDetection: boolean;
  faceAbsenceGraceSeconds: number;
  recoveryConfirmationSeconds: number;
  minWarningIntervalSeconds: number;
  visibilityWarnings: boolean;
  maxWarnings: number;
  autoSubmitOnWarningLimit: boolean;
  countTowardSharedLimit: boolean;
  eventLoggingEnabled: boolean;
  inactivityReminderMinutes: number;
  initialReminderSeconds?: number;
  sustainedAlertSeconds?: number;
  headOrientationMonitoring?: boolean;
  headTurnSeconds?: number;
  exempt?: boolean;
}

export type CameraStatus = "starting" | "active" | "denied" | "disconnected" | "unsupported";
export type FaceStatus = "checking" | "visible" | "no_face" | "unclear" | "unavailable" | "off";

type Report = (eventType: "face_absent" | "camera_unclear" | "face_restored" | "camera_interrupted" | "camera_denied" | "camera_restored" | "face_detection_unavailable" | "inactivity_reminder" | "head_turned_left" | "head_turned_right" | "face_outside_frame", metadata?: Record<string, string | number | boolean | null>) => void;

const SAMPLE_MS = 500;

/**
 * Camera + face presence monitoring for one attempt. Frames are analysed in this browser only;
 * the server receives event types, durations and status words, never images.
 */
export function useCameraMonitor({ attemptId, cfg, active, report }: { attemptId: string; cfg: CameraMonitoringConfig | null; active: boolean; report: Report }) {
  const on = !!cfg?.enabled && active;
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [camera, setCamera] = useState<CameraStatus>("starting");
  const [face, setFace] = useState<FaceStatus>(cfg?.facePresenceDetection ? "checking" : "off");
  const presence = useRef<PresenceState>(initialPresence());
  const head = useRef<HeadState>(initialHead());
  const [pose, setPose] = useState<HeadPose>("facing");
  const [poseAlert, setPoseAlert] = useState(false);
  const detector = useRef<PresenceDetector | null>(null);
  const video = useRef<HTMLVideoElement | null>(null);
  const reportRef = useRef(report);
  const wasDisconnected = useRef(false);
  useEffect(() => {
    reportRef.current = report;
  }, [report]);

  const start = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamera("unsupported");
      return;
    }
    setCamera("starting");
    try {
      // Low resolution on purpose: enough for presence detection, light on CPU.
      const s = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 10, max: 15 } }, audio: false });
      const v = video.current ?? document.createElement("video");
      v.muted = true;
      v.playsInline = true;
      v.srcObject = s;
      video.current = v;
      await v.play().catch(() => undefined);
      s.getVideoTracks()[0]?.addEventListener("ended", () => {
        wasDisconnected.current = true;
        setCamera("disconnected");
        reportRef.current("camera_interrupted", { detection: "disconnected" });
      });
      setStream(s);
      setCamera("active");
      if (wasDisconnected.current) {
        wasDisconnected.current = false;
        reportRef.current("camera_restored");
      }
    } catch (e) {
      const denied = (e as DOMException)?.name === "NotAllowedError" || (e as DOMException)?.name === "SecurityError";
      setCamera(denied ? "denied" : "disconnected");
      reportRef.current(denied ? "camera_denied" : "camera_interrupted", { detection: denied ? "permission_denied" : "no_device" });
    }
  }, []);

  // Start / stop the camera with the attempt.
  useEffect(() => {
    if (!on) return;
    const t = setTimeout(() => void start(), 0);
    return () => {
      clearTimeout(t);
      setStream((s) => {
        s?.getTracks().forEach((tr) => tr.stop());
        return null;
      });
    };
  }, [on, start]);

  // Face presence loop.
  useEffect(() => {
    if (!on || !cfg?.facePresenceDetection || camera !== "active") return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    // The repositioning reminder appears after `initialReminderSeconds` of stable absence (default 2 s);
    // warnings still need the full grace period, validated again by the server.
    const reminderMs = Math.max(1, cfg.initialReminderSeconds ?? 2) * 1000;
    const pcfg = {
      graceMs: cfg.faceAbsenceGraceSeconds * 1000,
      recoveryMs: cfg.recoveryConfirmationSeconds * 1000,
      minIntervalMs: cfg.minWarningIntervalSeconds * 1000,
      displayDelayMs: reminderMs,
      confirmMs: Math.min(2000, reminderMs),
    };
    // Head direction: reminder on screen after the initial alert time, informational event after the
    // sustained-activity time (e.g. 2 s and 3 s). Never a warning.
    // A head turn counts once it has lasted HEAD_TURN_SECONDS; the on-screen reminder appears after 1 second.
    const headMs = HEAD_TURN_SECONDS * 1000;
    const headAlertMs = 1000;
    (async () => {
      detector.current ??= await createPresenceDetector();
      if (!live) return;
      if (!detector.current) {
        setFace("unavailable");
        reportRef.current("face_detection_unavailable", { detection: "unavailable" });
        return;
      }
      const tick = async () => {
        if (!live || !video.current) return;
        try {
          const r = await detector.current!.observe(video.current);
          const u = updatePresence(presence.current, r.kind, Date.now(), pcfg);
          presence.current = u.state;
          setFace(u.state.status);
          if (u.violation && cfg.visibilityWarnings)
            reportRef.current(u.violation.type, { durationMs: Math.round(u.violation.durationMs), detection: u.violation.type === "face_absent" ? "no_face" : "unclear" });
          if (u.recovered) reportRef.current("face_restored", { durationMs: Math.round(u.recovered.durationMs), detection: "visible" });
          if (cfg.headOrientationMonitoring && r.kind === "face") {
            const h = updateHead(head.current, r.pose ?? "facing", Date.now(), headMs);
            head.current = h.state;
            setPose(h.state.pose);
            setPoseAlert(h.state.pose !== "facing" && Date.now() - h.state.since >= headAlertMs);
            if (h.event) reportRef.current(h.event.type, { durationMs: Math.round(h.event.durationMs), detection: h.state.pose });
          }
        } catch {
          /* a failed frame is ignored, never counted */
        }
        if (live) timer = setTimeout(tick, SAMPLE_MS);
      };
      void tick();
    })();
    return () => {
      live = false;
      if (timer) clearTimeout(timer);
    };
  }, [on, cfg, camera]);

  useEffect(() => () => detector.current?.close(), []);

  // Status words for the admin monitoring page: on change, and every 30 s as a heartbeat.
  const faceWord = face === "visible" ? "visible" : face === "no_face" ? "no_face" : face === "unclear" ? "unclear" : face === "off" ? "off" : "unknown";
  const camWord = camera === "active" ? "active" : camera === "denied" ? "denied" : camera === "unsupported" ? "unsupported" : camera === "starting" ? "off" : "disconnected";
  useEffect(() => {
    if (!on) return;
    const send = () => void api(`/api/attempts/${attemptId}/camera-status`, { method: "POST", json: { camera: camWord, face: faceWord } }).catch(() => undefined);
    const t = setTimeout(send, 800);
    const hb = setInterval(send, 30_000);
    return () => {
      clearTimeout(t);
      clearInterval(hb);
    };
  }, [on, attemptId, camWord, faceWord]);

  return { on, stream, camera, face, pose: cfg?.headOrientationMonitoring ? pose : null, poseAlert: !!cfg?.headOrientationMonitoring && poseAlert, reconnect: start };
}

/** Non-punitive reminder after a period without any interaction with the exam page. */
export function useInactivityReminder(minutes: number, active: boolean, report: Report) {
  const [idle, setIdle] = useState(false);
  const last = useRef(0);
  const reported = useRef(false);
  useEffect(() => {
    if (!active || minutes <= 0) return;
    last.current = Date.now();
    const touch = () => {
      last.current = Date.now();
      reported.current = false;
      setIdle(false);
    };
    const evs = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
    evs.forEach((e) => window.addEventListener(e, touch, { passive: true }));
    const t = setInterval(() => {
      if (Date.now() - last.current >= minutes * 60_000 && !reported.current) {
        reported.current = true;
        setIdle(true);
        report("inactivity_reminder", { durationMs: Date.now() - last.current });
      }
    }, 5_000);
    return () => {
      evs.forEach((e) => window.removeEventListener(e, touch));
      clearInterval(t);
    };
  }, [minutes, active, report]);
  return { idle, dismiss: () => setIdle(false) };
}

const CAMERA_LABEL: Record<CameraStatus, string> = { starting: "Starting…", active: "Active", denied: "Permission denied", disconnected: "Disconnected", unsupported: "Not supported" };
const FACE_LABEL: Record<FaceStatus, string> = { checking: "Checking…", visible: "Visible", no_face: "Not detected", unclear: "View unclear", unavailable: "Detection unavailable", off: "Not monitored" };

function Preview({ stream, className }: { stream: MediaStream | null; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream;
  }, [stream]);
  return <video ref={ref} autoPlay muted playsInline className={cn("bg-black object-cover [transform:scaleX(-1)]", className)} aria-label="Your camera preview (not recorded)" />;
}

/** Compact "Camera Monitoring" panel for the question palette. */
export function CameraMonitorPanel({ m, warnings, maxWarnings }: { m: ReturnType<typeof useCameraMonitor>; warnings: number; maxWarnings: number }) {
  const faceBad = m.face === "no_face" || m.face === "unclear";
  return (
    <section className="border-t p-3" aria-label="Camera monitoring" data-testid="camera-panel">
      <p className="mb-2 flex items-center gap-1.5 text-[12.5px] font-semibold"><ScanFace className="size-3.5" aria-hidden /> Camera Monitoring</p>
      <div className="flex gap-3">
        <Preview stream={m.stream} className="aspect-[4/3] w-24 shrink-0 rounded" />
        <dl className="grid flex-1 content-start gap-1 text-[12.5px]">
          <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Camera</dt><dd className={cn("font-medium", m.camera === "active" ? "text-success" : "text-warning")} data-testid="camera-status">{CAMERA_LABEL[m.camera]}</dd></div>
          <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Face</dt><dd className={cn("font-medium", m.face === "visible" ? "text-success" : faceBad ? "text-danger" : "text-muted-foreground")} data-testid="face-status">{FACE_LABEL[m.face]}</dd></div>
          {m.pose && m.face === "visible" && (
            <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Head</dt><dd className={cn("font-medium", m.pose === "facing" ? "text-success" : "text-muted-foreground")} data-testid="head-status">{{ facing: "Facing screen", left: "Turned left", right: "Turned right", outside: "Partly out of frame" }[m.pose]}</dd></div>
          )}
          <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Warnings</dt><dd className={cn("font-semibold tabular-nums", warnings ? "text-warning" : "")} data-testid="camera-warnings">{warnings}/{maxWarnings}</dd></div>
        </dl>
      </div>
      {(m.camera === "disconnected" || m.camera === "denied") && (
        <Button size="xs" variant="outline" className="mt-2 w-full" onClick={() => void m.reconnect()}><RefreshCw /> Reconnect camera</Button>
      )}
      <p className="mt-2 text-[11px] leading-snug text-muted-foreground">Checked on this device only. Not recorded or uploaded.</p>
    </section>
  );
}

/** Small status chip for narrow screens, where the palette is hidden. */
export function CameraChip({ m, warnings, maxWarnings }: { m: ReturnType<typeof useCameraMonitor>; warnings: number; maxWarnings: number }) {
  const bad = m.camera !== "active" || m.face === "no_face" || m.face === "unclear";
  return (
    <span className={cn("hidden items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium max-lg:inline-flex", bad ? "border-danger/40 bg-danger-soft text-danger" : "bg-subtle")} title="Camera monitoring">
      {m.camera === "active" ? <Camera className="size-3.5" aria-hidden /> : <CameraOff className="size-3.5" aria-hidden />}
      <span className="tabular-nums">{warnings}/{maxWarnings}</span>
    </span>
  );
}

/** Persistent, non-blocking banner while a camera problem is current. */
export function CameraBanner({ m }: { m: ReturnType<typeof useCameraMonitor> }) {
  let title: string | null = null;
  let text = "";
  let Icon = EyeOff;
  if (m.camera === "disconnected" || m.camera === "denied") {
    title = "CAMERA CONNECTION LOST";
    text = "Your camera connection was interrupted. Please reconnect your camera.";
    Icon = CameraOff;
  } else if (m.face === "unclear") {
    title = "CAMERA VIEW UNCLEAR";
    text = "Please adjust your camera.";
    Icon = AlertTriangle;
  } else if (m.face === "no_face") {
    title = "NO FACE DETECTED";
    text = "Please sit properly.";
  } else if (m.poseAlert && m.pose === "outside") {
    title = "ADJUST POSITION";
    text = "Please keep your face within the camera frame.";
    Icon = AlertTriangle;
  } else if (m.poseAlert && (m.pose === "left" || m.pose === "right")) {
    title = "LOOKING AWAY";
    text = "Please face the examination screen.";
    Icon = AlertTriangle;
  }
  if (!title) return null;
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 bg-danger-soft px-4 py-1.5 text-center text-xs text-danger" role="alert" data-testid="camera-banner">
      <Icon className="size-3.5" aria-hidden />
      <span className="font-semibold tracking-wide">{title}</span>
      <span>{text}</span>
      {(m.camera === "disconnected" || m.camera === "denied") && <button className="font-medium underline" onClick={() => void m.reconnect()}>Reconnect</button>}
    </div>
  );
}

export interface CameraWarning {
  number: number;
  max: number;
  type: "face_absent" | "camera_unclear";
  autoSubmit: boolean;
}

/** Warning dialog shown when the server confirms a camera visibility warning. */
export function CameraWarningDialog({ w, onClose }: { w: CameraWarning | null; onClose: () => void }) {
  if (!w) return null;
  const last = w.number >= w.max;
  const first = w.number === 1;
  const title = first ? (w.type === "camera_unclear" ? "Camera View Unclear" : "No Face Detected") : last ? "Warning limit reached" : "Face Not Visible";
  const text = first
    ? w.type === "camera_unclear"
      ? "Please adjust your camera and ensure your face is visible."
      : "Please sit properly and keep your face visible in the camera."
    : last
      ? "The camera visibility warning limit has been reached. Your examination continues; the CET Entrance Cell will review the recorded events."
      : w.autoSubmit
        ? "Please correct your camera position immediately. Another confirmed violation may automatically end your examination."
        : "Please correct your camera position immediately. Further violations are reported to the CET Entrance Cell.";
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm" hideClose>
        <DialogHeader>
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-danger" data-testid="camera-warning-number"><ShieldAlert className="size-4" aria-hidden /> Warning {w.number} of {w.max}</p>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{text}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <p className="text-xs text-muted-foreground">Warnings are based on what the camera could detect on this device. If you believe a warning is incorrect, tell the CET Entrance Cell after the exam: every warning can be reviewed and withdrawn.</p>
        </DialogBody>
        <DialogFooter>
          <Button onClick={onClose}>I understand</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
