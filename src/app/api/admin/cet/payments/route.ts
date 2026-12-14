import { z } from "zod";
import { handler, json, parseQuery } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { audit } from "@/models";
import { MIME, fileResponse, toCsv, toXlsx, type Column } from "@/lib/export";
import { paymentsReport } from "@/services/cet.service";

const schema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  entranceExamId: z.string().max(40).optional(),
  provider: z.enum(["cashfree", "razorpay", "mock", "waived"]).optional(),
  mode: z.enum(["live", "test", "all"]).optional(),
  search: z.string().max(120).optional(),
  format: z.enum(["json", "csv", "xlsx"]).default("json"),
});
type Row = Awaited<ReturnType<typeof paymentsReport>>["rows"][number];

/** Payments collected (list + totals) or the same filtered list as Excel / CSV. */
export const GET = handler(async (req) => {
  const admin = await requireAdmin();
  const { format, ...f } = parseQuery(req, schema);
  const data = await paymentsReport(f);
  if (format === "json") return json(data);
  const columns: Column<Row>[] = [
    { header: "Paid On", value: (r) => r.paidAt, width: 18 },
    { header: "Application No.", value: (r) => r.applicationNumber, width: 17 },
    { header: "Student Name", value: (r) => r.fullName, width: 22 },
    { header: "Mobile", value: (r) => r.mobile, width: 13 },
    { header: "Email", value: (r) => r.email, width: 26 },
    { header: "Qualification", value: (r) => r.qualificationLabel, width: 20 },
    { header: "Course", value: (r) => r.course, width: 14 },
    { header: "Branch", value: (r) => r.branch, width: 22 },
    { header: "Examination", value: (r) => r.examination, width: 24 },
    { header: "Slot", value: (r) => r.slot, width: 28 },
    { header: "Original Fee (₹)", value: (r) => r.originalAmount, width: 13, align: "right" },
    { header: "Discount %", value: (r) => r.discountPercent, width: 10, align: "right" },
    { header: "Discount (₹)", value: (r) => r.discountAmount, width: 11, align: "right" },
    { header: "Discount Code", value: (r) => r.couponCode ?? "", width: 18 },
    { header: "Amount Paid (₹)", value: (r) => r.amount, width: 13, align: "right" },
    { header: "Payment Mode", value: (r) => r.providerLabel, width: 18 },
    { header: "Live / Test", value: (r) => (r.isTest ? "Test" : "Live"), width: 10 },
    { header: "Payment Reference", value: (r) => r.reference, width: 26 },
  ];
  const t = data.totals;
  await audit(admin.id, "cet.payments.export", "CetPayment", "", { format, rows: data.rows.length });
  if (format === "csv") return fileResponse(toCsv(data.rows, columns), "SGSU-CET-Payments.csv", MIME.csv);
  return fileResponse(
    await toXlsx(data.rows, columns, { sheetName: "Payments", title: "SGSU CET – Payments", subtitle: `${t.count} payments · Total ₹${t.amount} (live ₹${t.liveAmount}, test ₹${t.testAmount}) · Discount given ₹${t.discountGiven}` }),
    "SGSU-CET-Payments.xlsx",
    MIME.xlsx,
  );
});