import { describe, expect, it } from "vitest";
import { countdownParts, endsNextDay, entryStatus, minutesBetween, slotLabel } from "@/lib/cet";
import { entranceSetupSchema } from "@/lib/validation/cet";

const base = {
  category: "technical", courseIds: ["a".repeat(24)], targetCategories: ["12th_passed"], startDate: "2026-12-10", endDate: "2026-12-11",
  registrationStart: "2026-12-01T00:00:00Z", registrationEnd: "2026-12-09T00:00:00Z",
};

describe("CET slots", () => {
  it("slots may run past midnight (12:00 AM – 1:00 AM, 11:30 PM – 1:00 AM)", () => {
    expect(minutesBetween("00:00", "01:00")).toBe(60);
    expect(minutesBetween("23:30", "01:00")).toBe(90);
    expect(endsNextDay("23:30", "01:00")).toBe(true);
    expect(slotLabel({ start: "23:30", end: "01:00" })).toBe("11:30 PM – 1:00 AM (next day)");
    expect(entranceSetupSchema.safeParse({ ...base, slots: [{ start: "10:00", end: "12:00", capacity: 5 }, { start: "23:00", end: "01:00", capacity: null }] }).success).toBe(true);
  });
  it("rejects equal times and overlaps (also across midnight)", () => {
    expect(entranceSetupSchema.safeParse({ ...base, slots: [{ start: "10:00", end: "10:00", capacity: 5 }] }).success).toBe(false);
    expect(entranceSetupSchema.safeParse({ ...base, slots: [{ start: "10:00", end: "12:00", capacity: 5 }, { start: "11:00", end: "13:00", capacity: 5 }] }).success).toBe(false);
    expect(entranceSetupSchema.safeParse({ ...base, slots: [{ start: "00:30", end: "02:00", capacity: 5 }, { start: "23:00", end: "01:00", capacity: 5 }] }).success).toBe(false);
  });
  it("status and countdown follow server time", () => {
    const start = new Date("2026-12-10T05:30:00Z");
    const end = new Date("2026-12-10T07:30:00Z");
    expect(entryStatus(start, end, new Date("2026-12-09T05:30:00Z"))).toBe("upcoming");
    expect(entryStatus(start, end, new Date("2026-12-10T05:25:00Z"))).toBe("reporting");
    expect(entryStatus(start, end, new Date("2026-12-10T06:00:00Z"))).toBe("live");
    expect(entryStatus(start, end, new Date("2026-12-10T07:30:00Z"))).toBe("expired");
    expect(countdownParts(90_061_000)).toEqual({ days: 1, hours: 1, minutes: 1, seconds: 1 });
  });
});
