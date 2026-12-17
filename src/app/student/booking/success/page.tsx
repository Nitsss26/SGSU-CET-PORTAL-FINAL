import type { Metadata } from "next";
import { requirePageUser } from "@/lib/guards";
import { PageHeader } from "@/components/layout/page-header";
import { BookingSuccessView } from "@/components/student/cet-home";

export const metadata: Metadata = {
  title: "Payment & Booking Successful",
};

export default async function BookingSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ app?: string }>;
}) {
  await requirePageUser("STUDENT");
  const { app } = await searchParams;
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <PageHeader
        title="Booking Confirmed"
        description="Your payment has been received and your examination slot is confirmed."
        breadcrumbs={[
          { label: "Dashboard", href: "/student" },
          { label: "Examination Booking", href: "/student/booking" },
          { label: "Confirmed" },
        ]}
      />
      <BookingSuccessView appParam={app} />
    </div>
  );
}
