import { handler, json } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { ensureBundledQuestions } from "@/services/local-dataset.service";
import { questionStats } from "@/services/question.service";
import { normalExamCreationLocked } from "@/services/system-settings.service";
import { LOCKED_ENTRANCE_SUBJECTS } from "@/lib/constants";

export const maxDuration = 60;

export const GET = handler(async (req) => {
  const admin = await requireAdmin();
  await ensureBundledQuestions(admin.id);
  const sp = new URL(req.url).searchParams;
  const bank = sp.get("bank") === "training_placement" ? "training_placement" : "database";
  const cat = sp.get("placementCategory");
  const stats = await questionStats({ bank, placementCategory: cat === "technical" || cat === "non_technical" ? cat : undefined });
  // Coding & Computer Science are locked by the company (together with TNP / normal examinations).
  const lockedSubjects = (await normalExamCreationLocked()) ? LOCKED_ENTRANCE_SUBJECTS : [];
  return json({ ...stats, lockedSubjects });
});
