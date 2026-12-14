import { handler, json, parseBody } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { contributorCreateSchema, createContributor, listContributors } from "@/services/contributor.service";

export const GET = handler(async () => {
  await requireAdmin();
  return json({ items: await listContributors() });
});

export const POST = handler(async (req) => {
  const admin = await requireAdmin();
  return json({ contributor: await createContributor(await parseBody(req, contributorCreateSchema), admin.id) }, 201);
});
