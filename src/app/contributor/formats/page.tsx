import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { SampleFormats } from "@/components/shared/sample-formats";

export const metadata: Metadata = { title: "Sample Formats" };
export default function Page() {
  return (
    <>
      <PageHeader title="Sample Formats" description="Download a sample, replace the questions with yours and upload it." />
      <SampleFormats />
    </>
  );
}
