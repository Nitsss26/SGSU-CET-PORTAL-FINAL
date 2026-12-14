import type { Metadata } from "next";
import { StudentsList } from "@/components/admin/students";
import { StudentsTabs } from "@/components/admin/students-tabs";

export const metadata: Metadata = { title: "Students" };
export default function Page() {
  return (
    <>
      <StudentsTabs active="students" />
      <StudentsList />
    </>
  );
}
