import type { Metadata } from "next";
import { CetRegistrationForm } from "@/components/cet/registration-form";

export const metadata: Metadata = { title: "SGSU CET Registration" };
export default function Page() {
  return <CetRegistrationForm />;
}
