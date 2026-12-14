import { z } from "zod";
import { handler, json, parseBody } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { academicProfileSchema, adminSetAcademicProfile, getAcademicProfile } from "@/services/academic.service";

export const GET = handler<{ id: string }>(async (_req, { params }) => {
  await requireAdmin();
  return json({ profile: await getAcademicProfile(params.id) });
});

/** Sets a student's academic profile; saving as administrator confirms it unless verified is false. */
export const PUT = handler<{ id: string }>(async (req, { params }) => {
  const admin = await requireAdmin();
  const body = await parseBody(req, academicProfileSchema.extend({ verified: z.boolean().default(true) }));
  return json({ profile: await adminSetAcademicProfile(params.id, body, admin.id) });
});
