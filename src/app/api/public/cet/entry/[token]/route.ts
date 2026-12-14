import { handler, json } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { notFound } from "@/lib/errors";
import { entryPage } from "@/services/cet.service";

export const GET = handler<{ token: string }>(async (_req, { params }) => {
  const user = await getSessionUser();
  const data = await entryPage(params.token, user?.id ?? null);
  if (!data) throw notFound("Examination link");
  return json(data);
});
