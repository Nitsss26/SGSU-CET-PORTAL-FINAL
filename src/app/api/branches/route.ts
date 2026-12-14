import { handler, json } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { listBranches } from "@/services/academic.service";

/** Active branches for profile and assignment pickers (signed-in users only). */
export const GET = handler(async () => {
  await requireUser();
  const items = await listBranches({ status: "active" });
  return json({ items: items.map(({ id, name, code, program, department, durationYears, semestersPerYear }) => ({ id, name, code, program, department, durationYears, semestersPerYear })) });
});
