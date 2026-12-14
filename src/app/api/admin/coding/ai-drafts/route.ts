import { handler, json, parseBody } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { AiUnavailableError } from "@/lib/ai/provider";
import { aiDraftRequestSchema, createAiDrafts } from "@/services/coding.service";

export const maxDuration = 90;

/** Generates AI draft questions (stored pending review; never used in exams until verified). */
export const POST = handler(async (req) => {
  const admin = await requireAdmin();
  const body = await parseBody(req, aiDraftRequestSchema);
  try {
    return json(await createAiDrafts(body, admin.id), 201);
  } catch (err) {
    if (err instanceof AiUnavailableError) throw new AppError("UPSTREAM_ERROR", err.message);
    throw err;
  }
});
