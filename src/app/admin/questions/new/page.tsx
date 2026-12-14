import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { QuestionEditor } from "@/components/admin/question-editor";
import { SUBJECTS } from "@/lib/constants";
import { AddQuestionTabs } from "@/components/admin/add-question-tabs";

export const metadata: Metadata = { title: "Add question" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).slice(0, 200) : undefined);
  const subject = SUBJECTS.find((x) => x === one("subject"));
  const initial = subject || one("topic") ? { subject, topic: one("topic") ?? "", chapter: one("chapter") ?? "", questionType: "single_correct" as const } : undefined;
  return (
    <>
      <PageHeader title="Add Questions" description="Type a question in manually, or import a file of questions." breadcrumbs={[{ label: "Question Bank", href: "/admin/questions" }, { label: "Add Questions" }]} />
      <div className="mb-5"><AddQuestionTabs active="manual" /></div>
      <QuestionEditor key={`${subject ?? ""}-${one("topic") ?? ""}`} initial={initial} />
    </>
  );
}
