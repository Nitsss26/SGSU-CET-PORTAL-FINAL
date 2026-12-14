import type { Metadata } from "next";
import { requirePageUser } from "@/lib/guards";
import { PageHeader } from "@/components/layout/page-header";
import { StudentSupport } from "@/components/support/student-support";

export const metadata: Metadata = { title: "My Support Requests" };

export default async function Page() {
  await requirePageUser("STUDENT");
  return (
    <div className="space-y-6">
      <PageHeader title="My Support Requests" description="Track your requests and read replies from the SGSU CET Entrance Cell." breadcrumbs={[{ label: "Dashboard", href: "/student" }, { label: "My Support Requests" }]} />
      <StudentSupport />
    </div>
  );
}
