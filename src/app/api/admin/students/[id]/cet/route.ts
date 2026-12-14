import { handler, json } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { studentCetDetails } from "@/services/cet.service";

/** CET registration details of one student (everything filled in, slot, payment, exam status). */
export const GET = handler<{ id: string }>(async (_req, { params }) => {
  await requireAdmin();
  return json({ registrations: await studentCetDetails(params.id) });
});
