import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connectDB } from "@/lib/db";
import { requirePageUser } from "@/lib/guards";
import { myQuestion } from "@/services/contributor.service";
import { toEditable } from "@/lib/question/to-editable";
import { PageHeader } from "@/components/layout/page-header";
import { QuestionEditor } from "@/components/admin/question-editor";
import { Alert } from "@/components/ui/states";

export const metadata: Metadata = { title: "Edit question" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePageUser("CONTRIBUTOR");
  await connectDB();
  const q = await myQuestion(user.id, id).catch(() => null);
  if (!q) notFound();
  return (
    <>
      <PageHeader title="Edit question" breadcrumbs={[{ label: "My Questions", href: "/contributor" }, { label: "Edit" }]} />
      {q.verificationStatus === "verified" ? (
        <Alert variant="success">This question has been verified and can no longer be edited by you.</Alert>
      ) : (
        <>
          {q.verificationStatus === "rejected" && q.rejectionReason && <div className="mb-4"><Alert variant="warning" title="Returned by the administrator">{q.rejectionReason}</Alert></div>}
          <QuestionEditor id={id} initial={toEditable(q)} apiBase="/api/contributor/questions" backHref="/contributor" canVerify={false} />
        </>
      )}
    </>
  );
}
