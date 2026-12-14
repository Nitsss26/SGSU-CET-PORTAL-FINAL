import "server-only";
import { Types, type QueryFilter } from "mongoose";
import { Passage, Question, audit } from "@/models";
import type { QuestionDoc } from "@/models/Question";
import { imageExists } from "@/lib/assets";
import { revalidate } from "@/lib/dataset/normalize";
import { AppError, badRequest, notFound } from "@/lib/errors";
import { escapeRegex } from "@/lib/api";
import { QUESTION_ISSUES, SUBJECTS, type QuestionIssue } from "@/lib/constants";
import type { QuestionEditable, QuestionListQuery, SaveIntent } from "@/lib/validation/questions";

export function buildQuestionFilter(q: Partial<QuestionListQuery>): QueryFilter<QuestionDoc> {
  const filter: QueryFilter<QuestionDoc> = { archived: q.archived === "true" };
  // The two banks are kept apart: the database bank never lists Training & Placement questions.
  filter.bank = q.bank === "training_placement" ? "training_placement" : { $ne: "training_placement" };
  if (q.bank === "training_placement" && q.placementCategory) filter.placementCategory = q.placementCategory;
  if (q.answerStatus) filter.answerStatus = q.answerStatus === "incomplete" ? "incomplete" : { $ne: "incomplete" };
  if (q.subject?.length) filter.subject = { $in: q.subject };
  if (q.difficulty?.length) filter.difficulty = { $in: q.difficulty };
  if (q.questionType?.length) filter.questionType = { $in: q.questionType };
  if (q.sourceType?.length) filter.sourceType = { $in: q.sourceType };
  if (q.verificationStatus?.length) filter.verificationStatus = { $in: q.verificationStatus };
  if (q.assetStatus?.length) filter.assetStatus = { $in: q.assetStatus };
  if (q.topic) filter.topic = q.topic;
  if (q.language?.length) filter.language = { $in: q.language };
  if (q.hasIssues === "true") filter["issues.0"] = { $exists: true };
  if (q.hasIssues === "false") filter.issues = { $size: 0 };
  if (q.search) {
    const rx = new RegExp(escapeRegex(q.search), "i");
    filter.$or = [{ questionText: rx }, { originalQuestionId: rx }, { topic: rx }, { subtopic: rx }];
  }
  return filter;
}

export async function listQuestions(q: QuestionListQuery) {
  const filter = buildQuestionFilter(q);
  // Locked subjects (Coding, Computer Science) are not shown in the core question bank.
  if (q.bank !== "training_placement") {
    const { normalExamCreationLocked } = await import("./system-settings.service");
    if (await normalExamCreationLocked()) {
      const { LOCKED_ENTRANCE_SUBJECTS } = await import("@/lib/constants");
      (filter as Record<string, unknown>).$and = [...(((filter as Record<string, unknown>).$and as unknown[]) ?? []), { subject: { $nin: LOCKED_ENTRANCE_SUBJECTS } }];
    }
  }
  const sortField = q.sort.replace(/^-/, "");
  const sort: Record<string, 1 | -1> = { [sortField]: q.sort.startsWith("-") ? -1 : 1, _id: -1 };
  const [items, total] = await Promise.all([
    Question.find(filter)
      .sort(sort)
      .skip((q.page - 1) * q.pageSize)
      .limit(q.pageSize)
      .select(
        `originalQuestionId subject topic subtopic difficulty questionType questionText sourceType sourceFile verificationStatus assetStatus issues questionImages createdAt archived language codeVerification.method${q.bank === "training_placement" ? " options correctOption explanation answerStatus answerSource placementCategory chapter topicConfidence passageId" : ""}`,
      )
      .lean(),
    Question.countDocuments(filter),
  ]);
  return {
    items: items.map((i) => ({ ...i, id: String(i._id), _id: undefined, questionText: q.bank === "training_placement" ? i.questionText : i.questionText.slice(0, 400) })),
    total,
    page: q.page,
    pageSize: q.pageSize,
    totalPages: Math.max(1, Math.ceil(total / q.pageSize)),
  };
}

export async function questionStats(opts: { bank?: "database" | "training_placement"; placementCategory?: "technical" | "non_technical" } = {}) {
  const bankMatch = opts.bank === "training_placement" ? { bank: "training_placement", ...(opts.placementCategory ? { placementCategory: opts.placementCategory } : {}) } : { bank: { $ne: "training_placement" } };
  const [agg] = await Question.aggregate([
    { $match: { archived: false, ...bankMatch } },
    {
      $facet: {
        total: [{ $count: "n" }],
        bySubject: [{ $group: { _id: "$subject", n: { $sum: 1 } } }],
        byType: [{ $group: { _id: "$questionType", n: { $sum: 1 } } }],
        byStatus: [{ $group: { _id: "$verificationStatus", n: { $sum: 1 } } }],
        missingImages: [{ $match: { assetStatus: "missing" } }, { $count: "n" }],
        withIssues: [{ $match: { "issues.0": { $exists: true } } }, { $count: "n" }],
        validMcq: [{ $match: { questionType: "single_correct", issues: { $size: 0 } } }, { $count: "n" }],
        eligible: [
          {
            $match: {
              archived: false,
              verificationStatus: { $nin: ["rejected", "draft"] },
              assetStatus: { $ne: "missing" },
              issues: { $size: 0 },
              answerStatus: { $ne: "incomplete" },
              $nor: [{ reviewRequired: true, verificationStatus: { $ne: "verified" } }, { sourceType: "ai_generated", verificationStatus: { $ne: "verified" } }],
            },
          },
          { $group: { _id: { subject: "$subject", difficulty: "$difficulty", type: "$questionType" }, n: { $sum: 1 } } },
        ],
        topics: [{ $group: { _id: { subject: "$subject", topic: "$topic" }, n: { $sum: 1 } } }, { $sort: { "_id.topic": 1 } }],
        breakdown: [{ $group: { _id: { subject: "$subject", topic: "$topic", difficulty: "$difficulty" }, n: { $sum: 1 } } }],
        byCategory: [{ $group: { _id: "$placementCategory", n: { $sum: 1 } } }],
        byAnswer: [{ $group: { _id: { status: "$answerStatus", source: "$answerSource" }, n: { $sum: 1 } } }],
        byDifficulty: [{ $group: { _id: "$difficulty", n: { $sum: 1 } } }],
      },
    },
  ]);
  const count = (arr: { n: number }[]) => arr[0]?.n ?? 0;
  const map = (arr: { _id: string; n: number }[]) => Object.fromEntries(arr.map((x) => [x._id, x.n]));
  const bySubject = map(agg.bySubject);
  const byType = map(agg.byType);
  const byStatus = map(agg.byStatus);
  return {
    total: count(agg.total),
    bySubject: Object.fromEntries(SUBJECTS.map((s) => [s, bySubject[s] ?? 0])),
    validMcqs: count(agg.validMcq),
    numerical: byType.numerical ?? 0,
    verified: byStatus.verified ?? 0,
    pending: byStatus.pending ?? 0,
    rejected: byStatus.rejected ?? 0,
    missingImages: count(agg.missingImages),
    withIssues: count(agg.withIssues),
    eligible: (agg.eligible as { _id: { subject: string; difficulty: string; type: string }; n: number }[]).map((e) => ({ ...e._id, count: e.n })),
    topics: (agg.topics as { _id: { subject: string; topic: string }; n: number }[])
      .filter((t) => t._id.topic)
      .map((t) => ({ subject: t._id.subject, topic: t._id.topic, count: t.n })),
    /** Counts per subject × topic × difficulty, for the topic browser and difficulty summary. */
    breakdown: (agg.breakdown as { _id: { subject: string; topic: string; difficulty: string }; n: number }[]).map((b) => ({ subject: b._id.subject, topic: b._id.topic || "", difficulty: b._id.difficulty, count: b.n })),
    byCategory: map((agg.byCategory as { _id: string; n: number }[]).filter((x) => x._id)),
    byDifficulty: map(agg.byDifficulty),
    answers: (agg.byAnswer as { _id: { status?: string; source?: string }; n: number }[]).map((a) => ({ status: a._id.status ?? "complete", source: a._id.source ?? "", count: a.n })),
  };
}

export async function getQuestion(id: string) {
  const q = await Question.findById(id).populate("verifiedBy", "fullName").lean();
  if (!q) throw notFound("Question");
  return { ...q, id: String(q._id), issueLabels: (q.issues as string[]).map((i) => QUESTION_ISSUES[i as QuestionIssue] ?? i) };
}

function issueBlocksVerification(issues: string[], confirmImages?: boolean) {
  return issues.filter((i) => !(i === "ambiguous_image" && confirmImages));
}

export async function verifyQuestion(id: string, adminId: string, confirmImages?: boolean) {
  const q = await Question.findById(id);
  if (!q) throw notFound("Question");
  if (q.archived) throw badRequest("Restore the question before verifying it.");
  const blocking = issueBlocksVerification(q.issues, confirmImages);
  if (blocking.length) {
    throw new AppError(
      "VALIDATION_ERROR",
      `This question cannot be verified until these issues are fixed: ${blocking.map((i) => QUESTION_ISSUES[i as QuestionIssue] ?? i).join("; ")}.`,
      { issues: blocking },
    );
  }
  if (confirmImages && q.issues.includes("ambiguous_image")) {
    q.issues = (q.issues as string[]).filter((i) => i !== "ambiguous_image");
    q.assetStatus = q.questionImages.length ? "ok" : "none";
  }
  q.verificationStatus = "verified";
  q.verifiedAt = new Date();
  q.verifiedBy = new Types.ObjectId(adminId);
  q.rejectionReason = "";
  await q.save();
  await audit(adminId, "question.verify", "Question", id, { confirmImages: !!confirmImages });
  return q.toObject();
}

export async function setReviewStatus(id: string, adminId: string, status: "rejected" | "pending", reason = "") {
  const q = await Question.findByIdAndUpdate(
    id,
    { $set: { verificationStatus: status, rejectionReason: status === "rejected" ? reason : "", verifiedAt: null, verifiedBy: null } },
    { returnDocument: "after" },
  ).lean();
  if (!q) throw notFound("Question");
  await audit(adminId, `question.${status === "rejected" ? "reject" : "reset_review"}`, "Question", id, { reason });
  return q;
}

export async function setArchived(id: string, adminId: string, archived: boolean) {
  const q = await Question.findByIdAndUpdate(id, { $set: { archived } }, { returnDocument: "after" }).lean();
  if (!q) throw notFound("Question");
  await audit(adminId, archived ? "question.archive" : "question.restore", "Question", id);
  return q;
}

function validateEditable(data: QuestionEditable, keepAmbiguous: boolean) {
  const isMcq = data.questionType === "single_correct" || data.questionType === "multiple_correct";
  const result = revalidate(
    {
      ...data,
      options: isMcq ? data.options : [],
      sourceExam: "",
      correctOption: data.questionType === "single_correct" ? data.correctOption : null,
      correctOptions: data.questionType === "multiple_correct" ? data.correctOptions : [],
      numericalAnswer: data.questionType === "numerical" ? data.numericalAnswer : null,
    },
    imageExists,
  );
  if (!result.ok) throw new AppError("VALIDATION_ERROR", result.error);
  const n = result.question;
  if (keepAmbiguous && !n.issues.includes("ambiguous_image")) {
    n.issues.push("ambiguous_image");
    n.assetStatus = "missing";
  }
  return n;
}

export interface Author {
  id: string;
  role: string;
}

async function checkPassage(passageId: string | null, subject: string) {
  if (!passageId) return null;
  const p = await Passage.findOne({ _id: passageId, archived: false }).select("subject").lean();
  if (!p) throw badRequest("The selected passage no longer exists.");
  if (p.subject !== subject) throw badRequest("The passage belongs to another subject.");
  return p._id;
}

function statusFor(intent: SaveIntent, author: Author, issues: string[]) {
  if (intent === "draft") return { verificationStatus: "draft" as const };
  if (intent === "verify") {
    if (author.role !== "ADMIN") throw new AppError("FORBIDDEN", "Only an administrator can verify questions.");
    if (issues.length) throw new AppError("VALIDATION_ERROR", `Fix these issues before verifying: ${issues.map((i) => QUESTION_ISSUES[i as QuestionIssue] ?? i).join("; ")}.`, { issues });
    return { verificationStatus: "verified" as const, verifiedAt: new Date(), verifiedBy: new Types.ObjectId(author.id) };
  }
  return { verificationStatus: "pending" as const, ...(author.role === "CONTRIBUTOR" ? { submittedAt: new Date() } : {}) };
}

/**
 * Creates a manually written question. Drafts never appear in examinations; contributor questions
 * are marked for review and stay out of examinations until an administrator verifies them.
 */
export async function createManualQuestion(data: QuestionEditable, author: Author | string, intent: SaveIntent = "save") {
  const a: Author = typeof author === "string" ? { id: author, role: "ADMIN" } : author;
  const n = validateEditable(data, false);
  const passageId = await checkPassage(data.passageId, n.subject);
  const tnp = data.bank === "training_placement";
  try {
    const doc = await Question.create({
      ...n,
      // TNP Custom questions live in their own bank (same hash prefix as uploaded TNP questions).
      ...(tnp ? { bank: "training_placement", placementCategory: data.placementCategory, contentHash: `tp:${n.contentHash}` } : { bank: "database" }),
      passageId,
      language: n.subject === "Coding" ? data.language : "",
      numericalTolerance: data.numericalTolerance,
      originalSource: data.originalSource,
      sourceLicense: data.sourceLicense,
      sourceType: "manual",
      sourceFile: "",
      reviewRequired: a.role === "CONTRIBUTOR",
      ...statusFor(intent, a, n.issues),
      createdBy: a.id,
    });
    await audit(a.id, "question.create", "Question", String(doc._id), { intent, role: a.role });
    return doc.toObject();
  } catch (err) {
    if ((err as { code?: number }).code === 11000) throw new AppError("CONFLICT", "An identical question already exists in the question bank.");
    throw err;
  }
}

/**
 * Updates a question. Changing the answer key, question text, options or images resets
 * verification to pending (published exams keep their own frozen snapshot). Contributors may
 * only edit their own questions that an administrator has not verified yet.
 */
export async function updateQuestion(id: string, data: QuestionEditable, author: Author | string, intent?: SaveIntent) {
  const a: Author = typeof author === "string" ? { id: author, role: "ADMIN" } : author;
  const existing = await Question.findById(id);
  if (!existing) throw notFound("Question");
  if (a.role === "CONTRIBUTOR") {
    if (String(existing.createdBy) !== a.id) throw notFound("Question");
    if (existing.verificationStatus === "verified") throw new AppError("FORBIDDEN", "This question has been verified. Ask an administrator to change it.");
  }
  const imagesUnchanged =
    JSON.stringify(existing.questionImages) === JSON.stringify(data.questionImages) &&
    JSON.stringify(existing.solutionImages) === JSON.stringify(data.solutionImages);
  const n = validateEditable(data, existing.issues.includes("ambiguous_image") && imagesUnchanged);
  // The bank never changes on edit; TNP questions keep their hash prefix.
  if (existing.bank === "training_placement") n.contentHash = `tp:${n.contentHash}`;
  const passageId = await checkPassage(data.passageId, n.subject);

  const material =
    existing.contentHash !== n.contentHash ||
    (existing.correctOption ?? null) !== n.correctOption ||
    JSON.stringify(existing.correctOptions ?? []) !== JSON.stringify(n.correctOptions) ||
    (existing.numericalAnswer ?? null) !== n.numericalAnswer ||
    (existing.numericalTolerance ?? 0) !== data.numericalTolerance ||
    !imagesUnchanged ||
    existing.questionType !== n.questionType;

  if (existing.contentHash !== n.contentHash && (await Question.exists({ contentHash: n.contentHash, _id: { $ne: existing._id } })))
    throw new AppError("CONFLICT", "Another question with identical content already exists.");

  Object.assign(existing, {
    ...n,
    passageId,
    language: n.subject === "Coding" ? data.language : "",
    originalDifficulty: existing.originalDifficulty,
    numericalTolerance: data.numericalTolerance,
    originalSource: data.originalSource,
    sourceLicense: data.sourceLicense,
  });
  if (intent) {
    Object.assign(existing, { verifiedAt: null, verifiedBy: null }, statusFor(intent, a, n.issues));
  } else if ((material || n.issues.length) && existing.verificationStatus !== "draft") {
    existing.verificationStatus = "pending";
    existing.verifiedAt = null;
    existing.verifiedBy = null;
  }
  await existing.save();
  await audit(a.id, "question.update", "Question", id, { material, intent: intent ?? null, role: a.role });
  return existing.toObject();
}

export async function bulkAction(ids: string[], action: "verify" | "reject" | "archive" | "restore" | "reset_review", adminId: string, reason = "") {
  const objectIds = ids.map((i) => new Types.ObjectId(i));
  if (action === "verify") {
    // Only questions without validation issues can be bulk-verified; others are reported back.
    const docs = await Question.find({ _id: { $in: objectIds } }).select("issues archived").lean();
    const ok = docs.filter((d) => !d.issues.length && !d.archived).map((d) => d._id);
    const r = await Question.updateMany(
      { _id: { $in: ok } },
      { $set: { verificationStatus: "verified", verifiedAt: new Date(), verifiedBy: new Types.ObjectId(adminId), rejectionReason: "" } },
    );
    await audit(adminId, "question.bulk_verify", "Question", "", { count: r.modifiedCount });
    return { updated: r.modifiedCount, skipped: ids.length - ok.length, skippedReason: "Questions with unresolved issues or archived questions were skipped." };
  }
  const update =
    action === "reject"
      ? { verificationStatus: "rejected", rejectionReason: reason || "Rejected in bulk review", verifiedAt: null, verifiedBy: null }
      : action === "reset_review"
        ? { verificationStatus: "pending", verifiedAt: null, verifiedBy: null }
        : { archived: action === "archive" };
  const r = await Question.updateMany({ _id: { $in: objectIds } }, { $set: update });
  await audit(adminId, `question.bulk_${action}`, "Question", "", { count: r.modifiedCount });
  return { updated: r.modifiedCount, skipped: 0 };
}
