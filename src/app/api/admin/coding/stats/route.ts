import { handler, json } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { codingStats } from "@/services/coding.service";

/** Coding bank coverage: per topic × difficulty against targets, languages, verification methods, usage. */
export const GET = handler(async () => {
  await requireAdmin();
  return json(await codingStats());
});
