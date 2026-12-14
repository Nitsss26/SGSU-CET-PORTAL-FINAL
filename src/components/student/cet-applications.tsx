"use client";

import Link from "next/link";
import { GraduationCap, PlayCircle } from "lucide-react";
import { useApi } from "@/hooks/use-api";
import { ENTRY_STATUS_LABEL, type EntryStatus } from "@/lib/cet";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface App {
  id: string; applicationNumber: string; fullName: string; course: string; branch: string; registrationStatus: string; paymentStatus: string; examination: string; category: string;
  date: string; slot: string; durationMinutes: number; status: EntryStatus; examPath: string | null; attemptId: string | null; completed: boolean;
}

/** Student dashboard: My Application / My Examination for SGSU CET. Shown only to CET applicants. */
export function CetApplications() {
  const { data } = useApi<{ applications: App[] }>("/api/student/cet");
  const apps = data?.applications ?? [];
  if (!apps.length) return null;
  return (
    <section className="space-y-3" data-testid="cet-applications">
      {apps.map((a) => (
        <Card key={a.id}>
          <CardHeader><CardTitle className="flex flex-wrap items-center gap-2"><GraduationCap className="size-5 text-primary" /> SGSU CET · {a.examination} <Badge variant={a.status === "live" ? "success" : a.status === "reporting" ? "warning" : "info"}>{ENTRY_STATUS_LABEL[a.status]}</Badge></CardTitle></CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <dl className="space-y-1 text-sm">
              <p className="font-semibold">My Application</p>
              <div className="flex justify-between"><dt className="text-muted-foreground">Application Number</dt><dd className="font-medium">{a.applicationNumber}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Preferred Course</dt><dd className="font-medium">{a.course}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Preferred Branch</dt><dd className="font-medium">{a.branch || "—"}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Registration / Payment</dt><dd className="font-medium">Confirmed / Successful</dd></div>
            </dl>
            <dl className="space-y-1 text-sm">
              <p className="font-semibold">My Examination</p>
              <div className="flex justify-between"><dt className="text-muted-foreground">Category</dt><dd className="font-medium">{a.category}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Date</dt><dd className="font-medium">{a.date}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Slot</dt><dd className="font-medium">{a.slot}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Duration</dt><dd className="font-medium">{a.durationMinutes} minutes</dd></div>
            </dl>
            <div className="flex flex-wrap gap-2 md:col-span-2">
              {a.examPath && !a.completed && <Button asChild size="sm" disabled={a.status !== "live"}><Link href={a.examPath}><PlayCircle /> {a.status === "live" ? "Enter Examination" : "Examination Instructions"}</Link></Button>}
              {a.completed && a.attemptId && <Button asChild variant="outline" size="sm"><Link href={`/student/results/${a.attemptId}`}>View Result</Link></Button>}
            </div>
            <p className="text-xs text-muted-foreground md:col-span-2">Your personal examination link (with the live countdown) is in your registration email.</p>
          </CardContent>
        </Card>
      ))}
    </section>
  );
}