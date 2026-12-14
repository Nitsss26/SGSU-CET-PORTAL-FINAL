import "server-only";

/**
 * Pluggable AI text provider (server-only). Configured through environment variables:
 *   AI_PROVIDER = anthropic | openai | mock   (empty = AI features off)
 *   AI_API_KEY  = provider key (never sent to the browser)
 *   AI_MODEL    = model id (provider default if empty)
 *   AI_BASE_URL = optional, for OpenAI-compatible gateways
 * The "mock" provider returns deterministic fixtures and exists for tests and demos only.
 */
export type AiProviderName = "anthropic" | "openai" | "mock";

export interface AiProviderStatus {
  enabled: boolean;
  provider: AiProviderName | null;
  model: string;
}

export interface AiProvider {
  name: AiProviderName;
  model: string;
  /** Sends one prompt and returns the model's text answer. */
  complete(system: string, prompt: string, opts?: { maxTokens?: number }): Promise<string>;
}

const DEFAULT_MODELS: Record<AiProviderName, string> = { anthropic: "claude-sonnet-5-5", openai: "gpt-4o-mini", mock: "mock-1" };
const TIMEOUT_MS = 60_000;

export function aiStatus(): AiProviderStatus {
  const name = (process.env.AI_PROVIDER ?? "").trim().toLowerCase();
  if (name !== "anthropic" && name !== "openai" && name !== "mock") return { enabled: false, provider: null, model: "" };
  if (name !== "mock" && !process.env.AI_API_KEY) return { enabled: false, provider: name, model: "" };
  return { enabled: true, provider: name, model: process.env.AI_MODEL || DEFAULT_MODELS[name] };
}

export class AiUnavailableError extends Error {}

async function postJson(url: string, headers: Record<string, string>, body: unknown): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), signal: ctrl.signal });
    const text = await res.text();
    if (!res.ok) throw new AiUnavailableError(`AI provider returned HTTP ${res.status}: ${text.slice(0, 300)}`);
    return JSON.parse(text);
  } catch (err) {
    if (err instanceof AiUnavailableError) throw err;
    throw new AiUnavailableError(`AI provider request failed: ${(err as Error).message}`);
  } finally {
    clearTimeout(timer);
  }
}

export function getAiProvider(): AiProvider {
  const st = aiStatus();
  if (!st.enabled || !st.provider) throw new AiUnavailableError("AI generation is not configured. Set AI_PROVIDER and AI_API_KEY on the server.");
  const key = process.env.AI_API_KEY ?? "";
  const model = st.model;
  if (st.provider === "anthropic")
    return {
      name: "anthropic",
      model,
      async complete(system, prompt, opts) {
        const data = (await postJson(
          `${process.env.AI_BASE_URL || "https://api.anthropic.com"}/v1/messages`,
          { "x-api-key": key, "anthropic-version": "2023-06-01" },
          { model, max_tokens: opts?.maxTokens ?? 4000, system, messages: [{ role: "user", content: prompt }] },
        )) as { content?: { type: string; text?: string }[] };
        return (data.content ?? []).filter((c) => c.type === "text").map((c) => c.text ?? "").join("");
      },
    };
  if (st.provider === "openai")
    return {
      name: "openai",
      model,
      async complete(system, prompt, opts) {
        const data = (await postJson(
          `${process.env.AI_BASE_URL || "https://api.openai.com"}/v1/chat/completions`,
          { authorization: `Bearer ${key}` },
          { model, max_tokens: opts?.maxTokens ?? 4000, messages: [{ role: "system", content: system }, { role: "user", content: prompt }] },
        )) as { choices?: { message?: { content?: string } }[] };
        return data.choices?.[0]?.message?.content ?? "";
      },
    };
  return { name: "mock", model, complete: async (_s, prompt) => mockCompletion(prompt) };
}

/** Deterministic fixture used when AI_PROVIDER=mock (tests). Produces clearly labelled sample drafts. */
function mockCompletion(prompt: string): string {
  // Training & Placement analysis: deterministic answers for tests. A question containing
  // "[mock-answer: X]" is "solved" as option X; every other missing answer stays unresolved.
  if (prompt.startsWith("TASK=PLACEMENT_ANALYSE") || prompt.startsWith("TASK=PLACEMENT_VERIFY")) {
    const items = [...prompt.matchAll(/#(\d+)\nQuestion: ([\s\S]*?)\nOptions:[\s\S]*?(?=\n\n#|$)/g)].map((m) => {
      const ans = /\[mock-answer: ([A-D])\]/.exec(m[2])?.[1] ?? null;
      return { i: Number(m[1]), topic: /\bsql\b/i.test(m[2]) ? "SQL Joins" : undefined, chapter: /\bsql\b/i.test(m[2]) ? "DBMS" : undefined, difficulty: undefined, answer: ans, explanation: ans ? `Mock explanation for option ${ans}.` : "", confident: !!ans };
    });
    return JSON.stringify(items);
  }
  const count = Math.min(10, Number(/COUNT=(\d+)/.exec(prompt)?.[1] ?? 2));
  const lang = /LANGUAGE=(\w+)/.exec(prompt)?.[1] ?? "python";
  const seed = Number(/SEED=(\d+)/.exec(prompt)?.[1] ?? 1);
  const items = Array.from({ length: count }, (_, i) => {
    const n = seed * 10 + i + 3;
    return {
      question: `[Mock AI draft] What does this program print?`,
      code: lang === "python" ? `total = 0\nfor i in range(${n}):\n    total += i\nprint(total)` : `#include <stdio.h>\n\nint main(void) {\n    int total = 0;\n    for (int i = 0; i < ${n}; i++) total += i;\n    printf("%d\\n", total);\n    return 0;\n}`,
      options: [String((n * (n - 1)) / 2), String((n * (n + 1)) / 2), String(n * n), String(n)],
      correct_option: 1,
      explanation: `The loop adds 0 … ${n - 1}, which is ${n}·${n - 1}/2.`,
    };
  });
  return JSON.stringify({ questions: items });
}
