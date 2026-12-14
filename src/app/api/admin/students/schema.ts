import { z } from "zod";

export const studentQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  academicLevel: z.string().trim().max(60).optional(),
  branchId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  semester: z.coerce.number().int().min(1).max(18).optional(),
  profile: z.enum(["verified", "unverified", "missing"]).optional(),
  /** Student group: 12th Passed, college year 1–4, or details missing. */
  segment: z.enum(["all", "12th", "y1", "y2", "y3", "y4", "missing"]).optional(),
  passingYear12: z.coerce.number().int().min(1990).max(2100).optional(),
  sort: z.enum(["-createdAt", "createdAt", "name", "-exams", "-average", "-activity", "enrollment", "year"]).default("-createdAt"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(5).max(100).default(20),
});
