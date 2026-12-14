import type { Metadata } from "next";
import { requirePageUser } from "@/lib/guards";
import { PageHeader } from "@/components/layout/page-header";
import { ProfileForm } from "@/components/student/profile-form";
import { ACADEMIC_LEVELS } from "@/lib/constants";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AcademicProfileForm } from "@/components/shared/academic";

export const metadata: Metadata = { title: "Profile" };

export default async function Page() {
  const u = await requirePageUser("STUDENT");
  const level = (ACADEMIC_LEVELS as readonly string[]).includes(u.academicLevel) ? (u.academicLevel as (typeof ACADEMIC_LEVELS)[number]) : "Other";
  return (
    <div className="space-y-6">
      <PageHeader title="Profile" breadcrumbs={[{ label: "Dashboard", href: "/student" }, { label: "Profile" }]} />
      <ProfileForm initial={{ fullName: u.fullName, mobile: u.mobile, academicLevel: level, institutionName: u.institutionName }} email={u.email} studentId={u.studentId} enrollmentNumber={u.enrollmentNumber} />
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Academic profile</CardTitle>
            <CardDescription>Branch, year and semester decide which university examinations are assigned to you.</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <AcademicProfileForm endpoint="/api/student/academic-profile" />
        </CardContent>
      </Card>
      <Card data-testid="password-fixed">
        <CardHeader>
          <div>
            <CardTitle>Password</CardTitle>
            <CardDescription>Your password was sent in your registration email and cannot be changed. If you have lost it, contact the SGSU CET Entrance Cell to resend your credentials.</CardDescription>
          </div>
        </CardHeader>
      </Card>
    </div>
  );
}
