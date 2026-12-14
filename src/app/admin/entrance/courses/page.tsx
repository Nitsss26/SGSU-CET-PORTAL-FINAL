import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { CourseManagement } from "@/components/admin/cet";

export const metadata: Metadata = { title: "Course management" };
export default function Page() {
  return (
    <>
      <PageHeader title="Course Management" description="Courses 12th-passed students can apply for. Each course's category (Technical / Non-Technical) decides its entrance examination." />
      <CourseManagement />
    </>
  );
}
