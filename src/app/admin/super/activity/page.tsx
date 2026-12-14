import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requirePageUser } from "@/lib/guards";
import { PageHeader } from "@/components/layout/page-header";
import { AdminActivity } from "@/components/admin/super-admin";

export const metadata: Metadata = { title: "Admin Activity" };
export default async function Page() {
  const user = await requirePageUser("ADMIN");
  if (!user.isSuperAdmin) redirect("/admin");
  return (
    <>
      <PageHeader title="Admin Activity" description="What each administrator did and when – sign-ins, password changes, discounts, slot changes, document checks, downloads and more." />
      <AdminActivity />
    </>
  );
}