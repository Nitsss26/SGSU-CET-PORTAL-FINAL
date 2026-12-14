import { z } from "zod";
import { handler, json, parseBody } from "@/lib/api";
import { requireStudent } from "@/lib/auth";
import { updateCameraState } from "@/services/attempt.service";
import { triggerResultEmails } from "@/services/cet.service";

const schema = z.object({
  camera: z.enum(["active", "denied", "disconnected", "unsupported", "off"]),
  face: z.enum(["visible", "no_face", "unclear", "unknown", "off"]),
});

/** Status words only (e.g. "active" / "no_face"). Images and video never leave the device. */
export const POST = handler<{ id: string }>(async (req, { params }) => {
  const user = await requireStudent();
  const r = await updateCameraState(params.id, user.id, await parseBody(req, schema));
  if ((r as { finalized?: boolean }).finalized) void triggerResultEmails();
  return json(r);
});
