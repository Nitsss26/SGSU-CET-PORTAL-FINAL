import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CODING_TOPIC_TARGETS, CODING_TOPICS } from "@/lib/constants";
import { normalizeLanguage, parseCodeVerification, LOCAL_DATASET_MAPPING, applyMapping, normalizeQuestion } from "@/lib/dataset/normalize";
import { splitCode } from "@/components/question/math-text";

const FILE = path.join(process.cwd(), "src", "data", "coding", "sgsu_coding_verified.jsonl");
const rows = fs.readFileSync(FILE, "utf8").trim().split("\n").map((l) => JSON.parse(l));

describe("shipped Coding bank", () => {
  it("has exactly 1,000 questions with the required topic and difficulty split", () => {
    expect(rows).toHaveLength(1000);
    const by = (k: string) => rows.reduce<Record<string, number>>((m, r) => ((m[r[k]] = (m[r[k]] ?? 0) + 1), m), {});
    expect(by("difficulty")).toEqual({ Easy: 300, Medium: 400, Hard: 300 });
    expect(by("topic")).toEqual(CODING_TOPIC_TARGETS);
    for (const t of CODING_TOPICS) {
      const n = CODING_TOPIC_TARGETS[t];
      const e = Math.round(n * 0.3), m = Math.round(n * 0.4);
      const cell = (d: string) => rows.filter((r) => r.topic === t && r.difficulty === d).length;
      expect([cell("Easy"), cell("Medium"), cell("Hard")]).toEqual([e, m, n - e - m]);
    }
  });

  it("every record is complete, unique and carries a machine-verification record", () => {
    expect(new Set(rows.map((r) => r.question_id)).size).toBe(1000);
    expect(new Set(rows.map((r) => r.question)).size).toBe(1000);
    for (const r of rows) {
      const opts = [r.option_1, r.option_2, r.option_3, r.option_4];
      expect(new Set(opts.map((o: string) => o.trim().toLowerCase())).size).toBe(4);
      expect(r.correct_option).toBeGreaterThanOrEqual(1);
      expect(r.correct_option).toBeLessThanOrEqual(4);
      expect(["code_execution", "empirical_growth", "fix_check"]).toContain(r.verification.method);
      if (r.verification.method === "code_execution") expect(opts[r.correct_option - 1]).toBe(r.verification.expected_output);
      const fence = /```(\w+)\n/.exec(r.question);
      expect(fence?.[1]).toBe(r.language);
    }
  });

  it("normalises into importable Coding questions without issues", () => {
    for (const r of rows.slice(0, 200)) {
      const res = normalizeQuestion(applyMapping(r, LOCAL_DATASET_MAPPING), () => true);
      expect(res.ok).toBe(true);
      if (!res.ok) continue;
      expect(res.question.subject).toBe("Coding");
      expect(res.question.issues).toEqual([]);
      expect(res.question.options.every(Boolean)).toBe(true);
      expect(res.question.codeVerification?.method).toBe(r.verification.method);
      expect(res.question.language).toBe(r.language);
    }
  });
});

describe("code helpers", () => {
  it("parses languages and verification records defensively", () => {
    expect(normalizeLanguage("C++")).toBe("cpp");
    expect(normalizeLanguage("Py")).toBe("python");
    expect(normalizeLanguage("rust")).toBe("");
    expect(parseCodeVerification({ method: "code_execution", language: "java", expected_output: "3" })?.method).toBe("code_execution");
    expect(parseCodeVerification({ method: "trust_me" })).toBeNull();
    expect(parseCodeVerification('{"method":"fix_check"}')?.method).toBe("fix_check");
    expect(parseCodeVerification("not json")).toBeNull();
  });

  it("keeps $ inside code fences out of math parsing", () => {
    const segs = splitCode("Cost?\n\n```python\nprint('$5' + '$6')\n```\nDone $x$");
    expect(segs.map((s) => s.type)).toEqual(["prose", "code", "prose"]);
    expect(segs[1]).toMatchObject({ type: "code", lang: "python", value: "print('$5' + '$6')" });
  });
});
