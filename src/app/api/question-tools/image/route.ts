import { Types } from "mongoose";
import { handler, json } from "@/lib/api";
import { requireQuestionAuthor } from "@/lib/auth";
import { badRequest } from "@/lib/errors";
import { connectDB } from "@/lib/db";
import { QuestionImage } from "@/models";

const MAX = 2 * 1024 * 1024;
const TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];

/** Upload a diagram for a question or its solution. Returns the path to put in questionImages / solutionImages. */
export const POST = handler(async (req) => {
  const user = await requireQuestionAuthor();
  const form = await req.formData();
  const file = form.get("image");
  if (!(file instanceof File)) throw badRequest("Choose an image file.");
  if (!TYPES.includes(file.type)) throw badRequest("Use a PNG, JPEG, WebP or GIF image.");
  if (file.size > MAX) throw badRequest("The image is larger than 2 MB. Please use a smaller or compressed image.");
  await connectDB();
  const doc = await QuestionImage.create({ data: Buffer.from(await file.arrayBuffer()), mime: file.type, size: file.size, filename: file.name.slice(0, 200), uploadedBy: new Types.ObjectId(user.id) });
  return json({ path: `/api/images/${doc._id}` }, { status: 201 });
});
