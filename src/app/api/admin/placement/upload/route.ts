import { handler, json } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { badRequest } from "@/lib/errors";
import { processPlacementUpload } from "@/services/placement.service";

export const maxDuration = 300;

/** Upload one or more question files to the Training & Placement bank (processed and stored immediately). */
export const POST = handler(async (req) => {
  const admin = await requireAdmin();
  const form = await req.formData();
  const files = form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  if (!files.length) throw badRequest("Choose at least one file.");
  const cat = String(form.get("category") ?? "");
  const summary = await processPlacementUpload(
    await Promise.all(files.map(async (f) => ({ name: f.name, data: new Uint8Array(await f.arrayBuffer()) }))),
    admin.id,
    { category: cat === "technical" || cat === "non_technical" ? cat : undefined },
  );
  return json(summary, { status: 201 });
});
