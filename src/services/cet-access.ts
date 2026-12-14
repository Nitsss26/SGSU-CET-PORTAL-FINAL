import "server-only";
import { CetRegistration } from "@/models";
import { studentEligibility } from "./academic.service";
import type { ExamAudience } from "@/lib/academic";

type EligibilityResult = { eligible: true } | { eligible: false; reason: string };

/**
 * Who may take an exam. Entrance slot papers are only for the students who booked and paid for that slot
 * (knowing the code or link is not enough); every other exam uses the normal academic eligibility.
 */
export async function examEligibility(
  exam: { _id: unknown; entrance?: { role?: string | null } | null },
  audience: ExamAudience | null,
  studentId: string | null,
  opts: { requireVerified?: boolean } = {},
): Promise<EligibilityResult> {
  if (exam.entrance?.role === "slot") {
    if (!studentId) return { eligible: false, reason: "Sign in with your CET Login ID to open this examination." };
    const reg = await CetRegistration.exists({ examId: exam._id, studentId, status: "confirmed", paymentStatus: "successful" });
    return reg ? { eligible: true } : { eligible: false, reason: "This entrance examination slot is not booked for your account." };
  }
  if (exam.entrance?.role === "blueprint") return { eligible: false, reason: "This examination is not available." };
  return studentEligibility(audience, studentId, opts) as Promise<EligibilityResult>;
}
