import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { ExamDefaultsForm } from "@/components/admin/exam-defaults";
import { SettingsTabs } from "@/components/admin/settings-tabs";

export const metadata: Metadata = { title: "Default examination settings" };
export default function Page() {
  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings"
        description="Saved configuration used by Quick Generate: size, timing, distribution, scoring, security and results."
        breadcrumbs={[{ label: "Settings", href: "/admin/settings" }, { label: "Examination Defaults" }]}
      />
      <SettingsTabs active="defaults" />
      <ExamDefaultsForm />
    </div>
  );
}
