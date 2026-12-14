import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { CetPayments } from "@/components/admin/cet-payments";

export const metadata: Metadata = { title: "Payments" };
export default function Page() {
  return (
    <>
      <PageHeader title="Payments" description="Every successful SGSU CET payment with the total collected. Live Razorpay money is shown separately from test payments." />
      <CetPayments />
    </>
  );
}