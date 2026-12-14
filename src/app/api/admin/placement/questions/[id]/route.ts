import { z } from "zod";
import { handler, json, parseBody } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { setPlacementAnswer } from "@/services/placement.service";

const schema = z.object({ correctOption: z.number().int().min(1).max(4), explanation: z.string().max(4000).optional() });

/** Add or correct the answer of a Training & Placement question (no approval step). */
export const PATCH = handler<{ id: string }>(async (req, { params }) => {
  const admin = await requireAdmin();
  const body = await parseBody(req, schema);
  return json(await setPlacementAnswer(params.id, body.correctOption, body.explanation, admin.id));
});
