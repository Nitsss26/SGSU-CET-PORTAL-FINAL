"use client";

/* eslint-disable @next/next/no-img-element */
import { useRef, useState } from "react";
import { ImagePlus, Link2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const toList = (text: string) => text.split(/\n/).map((s) => s.trim()).filter(Boolean);

/**
 * Upload diagrams for a question or its solution. The value is the same newline-separated list of
 * image paths the editor already stores, so existing questions keep working.
 */
export function ImageUploadField({ id, value, onChange, label, help }: { id: string; value: string; onChange: (v: string) => void; label: string; help: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [showLink, setShowLink] = useState(false);
  const [link, setLink] = useState("");
  const images = toList(value);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    const added: string[] = [];
    try {
      for (const f of Array.from(files).slice(0, 10 - images.length)) {
        const body = new FormData();
        body.append("image", f);
        const r = await fetch("/api/question-tools/image", { method: "POST", body });
        const j = (await r.json().catch(() => ({}))) as { path?: string; error?: { message?: string }; message?: string };
        if (!r.ok || !j.path) throw new Error(j.error?.message ?? j.message ?? "Upload failed.");
        added.push(j.path);
      }
      onChange([...images, ...added].join("\n"));
      if (added.length) toast.success(added.length === 1 ? "Diagram added." : `${added.length} diagrams added.`);
    } catch (e) {
      if (added.length) onChange([...images, ...added].join("\n"));
      toast.error(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <div className="space-y-2" data-testid={`${id}-uploader`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium">{label}</p>
          <p className="text-xs text-muted-foreground">{help}</p>
        </div>
        <div className="flex gap-1.5">
          <Button type="button" size="sm" variant="outline" loading={busy} onClick={() => input.current?.click()} data-testid={`${id}-upload`}><ImagePlus /> Upload diagram</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setShowLink((v) => !v)} title="Use an image that is already on the portal or on the web"><Link2 /> Use a link</Button>
        </div>
      </div>
      <input ref={input} id={id} type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple className="sr-only" onChange={(e) => void upload(e.target.files)} />
      {showLink && (
        <div className="flex gap-2">
          <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="/questions/physics/images/image5.png or https://…" className="font-mono text-xs" aria-label={`${label} link`} />
          <Button type="button" size="sm" disabled={!link.trim()} onClick={() => { onChange([...images, link.trim()].join("\n")); setLink(""); setShowLink(false); }}>Add</Button>
        </div>
      )}
      {images.length > 0 ? (
        <ul className="flex flex-wrap gap-2">
          {images.map((src, i) => (
            <li key={src + i} className="group relative overflow-hidden rounded-md border bg-card">
              <img src={src} alt={`${label} ${i + 1}`} className="h-24 w-32 object-contain" />
              <span className="absolute left-1 top-1 rounded bg-background/90 px-1.5 text-[11px] font-medium">{i + 1}</span>
              <button type="button" onClick={() => onChange(images.filter((_, j) => j !== i).join("\n"))} className="absolute right-1 top-1 grid size-6 place-items-center rounded bg-background/90 text-danger hover:bg-danger-soft" aria-label={`Remove ${label.toLowerCase()} ${i + 1}`}><Trash2 className="size-3.5" /></button>
            </li>
          ))}
        </ul>
      ) : (
        <button type="button" onClick={() => input.current?.click()} className="flex w-full items-center justify-center gap-2 rounded-md border border-dashed px-3 py-4 text-sm text-muted-foreground hover:bg-muted/40">
          <ImagePlus className="size-4" /> No diagram yet. Click to upload (PNG, JPG, WebP, up to 2 MB).
        </button>
      )}
    </div>
  );
}
