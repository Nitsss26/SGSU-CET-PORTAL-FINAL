// Copies the MediaPipe Face Detection runtime and model from node_modules into
// public/vendor/face-detection so the browser loads them from this application
// (no third-party CDN, frames never leave the device). Runs on install, dev and build.
import { cpSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "node_modules", "@mediapipe", "face_detection");
const dest = join(root, "public", "vendor", "face-detection");
if (!existsSync(src)) {
  console.warn("[face-detection] @mediapipe/face_detection is not installed; camera face detection will be unavailable.");
  process.exit(0);
}
mkdirSync(dest, { recursive: true });
// Only the short-range model is used.
const skip = /full_range/;
let n = 0;
for (const f of readdirSync(src)) {
  if (skip.test(f) || f === "package.json" || f === "README.md" || f.endsWith(".d.ts")) continue;
  cpSync(join(src, f), join(dest, f));
  n++;
}
console.log(`[face-detection] ${n} files copied to public/vendor/face-detection`);

// MathLive (math keyboard in the question editor): fonts and sounds served from this application.
const ml = join(root, "node_modules", "mathlive");
if (existsSync(ml)) {
  for (const sub of ["fonts", "sounds"]) {
    if (!existsSync(join(ml, sub))) continue;
    const d = join(root, "public", "vendor", "mathlive", sub);
    mkdirSync(d, { recursive: true });
    cpSync(join(ml, sub), d, { recursive: true });
  }
  console.log("[mathlive] fonts and sounds copied to public/vendor/mathlive");
}
