import { z } from "zod";
import { handler, json, parseQuery } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { MIME, fileResponse, toCsv, toXlsx, type Column } from "@/lib/export";
import { entranceRanking } from "@/services/cet.service";

const schema = z.object({ slotId: z.string().optional(), search: z.string().max(100).optional(), format: z.enum(["json", "csv", "xlsx"]).default("json") });
type Row = Awaited<ReturnType<typeof entranceRanking>>["rows"][number];

/** Overall ranking of an entrance examination (all slots) or one slot's ranking. */
export const GET = handler<{ id: string }>(async (req, { params }) => {
  await requireAdmin();
  const { format, ...f } = parseQuery(req, schema);
  const data = await entranceRanking(params.id, f);
  if (format === "json") return json(data);
  const columns: Column<Row>[] = [
    { header: "Overall Rank", value: (r) => r.overallRank, width: 12 },
    { header: "Slot Rank", value: (r) => r.slotRank, width: 10 },
    { header: "Student Name", value: (r) => r.name, width: 24 },
    { header: "Application No.", value: (r) => r.applicationNumber, width: 18 },
    { header: "Course", value: (r) => r.course, width: 12 },
    { header: "Branch", value: (r) => r.branch, width: 24 },
    { header: "Slot", value: (r) => r.slot, width: 30 },
    { header: "Score", value: (r) => `${r.score} / ${r.maxScore}`, width: 12 },
    { header: "Percentage", value: (r) => r.percentage, width: 12 },
    { header: "Result", value: (r) => (r.passed ? "Pass" : "Fail"), width: 8 },
  ];
  const name = `sgsu-cet-ranking${f.slotId ? "-slot" : "-overall"}`;
  if (format === "csv") return fileResponse(toCsv(data.rows, columns), `${name}.csv`, MIME.csv);
  return fileResponse(await toXlsx(data.rows, columns, { sheetName: "Ranking", title: `${data.title} – Ranking` }), `${name}.xlsx`, MIME.xlsx);
});
