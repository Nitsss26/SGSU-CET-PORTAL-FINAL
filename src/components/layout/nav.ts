import { IndianRupee, LockKeyhole, KeyRound, ScrollText, LifeBuoy, Headset, UserPlus, BadgeCheck, TicketPercent, Medal, Briefcase, PlusCircle, FileDown, PenLine, BookOpenCheck, FilePlus2, FileUp, GraduationCap, History, LayoutDashboard, LayoutTemplate, LibraryBig, Radio, Settings, Trophy, UserRound, Users } from "lucide-react";
import type { Role } from "@/lib/constants";

export interface NavItem {
  href: string;
  label: string;
  icon: React.ElementType;
  match?: string[];
  /** Sub-paths that belong to another item. */
  exclude?: string[];
  /** Not active when the URL has this query (another item covers it). */
  unlessQuery?: string;
}


export const NAV: Record<Role, { section?: string; superOnly?: boolean; items: NavItem[] }[]> = {
  ADMIN: [
    { section: "Overview", items: [{ href: "/admin", label: "Dashboard", icon: LayoutDashboard }] },
    {
      section: "Academic Management",
      items: [
        { href: "/admin/students", label: "Students", icon: Users, match: ["/admin/students", "/admin/entrance/registrations"] },
      ],
    },
    {
      section: "Question Banks",
      items: [
        { href: "/admin/questions", label: "Core Question Bank", icon: LibraryBig, exclude: ["/admin/questions/new"], match: ["/admin/questions", "/admin/coding"] },
        { href: "/admin/placement", label: "TNP Custom Question Bank", icon: Briefcase },
        { href: "/admin/questions/new", label: "Add Questions", icon: FilePlus2, match: ["/admin/questions/new", "/admin/import/upload", "/admin/import/api"] },
        { href: "/admin/import/history", label: "Import History", icon: History },
      ],
    },
    {
      section: "Examination Management",
      items: [
        { href: "/admin/exams/new", label: "Create Examination", icon: PlusCircle, match: ["/admin/exams/new"] },
        { href: "/admin/exam-templates", label: "Exam Templates", icon: LayoutTemplate },
        { href: "/admin/monitoring", label: "Examination Monitoring", icon: Radio },
      ],
    },
    {
      section: "Entrance Examinations",
      items: [
        { href: "/admin/entrance", label: "All Entrance Examinations", icon: GraduationCap, exclude: ["/admin/entrance/registrations", "/admin/entrance/courses", "/admin/entrance/registered", "/admin/entrance/paid", "/admin/entrance/coupons", "/admin/entrance/results", "/admin/entrance/payments"] },
        { href: "/admin/entrance/registered", label: "Registered Students", icon: UserPlus },
        { href: "/admin/entrance/paid", label: "Payment Successful Students", icon: BadgeCheck },
        { href: "/admin/entrance/results", label: "CET Results", icon: Trophy },
        { href: "/admin/entrance/payments", label: "Payments", icon: IndianRupee },
        { href: "/admin/entrance/coupons", label: "Discount Codes", icon: TicketPercent },
        { href: "/admin/entrance/courses", label: "Course Management", icon: BookOpenCheck },
        { href: "/admin/support", label: "Student Help Desk", icon: Headset },
      ],
    },
    {
      section: "Results",
      items: [
        { href: "/admin/rankings", label: "Rankings", icon: Medal },
      ],
    },
    {
      section: "Super Admin",
      superOnly: true,
      items: [
        { href: "/admin/super/admins", label: "Admins & Passwords", icon: KeyRound },
        { href: "/admin/super/activity", label: "Admin Activity", icon: ScrollText },
      ],
    },
    {
      section: "Settings",
      items: [
        { href: "/admin/settings", label: "Settings", icon: Settings, match: ["/admin/settings", "/admin/settings/exam-defaults"] },
        { href: "/admin/change-password", label: "Change Password", icon: LockKeyhole },
      ],
    },
  ],
  CONTRIBUTOR: [
    {
      section: "Question Contribution",
      items: [
        { href: "/contributor", label: "My Questions", icon: LibraryBig, exclude: ["/contributor/new", "/contributor/import", "/contributor/formats"] },
        { href: "/contributor/new", label: "Add Question", icon: FilePlus2 },
        { href: "/contributor/import", label: "Upload Questions", icon: FileUp },
        { href: "/contributor/formats", label: "Sample Formats", icon: FileDown },
      ],
    },
  ],
  STUDENT: [
    {
      items: [
        { href: "/student", label: "Dashboard", icon: LayoutDashboard },
        { href: "/student/exams", label: "Examinations", icon: BookOpenCheck },
        { href: "/student/results", label: "Results", icon: Trophy },
        { href: "/student/history", label: "Examination History", icon: History },
        { href: "/student/profile", label: "Profile", icon: UserRound },
        { href: "/student/support", label: "My Support Requests", icon: LifeBuoy },
      ],
    },
  ],
};

export const ROLE_LABEL: Record<Role, { label: string; icon: React.ElementType }> = {
  ADMIN: { label: "Administrator", icon: Settings },
  STUDENT: { label: "Student", icon: GraduationCap },
  CONTRIBUTOR: { label: "Question Contributor", icon: PenLine },
};