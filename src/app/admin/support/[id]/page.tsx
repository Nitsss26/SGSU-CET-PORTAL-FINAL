import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { TicketDetail } from "@/components/support/admin-support";

export const metadata: Metadata = { title: "Support request" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <>
      <PageHeader title="Support request" breadcrumbs={[{ label: "Student Help Desk", href: "/admin/support" }, { label: "Request" }]} />
      <TicketDetail id={id} />
    </>
  );
}
