import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { Question } from "@/models";
import { PageHeader } from "@/components/layout/page-header";
import { QuestionEditor } from "@/components/admin/question-editor";
import { Alert } from "@/components/ui/states";
import { toEditable } from "@/lib/question/to-editable";

export const metadata: Metadata = { title: "Edit question" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!Types.ObjectId.isValid(id)) notFound();
  await connectDB();
  const q = await Question.findById(id).lean();
  if (!q) notFound();
  const initial = toEditable(q);
  return (
    <>
      <PageHeader title="Edit question" breadcrumbs={[{ label: "Question Bank", href: "/admin/questions" }, { label: q.originalQuestionId || "Question" }, { label: "Edit" }]} />
      <div className="mb-4"><Alert variant="info">Published exams keep their own frozen copy of this question; edits only affect future papers.</Alert></div>
      <QuestionEditor id={id} initial={initial} />
    </>
  );
}
