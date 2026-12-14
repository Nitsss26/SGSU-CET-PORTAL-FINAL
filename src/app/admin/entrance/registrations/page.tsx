import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { CetRegistrations } from "@/components/admin/cet";
import { StudentsTabs } from "@/components/admin/students-tabs";

export const metadata: Metadata = { title: "Student registrations" };
export default async function Page({ searchParams }: { searchParams: Promise<{ entranceExamId?: string; search?: string }> }) {
  const { entranceExamId, search } = await searchParams;
  return (
    <>
      <StudentsTabs active="registrations" />
      <PageHeader title="CET Registrations & Payments" description="Registration, payment, Login ID, credential emails and examination entry for every CET applicant. Passwords are never shown." />
      <CetRegistrations initialEntrance={entranceExamId} initialSearch={search} />
    </>
  );
}
