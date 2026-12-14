import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { RankingsOverview } from "@/components/admin/rankings";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { connectDB } from "@/lib/db";
import { EntranceExam } from "@/models";
import { dateLabel } from "@/lib/cet";

export const metadata: Metadata = { title: "Rankings" };

export default async function Page() {
  await connectDB();
  const entrances = await EntranceExam.find({ status: { $ne: "draft" } }).sort({ createdAt: -1 }).select("title startDate endDate").limit(50).lean();
  return (
    <>
      <PageHeader title="Rankings" description="Entrance examinations: overall ranking across all slots and slot-wise ranking. Below: every examination with its topper." breadcrumbs={[{ label: "Dashboard", href: "/admin" }, { label: "Rankings" }]} />
      {entrances.length > 0 && (
        <Card className="mb-5" data-testid="entrance-rankings">
          <CardHeader>
            <CardTitle>SGSU CET – Entrance examination rankings</CardTitle>
            <CardDescription>Open one to see the overall ranking (all slots) or a single slot&apos;s ranking, with downloads.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2 sm:grid-cols-2">
            {entrances.map((e) => (
              <Link key={String(e._id)} href={`/admin/entrance/${String(e._id)}#ranking`} className="rounded-lg border-2 p-3 transition-all hover:-translate-y-0.5 hover:border-primary hover:shadow-sm">
                <span className="block font-semibold">{e.title}</span>
                <span className="text-sm text-muted-foreground">{dateLabel(e.startDate)} – {dateLabel(e.endDate)} · Overall &amp; slot-wise ranking →</span>
              </Link>
            ))}
          </CardContent>
        </Card>
      )}
      <RankingsOverview />
    </>
  );
}
