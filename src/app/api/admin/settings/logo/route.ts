import { Types } from "mongoose";
import { handler, json } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { badRequest } from "@/lib/errors";
import { QuestionImage } from "@/models";
import { setPartnerLogo } from "@/services/system-settings.service";

/** Upload the official Geeks of Gurukul logo (PNG, SVG, JPEG or WebP, up to 2 MB). */
export const POST = handler(async (req) => {
  const admin = await requireAdmin();
  const form = await req.formData();
  const file = form.get("logo");
  if (!(file instanceof File)) throw badRequest("Choose the logo file.");
  if (!["image/png", "image/svg+xml", "image/jpeg", "image/webp"].includes(file.type)) throw badRequest("Use a PNG, SVG, JPEG or WebP file.");
  if (file.size > 2 * 1024 * 1024) throw badRequest("The logo must be smaller than 2 MB.");
  const doc = await QuestionImage.create({ data: Buffer.from(await file.arrayBuffer()), mime: file.type, size: file.size, filename: file.name.slice(0, 200), uploadedBy: new Types.ObjectId(admin.id) });
  return json(await setPartnerLogo(`/api/images/${doc._id}`, admin.id), { status: 201 });
});

export const DELETE = handler(async () => {
  const admin = await requireAdmin();
  return json(await setPartnerLogo(null, admin.id));
});
