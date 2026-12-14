"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, CircleDashed, Loader2, ScanFace, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/misc";
import { createPresenceDetector, type PresenceDetector } from "@/lib/proctoring/detector";

export interface CameraPolicy {
  enabled: boolean;
  requireCamera: boolean;
  facePresenceDetection: boolean;
  faceAbsenceGraceSeconds: number;
  maxWarnings: number;
  autoSubmitOnWarningLimit: boolean;
  visibilityWarnings: boolean;
  countTowardSharedLimit: boolean;
}

type Perm = "idle" | "requesting" | "granted" | "denied" | "unsupported";
type Face = "idle" | "checking" | "visible" | "no_face" | "unclear" | "unavailable";

/**
 * Pre-exam "Camera Verification": explicit permission, a live preview, a face visibility check and
 * a plain-language explanation of what is monitored. Reports readiness to the start panel.
 */
export function CameraVerification({ policy, onReady }: { policy: CameraPolicy; onReady: (ready: boolean) => void }) {
  const [perm, setPerm] = useState<Perm>("idle");
  const [face, setFace] = useState<Face>("idle");
  const [consent, setConsent] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const detector = useRef<PresenceDetector | null>(null);
  const loop = useRef<ReturnType<typeof setTimeout> | null>(null);
  const visibleRun = useRef(0);

  const stop = useCallback(() => {
    if (loop.current) clearTimeout(loop.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }, []);
  useEffect(() => () => {
    stop();
    detector.current?.close();
  }, [stop]);

  async function check() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setPerm("unsupported");
      return;
    }
    setPerm("requesting");
    stop();
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 320 }, height: { ideal: 240 } }, audio: false });
      stream.current = s;
      if (video.current) {
        video.current.srcObject = s;
        await video.current.play().catch(() => undefined);
      }
      setPerm("granted");
    } catch {
      setPerm("denied");
      return;
    }
    if (!policy.facePresenceDetection) return;
    setFace("checking");
    visibleRun.current = 0;
    detector.current ??= await createPresenceDetector();
    if (!detector.current) {
      setFace("unavailable");
      return;
    }
    const tick = async () => {
      if (!video.current || !stream.current) return;
      try {
        const r = await detector.current!.observe(video.current);
        visibleRun.current = r.kind === "face" ? visibleRun.current + 1 : 0;
        setFace(r.kind === "face" ? (visibleRun.current >= 2 ? "visible" : "checking") : r.kind);
      } catch {
        /* ignore a failed frame */
      }
      loop.current = setTimeout(tick, 500);
    };
    void tick();
  }

  const cameraOk = perm === "granted" || !policy.requireCamera;
  const faceOk = !policy.facePresenceDetection || !policy.requireCamera || face === "visible" || face === "unavailable";
  const ready = cameraOk && faceOk && consent;
  useEffect(() => {
    onReady(ready);
  }, [ready, onReady]);

  const limit = policy.countTowardSharedLimit ? "the exam's shared warning limit" : `${policy.maxWarnings} warning${policy.maxWarnings === 1 ? "" : "s"}`;

  return (
    <div className="space-y-3" data-testid="camera-verification">
      <div>
        <p className="flex items-center gap-1.5 text-[14.5px] font-semibold"><ScanFace className="size-4 text-primary dark:text-primary-soft-foreground" aria-hidden /> Camera Verification</p>
        <p className="text-sm text-muted-foreground">Position yourself so your face is clearly visible in the camera.</p>
      </div>
      <div className="space-y-3">
        <div className="relative mx-auto aspect-[4/3] w-full max-w-sm overflow-hidden rounded-md bg-black">
          <video ref={video} autoPlay muted playsInline className={cn("size-full object-cover [transform:scaleX(-1)]", perm !== "granted" && "invisible")} aria-label="Camera preview (not recorded)" />
          {perm !== "granted" && <Camera className="absolute inset-0 m-auto size-6 text-white/50" aria-hidden />}
        </div>
        <ul className="divide-y rounded-md border px-3 text-[13.5px]">
          <Status label="Camera permission" state={perm === "granted" ? "ok" : perm === "denied" || perm === "unsupported" ? "bad" : perm === "requesting" ? "busy" : "idle"} text={{ idle: "Not requested", requesting: "Waiting for permission…", granted: "Granted", denied: "Denied", unsupported: "No camera support" }[perm]} testId="perm-status" />
          {policy.facePresenceDetection && (
            <Status
              label="Face visibility"
              state={face === "visible" ? "ok" : face === "no_face" || face === "unclear" ? "bad" : face === "checking" ? "busy" : face === "unavailable" ? "warn" : "idle"}
              text={{ idle: "Not checked", checking: "Checking…", visible: "Face visible", no_face: "No face detected", unclear: "Camera view unclear", unavailable: "Not supported on this device" }[face]}
              testId="face-check-status"
            />
          )}
          <Status label="Readiness" state={cameraOk && faceOk ? "ok" : "idle"} text={cameraOk && faceOk ? "Ready" : "Not ready"} testId="camera-ready" />
        </ul>
      </div>
      <Button type="button" size="lg" variant={perm === "granted" ? "outline" : "accent"} className="h-12 w-full text-base" onClick={() => void check()} loading={perm === "requesting"}><Camera className="size-5" /> {perm === "granted" ? "Check camera again" : "Check camera"}</Button>
      {perm === "denied" && <p className="text-xs text-danger">Camera permission was denied. Allow camera access in your browser&apos;s site settings, then select Check Camera again, or request an accommodation below.</p>}
      {face === "unavailable" && <p className="text-xs text-warning">Face detection cannot run on this device. The exam continues with the camera only; no face-visibility warnings will be issued.</p>}
      {(face === "no_face" || face === "unclear") && <p className="text-xs text-danger">{face === "unclear" ? "Please adjust your camera and ensure your face is visible." : "Please sit properly and keep your face clearly visible in the camera."}</p>}

      <div className="rounded-md border bg-subtle p-3 text-[13px] leading-relaxed text-muted-foreground" data-testid="camera-notice">
        <p className="mb-1.5 font-semibold text-foreground">About camera monitoring</p>
        <ul className="list-disc space-y-1 pl-4">
          {policy.facePresenceDetection && policy.visibilityWarnings && (
            <li>Face not visible for more than {policy.faceAbsenceGraceSeconds} seconds = 1 warning{policy.countTowardSharedLimit ? " (same count as tab and fullscreen warnings)" : policy.autoSubmitOnWarningLimit ? ` (exam submitted after ${limit})` : ""}.</li>
          )}
          <li>Nothing is recorded or uploaded. No face recognition.</li>
          <li>Reading, thinking or sitting still is fine.</li>
        </ul>
      </div>
      <label className="flex cursor-pointer items-start gap-2.5 text-[13.5px]">
        <Checkbox checked={consent} onCheckedChange={(v) => setConsent(v === true)} className="mt-0.5" aria-label="I agree to camera monitoring" />
        <span>I understand and agree to camera monitoring for this examination as described above.</span>
      </label>
    </div>
  );
}

function Status({ label, state, text, testId }: { label: string; state: "ok" | "bad" | "busy" | "idle" | "warn"; text: string; testId: string }) {
  return (
    <li className="flex items-center justify-between gap-3 py-2">
      <span className="text-muted-foreground">{label}</span>
      <span className={cn("flex items-center gap-1 font-medium", state === "ok" && "text-success", state === "bad" && "text-danger", state === "warn" && "text-warning")} data-testid={testId}>
        {state === "ok" ? <CheckCircle2 className="size-3.5" /> : state === "bad" ? <XCircle className="size-3.5" /> : state === "busy" ? <Loader2 className="size-3.5 animate-spin" /> : <CircleDashed className="size-3.5" />}
        {text}
      </span>
    </li>
  );
}
