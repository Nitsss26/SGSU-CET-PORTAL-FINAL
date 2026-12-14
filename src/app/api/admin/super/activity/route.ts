import { z } from "zod";
import { handler, json, parseQuery } from "@/lib/api";
import { requireSuperAdmin } from "@/lib/auth";
import { MIME, fileResponse, toCsv, toXlsx, type Column } from "@/lib/export";
import { adminActivity } from "@/services/super-admin.service";

const schema = z.object({
  adminId: z.string().max(40).optional(),
  action: z.string().max(60).optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  search: z.string().max(120).optional(),
  format: z.enum(["json", "csv", "xlsx"]).default("json"),
});
type Row = Awaited<ReturnType<typeof adminActivity>>["rows"][number];

/** Super admin: what every administrator did (list or Excel / CSV). */
export const GET = handler(async (req) => {
  await requireSuperAdmin();
  const { format, ...f } = parseQuery(req, schema);
  const data = await adminActivity({ ...f, limit: format === "json" ? 1000 : 5000 });
  if (format === "json") return json(data);
  const columns: Column<Row>[] = [
    { header: "Date & Time", value: (r) => r.at, width: 19 },
    { header: "Administrator", value: (r) => r.admin, width: 22 },
    { header: "Email", value: (r) => r.email, width: 26 },
    { header: "Activity", value: (r) => r.label, width: 34 },
    { header: "Details", value: (r) => r.detail, width: 40 },
    { header: "Record", value: (r) => r.target, width: 34 },
  ];
  if (format === "csv") return fileResponse(toCsv(data.rows, columns), "SGSU-Admin-Activity.csv", MIME.csv);
  return fileResponse(await toXlsx(data.rows, columns, { sheetName: "Admin Activity", title: "SGSU CET – Administrator Activity" }), "SGSU-Admin-Activity.xlsx", MIME.xlsx);
});