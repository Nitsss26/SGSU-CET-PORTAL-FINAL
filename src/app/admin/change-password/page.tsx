import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { ChangePasswordForm } from "@/components/student/profile-form";

export const metadata: Metadata = { title: "Change Password" };
export default function Page() {
  return (
    <div className="max-w-xl space-y-5">
      <PageHeader title="Change Password" description="Enter your current password, then choose a new one." breadcrumbs={[{ label: "Dashboard", href: "/admin" }, { label: "Change Password" }]} />
      <ChangePasswordForm />
    </div>
  );
}