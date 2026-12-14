import { z } from "zod";
import { handler, json, parseBody } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { rescheduleOptions, rescheduleRegistration } from "@/services/cet.service";

/** Later slots the student can be moved to. */
export const GET = handler<{ id: string }>(async (_req, { params }) => {
  await requireAdmin();
  return json(await rescheduleOptions(params.id));
});

const schema = z.object({ slotId: z.string().min(1), reason: z.string().trim().max(300).optional() });

/** Move the student to another slot (new paper, new examination link, email). */
export const POST = handler<{ id: string }>(async (req, { params }) => {
  const admin = await requireAdmin();
  return json(await rescheduleRegistration(params.id, await parseBody(req, schema), admin.id));
});
