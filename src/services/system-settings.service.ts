import "server-only";
import { cache } from "react";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { SystemSettings, audit } from "@/models";
import { DEFAULT_BRANDING, DEFAULT_GOG_LOGO, type Branding } from "@/lib/branding";

export const systemSettingsSchema = z.object({
  moduleName: z.string().trim().min(3, "Enter at least 3 characters.").max(60, "Keep it under 60 characters."),
});

/** Last value read successfully: used only if the database cannot be reached. */
let lastKnown: Branding | null = null;

/**
 * Display settings. Read fresh on every request (one indexed lookup, de-duplicated within a
 * request by React's cache) so a change made in System Settings shows up immediately everywhere.
 * Never throws: falls back to the last known value or the defaults if the database is unavailable.
 */
export const getBranding = cache(async (): Promise<Branding> => {
  try {
    await connectDB();
    const doc = await SystemSettings.findOne({ key: "system" }).select("moduleName gogLogoPath").lean();
    lastKnown = { moduleName: doc?.moduleName && !["HCSO Examination", "SGSU Examination Cell"].includes(doc.moduleName) ? doc.moduleName : DEFAULT_BRANDING.moduleName, gogLogo: (doc?.gogLogoPath as string | null) || DEFAULT_GOG_LOGO };
    return lastKnown;
  } catch {
    return lastKnown ?? DEFAULT_BRANDING;
  }
});

export async function updateBranding(input: z.infer<typeof systemSettingsSchema>, adminId: string) {
  const doc = await SystemSettings.findOneAndUpdate(
    { key: "system" },
    { $set: { moduleName: input.moduleName, updatedBy: adminId }, $setOnInsert: { key: "system" } },
    { upsert: true, returnDocument: "after" },
  ).lean();
  lastKnown = { moduleName: doc!.moduleName, gogLogo: (doc!.gogLogoPath as string | null) || DEFAULT_GOG_LOGO };
  await audit(adminId, "settings.system.update", "SystemSettings", String(doc!._id), input);
  return { moduleName: doc!.moduleName };
}

/** Stores (or removes, with null) the uploaded Geeks of Gurukul logo path. */
export async function setPartnerLogo(path: string | null, adminId: string) {
  const doc = await SystemSettings.findOneAndUpdate({ key: "system" }, { $set: { gogLogoPath: path, updatedBy: adminId }, $setOnInsert: { key: "system" } }, { upsert: true, returnDocument: "after" }).lean();
  lastKnown = { moduleName: doc!.moduleName, gogLogo: path || DEFAULT_GOG_LOGO };
  await audit(adminId, path ? "settings.branding.gog_logo" : "settings.branding.gog_logo_removed", "SystemSettings", String(doc!._id), { path });
  return { gogLogo: path };
}

export const NORMAL_EXAM_LOCKED_MESSAGE = "This has been locked by the company.";

/** Normal examination creation is locked by default (only Entrance examinations can be created). */
export async function normalExamCreationLocked(): Promise<boolean> {
  await connectDB();
  const doc = await SystemSettings.findOne({ key: "system" }).select("normalExamCreationLocked").lean<{ normalExamCreationLocked?: boolean }>();
  return doc?.normalExamCreationLocked !== false;
}

/** Server-side lock: the Normal tab cannot be bypassed through the creation APIs. */
export async function assertExamCreationAllowed(examinationType: string | undefined | null) {
  if (examinationType === "entrance") return;
  if (await normalExamCreationLocked()) {
    const { AppError } = await import("@/lib/errors");
    throw new AppError("FORBIDDEN", NORMAL_EXAM_LOCKED_MESSAGE, { reason: "normal_exam_locked" });
  }
}

export const SIGNUP_CLOSED_MESSAGE = "Student accounts are created after SGSU CET registration and payment. Register at /cet/register; your Login ID and password are emailed to you.";

/** Self sign-up is closed by default; students get their credentials through CET registration. */
export async function publicSignupOpen(): Promise<boolean> {
  await connectDB();
  const doc = await SystemSettings.findOne({ key: "system" }).select("publicSignupDisabled").lean<{ publicSignupDisabled?: boolean }>();
  return doc?.publicSignupDisabled === false;
}
