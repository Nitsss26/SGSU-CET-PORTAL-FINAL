import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { ResultsOverview } from "@/components/admin/overviews";

export const metadata: Metadata = { title: "Examination Results" };

export default function Page() {
  return (
    <>
      <PageHeader title="Examination Results" description="Results of all published examinations, with Excel and PDF reports." breadcrumbs={[{ label: "Dashboard", href: "/admin" }, { label: "Examination Results" }]} />
      <ResultsOverview />
    </>
  );
}
