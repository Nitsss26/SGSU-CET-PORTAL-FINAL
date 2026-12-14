import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { AdminSettings } from "@/components/admin/settings";
import { SettingsTabs } from "@/components/admin/settings-tabs";

export const metadata: Metadata = { title: "System Settings" };
export default function Page() {
  return (
    <div className="space-y-5">
      <PageHeader title="Settings" description="Examination defaults, system status and administrators." breadcrumbs={[{ label: "Dashboard", href: "/admin" }, { label: "Settings" }]} />
      <SettingsTabs active="system" />
      <AdminSettings />
    </div>
  );
}
