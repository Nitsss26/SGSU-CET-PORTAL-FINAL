import type { Metadata } from "next";
import { CetRegistrationSuccess } from "@/components/cet/registration-success";

export const metadata: Metadata = {
  title: "Registration Successful",
};

export default async function RegistrationSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ app?: string }>;
}) {
  const { app } = await searchParams;
  return <CetRegistrationSuccess appParam={app} />;
}
