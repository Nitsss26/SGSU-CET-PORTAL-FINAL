import type { Metadata } from "next";
import { requirePageUser } from "@/lib/guards";
import { PageHeader } from "@/components/layout/page-header";
import { BookingFlow } from "@/components/student/cet-home";

export const metadata: Metadata = { title: "Examination Booking" };

export default async function Page() {
  await requirePageUser("STUDENT");
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <PageHeader title="Examination Booking" description="Review your course, choose your examination slot and pay to confirm it." breadcrumbs={[{ label: "Dashboard", href: "/student" }, { label: "Examination Booking" }]} />
      <BookingFlow />
    </div>
  );
}