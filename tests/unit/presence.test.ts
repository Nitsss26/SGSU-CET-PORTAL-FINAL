import { describe, expect, it } from "vitest";
import { classifyLuminance, initialPresence, updatePresence, type FrameKind, type PresenceState } from "@/lib/proctoring/presence";

const cfg = { graceMs: 15_000, recoveryMs: 5_000, minIntervalMs: 20_000, displayDelayMs: 3_000 };

/** Feeds one frame every 500 ms; returns violations and recoveries with their times. */
function run(seq: [FrameKind, number][], start = 0, from: PresenceState = initialPresence()) {
  let s = from;
  let t = start;
  const violations: { at: number; type: string; durationMs: number }[] = [];
  const recoveries: { at: number; durationMs: number }[] = [];
  const statuses: string[] = [];
  for (const [kind, seconds] of seq) {
    for (let i = 0; i < seconds * 2; i++) {
      const u = updatePresence(s, kind, t, cfg);
      s = u.state;
      if (u.violation) violations.push({ at: t, type: u.violation.type, durationMs: u.violation.durationMs });
      if (u.recovered) recoveries.push({ at: t, durationMs: u.recovered.durationMs });
      statuses.push(s.status);
      t += 500;
    }
  }
  return { s, t, violations, recoveries, statuses };
}

describe("face presence state machine", () => {
  it("face visible: no warnings", () => {
    const r = run([["face", 60]]);
    expect(r.violations).toEqual([]);
    expect(r.s.status).toBe("visible");
  });

  it("face temporarily out of frame (shorter than the grace period): no warning", () => {
    const r = run([["face", 5], ["no_face", 10], ["face", 10]]);
    expect(r.violations).toEqual([]);
    expect(r.recoveries).toHaveLength(1);
  });

  it("single failed frames never count", () => {
    const seq: [FrameKind, number][] = [];
    for (let i = 0; i < 40; i++) seq.push(["face", 1.5], ["no_face", 0.5]);
    expect(run(seq).violations).toEqual([]);
  });

  it("absence beyond the grace period produces exactly one warning, with its duration", () => {
    const r = run([["face", 2], ["no_face", 16]]);
    expect(r.violations).toHaveLength(1);
    expect(r.violations[0].type).toBe("face_absent");
    expect(r.violations[0].durationMs).toBeGreaterThanOrEqual(15_000);
  });

  it("continued absence repeats warnings no faster than the minimum interval", () => {
    const r = run([["no_face", 70]]);
    expect(r.violations.length).toBe(3); // at ~15 s, ~35 s, ~55 s
    for (let i = 1; i < r.violations.length; i++) expect(r.violations[i].at - r.violations[i - 1].at).toBeGreaterThanOrEqual(20_000);
  });

  it("a brief face flicker does not end an episode; recovery must be confirmed", () => {
    const r = run([["no_face", 10], ["face", 2], ["no_face", 6]]);
    expect(r.recoveries).toEqual([]);
    expect(r.violations).toHaveLength(1); // the episode kept running past 15 s
  });

  it("after confirmed recovery, a new episode needs a full grace period again", () => {
    const r = run([["no_face", 16], ["face", 6], ["no_face", 10]]);
    expect(r.violations).toHaveLength(1);
    expect(r.recoveries).toHaveLength(1);
  });

  it("a covered or dark camera is reported as camera view unclear", () => {
    const r = run([["unclear", 16]]);
    expect(r.violations[0].type).toBe("camera_unclear");
    expect(r.s.status).toBe("unclear");
  });

  it("status shows the problem only after the display delay", () => {
    const r = run([["face", 1], ["no_face", 2]]);
    expect(r.s.status).toBe("visible");
    const r2 = run([["face", 1], ["no_face", 4]]);
    expect(r2.s.status).toBe("no_face");
  });

  it("luminance classification flags dark or uniform images only", () => {
    expect(classifyLuminance(10, 30)).toBe("unclear");
    expect(classifyLuminance(120, 3)).toBe("unclear");
    expect(classifyLuminance(120, 35)).toBe("ok");
  });
});
