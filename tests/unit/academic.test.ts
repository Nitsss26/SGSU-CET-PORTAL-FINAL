import { describe, expect, it } from "vitest";
import { audienceSummary, audiencesOverlap, checkEligibility, semesterLabel, semesterOptions, semestersOfYear, yearOfSemester, type ExamAudience } from "@/lib/academic";

const R = (a: Partial<ExamAudience>): ExamAudience => ({ mode: "restricted", branchIds: [], years: [], semesters: [], sections: [], ...a });

describe("academic structure", () => {
  it("labels years and semesters in the default 4 × 2 structure", () => {
    expect(semestersOfYear(2)).toEqual([3, 4]);
    expect(yearOfSemester(5)).toBe(3);
    expect(semesterLabel(1)).toBe("First Year – First Semester");
    expect(semesterLabel(4)).toBe("Second Year – Fourth Semester");
    expect(semesterLabel(8)).toBe("Fourth Year – Eighth Semester");
    expect(semesterOptions({ durationYears: 4, semestersPerYear: 2 })).toHaveLength(8);
    expect(semesterOptions({ durationYears: 4, semestersPerYear: 2 }, [3]).map((o) => o.value)).toEqual([5, 6]);
  });

  it("supports non-standard programme structures", () => {
    expect(semestersOfYear(2, 3)).toEqual([4, 5, 6]);
    expect(semesterLabel(4, 3)).toBe("Second Year – Fourth Semester");
    expect(semesterOptions({ durationYears: 3, semestersPerYear: 2 })).toHaveLength(6);
  });
});

describe("eligibility", () => {
  const profile = { branchId: "b1", academicYear: 2, semester: 3, section: "a", verified: true };
  it("admits everyone to open examinations", () => {
    expect(checkEligibility({ mode: "open", branchIds: ["x"], years: [], semesters: [], sections: [] }, null).eligible).toBe(true);
    expect(checkEligibility(undefined, null).eligible).toBe(true);
  });
  it("requires a confirmed matching profile for restricted examinations", () => {
    expect(checkEligibility(R({ branchIds: ["b1"] }), profile).eligible).toBe(true);
    // Verification is optional unless the exam requires it.
    expect(checkEligibility(R({ branchIds: ["b1"] }), { ...profile, verified: false }).eligible).toBe(true);
    expect(checkEligibility(R({ branchIds: ["b1"] }), { ...profile, verified: false }, { requireVerified: true }).eligible).toBe(false);
    expect(checkEligibility({ mode: "open", branchIds: [], years: [], semesters: [], sections: [] }, { ...profile, verified: false }, { requireVerified: true }).eligible).toBe(false);
    expect(checkEligibility(R({ branchIds: ["b2"] }), profile).eligible).toBe(false);
    expect(checkEligibility(R({ years: [2], semesters: [3, 4] }), profile).eligible).toBe(true);
    // Semester never restricts an examination.
    expect(checkEligibility(R({ semesters: [4] }), profile).eligible).toBe(true);
    expect(checkEligibility(R({ sections: ["A", "B"] }), profile).eligible).toBe(true);
    expect(checkEligibility(R({ sections: ["C"] }), profile).eligible).toBe(false);
    expect(checkEligibility(R({ years: [1] }), null).eligible).toBe(false);
  });
  it("matches 12th Passed and College (branch + year, never semester) examinations", () => {
    const col = { category: "college" as const, branchId: "b1", academicYear: 1, semester: 2 };
    const twelve = { category: "12th_passed" as const };
    const C = (o: Partial<ExamAudience>) => ({ category: "college" as const, mode: "restricted" as const, branchIds: ["b1"], years: [1], semesters: [], sections: [], ...o });
    const T = { category: "12th_passed" as const, mode: "open" as const, branchIds: [], years: [], semesters: [], sections: [] };
    expect(checkEligibility(C({ semesters: [1] }), col).eligible).toBe(true);
    expect(checkEligibility(C({ semesters: [2] }), col).eligible).toBe(true);
    expect(checkEligibility(C({ years: [2] }), col).eligible).toBe(false);
    expect(checkEligibility(C({ branchIds: ["b2"] }), col).eligible).toBe(false);
    expect(checkEligibility(C({}), twelve).eligible).toBe(false);
    expect(checkEligibility(T, twelve).eligible).toBe(true);
    expect(checkEligibility(T, col).eligible).toBe(false);
    expect(checkEligibility(T, null).eligible).toBe(false);
  });
  it("detects overlapping audiences for repeat control", () => {
    expect(audiencesOverlap(R({ branchIds: ["b1"] }), R({ branchIds: ["b1", "b2"], semesters: [3] }))).toBe(true);
    expect(audiencesOverlap(R({ branchIds: ["b1"] }), R({ branchIds: ["b2"] }))).toBe(false);
    expect(audiencesOverlap(R({ semesters: [3] }), R({ semesters: [5] }))).toBe(false);
    expect(audiencesOverlap({ mode: "open", branchIds: [], years: [], semesters: [], sections: [] }, R({ semesters: [5] }))).toBe(true);
  });
  it("summarises audiences", () => {
    expect(audienceSummary(R({ branchIds: ["b1"], semesters: [3] }), (id) => (id === "b1" ? "CSE" : id))).toBe("CSE · Second Year – Third Semester");
    expect(audienceSummary(R({ years: [1, 2], sections: ["A"] }))).toBe("All branches · First Year, Second Year · Section A");
  });
});
