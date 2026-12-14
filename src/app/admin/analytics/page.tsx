import type { Metadata } from "next";
import { AnalyticsPage } from "@/components/admin/analytics-page";

export const metadata: Metadata = { title: "Performance Analytics" };

export default async function Page({ searchParams }: { searchParams: Promise<{ examId?: string }> }) {
  const { examId } = await searchParams;
  return <AnalyticsPage initialExamId={examId && /^[a-f\d]{24}$/i.test(examId) ? examId : ""} />;
}
