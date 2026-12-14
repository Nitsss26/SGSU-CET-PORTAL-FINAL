import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { CetResults } from "@/components/admin/cet-results";

export const metadata: Metadata = { title: "CET Results" };
export default function Page() {
  return (
    <>
      <PageHeader title="CET Results" description="Every student who booked a slot – attendance, score, rank and documents. Filter by date, slot or qualification, then download exactly what you see." />
      <CetResults />
    </>
  );
}