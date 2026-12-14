import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { HelpDesk } from "@/components/support/admin-support";

export const metadata: Metadata = { title: "Student Help Desk" };
export default function Page() {
  return (
    <>
      <PageHeader title="Student Help Desk" description="Support requests, examination reviews and reattempt requests raised by registered students, and the official support contact shown to them." />
      <HelpDesk />
    </>
  );
}
