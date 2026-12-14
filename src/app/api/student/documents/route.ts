import { handler, json } from "@/lib/api";
import { requireStudent, throttle } from "@/lib/auth";
import { badRequest } from "@/lib/errors";
import { myDocuments, uploadDocument } from "@/services/cet.service";

/** The signed-in student's photograph / identity document status. */
export const GET = handler(async () => {
  const user = await requireStudent();
  return json(await myDocuments(user.id));
});

/** Upload a photograph or an approved identity document (multipart form: kind, documentType, consent, file). */
export const POST = handler(async (req) => {
  const user = await requireStudent();
  await throttle(`cet-doc:${user.id}`, 20, 60 * 60);
  const form = await req.formData().catch(() => null);
  if (!form) throw badRequest("Choose a file to upload.");
  const kind = form.get("kind");
  const file = form.get("file");
  if (kind !== "photo" && kind !== "identity") throw badRequest("Choose what you are uploading.");
  if (!(file instanceof File) || !file.size) throw badRequest("Choose a file to upload.");
  if (file.size > 4 * 1024 * 1024) throw badRequest("The file is too large. Maximum 4 MB.");
  return json(
    await uploadDocument(user.id, {
      kind,
      documentType: String(form.get("documentType") ?? ""),
      consent: form.get("consent") === "true",
      file: Buffer.from(await file.arrayBuffer()),
      live: form.get("capture") === "live",
    }),
    201,
  );
});