"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, FileBadge, ImageUp, Mic, RefreshCw, ShieldCheck, Upload, XCircle } from "lucide-react";
import { api, type ApiError } from "@/lib/client-api";
import { useApi } from "@/hooks/use-api";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export function Instructions() {
  return (
    <ul className="list-disc space-y-1 rounded-lg border p-4 pl-8 text-sm text-muted-foreground">
      <li>Camera and microphone monitoring are mandatory; keep your face visible throughout the examination.</li>
      <li>The examination runs in fullscreen. Do not switch tabs, open other apps or use another device. If you leave fullscreen, return within 10 seconds.</li>
      <li>Possible rule violations are shown as warnings (up to 10). The screen is never frozen and your timer keeps running. A further confirmed violation after Warning 10 of 10 ends the examination.</li>
      <li>Answers are saved automatically. The examination is submitted automatically when your slot ends.</li>
      <li>Use a laptop or desktop with a webcam where possible. On phones, camera, microphone and fullscreen controls may not work the same way.</li>
    </ul>
  );
}

function Status({ ok, okText = "Ready", label = "Not checked" }: { ok: boolean | null; okText?: string; label?: string }) {
  if (ok === null) return <Badge variant="outline">{label}</Badge>;
  return ok ? <Badge variant="success"><CheckCircle2 /> {okText}</Badge> : <Badge variant="danger"><XCircle /> Not allowed</Badge>;
}

function ReadyCard({ n, icon: Icon, title, subtitle, status, children, done }: { n: number; icon: typeof Camera; title: string; subtitle: string; status: React.ReactNode; children: React.ReactNode; done?: boolean }) {
  return (
    <section className={cn("flex flex-col rounded-xl border bg-card shadow-sm transition-colors", done && "border-success/50")} aria-label={title}>
      <header className={cn("flex items-start gap-3 border-b px-4 py-3", done ? "bg-success-soft/40" : "bg-muted/30")}>
        <span className={cn("grid size-9 shrink-0 place-items-center rounded-full", done ? "bg-success text-white" : "bg-primary-soft text-primary dark:text-primary-soft-foreground")} aria-hidden>
          {done ? <CheckCircle2 className="size-5" /> : <Icon className="size-[18px]" />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Step {n}</p>
            {status}
          </div>
          <p className="font-semibold leading-tight">{title}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
        </div>
      </header>
      <div className="flex flex-1 flex-col gap-3 p-4">{children}</div>
    </section>
  );
}

interface DocState { id: string; documentType: string; status: string; remarks: string; uploadedAt: string }
type DocsData = { photo: DocState | null; identity: DocState | null; types: Record<string, string> };
const DOC_STATUS: Record<string, { label: string; variant: "success" | "info" | "danger" | "warning" }> = {
  uploaded: { label: "Uploaded – awaiting verification", variant: "info" },
  verified: { label: "Verified", variant: "success" },
  rejected: { label: "Rejected – upload again", variant: "danger" },
  reupload_requested: { label: "Upload again", variant: "warning" },
};
const docDone = (d: DocState | null | undefined) => d?.status === "uploaded" || d?.status === "verified";

/**
 * Pre-examination readiness: 1. Start Camera · 2. Start Microphone · 3. Capture Live Photograph · 4. Upload Aadhaar
 * Card (masked copy). Documents are shown only to a signed-in student.
 */
export function ReadinessCheck({ documents = false, onDocumentsReady }: { documents?: boolean; onDocumentsReady?: (ready: boolean) => void }) {
  const [cam, setCam] = useState<boolean | null>(null);
  const [mic, setMic] = useState<boolean | null>(null);
  const docs = useApi<DocsData>(documents ? "/api/student/documents" : null);
  const docsOk = !!docs.data && docDone(docs.data.photo) && docDone(docs.data.identity);
  useEffect(() => {
    if (docs.data) onDocumentsReady?.(docsOk);
  }, [docs.data, docsOk, onDocumentsReady]);
  async function start(kind: "video" | "audio") {
    try {
      const s = await navigator.mediaDevices.getUserMedia(kind === "video" ? { video: true } : { audio: true });
      const ok = (kind === "video" ? s.getVideoTracks() : s.getAudioTracks()).length > 0;
      s.getTracks().forEach((t) => t.stop());
      if (kind === "video") setCam(ok);
      else setMic(ok);
    } catch {
      if (kind === "video") setCam(false);
      else setMic(false);
    }
  }
  const total = documents ? 4 : 2;
  const done = [cam === true, mic === true, ...(documents ? [docDone(docs.data?.photo), docDone(docs.data?.identity)] : [])].filter(Boolean).length;
  return (
    <div className="space-y-4" data-testid="readiness-check">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-base font-semibold">Examination readiness</p>
          <p className="text-sm text-muted-foreground">Complete every step before your slot starts.</p>
        </div>
        <div className="w-full max-w-56 sm:w-56" aria-label={`${done} of ${total} steps complete`}>
          <div className="mb-1 flex justify-between text-xs font-medium"><span>{done} of {total} complete</span><span>{Math.round((done / total) * 100)}%</span></div>
          <div className="h-2 overflow-hidden rounded-full bg-muted"><div className={cn("h-full rounded-full transition-all", done === total ? "bg-success" : "bg-primary")} style={{ width: `${(done / total) * 100}%` }} /></div>
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <ReadyCard n={1} icon={Camera} title="Camera check" subtitle="Your face must stay visible during the examination." status={<Status ok={cam} />} done={cam === true}>
          <p className="text-sm text-muted-foreground">Allow camera access so the portal can confirm your webcam works.</p>
          <Button className="mt-auto w-full sm:w-auto" variant={cam ? "outline" : "default"} onClick={() => void start("video")} data-testid="start-camera"><Camera /> {cam ? "Check again" : "Start Camera"}</Button>
        </ReadyCard>
        <ReadyCard n={2} icon={Mic} title="Microphone check" subtitle="Audio is monitored during the examination." status={<Status ok={mic} />} done={mic === true}>
          <p className="text-sm text-muted-foreground">Allow microphone access so the portal can confirm your microphone works.</p>
          <Button className="mt-auto w-full sm:w-auto" variant={mic ? "outline" : "default"} onClick={() => void start("audio")} data-testid="start-microphone"><Mic /> {mic ? "Check again" : "Start Microphone"}</Button>
        </ReadyCard>
        {documents && (
          <>
            <UploadCard n={3} kind="photo" title="Live photograph" subtitle="Taken now with your camera – saved photos are not accepted." icon={ImageUp} current={docs.data?.photo ?? null} types={null} onDone={() => void docs.reload(true)} />
            <UploadCard n={4} kind="identity" title="Aadhaar card" subtitle="Masked Aadhaar only (last 4 digits visible)." icon={FileBadge} current={docs.data?.identity ?? null} types={docs.data?.types ?? null} onDone={() => void docs.reload(true)} />
          </>
        )}
      </div>
      {(cam === false || mic === false) && <p className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">Allow camera and microphone access in your browser settings (lock icon in the address bar), then try again. Monitoring cannot be skipped.</p>}
    </div>
  );
}

function fmtSize(n: number) {
  return n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}

function UploadCard({ n, kind, title, subtitle, icon, current, types, onDone }: { n: number; kind: "photo" | "identity"; title: string; subtitle: string; icon: typeof Camera; current: DocState | null; types: Record<string, string> | null; onDone: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [docType, setDocType] = useState("masked_aadhaar");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const st = current ? DOC_STATUS[current.status] : null;
  const needsUpload = !current || current.status === "rejected" || current.status === "reupload_requested";
  const [open, setOpen] = useState(false);
  async function upload() {
    if (!file) return;
    setBusy(true);
    setErr(null);
    try {
      const fd = new FormData();
      fd.set("kind", kind);
      fd.set("documentType", kind === "photo" ? "photograph" : docType);
      if (kind === "photo") fd.set("capture", "live");
      fd.set("consent", String(consent));
      fd.set("file", file);
      await api("/api/student/documents", { method: "POST", body: fd });
      setFile(null);
      setOpen(false);
      onDone();
    } catch (x) {
      setErr((x as ApiError).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <ReadyCard n={n} icon={icon} title={title} subtitle={subtitle} status={st ? <Badge variant={st.variant}>{st.label}</Badge> : <Badge variant="outline">Not uploaded</Badge>} done={docDone(current)}>
      {current?.remarks && current.status !== "verified" && <p className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">Reason: {current.remarks}</p>}
      {current && !needsUpload && !open ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/30 p-3 text-sm">
          {kind === "photo" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/documents/${current.id}`} alt="Your live photograph" className="size-16 rounded-md border object-cover" />
          ) : (
            <span className="flex items-center gap-2"><FileBadge className="size-5 text-primary" aria-hidden /> Aadhaar card on file</span>
          )}
          <span className="flex flex-wrap gap-2">
            <Button asChild size="xs" variant="outline"><a href={`/api/documents/${current.id}`} target="_blank" rel="noreferrer">View</a></Button>
            {current.status !== "verified" && <Button size="xs" variant="outline" onClick={() => setOpen(true)}>{kind === "photo" ? "Retake" : "Replace"}</Button>}
          </span>
        </div>
      ) : (
        <div className="flex flex-1 flex-col gap-3" data-testid={`upload-${kind}`}>
          {kind === "identity" && types && Object.keys(types).length > 1 && (
            <select aria-label="Identity document type" value={docType} onChange={(e) => setDocType(e.target.value)} className="h-9 w-full rounded-md border border-input bg-card px-2 text-sm">
              {Object.entries(types).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          )}
          {kind === "photo" ? (
            <LiveCapture onCapture={setFile} />
          ) : (
            <>
              <label className={cn("flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed px-4 py-6 text-center transition-colors hover:border-primary hover:bg-primary-soft/40", file ? "border-primary bg-primary-soft/40" : "border-border")}>
                <input aria-label="Aadhaar card file" type="file" accept="image/jpeg,image/png,application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="sr-only" />
                <Upload className="size-6 text-primary" aria-hidden />
                {file ? (
                  <>
                    <span className="max-w-full truncate text-sm font-medium">{file.name}</span>
                    <span className="text-xs text-muted-foreground">{fmtSize(file.size)} · click to change</span>
                  </>
                ) : (
                  <>
                    <span className="text-sm font-medium">Click to choose your Aadhaar file</span>
                    <span className="text-xs text-muted-foreground">JPG, PNG or PDF · up to 4 MB</span>
                  </>
                )}
              </label>
              <p className="text-xs text-muted-foreground">Download the masked Aadhaar from <span className="font-medium">myaadhaar.uidai.gov.in</span>. Do not upload a copy showing all 12 digits.</p>
            </>
          )}
          <label className="flex items-start gap-2 rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">
            <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-[var(--color-primary)]" checked={consent} onChange={(e) => setConsent(e.target.checked)} aria-label={`I agree to the privacy notice (${kind})`} />
            <span><ShieldCheck className="mr-1 inline size-3.5 text-primary" aria-hidden />I agree that SGSU may use this {kind === "photo" ? "photograph" : "document"} only to verify my identity for the SGSU CET. It is stored encrypted, seen only by authorised examination staff and deleted after the admission process.</span>
          </label>
          {err && <p className="text-sm text-danger" role="alert">{err}</p>}
          <Button className="mt-auto w-full" onClick={() => void upload()} loading={busy} disabled={!file || !consent} data-testid={`upload-${kind}-submit`}><Upload /> {kind === "photo" ? "Submit photograph" : "Upload Aadhaar card"}</Button>
        </div>
      )}
    </ReadyCard>
  );
}

/** Live photo from the webcam (no file picker): preview → capture → retake. Produces a JPEG file. */
function LiveCapture({ onCapture }: { onCapture: (f: File | null) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [on, setOn] = useState(false);
  const [shot, setShot] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const stop = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setOn(false);
  };
  useEffect(() => () => {
    stream.current?.getTracks().forEach((t) => t.stop());
  }, []);
  useEffect(() => () => {
    if (shot) URL.revokeObjectURL(shot);
  }, [shot]);
  async function open() {
    setErr(null);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } } });
      stream.current = s;
      setShot(null);
      onCapture(null);
      setOn(true);
      requestAnimationFrame(() => {
        if (video.current) {
          video.current.srcObject = s;
          void video.current.play().catch(() => undefined);
        }
      });
    } catch {
      setErr("Allow camera access in your browser (lock icon in the address bar), then try again.");
    }
  }
  function capture() {
    const v = video.current;
    if (!v || !v.videoWidth) return setErr("The camera is not ready yet. Wait a moment and try again.");
    const c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0);
    c.toBlob((b) => {
      if (!b) return setErr("Could not capture the photo. Try again.");
      onCapture(new File([b], `live-photo-${Date.now()}.jpg`, { type: "image/jpeg" }));
      setShot(URL.createObjectURL(b));
      stop();
    }, "image/jpeg", 0.9);
  }
  return (
    <div className="space-y-3" data-testid="live-capture">
      <div className="relative mx-auto grid aspect-[4/3] w-full max-w-[280px] place-items-center overflow-hidden rounded-lg border bg-slate-900">
        {shot ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shot} alt="Captured photograph" className="size-full object-cover" data-testid="captured-photo" />
        ) : on ? (
          <>
            <video ref={video} muted playsInline className="size-full -scale-x-100 object-cover" data-testid="live-video" />
            {/* Face guide */}
            <span className="pointer-events-none absolute left-1/2 top-1/2 h-[72%] w-[44%] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border-2 border-dashed border-white/80" aria-hidden />
            <span className="pointer-events-none absolute inset-x-0 bottom-2 text-center text-[11px] font-medium text-white/90">Keep your face inside the oval</span>
          </>
        ) : (
          <span className="flex flex-col items-center gap-2 px-4 text-center text-white/80">
            <Camera className="size-8" aria-hidden />
            <span className="text-xs">Good light · face the camera · no cap or sunglasses</span>
          </span>
        )}
        {shot && <span className="absolute right-2 top-2 rounded-full bg-success px-2 py-0.5 text-[11px] font-semibold text-white">Captured</span>}
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {!on && !shot && <Button size="sm" variant="outline" onClick={() => void open()} data-testid="open-photo-camera"><Camera /> Open Camera</Button>}
        {on && <Button size="sm" onClick={capture} data-testid="capture-photo"><Camera /> Capture Photo</Button>}
        {shot && <Button size="sm" variant="outline" onClick={() => void open()} data-testid="retake-photo"><RefreshCw /> Retake</Button>}
      </div>
      {err && <p className="text-sm text-danger">{err}</p>}
    </div>
  );
}