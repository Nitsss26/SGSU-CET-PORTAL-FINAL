import { describe, expect, it } from "vitest";
import { estimatePose, initialHead, updateHead } from "@/lib/proctoring/head";
import { initialPresence, updatePresence } from "@/lib/proctoring/presence";

const eyes = (noseX: number) => [{ x: 0.4, y: 0.4 }, { x: 0.6, y: 0.4 }, { x: noseX, y: 0.5 }];

describe("head orientation (informational)", () => {
  it("estimates pose from keypoints and the frame", () => {
    expect(estimatePose(eyes(0.5))).toBe("facing");
    expect(estimatePose(eyes(0.62))).toBe("left");
    expect(estimatePose(eyes(0.38))).toBe("right");
    expect(estimatePose(eyes(0.5), { xmin: 0.85, ymin: 0.2, width: 0.3, height: 0.3 })).toBe("outside");
  });
  it("reports one event per sustained turn and ignores short movements", () => {
    let s = initialHead(0);
    const events: string[] = [];
    const feed = (pose: "facing" | "left" | "right", t: number) => {
      const r = updateHead(s, pose, t, 5000);
      s = r.state;
      if (r.event) events.push(r.event.type);
    };
    feed("left", 1000); feed("left", 3000); feed("facing", 3500); // 2.5 s: ignored
    feed("right", 4000); for (let t = 4500; t <= 12000; t += 500) feed("right", t); // sustained: one event
    expect(events).toEqual(["head_turned_right"]);
  });
});

describe("initial reminder after two seconds", () => {
  it("shows No Face after 2 s of stable absence without issuing a warning", () => {
    let st = initialPresence();
    const cfg = { graceMs: 15000, recoveryMs: 3000, minIntervalMs: 20000, displayDelayMs: 2000, confirmMs: 2000 };
    let violations = 0;
    for (let t = 0; t <= 2500; t += 500) {
      const u = updatePresence(st, "no_face", t, cfg);
      st = u.state;
      if (u.violation) violations++;
    }
    expect(st.status).toBe("no_face");
    expect(violations).toBe(0);
  });
});
