import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { CreateExamTabs } from "@/components/admin/create-exam-tabs";
import { normalExamCreationLocked } from "@/services/system-settings.service";

export const metadata: Metadata = { title: "Create examination" };
export default async function Page() {
  const locked = await normalExamCreationLocked();
  return (
    <>
      <PageHeader title="Create Examination" description="Entrance examinations use the complete examination builder: Quick Generate, templates or Custom Generate." breadcrumbs={[{ label: "All Examinations", href: "/admin/exams" }, { label: "Create examination" }]} />
      <Suspense>
        <CreateExamTabs normalLocked={locked} />
      </Suspense>
    </>
  );
}
