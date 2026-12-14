import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requirePageUser } from "@/lib/guards";
import { PageHeader } from "@/components/layout/page-header";
import { SuperAdmins } from "@/components/admin/super-admin";

export const metadata: Metadata = { title: "Admins & Passwords" };
export default async function Page() {
  const user = await requirePageUser("ADMIN");
  if (!user.isSuperAdmin) redirect("/admin");
  return (
    <>
      <PageHeader title="Admins & Passwords" description="Every administrator, their current password, when it was changed and how much they use the portal. Only the super admin sees this page." />
      <SuperAdmins selfId={user.id} />
    </>
  );
}