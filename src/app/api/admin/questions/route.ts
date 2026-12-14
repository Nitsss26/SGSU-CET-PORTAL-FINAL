import { z } from "zod";
import { handler, json, parseBody, parseQuery } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { questionEditableSchema, SAVE_INTENTS, questionListQuerySchema } from "@/lib/validation/questions";
import { createManualQuestion, listQuestions } from "@/services/question.service";

export const GET = handler(async (req) => {
  await requireAdmin();
  return json(await listQuestions(parseQuery(req, questionListQuerySchema)));
});

export const POST = handler(async (req) => {
  const admin = await requireAdmin();
  const { intent, ...data } = await parseBody(req, questionEditableSchema.and(z.object({ intent: z.enum(SAVE_INTENTS).default("save") })));
  const q = await createManualQuestion(data, { id: admin.id, role: "ADMIN" }, intent);
  return json({ id: String(q._id) }, 201);
});
