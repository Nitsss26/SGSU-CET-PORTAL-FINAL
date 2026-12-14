import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { MonitoringOverview } from "@/components/admin/overviews";

export const metadata: Metadata = { title: "Examination Monitoring" };

export default function Page() {
  return (
    <>
      <PageHeader title="Examination Monitoring" description="SGSU CET slot examinations that are open now or still being written. Refreshes every 15 seconds." breadcrumbs={[{ label: "Dashboard", href: "/admin" }, { label: "Examination Monitoring" }]} />
      <MonitoringOverview />
    </>
  );
}
