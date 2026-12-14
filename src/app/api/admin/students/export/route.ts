import { z } from "zod";
import { handler, parseQuery } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { Branch, audit } from "@/models";
import { MIME, fileResponse, toCsv, toDocx, toPdf, toXlsx, type Column } from "@/lib/export";
import { allStudentRows } from "@/services/results.service";
import { studentQuerySchema } from "../schema";

const schema = studentQuerySchema.omit({ page: true, pageSize: true }).extend({ format: z.enum(["csv", "xlsx", "pdf", "docx"]) });
type Row = Awaited<ReturnType<typeof allStudentRows>>[number];

export const GET = handler(async (req) => {
  const admin = await requireAdmin();
  const { format, ...q } = parseQuery(req, schema);
  const rows = await allStudentRows(q);
  const branches = new Map((await Branch.find({}).select("name code").lean()).map((b) => [String(b._id), `${b.name} (${b.code})`]));
  const r2 = (r: Row) => r as Row & { enrollmentNumber?: string; academicCategory?: string | null; passingYear12?: number | null; academicProfile?: { branchId?: unknown; academicYear?: number | null } | null };
  const YEARS = ["", "1st Year", "2nd Year", "3rd Year", "4th Year"];
  const columns: Column<Row>[] = [
    { header: "Student ID", value: (r) => r.studentId, width: 16 },
    { header: "Full Name", value: (r) => r.fullName, width: 26 },
    { header: "Roll / Enrollment No.", value: (r) => r2(r).enrollmentNumber ?? "", width: 20 },
    { header: "Category", value: (r) => (r2(r).academicCategory === "12th_passed" ? "12th Passed" : r2(r).academicCategory === "college" ? "College" : "Not set"), width: 13 },
    { header: "Branch", value: (r) => (r2(r).academicProfile?.branchId ? branches.get(String(r2(r).academicProfile!.branchId)) ?? "" : ""), width: 30 },
    { header: "Year", value: (r) => YEARS[r2(r).academicProfile?.academicYear ?? 0] ?? "", width: 10 },
    { header: "12th Passing Year", value: (r) => r2(r).passingYear12 ?? null, width: 14, align: "right" },
    { header: "Email", value: (r) => r.email, width: 30 },
    { header: "Mobile", value: (r) => r.mobile, width: 15 },
    { header: "School / College", value: (r) => r.institutionName, width: 30 },
    { header: "Registered", value: (r) => (r.createdAt ? new Date(r.createdAt) : null), width: 20 },
    { header: "Exams Attempted", value: (r) => r.examsAttempted, width: 16, align: "right" },
    { header: "Average %", value: (r) => r.averagePercentage, width: 11, align: "right" },
    { header: "Latest Activity", value: (r) => (r.latestActivity ? new Date(r.latestActivity) : null), width: 20 },
  ];
  const group = ({ "12th": "12th-passed", y1: "1st-year", y2: "2nd-year", y3: "3rd-year", y4: "4th-year", missing: "details-missing" } as Record<string, string>)[q.segment ?? ""] ?? "all";
  await audit(admin.id, "students.export", "User", "", { format, rows: rows.length });
  if (format === "csv") return fileResponse(toCsv(rows, columns), `sgsu-students-${group}.csv`, MIME.csv);
  if (format === "xlsx") return fileResponse(await toXlsx(rows, columns, { sheetName: "Students", title: `SGSU Students — ${group.replace(/-/g, " ")}` }), `sgsu-students-${group}.xlsx`, MIME.xlsx);
  // PDF / Word: the most useful columns so the table stays readable on one page width.
  const keep = ["Student ID", "Full Name", "Roll / Enrollment No.", "Category", "Branch", "Year", "12th Passing Year", "Mobile", "Exams Attempted", "Average %"];
  const rel: Record<string, number> = { "Student ID": 1.1, "Full Name": 1.6, "Roll / Enrollment No.": 1.3, Category: 0.8, Branch: 1.7, Year: 0.7, "12th Passing Year": 0.8, Mobile: 1, "Exams Attempted": 0.7, "Average %": 0.7 };
  const short = columns.filter((c) => keep.includes(c.header)).map((c) => ({ ...c, pdfWidth: rel[c.header] ?? 1 }));
  const n = rows.length;
  const attempted = rows.filter((r) => r.examsAttempted > 0).length;
  const avgs = rows.map((r) => r.averagePercentage).filter((x): x is number => typeof x === "number");
  const report = {
    title: `SGSU Students — ${group === "all" ? "All students" : group.replace(/-/g, " ")}`,
    subtitle: q.search ? `Search: ${q.search}` : "Registered students",
    summary: [
      { label: "Students", value: String(n) },
      { label: "Took at least one exam", value: String(attempted) },
      { label: "Average score", value: avgs.length ? `${(avgs.reduce((a, b) => a + b, 0) / avgs.length).toFixed(1)}%` : "—" },
    ],
    rows,
    columns: short,
  };
  if (format === "docx") return fileResponse(await toDocx(report), `sgsu-students-${group}.docx`, MIME.docx);
  return fileResponse(await toPdf(report), `sgsu-students-${group}.pdf`, MIME.pdf);
});
