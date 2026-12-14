import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { ChangePasswordForm } from "@/components/student/profile-form";

export const metadata: Metadata = { title: "Account" };
export default function Page() {
  return (
    <div className="max-w-xl space-y-5">
      <PageHeader title="Account" />
      <ChangePasswordForm />
    </div>
  );
}
