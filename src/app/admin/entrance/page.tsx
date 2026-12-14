import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { CetDashboard } from "@/components/admin/cet";

export const metadata: Metadata = { title: "Entrance examinations" };
export default function Page() {
  return (
    <>
      <PageHeader title="All Entrance Examinations" description="Every SGSU CET entrance examination with its slots and bookings. Charts and totals are on the Dashboard." />
      <CetDashboard />
    </>
  );
}
