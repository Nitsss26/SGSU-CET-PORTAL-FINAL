import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setupTestDb, teardownTestDb } from "../helpers/db";
import { createAdminUser } from "../helpers/fixtures";
import { Question } from "@/models";
import { questionEditableSchema } from "@/lib/validation/questions";

let adminId: string;
beforeAll(async () => {
  await setupTestDb("contributor");
  adminId = String((await createAdminUser())._id);
});
afterAll(teardownTestDb);

const base = (text: string) =>
  questionEditableSchema.parse({ subject: "Mathematics", topic: "Primes", difficulty: "Easy", questionType: "multiple_correct", questionText: text, options: ["2", "4", "5"], correctOptions: [1, 3], correctOption: null });

describe("Question Contributor workflow", () => {
  it("contributor questions stay out of exams until an admin verifies them", async () => {
    const { createContributor, contributorCreateSchema, myQuestions, pendingSubmissions } = await import("@/services/contributor.service");
    const { createManualQuestion, updateQuestion, verifyQuestion } = await import("@/services/question.service");
    const { eligibleFilter } = await import("@/services/exam.service");
    const c = await createContributor(contributorCreateSchema.parse({ fullName: "Asha Writer", email: "asha@contrib.test", password: "Writer@123" }), adminId);
    const author = { id: c.id, role: "CONTRIBUTOR" };

    const draft = await createManualQuestion(base("Which are prime? (draft)"), author, "draft");
    expect(draft.verificationStatus).toBe("draft");
    const sub = await createManualQuestion(base("Which are prime?"), author, "save");
    expect(sub).toMatchObject({ verificationStatus: "pending", reviewRequired: true });
    await expect(createManualQuestion(base("Self verify"), author, "verify")).rejects.toThrow(/administrator/);

    const usable = () => Question.countDocuments({ ...eligibleFilter({ includeMultipleCorrect: true }), _id: { $in: [draft._id, sub._id] } });
    expect(await usable()).toBe(0);
    expect((await pendingSubmissions()).map((s) => s.contributor)).toEqual(["Asha Writer"]);
    expect(await myQuestions(c.id)).toHaveLength(2);

    await verifyQuestion(String(sub._id), adminId);
    expect(await usable()).toBe(1);
    await expect(updateQuestion(String(sub._id), base("Which are prime? edited"), author, "save")).rejects.toThrow(/verified/);

    // Another contributor cannot touch it.
    const other = await createContributor(contributorCreateSchema.parse({ fullName: "Other", email: "other@contrib.test", password: "Writer@123" }), adminId);
    await expect(updateQuestion(String(draft._id), base("hijack"), { id: other.id, role: "CONTRIBUTOR" }, "save")).rejects.toThrow(/not found/i);
  });

  it("admins can save drafts and save-and-verify in one step", async () => {
    const { createManualQuestion } = await import("@/services/question.service");
    const q = await createManualQuestion(base("Admin verified prime question"), { id: adminId, role: "ADMIN" }, "verify");
    expect(q).toMatchObject({ verificationStatus: "verified", correctOptions: [1, 3], options: ["2", "4", "5"] });
  });
});
