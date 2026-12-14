import { z } from "zod";
import { handler, json, parseQuery } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { audit } from "@/models";
import { MIME, fileResponse, toCsv, toXlsx, type Column } from "@/lib/export";
import { listRegistrations } from "@/services/cet.service";
import { env } from "@/lib/env";

const DOC_LABEL: Record<string, string> = { uploaded: "Not verified", verified: "Verified", rejected: "Rejected", reupload_requested: "Re-upload requested" };

const schema = z.object({
  view: z.enum(["registered", "paid"]).optional(),
  entranceExamId: z.string().optional(),
  category: z.enum(["technical", "non_technical"]).optional(),
  courseId: z.string().optional(),
  branch: z.string().max(100).optional(),
  date: z.string().max(10).optional(),
  slotId: z.string().optional(),
  payment: z.enum(["pending", "successful"]).optional(),
  credentials: z.enum(["sent", "not_sent"]).optional(),
  search: z.string().max(100).optional(),
  format: z.enum(["json", "csv", "xlsx"]).default("json"),
});
type Row = Awaited<ReturnType<typeof listRegistrations>>[number];

export const GET = handler(async (req) => {
  const admin = await requireAdmin();
  const { format, ...f } = parseQuery(req, schema);
  const rows = await listRegistrations(f);
  if (format === "json") return json({ registrations: rows });
  const columns: Column<Row>[] = [
    { header: "Application No.", value: (r) => r.applicationNumber, width: 18 },
    { header: "Student Name", value: (r) => r.fullName, width: 24 },
    { header: "Email", value: (r) => r.email, width: 28 },
    { header: "Mobile", value: (r) => r.mobile, width: 14 },
    { header: "Qualification", value: (r) => r.qualificationLabel, width: 22 },
    { header: "Course", value: (r) => r.course, width: 12 },
    { header: "Branch", value: (r) => r.branch, width: 24 },
    { header: "Exam Category", value: (r) => r.category, width: 14 },
    { header: "Examination", value: (r) => r.examination, width: 24 },
    { header: "Date", value: (r) => r.date, width: 12 },
    { header: "Slot", value: (r) => r.slot, width: 18 },
    { header: "Booking", value: (r) => r.bookingStatus, width: 20 },
    { header: "Original Fee", value: (r) => r.fee?.originalAmount ?? "", width: 12, align: "right" },
    { header: "Discount %", value: (r) => r.fee?.discountPercent ?? 0, width: 11, align: "right" },
    { header: "Discount Code", value: (r) => r.couponCode ?? "", width: 18 },
    { header: "Final Amount", value: (r) => r.fee?.finalAmount ?? "", width: 12, align: "right" },
    { header: "Payment", value: (r) => (r.payment === "successful" ? "Paid" : r.payment), width: 12 },
    { header: "Payment Ref", value: (r) => r.paymentRef ?? "", width: 22 },
    { header: "Account", value: (r) => r.account, width: 10 },
    { header: "Login ID", value: (r) => r.loginId ?? "Not issued", width: 18 },
    { header: "Credentials Email", value: (r) => r.credentialsEmail, width: 16 },
    { header: "Exam Status", value: (r) => r.examStatus, width: 14 },
    // Links open the file only for a signed-in administrator (files stay encrypted and private).
    { header: "Live Photo", value: (r) => (r.livePhoto ? "View photo" : "Not uploaded"), link: (r) => (r.livePhoto ? `${env.appUrl}/api/documents/${r.livePhoto.id}` : null), width: 14 },
    { header: "Photo Status", value: (r) => (r.livePhoto ? (DOC_LABEL[r.livePhoto.status] ?? r.livePhoto.status) : "Not uploaded"), width: 16 },
    { header: "Aadhaar Card", value: (r) => (r.aadhaar ? "View Aadhaar" : "Not uploaded"), link: (r) => (r.aadhaar ? `${env.appUrl}/api/documents/${r.aadhaar.id}` : null), width: 15 },
    { header: "Aadhaar Status", value: (r) => (r.aadhaar ? (DOC_LABEL[r.aadhaar.status] ?? r.aadhaar.status) : "Not uploaded"), width: 18 },
    { header: "Registered On", value: (r) => (r.createdAt ? new Date(r.createdAt as Date) : ""), width: 18 },
  ];
  await audit(admin.id, "cet.registrations.export", "CetRegistration", "", { format, rows: rows.length });
  if (format === "csv") return fileResponse(toCsv(rows, columns), `sgsu-cet-${f.view === "paid" ? "payment-successful" : f.view === "registered" ? "registered" : "registrations"}.csv`, MIME.csv);
  return fileResponse(await toXlsx(rows, columns, { sheetName: "Registrations", title: f.view === "paid" ? "SGSU CET – Payment Successful Students" : f.view === "registered" ? "SGSU CET – Registered Students (Payment Pending)" : "SGSU CET Registrations" }), `sgsu-cet-${f.view === "paid" ? "payment-successful" : f.view === "registered" ? "registered" : "registrations"}.xlsx`, MIME.xlsx);
});