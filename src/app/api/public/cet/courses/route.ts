import { handler, json } from "@/lib/api";
import { listCourses } from "@/services/cet.service";

/** CET registration is for 12th-passed students: only courses open to them are offered. */
export const GET = handler(async () => json({ courses: (await listCourses(true)).filter((c) => c.eligibleQualifications.includes("12th_passed")) }));
