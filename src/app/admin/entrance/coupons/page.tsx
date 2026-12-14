import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { CetCoupons } from "@/components/admin/cet-coupons";

export const metadata: Metadata = { title: "Discount Codes" };
export default function Page() {
  return (
    <>
      <PageHeader title="Discount Codes" description="Codes students apply at payment, e.g. MERIT40 or MERIT50. Common codes can be shared; one-time codes work for one student only." />
      <CetCoupons />
    </>
  );
}