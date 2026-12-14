import { z } from "zod";
import { handler, json, parseBody } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { generateSlotPapers } from "@/services/cet.service";

export const maxDuration = 300;
const schema = z.object({ allowReuse: z.boolean().default(false) });

/** Generates one question paper per date × slot (different questions wherever the bank allows). */
export const POST = handler<{ id: string }>(async (req, { params }) => {
  const admin = await requireAdmin();
  const { allowReuse } = await parseBody(req, schema);
  return json({ entrance: await generateSlotPapers(params.id, admin.id, { allowReuse }) });
});
