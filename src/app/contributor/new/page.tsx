import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { QuestionEditor } from "@/components/admin/question-editor";
import { Alert } from "@/components/ui/states";

export const metadata: Metadata = { title: "Add Question" };
export default function Page() {
  return (
    <>
      <PageHeader title="Add Question" description="Save a draft or submit the question. An administrator verifies submissions before they can appear in any examination." />
      <div className="mb-4"><Alert variant="info">Use $…$ for formulas; the preview shows exactly what students will see.</Alert></div>
      <QuestionEditor apiBase="/api/contributor/questions" backHref="/contributor" canVerify={false} />
    </>
  );
}
