import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { EntranceDetail } from "@/components/admin/cet";

export const metadata: Metadata = { title: "Entrance examination" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <>
      <PageHeader title="Entrance Examination" breadcrumbs={[{ label: "All Entrance Examinations", href: "/admin/entrance" }, { label: "Entrance examination" }]} />
      <EntranceDetail id={id} />
    </>
  );
}
