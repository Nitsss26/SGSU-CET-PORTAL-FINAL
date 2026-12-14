import { describe, expect, it } from "vitest";
import { bestWorstInsight, dashboardSummary, difficultyInsight, distributionInsight, participationInsight } from "@/lib/chart-insights";

describe("plain-language chart insights", () => {
  it("summarises daily activity with totals and the busiest day", () => {
    const s = participationInsight([{ date: "1 Nov", started: 4, completed: 3 }, { date: "2 Nov", started: 10, completed: 9 }]);
    expect(s).toContain("14 exam attempts were started and 12 were finished (86% of them)");
    expect(s).toContain("Busiest day: 2 Nov with 10 attempts");
    expect(participationInsight([{ date: "1 Nov", started: 0, completed: 0 }])).toBeUndefined();
  });
  it("names the most common score range and how many fell below the pass mark", () => {
    const rows = [{ range: "0–20%", count: 2 }, { range: "20–40%", count: 3 }, { range: "40–60%", count: 5 }, { range: "60–80%", count: 9 }, { range: "80–100%", count: 1 }];
    expect(distributionInsight(rows)).toBe("Most students (9 of 20) scored 60–80%. 5 students scored below 40%.");
    expect(distributionInsight(rows.map((r) => ({ ...r, count: 0 })))).toBeUndefined();
  });
  it("picks the best and weakest item", () => {
    expect(bestWorstInsight([{ subject: "Physics", v: 72 }, { subject: "Chemistry", v: 48 }, { subject: "Maths", v: 60 }], "subject", "v", "subject")).toBe("Best subject: Physics (72%). Needs the most attention: Chemistry (48%).");
  });
  it("compares easy and hard and flags inverted difficulty tags", () => {
    expect(difficultyInsight([{ difficulty: "Easy", accuracy: 80 }, { difficulty: "Hard", accuracy: 35 }])).toBe("Students get 80% of easy questions right and 35% of hard ones.");
    expect(difficultyInsight([{ difficulty: "Easy", accuracy: 30 }, { difficulty: "Hard", accuracy: 60 }])).toContain("may need a review");
  });
  it("builds the at-a-glance summary", () => {
    const lines = dashboardSummary({ students: 120, activeExams: 1, attempts: 300, averageScore: 61.4, passPercentage: 78, subjects: [{ subject: "Physics", averagePercentage: 70 }, { subject: "Chemistry", averagePercentage: 50 }] });
    expect(lines).toEqual([
      "120 students are registered and 300 exam attempts have been made so far.",
      "1 exam is open for students right now.",
      "On average students score 61%, and 78% of attempts pass.",
      "The weakest subject is Chemistry (50%); the strongest is Physics (70%).",
    ]);
  });
});
