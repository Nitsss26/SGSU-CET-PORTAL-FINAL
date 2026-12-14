import { handler, json } from "@/lib/api";
import { listBranches } from "@/services/academic.service";

/** Active branches for the sign-up form (names, codes and programme structure only). */
export const GET = handler(async () => {
  const items = await listBranches({ status: "active" });
  return json({ items: items.map(({ id, name, code, program, durationYears, semestersPerYear }) => ({ id, name, code, program, durationYears, semestersPerYear })) });
});
