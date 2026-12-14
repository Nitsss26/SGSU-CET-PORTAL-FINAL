import { handler, json, parseBody } from "@/lib/api";
import { requireStudent } from "@/lib/auth";
import { academicProfileSchema, getAcademicProfile, updateOwnAcademicProfile } from "@/services/academic.service";

export const GET = handler(async () => {
  const user = await requireStudent();
  return json({ profile: await getAcademicProfile(user.id) });
});

/** Students may fill in their profile until the CET Entrance Cell confirms it. */
export const PUT = handler(async (req) => {
  const user = await requireStudent();
  return json({ profile: await updateOwnAcademicProfile(user.id, await parseBody(req, academicProfileSchema)) });
});
