import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { CetRegistrations } from "@/components/admin/cet";

export const metadata: Metadata = { title: "Payment Successful Students" };
export default async function Page({ searchParams }: { searchParams: Promise<{ search?: string; entranceExamId?: string }> }) {
  const { search, entranceExamId } = await searchParams;
  return (
    <>
      <PageHeader title="Payment Successful Students" description="Students who paid, with their confirmed examination slot, fee and discount, documents and examination activity." />
      <CetRegistrations view="paid" initialSearch={search} initialEntrance={entranceExamId} />
    </>
  );
}