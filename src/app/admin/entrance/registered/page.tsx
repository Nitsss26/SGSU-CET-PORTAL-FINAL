import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { CetRegistrations } from "@/components/admin/cet";

export const metadata: Metadata = { title: "Registered Students" };
export default async function Page({ searchParams }: { searchParams: Promise<{ search?: string }> }) {
  const { search } = await searchParams;
  return (
    <>
      <PageHeader title="Registered Students" description="Students who registered (and received their Login ID) but have not completed the examination fee payment yet. Assign discounts, send payment reminders or resend credentials. Passwords are never shown." />
      <CetRegistrations view="registered" initialSearch={search} />
    </>
  );
}