import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { QuestionImage } from "@/models";

/** Serves an uploaded question/solution diagram. Images are immutable, so they are cached for a year. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!Types.ObjectId.isValid(id)) return new Response("Not found", { status: 404 });
  await connectDB();
  const img = await QuestionImage.findById(id).select("data mime").lean();
  if (!img) return new Response("Not found", { status: 404 });
  const bytes = img.data instanceof Buffer ? img.data : Buffer.from((img.data as { buffer: ArrayBuffer }).buffer);
  return new Response(new Uint8Array(bytes), { headers: { "Content-Type": img.mime, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" } });
}
