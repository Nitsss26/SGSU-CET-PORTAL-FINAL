import type { Metadata } from "next";
import { CodingQuestions } from "@/components/admin/coding-questions";
import { PageHeader } from "@/components/layout/page-header";
import { Alert } from "@/components/ui/states";
import { normalExamCreationLocked } from "@/services/system-settings.service";

export const metadata: Metadata = { title: "Coding Questions" };
export default async function Page() {
  // Coding & Computer Science are locked with normal examinations; entrance exams use PCM and Aptitude.
  if (await normalExamCreationLocked())
    return (
      <>
        <PageHeader title="Coding Questions" breadcrumbs={[{ label: "Core Question Bank", href: "/admin/questions" }, { label: "Coding Questions" }]} />
        <Alert variant="warning" title="🔒 This has been locked by the company.">Coding and Computer Science questions are not available. Entrance examinations use Physics, Chemistry, Mathematics and Aptitude.</Alert>
      </>
    );
  return <CodingQuestions />;
}
