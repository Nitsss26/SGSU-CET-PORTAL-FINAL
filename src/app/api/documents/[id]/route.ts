import { handler } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { notFound } from "@/lib/errors";
import { readDocument } from "@/services/cet.service";

/** A student's own document, or any document for an admin. Never cached, never public. */
export const GET = handler<{ id: string }>(async (_req, { params }) => {
  const user = await getSessionUser();
  if (!user || (user.role !== "ADMIN" && user.role !== "STUDENT")) throw notFound("Document");
  const d = await readDocument(params.id, { id: user.id, role: user.role });
  return new Response(new Uint8Array(d.body), {
    headers: {
      "content-type": d.mimeType,
      "content-disposition": `inline; filename="${d.kind}${d.mimeType === "application/pdf" ? ".pdf" : d.mimeType === "image/png" ? ".png" : ".jpg"}"`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox",
    },
  });
});