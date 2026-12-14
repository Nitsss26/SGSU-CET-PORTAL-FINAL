import { z } from "zod";
import { handler, json, parseBody, parseQuery } from "@/lib/api";
import { requireContributor } from "@/lib/auth";
import { questionEditableSchema } from "@/lib/validation/questions";
import { createManualQuestion } from "@/services/question.service";
import { myQuestions } from "@/services/contributor.service";

export const GET = handler(async (req) => {
  const user = await requireContributor();
  const { status } = parseQuery(req, z.object({ status: z.enum(["draft", "pending", "verified", "rejected"]).optional() }));
  return json({ items: await myQuestions(user.id, status) });
});

/** Contributors save drafts or submit for verification; they can never verify. */
export const POST = handler(async (req) => {
  const user = await requireContributor();
  const { intent, ...data } = await parseBody(req, questionEditableSchema.and(z.object({ intent: z.enum(["draft", "save"]).default("save") })));
  const q = await createManualQuestion(data, { id: user.id, role: "CONTRIBUTOR" }, intent);
  return json({ id: String(q._id) }, 201);
});
