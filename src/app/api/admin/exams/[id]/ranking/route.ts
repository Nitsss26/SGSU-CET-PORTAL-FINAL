import { z } from "zod";
import { handler, json, parseQuery } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { audit } from "@/models";
import { MIME, fileResponse, toCsv, toDocx, toPdf, toXlsx, type Column } from "@/lib/export";
import { examRankingReport } from "@/services/results.service";

const schema = z.object({
  search: z.string().trim().max(200).optional(),
  segment: z.enum(["all", "12th", "y1", "y2", "y3", "y4", "missing"]).optional(),
  branchId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  outcome: z.enum(["all", "passed", "failed"]).optional(),
  format: z.enum(["json", "csv", "xlsx", "pdf", "docx"]).default("json"),
});
type Row = Awaited<ReturnType<typeof examRankingReport>>["rows"][number];

/** Ranking of one exam (overall ranks, optional filters); also downloadable as CSV / Excel / PDF / Word. */
export const GET = handler<{ id: string }>(async (req, { params }) => {
  const admin = await requireAdmin();
  const { format, ...f } = parseQuery(req, schema);
  const report = await examRankingReport(params.id, f);
  if (format === "json") return json(report);
  const columns: Column<Row>[] = [
    { header: "Rank", value: (r) => r.rank, width: 7, pdfWidth: 0.5, align: "right" },
    { header: "Name", value: (r) => r.name, width: 26, pdfWidth: 1.7 },
    { header: "Roll / Enrollment", value: (r) => r.enrollmentNumber || r.studentCode, width: 20, pdfWidth: 1.3 },
    { header: "Category", value: (r) => r.category, width: 12, pdfWidth: 0.9 },
    { header: "Branch", value: (r) => r.branch, width: 12, pdfWidth: 0.8 },
    { header: "Year", value: (r) => r.year, width: 10, pdfWidth: 0.8 },
    { header: "Marks", value: (r) => `${r.score}/${r.maxScore}`, width: 10, pdfWidth: 0.7, align: "right" },
    { header: "Percentage", value: (r) => r.percentage, width: 11, pdfWidth: 0.7, align: "right" },
    { header: "Result", value: (r) => (r.passed ? "Pass" : "Fail"), width: 8, pdfWidth: 0.5 },
  ];
  await audit(admin.id, "exam.export_ranking", "Exam", params.id, { format, rows: report.rows.length });
  const base = `${report.exam.title}-ranking`.toLowerCase();
  if (format === "csv") return fileResponse(toCsv(report.rows, columns), `${base}.csv`, MIME.csv);
  if (format === "xlsx") return fileResponse(await toXlsx(report.rows, columns, { sheetName: "Ranking", title: `${report.exam.title} — Ranking` }), `${base}.xlsx`, MIME.xlsx);
  const doc = {
    title: `${report.exam.title} — Ranking`,
    subtitle: `Total marks ${report.exam.totalMarks} · Passing marks ${report.exam.passingMarks}`,
    summary: [
      { label: "Students ranked", value: String(report.totalRanked) },
      { label: "Shown", value: String(report.rows.length) },
      { label: "Topper", value: report.rows[0] ? `${report.rows[0].name} (${report.rows[0].score})` : "—" },
    ],
    rows: report.rows,
    columns,
  };
  if (format === "docx") return fileResponse(await toDocx(doc), `${base}.docx`, MIME.docx);
  return fileResponse(await toPdf(doc), `${base}.pdf`, MIME.pdf);
});
