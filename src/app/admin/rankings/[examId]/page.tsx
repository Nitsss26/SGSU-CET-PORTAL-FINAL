import type { Metadata } from "next";
import { ExamRanking } from "@/components/admin/rankings";

export const metadata: Metadata = { title: "Ranking" };

export default async function Page({ params }: { params: Promise<{ examId: string }> }) {
  const { examId } = await params;
  return <ExamRanking examId={examId} />;
}
