import { z } from "zod";
import { handler, json, parseQuery } from "@/lib/api";
import { registrationOptions } from "@/services/cet.service";

const schema = z.object({ courseId: z.string().regex(/^[a-f\d]{24}$/i), qualification: z.enum(["12th_passed", "college", "graduate"]) });

/** Course → Technical / Non-Technical → eligible entrance examinations and bookable slots (server time). */
export const GET = handler(async (req) => {
  const q = parseQuery(req, schema);
  return json(await registrationOptions(q.courseId, q.qualification));
});
