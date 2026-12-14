import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { safeNextPath } from "@/lib/validation/auth";
import { SetPasswordForm } from "@/components/cet/set-password";

export const metadata: Metadata = { title: "Set your password" };
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const user = await getSessionUser();
  const { next } = await searchParams;
  if (!user) redirect(`/login?next=${encodeURIComponent("/cet/set-password")}`);
  // Student passwords are fixed by the CET Entrance Cell and cannot be changed.
  if (user.role === "STUDENT") redirect("/student");
  return <SetPasswordForm next={safeNextPath(next, "/student")} />;
}
