import { describe, expect, it } from "vitest";
import { createSoundDetector } from "@/lib/exam/sound-detector";

/** Feeds 150 ms samples; returns the states seen and the reports. */
function run(levels: (t: number) => number, ms: number, opts = { alertMs: 2000, sustainMs: 3000, configuredThreshold: 60 }) {
  const d = createSoundDetector(opts);
  const states = new Set<string>();
  const reports: unknown[] = [];
  for (let t = 0; t <= ms; t += 150) {
    const r = d.push(levels(t), t);
    states.add(r.state);
    if (r.report) reports.push(r.report);
  }
  return { states, reports };
}
const quiet = 20; // quiet room (about −48 dBFS)

describe("background sound detector", () => {
  it("normal speech (well below the configured 60) with pauses between words is detected and reported", () => {
    // talking after 2 s: level ~45 (about −33 dBFS) in 400 ms words with 300 ms pauses
    const r = run((t) => (t < 2000 ? quiet : (t % 700) < 400 ? 45 : quiet), 9000);
    expect(r.states.has("detected")).toBe(true);
    expect(r.states.has("high")).toBe(true);
    expect(r.reports.length).toBe(1);
  });
  it("a quiet room, a single short sound or a steady fan does not alert", () => {
    expect(run(() => quiet, 9000).states).toEqual(new Set(["normal"]));
    expect(run((t) => (t > 3000 && t < 3600 ? 70 : quiet), 9000).reports).toHaveLength(0);
    expect(run(() => 38, 20_000).states).toEqual(new Set(["normal"])); // steady fan from the start
  });
  it("loud talking is detected even if it starts during the first seconds", () => {
    const r = run((t) => ((t % 700) < 450 ? 65 : 30), 9000);
    expect(r.states.has("high")).toBe(true);
  });
});
