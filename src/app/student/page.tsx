import type { Metadata } from "next";
import { requirePageUser } from "@/lib/guards";
import { StudentDashboard } from "@/components/student/student-pages";
import { CetStudentHome } from "@/components/student/cet-home";
import { normalExamCreationLocked } from "@/services/system-settings.service";

export const metadata: Metadata = { title: "Dashboard" };

export default async function Page() {
  const user = await requirePageUser("STUDENT");
  // SGSU CET mode: students see only their booked examination (countdown, start, result).
  if (await normalExamCreationLocked()) return <CetStudentHome name={user.fullName} />;
  return <StudentDashboard name={user.fullName} />;
}
