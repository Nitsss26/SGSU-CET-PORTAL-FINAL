import "server-only";
import { Types } from "mongoose";
import { z } from "zod";
import { Branch, SystemSettings, User, audit } from "@/models";
import { escapeRegex } from "@/lib/api";
import { AppError, badRequest, notFound } from "@/lib/errors";
import { checkEligibility, type AcademicProfile, type ExamAudience } from "@/lib/academic";

/* ------------------------------------------------------------------------------------------- */
/*  Branches                                                                                    */
/* ------------------------------------------------------------------------------------------- */

export const branchSchema = z
  .object({
    name: z.string().trim().min(2, "Enter the branch name.").max(120),
    code: z
      .string()
      .trim()
      .toUpperCase()
      .min(1, "Enter a branch code.")
      .max(20)
      .regex(/^[A-Z0-9][A-Z0-9&_.-]*$/, "Use letters, digits, '&', '-', '_' or '.' in the code."),
    department: z.string().trim().max(120).default(""),
    program: z.string().trim().max(80).default(""),
    description: z.string().trim().max(1000).default(""),
    status: z.enum(["active", "inactive"]).default("active"),
    durationYears: z.coerce.number().int().min(1).max(6).default(4),
    semestersPerYear: z.coerce.number().int().min(1).max(3).default(2),
  });
export type BranchInput = z.infer<typeof branchSchema>;

export interface BranchView {
  id: string;
  name: string;
  code: string;
  department: string;
  program: string;
  description: string;
  status: "active" | "inactive";
  durationYears: number;
  semestersPerYear: number;
  studentCount?: number;
}

function view(b: { _id: unknown; name: string; code: string; department?: string | null; program?: string | null; description?: string | null; status?: string | null; durationYears?: number | null; semestersPerYear?: number | null }): BranchView {
  return {
    id: String(b._id),
    name: b.name,
    code: b.code,
    department: b.department ?? "",
    program: b.program ?? "",
    description: b.description ?? "",
    status: b.status === "inactive" ? "inactive" : "active",
    durationYears: b.durationYears ?? 4,
    semestersPerYear: b.semestersPerYear ?? 2,
  };
}

/** Standard B.Tech branches, added once so the dropdowns are not empty. The admin adds or removes others. */
export const DEFAULT_BTECH_BRANCHES: { name: string; code: string; department: string }[] = [
  { name: "Computer Science & Engineering", code: "CSE", department: "Computer Science" },
  { name: "CSE (Artificial Intelligence & Machine Learning)", code: "CSE-AIML", department: "Computer Science" },
  { name: "CSE (Data Science)", code: "CSE-DS", department: "Computer Science" },
  { name: "CSE (Cyber Security)", code: "CSE-CY", department: "Computer Science" },
  { name: "Artificial Intelligence & Data Science", code: "AIDS", department: "Computer Science" },
  { name: "Information Technology", code: "IT", department: "Computer Science" },
  { name: "Electronics & Communication Engineering", code: "ECE", department: "Electronics" },
  { name: "Electrical Engineering", code: "EE", department: "Electrical" },
  { name: "Electrical & Electronics Engineering", code: "EEE", department: "Electrical" },
  { name: "Mechanical Engineering", code: "ME", department: "Mechanical" },
  { name: "Civil Engineering", code: "CE", department: "Civil" },
  { name: "Chemical Engineering", code: "CHE", department: "Chemical" },
  { name: "Biotechnology", code: "BT", department: "Biotechnology" },
  { name: "Mechatronics Engineering", code: "MTE", department: "Mechanical" },
];

let branchSeedChecked = false;
export async function ensureDefaultBranches() {
  if (branchSeedChecked) return;
  const flag = await SystemSettings.findOneAndUpdate({ key: "system", defaultBranchesSeeded: { $ne: true } }, { $set: { defaultBranchesSeeded: true }, $setOnInsert: { key: "system" } }, { upsert: false, returnDocument: "before" }).lean();
  // No settings document yet: create it with the flag set, then seed.
  let seed = !!flag;
  if (!flag && !(await SystemSettings.exists({ key: "system" }))) {
    await SystemSettings.updateOne({ key: "system" }, { $set: { defaultBranchesSeeded: true }, $setOnInsert: { key: "system" } }, { upsert: true });
    seed = true;
  }
  branchSeedChecked = true;
  if (!seed) return;
  const existing = new Set((await Branch.find({}).select("code").lean()).map((b) => String(b.code).toUpperCase()));
  const docs = DEFAULT_BTECH_BRANCHES.filter((b) => !existing.has(b.code)).map((b) => ({ ...b, program: "B.Tech", description: "", status: "active", durationYears: 4, semestersPerYear: 2 }));
  if (docs.length) await Branch.insertMany(docs, { ordered: false }).catch(() => undefined);
}

export async function listBranches(q: { search?: string; status?: "active" | "inactive" | "all"; withCounts?: boolean } = {}) {
  await ensureDefaultBranches();
  const filter: Record<string, unknown> = {};
  if (q.status && q.status !== "all") filter.status = q.status;
  if (q.search) {
    const rx = new RegExp(escapeRegex(q.search), "i");
    filter.$or = [{ name: rx }, { code: rx }, { department: rx }, { program: rx }];
  }
  const rows = await Branch.find(filter).sort({ status: 1, name: 1 }).lean();
  const items = rows.map(view);
  if (q.withCounts && items.length) {
    const counts = await User.aggregate<{ _id: Types.ObjectId; n: number }>([
      { $match: { role: "STUDENT", "academicProfile.branchId": { $in: rows.map((r) => r._id) } } },
      { $group: { _id: "$academicProfile.branchId", n: { $sum: 1 } } },
    ]);
    const m = new Map(counts.map((c) => [String(c._id), c.n]));
    for (const i of items) i.studentCount = m.get(i.id) ?? 0;
  }
  return items;
}

async function assertUniqueCode(code: string, exceptId?: string) {
  const clash = await Branch.findOne({ code, ...(exceptId ? { _id: { $ne: exceptId } } : {}) }).select("_id").lean();
  if (clash) throw new AppError("CONFLICT", `Branch code "${code}" is already used by another branch.`);
}

export async function createBranch(input: BranchInput, adminId: string) {
  await assertUniqueCode(input.code);
  const b = await Branch.create({ ...input, createdBy: adminId });
  await audit(adminId, "branch.create", "Branch", String(b._id), { code: input.code });
  return view(b.toObject());
}

export async function updateBranch(id: string, input: BranchInput, adminId: string) {
  if (!Types.ObjectId.isValid(id)) throw notFound("Branch");
  const b = await Branch.findById(id);
  if (!b) throw notFound("Branch");
  await assertUniqueCode(input.code, id);
  b.set(input);
  await b.save();
  await audit(adminId, "branch.update", "Branch", id, { code: input.code, status: input.status });
  return view(b.toObject());
}

export async function setBranchStatus(id: string, status: "active" | "inactive", adminId: string) {
  if (!Types.ObjectId.isValid(id)) throw notFound("Branch");
  const b = await Branch.findByIdAndUpdate(id, { $set: { status } }, { returnDocument: "after" }).lean();
  if (!b) throw notFound("Branch");
  await audit(adminId, status === "active" ? "branch.activate" : "branch.deactivate", "Branch", id);
  return view(b);
}

/**
 * Imports the official branch list from CSV text: name,code[,department[,program[,years[,semestersPerYear]]]].
 * A header row is skipped. Existing codes are updated (name/department/program/structure), new codes created.
 */
export async function importBranches(csv: string, adminId: string) {
  const lines = csv.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length && /^name\s*,\s*code/i.test(lines[0])) lines.shift();
  if (!lines.length) throw badRequest("Paste at least one line: Branch name, Code, Department, Program, Years, Semesters per year.");
  if (lines.length > 500) throw badRequest("Import at most 500 branches at a time.");
  const errors: string[] = [];
  let created = 0;
  let updated = 0;
  for (const [i, line] of lines.entries()) {
    const cells = line.split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
    const parsed = branchSchema.safeParse({ name: cells[0], code: cells[1], department: cells[2] ?? "", program: cells[3] ?? "", durationYears: cells[4] || 4, semestersPerYear: cells[5] || 2 });
    if (!parsed.success) {
      errors.push(`Line ${i + 1}: ${parsed.error.issues[0]?.message ?? "invalid"}`);
      continue;
    }
    const d = parsed.data;
    const existing = await Branch.findOne({ code: d.code });
    if (existing) {
      existing.set({ name: d.name, department: d.department, program: d.program, durationYears: d.durationYears, semestersPerYear: d.semestersPerYear });
      await existing.save();
      updated++;
    } else {
      await Branch.create({ ...d, createdBy: adminId });
      created++;
    }
  }
  await audit(adminId, "branch.import", "Branch", "", { created, updated, errors: errors.length });
  return { created, updated, errors };
}

/** New assignments may only use active, existing branches. */
export async function assertAssignableBranches(ids: string[]) {
  if (!ids.length) return;
  const valid = ids.filter((i) => Types.ObjectId.isValid(i));
  const found = await Branch.find({ _id: { $in: valid }, status: "active" }).select("_id").lean();
  if (found.length !== new Set(ids).size) throw badRequest("One or more selected branches are inactive or no longer exist. Refresh and choose again.");
}

/* ------------------------------------------------------------------------------------------- */
/*  Student academic profiles                                                                   */
/* ------------------------------------------------------------------------------------------- */

const currentYear = new Date().getFullYear();
export const academicProfileSchema = z
  .object({
    category: z.enum(["12th_passed", "college"]).nullable().optional(),
    passingYear12: z.coerce.number().int().min(1990).max(currentYear + 1).nullable().optional(),
    program: z.string().trim().max(80).default(""),
    branchId: z.string().regex(/^[a-f\d]{24}$/i, "Choose a branch.").nullable().default(null),
    academicYear: z.coerce.number().int().min(1).max(6).nullable().default(null),
    semester: z.coerce.number().int().min(1).max(18).nullable().default(null),
    admissionYear: z.coerce.number().int().min(1990).max(currentYear + 1).nullable().default(null),
    section: z.string().trim().toUpperCase().max(10).default(""),
  });
export type AcademicProfileInput = z.infer<typeof academicProfileSchema>;

async function validateProfile(p: AcademicProfileInput) {
  if (p.category === "college" && (!p.branchId || !p.academicYear)) throw badRequest("College students need a branch and a current year.");
  if (p.category === "college" && p.academicYear && p.academicYear > 4) throw badRequest("Choose a year from 1st to 4th.");
  if (!p.branchId) return;
  const b = await Branch.findById(p.branchId).lean();
  if (!b) throw badRequest("The selected branch does not exist.");
  if (p.academicYear && p.academicYear > (b.durationYears ?? 4)) throw badRequest(`${b.name} runs for ${b.durationYears} year(s).`);
  const per = b.semestersPerYear ?? 2;
  if (p.semester) {
    if (p.semester > (b.durationYears ?? 4) * per) throw badRequest(`${b.name} has ${(b.durationYears ?? 4) * per} semesters.`);
    if (p.academicYear && Math.ceil(p.semester / per) !== p.academicYear) throw badRequest("The semester does not belong to the selected academic year.");
  }
}

function profileView(p: unknown) {
  const x = (p ?? null) as (AcademicProfile & { branchId?: unknown; verifiedAt?: Date | null }) | null;
  if (!x) return null;
  return {
    category: (x.category ?? null) as AcademicProfile["category"],
    program: x.program ?? "",
    branchId: x.branchId ? String(x.branchId) : null,
    academicYear: x.academicYear ?? null,
    semester: x.semester ?? null,
    admissionYear: x.admissionYear ?? null,
    section: x.section ?? "",
    verified: !!x.verified,
    verifiedAt: x.verifiedAt ?? null,
  };
}

export async function getAcademicProfile(userId: string) {
  const u = await User.findById(userId).select("academicProfile").lean();
  if (!u) throw notFound("Student");
  return profileView(u.academicProfile);
}

function cleanProfile(input: AcademicProfileInput) {
  if (input.category === "12th_passed") return { ...input, program: "", branchId: null, academicYear: null, semester: null, section: "", admissionYear: null };
  return input;
}

/**
 * Students complete a missing category themselves, once. After that, anything that decides which
 * exams they see (category, branch, year) is changed only by the CET Entrance Cell, with an audit entry.
 */
export async function updateOwnAcademicProfile(userId: string, input: AcademicProfileInput) {
  const u = await User.findById(userId).select("academicProfile role academicCategory passingYear12");
  if (!u || u.role !== "STUDENT") throw notFound("Student");
  if (u.academicProfile?.verified) throw new AppError("FORBIDDEN", "Your academic profile has been confirmed by the CET Entrance Cell. Contact the CET Entrance Cell to change it.");
  const current = (u.academicCategory ?? u.academicProfile?.category ?? null) as AcademicProfileInput["category"];
  const p = cleanProfile({ ...input, category: input.category ?? current ?? null });
  if (current) {
    const old = profileView(u.academicProfile);
    const changed = p.category !== current || String(p.branchId ?? "") !== String(old?.branchId ?? "") || (p.academicYear ?? null) !== (old?.academicYear ?? null);
    if (changed) throw new AppError("FORBIDDEN", "Your category, branch and year decide which examinations you can see. Contact the CET Entrance Cell to change them.");
  }
  if (p.category === "12th_passed" && !(p.passingYear12 ?? u.passingYear12)) throw badRequest("Enter the year you passed class 12.");
  await validateProfile(p);
  const { passingYear12, ...profile } = p;
  u.set("academicProfile", { ...profile, verified: false, verifiedBy: null, verifiedAt: null });
  if (p.category) u.set("academicCategory", p.category);
  if (p.category === "12th_passed" && passingYear12) u.set("passingYear12", passingYear12);
  await u.save();
  if (!current && p.category) await audit(userId, "student.profile_completed", "User", userId, { category: p.category, branchId: p.branchId ? String(p.branchId) : null, year: p.academicYear ?? null });
  return profileView(u.academicProfile);
}

export async function adminSetAcademicProfile(studentId: string, input: AcademicProfileInput & { verified?: boolean }, adminId: string) {
  if (!Types.ObjectId.isValid(studentId)) throw notFound("Student");
  const u = await User.findOne({ _id: studentId, role: "STUDENT" }).select("academicProfile academicCategory passingYear12");
  if (!u) throw notFound("Student");
  const before = { category: u.academicCategory ?? null, ...(profileView(u.academicProfile) ?? {}) };
  const p = cleanProfile({ ...input, category: input.category ?? (u.academicCategory as AcademicProfileInput["category"]) ?? (input.branchId ? "college" : null) });
  await validateProfile(p);
  const { passingYear12, ...profile } = p;
  const verified = input.verified ?? true;
  u.set("academicProfile", { ...profile, verified, verifiedBy: verified ? adminId : null, verifiedAt: verified ? new Date() : null });
  if (p.category) u.set("academicCategory", p.category);
  if (passingYear12) u.set("passingYear12", passingYear12);
  await u.save();
  await audit(adminId, "student.academic_profile", "User", studentId, {
    before: { category: before.category, branchId: before.branchId ?? null, year: before.academicYear ?? null },
    after: { category: p.category ?? null, branchId: p.branchId ?? null, year: p.academicYear ?? null, semester: p.semester ?? null },
    verified,
  });
  return profileView(u.academicProfile);
}

/** Confirms (or un-confirms) the profiles of several students at once. Only complete profiles can be confirmed. */
export async function setProfilesVerified(ids: string[], verified: boolean, adminId: string) {
  const objIds = ids.filter((i) => Types.ObjectId.isValid(i)).map((i) => new Types.ObjectId(i));
  const filter: Record<string, unknown> = { _id: { $in: objIds }, role: "STUDENT" };
  if (verified) Object.assign(filter, { "academicProfile.branchId": { $ne: null }, "academicProfile.semester": { $ne: null }, "academicProfile.academicYear": { $ne: null } });
  const r = await User.updateMany(filter, { $set: { "academicProfile.verified": verified, "academicProfile.verifiedBy": verified ? adminId : null, "academicProfile.verifiedAt": verified ? new Date() : null } });
  await audit(adminId, verified ? "student.profile_verify" : "student.profile_unverify", "User", "", { count: r.modifiedCount });
  return { updated: r.modifiedCount, skipped: objIds.length - r.modifiedCount };
}

/** Server-side eligibility check for a student and an examination audience. */
export async function studentEligibility(audience: ExamAudience | null, studentId: string | null, opts: { requireVerified?: boolean } = {}) {
  const cat = audience?.category ?? "any";
  if (cat === "any" && (!audience || audience.mode !== "restricted") && !opts.requireVerified) return checkEligibility(audience, null);
  if (!studentId) return { eligible: false as const, reason: "Sign in to check whether you can take this examination." };
  const u = await User.findById(studentId).select("academicProfile").lean();
  return checkEligibility(audience, profileView(u?.academicProfile) as AcademicProfile | null, opts);
}
