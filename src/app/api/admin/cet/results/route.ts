import { z } from "zod";
import { handler, json, parseQuery } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { audit } from "@/models";
import { env } from "@/lib/env";
import { dateLabel } from "@/lib/cet";
import { MIME, fileResponse, toCsv, toXlsx, type Column } from "@/lib/export";
import { cetResults } from "@/services/cet.service";

const schema = z.object({
  entranceExamId: z.string().max(40).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  slotId: z.string().max(40).optional(),
  qualification: z.enum(["12th_appearing", "12th_passed"]).optional(),
  courseId: z.string().max(40).optional(),
  category: z.enum(["technical", "non_technical"]).optional(),
  status: z.enum(["appeared", "absent", "upcoming", "in_progress", "submitted", "auto_submitted", "terminated", "pass", "fail"]).optional(),
  search: z.string().max(120).optional(),
  format: z.enum(["json", "csv", "xlsx"]).default("json"),
});

const DOC_LABEL: Record<string, string> = { uploaded: "Not verified", verified: "Verified", rejected: "Rejected", reupload_requested: "Re-upload requested" };
type Row = Awaited<ReturnType<typeof cetResults>>["rows"][number];

/** CET Results: list (JSON) or the same filtered list as Excel / CSV. */
export const GET = handler(async (req) => {
  const admin = await requireAdmin();
  const { format, ...f } = parseQuery(req, schema);
  const data = await cetResults(f);
  if (format === "json") return json(data);
  const columns: Column<Row>[] = [
    { header: "Overall Rank", value: (r) => r.overallRank ?? "", width: 10, align: "right" },
    { header: "Slot Rank", value: (r) => r.slotRank ?? "", width: 9, align: "right" },
    { header: "Application No.", value: (r) => r.applicationNumber, width: 17 },
    { header: "Login ID", value: (r) => r.loginId, width: 17 },
    { header: "Student Name", value: (r) => r.fullName, width: 22 },
    { header: "Father's Name", value: (r) => r.fatherName, width: 20 },
    { header: "Date of Birth", value: (r) => r.dateOfBirth, width: 12 },
    { header: "Gender", value: (r) => r.gender, width: 9 },
    { header: "Mobile", value: (r) => r.mobile, width: 13 },
    { header: "Email", value: (r) => r.email, width: 26 },
    { header: "City", value: (r) => r.city, width: 13 },
    { header: "State", value: (r) => r.state, width: 15 },
    { header: "Qualification", value: (r) => r.qualificationLabel, width: 20 },
    { header: "School", value: (r) => r.school, width: 22 },
    { header: "Board", value: (r) => r.board, width: 16 },
    { header: "Stream", value: (r) => r.stream, width: 15 },
    { header: "12th Year", value: (r) => r.passingYear, width: 9 },
    { header: "12th %", value: (r) => r.percentage12, width: 8 },
    { header: "Course", value: (r) => r.course, width: 14 },
    { header: "Branch", value: (r) => r.branch, width: 22 },
    { header: "Category", value: (r) => r.category, width: 13 },
    { header: "Examination", value: (r) => r.examination, width: 24 },
    { header: "Exam Date", value: (r) => (r.date ? dateLabel(r.date) : ""), width: 13 },
    { header: "Slot", value: (r) => r.slot, width: 19 },
    { header: "Status", value: (r) => r.statusLabel, width: 14 },
    { header: "Started", value: (r) => r.startedAt ?? "", width: 17 },
    { header: "Submitted", value: (r) => r.submittedAt ?? "", width: 17 },
    { header: "Warnings", value: (r) => r.warnings, width: 9, align: "right" },
    { header: "Score", value: (r) => (r.score === null ? "" : r.score), width: 8, align: "right" },
    { header: "Max Marks", value: (r) => (r.maxScore === null ? "" : r.maxScore), width: 9, align: "right" },
    { header: "Percentage", value: (r) => (r.percentage === null ? "" : r.percentage), width: 10, align: "right" },
    { header: "Result", value: (r) => (r.passed === null ? "" : r.passed ? "Pass" : "Fail"), width: 8 },
    { header: "Paid (₹)", value: (r) => r.paidAmount ?? "", width: 9, align: "right" },
    { header: "Discount Code", value: (r) => r.couponCode ?? "", width: 15 },
    { header: "Live Photo", value: (r) => (r.livePhoto ? "View photo" : "Not uploaded"), link: (r) => (r.livePhoto ? `${env.appUrl}/api/documents/${r.livePhoto.id}` : null), width: 13 },
    { header: "Photo Status", value: (r) => (r.livePhoto ? (DOC_LABEL[r.livePhoto.status] ?? r.livePhoto.status) : "Not uploaded"), width: 14 },
    { header: "Aadhaar Card", value: (r) => (r.aadhaar ? "View Aadhaar" : "Not uploaded"), link: (r) => (r.aadhaar ? `${env.appUrl}/api/documents/${r.aadhaar.id}` : null), width: 14 },
    { header: "Aadhaar Status", value: (r) => (r.aadhaar ? (DOC_LABEL[r.aadhaar.status] ?? r.aadhaar.status) : "Not uploaded"), width: 15 },
  ];
  // File name and subtitle describe the filters that were applied.
  const o = data.options;
  const parts = [
    f.entranceExamId ? o.entrances.find((e) => e.id === f.entranceExamId)?.title : null,
    f.date ? dateLabel(f.date) : null,
    f.slotId ? o.slots.find((s) => s.id === f.slotId)?.label : null,
    f.qualification === "12th_appearing" ? "12th Appearing" : f.qualification === "12th_passed" ? "12th Passed" : null,
    f.courseId ? o.courses.find((c) => c.id === f.courseId)?.name : null,
    f.category === "technical" ? "Technical" : f.category === "non_technical" ? "Non-Technical" : null,
    f.status ? { appeared: "Appeared", absent: "Absent", upcoming: "Upcoming", in_progress: "In progress", submitted: "Submitted", auto_submitted: "Auto-submitted", terminated: "Terminated", pass: "Pass", fail: "Fail" }[f.status] : null,
    f.search ? `"${f.search}"` : null,
  ].filter(Boolean) as string[];
  const s = data.summary;
  const subtitle = `${parts.length ? `Filters: ${parts.join(" · ")} · ` : "All students · "}Booked ${s.booked} · Appeared ${s.appeared} · Absent ${s.absent} · Pass ${s.passed} · Fail ${s.failed}${s.averagePercent !== null ? ` · Average ${s.averagePercent}%` : ""}`;
  const name = `SGSU-CET-Results${parts.length ? `-${parts.join("-")}` : ""}`.replace(/[^\w-]+/g, "-").replace(/-+/g, "-").slice(0, 120);
  await audit(admin.id, "cet.results.export", "CetRegistration", "", { format, rows: data.rows.length, filters: f });
  if (format === "csv") return fileResponse(toCsv(data.rows, columns), `${name}.csv`, MIME.csv);
  return fileResponse(await toXlsx(data.rows, columns, { sheetName: "CET Results", title: "SGSU CET – Results", subtitle }), `${name}.xlsx`, MIME.xlsx);
});