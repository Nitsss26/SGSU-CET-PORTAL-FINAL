/**
 * Background-sound detector (relative level only, nothing recorded). Pure logic, so it is unit-tested.
 * - Baseline: the quiet room level from the first samples (capped), then a slow average of quiet moments.
 * - Threshold: about 7 dB above the room; the configured value is only an upper limit, so ordinary speech counts.
 * - Speech has short pauses between words: gaps shorter than gapMs keep one episode going.
 */
export interface SoundDetectorOptions {
  configuredThreshold?: number;
  alertMs: number;
  sustainMs: number;
  gapMs?: number;
  cooldownMs?: number;
}

export type SoundState = "normal" | "detected" | "high";

export function createSoundDetector(o: SoundDetectorOptions) {
  const gapMs = o.gapMs ?? 1000;
  const cooldownMs = o.cooldownMs ?? 20_000;
  const calib: number[] = [];
  let baseline = 25;
  let smooth = 0;
  let aboveSince: number | null = null;
  let lastAbove = 0;
  let peak = 0;
  let cooldownUntil = 0;
  let state: SoundState = "normal";

  /** rms → relative level 0–100 (−60 dBFS → 0, 0 dBFS → 100). */
  const levelOf = (rms: number) => Math.max(0, Math.min(100, ((20 * Math.log10(rms || 1e-8) + 60) / 60) * 100));

  function push(raw: number, t: number): { state: SoundState; report: null | { relativeLevel: number; durationMs: number; threshold: number } } {
    smooth = raw > smooth ? raw : smooth * 0.85 + raw * 0.15;
    if (calib.length < 10) {
      calib.push(raw);
      if (calib.length === 10) baseline = Math.min(35, [...calib].sort((x, y) => x - y)[3]);
      return { state, report: null };
    }
    // About 6 dB above the room (and never below 18), the configured value being only an upper limit.
    const threshold = Math.max(18, Math.min(o.configuredThreshold || 60, baseline + 10));
    const above = smooth >= threshold;
    if (above) lastAbove = t;
    let report: { relativeLevel: number; durationMs: number; threshold: number } | null = null;
    if (above || (aboveSince !== null && t - lastAbove < gapMs)) {
      aboveSince ??= t;
      peak = Math.max(peak, smooth);
      const d = t - aboveSince;
      state = d >= o.sustainMs ? "high" : d >= o.alertMs ? "detected" : state;
      if (d >= o.sustainMs && t > cooldownUntil) {
        report = { relativeLevel: Math.round(peak), durationMs: d, threshold: Math.round(threshold) };
        cooldownUntil = t + cooldownMs;
      }
    } else {
      baseline = Math.min(45, baseline * 0.98 + smooth * 0.02);
      state = "normal";
      aboveSince = null;
      peak = 0;
    }
    return { state, report };
  }
  return { push, levelOf, get baseline() { return baseline; }, get level() { return smooth; } };
}
