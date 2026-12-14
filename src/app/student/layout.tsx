import { requirePageUser } from "@/lib/guards";
import { AppShell } from "@/components/layout/app-shell";
import { normalExamCreationLocked } from "@/services/system-settings.service";

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser("STUDENT");
  // SGSU CET mode: no sidebar for students, only their examination.
  const hideNav = await normalExamCreationLocked();
  return <AppShell hideNav={hideNav} user={{ fullName: user.fullName, email: user.email, role: user.role, studentId: user.studentId }}>{children}</AppShell>;
}
