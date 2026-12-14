import { z } from "zod";
import { handler, json, parseBody } from "@/lib/api";
import { requireContributor } from "@/lib/auth";
import { questionEditableSchema } from "@/lib/validation/questions";
import { updateQuestion } from "@/services/question.service";
import { myQuestion } from "@/services/contributor.service";

export const GET = handler<{ id: string }>(async (_req, { params }) => {
  const user = await requireContributor();
  return json({ question: await myQuestion(user.id, params.id) });
});

/** Edit an own, not-yet-verified question; "save" (re)submits it for verification. */
export const PATCH = handler<{ id: string }>(async (req, { params }) => {
  const user = await requireContributor();
  const body = await parseBody(req, z.object({ action: z.literal("update"), data: questionEditableSchema, intent: z.enum(["draft", "save"]).default("save") }));
  await updateQuestion(params.id, body.data, { id: user.id, role: "CONTRIBUTOR" }, body.intent);
  return json({ ok: true });
});
