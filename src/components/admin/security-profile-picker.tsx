"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Settings2, ShieldCheck } from "lucide-react";
import { useApi } from "@/hooks/use-api";
import { cn } from "@/lib/utils";
import { profileSummary, type ProfileKey, type SecurityProfile } from "@/lib/exam/profiles";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Exam creation shows the saved security profiles and what each one does. Thresholds are edited
 * only in Settings → Examination Defaults; choosing a profile never changes the saved defaults.
 */
export function SecurityProfilePicker({ value: chosen, onChange }: { value?: ProfileKey; onChange: (key: ProfileKey, profile: SecurityProfile) => void }) {
  const { data } = useApi<{ configuration: { profiles: SecurityProfile[]; settingsVersion: number; defaultProfile?: ProfileKey } }>("/api/admin/exam-defaults");
  const profiles = data?.configuration.profiles ?? [];
  // Until the admin picks one, the default profile from Settings is used.
  const value = chosen ?? data?.configuration.defaultProfile ?? "proctored";
  const current = profiles.find((p) => p.key === value);
  // Copy the saved values in once they load, so the summary and the saved exam agree.
  useEffect(() => {
    if (current) onChange(current.key, current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.key, data]);
  if (!data) return <Skeleton className="h-64" />;
  return (
    <div className="space-y-3" data-testid="security-groups">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[14.5px] font-semibold">Examination security</p>
        <Link href="/admin/settings/exam-defaults" className="flex items-center gap-1 text-xs font-medium text-accent hover:underline"><Settings2 className="size-3.5" /> Change profiles in Settings</Link>
      </div>
      <div className="grid gap-2" role="radiogroup" aria-label="Security profile">
        {profiles.map((p) => (
          <button key={p.key} type="button" role="radio" aria-checked={value === p.key} onClick={() => onChange(p.key, p)} className={cn("rounded-lg border p-3 text-left transition-colors", value === p.key ? "border-accent bg-accent-soft/50" : "hover:bg-muted/50")} data-testid={`profile-${p.key}`}>
            <span className="flex items-center gap-2 text-[14.5px] font-semibold"><ShieldCheck className={cn("size-4", value === p.key ? "text-accent" : "text-muted-foreground")} />{p.name}</span>
            <span className="mt-0.5 block text-xs text-muted-foreground">{p.description}</span>
          </button>
        ))}
      </div>
      {current && <ProfileSummaryTable profile={current} />}
    </div>
  );
}

export function ProfileSummaryTable({ profile }: { profile: Pick<SecurityProfile, "security" | "cameraMonitoring"> }) {
  const rows = profileSummary(profile);
  return (
    <div className="overflow-hidden rounded-lg border" data-testid="security-summary">
      <table className="w-full text-sm">
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className="border-b last:border-b-0">
              <td className="px-3 py-1.5 text-muted-foreground">{r.label}</td>
              <td className="px-3 py-1.5 font-medium">{r.value}</td>
              <td className="px-3 py-1.5 text-right text-[11px] text-muted-foreground">{r.informational ? "Alert only" : "Rule"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="border-t bg-muted/40 px-3 py-2 text-xs text-muted-foreground">“Alert only” items show reminders and are logged for review; they never count as warnings. Only confirmed browser-rule events (fullscreen exit, tab hidden, focus loss) count toward the warning limit. Turning the camera or microphone off, or losing the network, follows the rule shown.</p>
    </div>
  );
}
