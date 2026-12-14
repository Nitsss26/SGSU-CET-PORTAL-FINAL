import { handler, json } from "@/lib/api";
import { applicationSummary } from "@/services/cet.service";

export const GET = handler<{ token: string }>(async (_req, { params }) => json({ application: await applicationSummary(params.token) }));
