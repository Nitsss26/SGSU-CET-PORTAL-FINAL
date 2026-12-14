"use client";

import katex from "katex";
import { Fragment, useMemo } from "react";
import { cn } from "@/lib/utils";
import { CodeBlock } from "./code-block";

type Segment = { type: "text"; value: string } | { type: "math"; value: string; display: boolean };

/** Splits text into plain and LaTeX segments: $$…$$, \[…\], $…$ and \(…\). Escaped \$ is literal. */
export function splitMath(input: string): Segment[] {
  const out: Segment[] = [];
  const re = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|(?<!\\)\$((?:\\\$|[^$])+?)\$|\\\(([\s\S]+?)\\\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(input))) {
    if (m.index > last) out.push({ type: "text", value: input.slice(last, m.index) });
    const display = m[1] !== undefined || m[2] !== undefined;
    out.push({ type: "math", value: (m[1] ?? m[2] ?? m[3] ?? m[4] ?? "").trim(), display });
    last = m.index + m[0].length;
  }
  if (last < input.length) out.push({ type: "text", value: input.slice(last) });
  return out.map((s) => (s.type === "text" ? { ...s, value: s.value.replace(/\\\$/g, "$") } : s));
}

function renderMath(tex: string, display: boolean) {
  try {
    return katex.renderToString(tex, { displayMode: display, throwOnError: false, strict: "ignore", trust: false, output: "htmlAndMathml" });
  } catch {
    return null;
  }
}

export type CodeSegment = { type: "code"; lang: string; value: string } | { type: "prose"; value: string };

/** Splits out fenced code blocks (```lang … ```) so that `$` inside code is never read as math. */
export function splitCode(input: string): CodeSegment[] {
  const out: CodeSegment[] = [];
  const re = /```([\w+#-]*)[ \t]*\n([\s\S]*?)\n?```/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(input))) {
    if (m.index > last) out.push({ type: "prose", value: input.slice(last, m.index) });
    out.push({ type: "code", lang: m[1].toLowerCase(), value: m[2] });
    last = m.index + m[0].length;
  }
  if (last < input.length) out.push({ type: "prose", value: input.slice(last) });
  return out;
}

/** Inline `code` spans inside prose (no math inside them). */
function InlineProse({ text }: { text: string }) {
  const parts = text.split(/(`[^`\n]+`)/g);
  return (
    <>
      {parts.map((part, j) => {
        if (part.length > 2 && part.startsWith("`") && part.endsWith("`"))
          return <code key={j} className="rounded bg-muted px-1 py-0.5 font-mono text-[0.9em]">{part.slice(1, -1)}</code>;
        return splitMath(part).map((s, i) => {
          if (s.type === "text") return <Fragment key={`${j}-${i}`}>{s.value}</Fragment>;
          const html = renderMath(s.value, s.display);
          return html ? <span key={`${j}-${i}`} dangerouslySetInnerHTML={{ __html: html }} /> : <code key={`${j}-${i}`}>{s.value}</code>;
        });
      })}
    </>
  );
}

/**
 * Renders text with LaTeX formulas, inline `code` and fenced code blocks. Plain text is rendered as
 * React text nodes (never as HTML); code is highlighted by highlight.js, which escapes its input.
 */
export function MathText({ text, className, as: Tag = "span", mono = false }: { text: string; className?: string; as?: "span" | "div" | "p"; mono?: boolean }) {
  const segments = useMemo(() => splitCode(text ?? ""), [text]);
  const hasCode = segments.some((s) => s.type === "code");
  const Wrapper = hasCode ? "div" : Tag;
  return (
    <Wrapper className={cn("question-text", mono && "font-mono text-[0.92em]", className)}>
      {segments.map((s, i) =>
        s.type === "code" ? (
          <CodeBlock key={i} code={s.value} language={s.lang} />
        ) : (
          <InlineProse key={i} text={hasCode ? s.value.replace(/^\n+|\n+$/g, "") : s.value} />
        ),
      )}
    </Wrapper>
  );
}

/** Shortens text for previews without cutting a $…$ formula in half. */
export function previewText(text: string, max = 140) {
  const flat = (text ?? "").replace(/```[\w+#-]*\n[\s\S]*?```/g, " [code] ").replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  let cut = flat.slice(0, max);
  const dollars = (cut.match(/(?<!\\)\$/g) ?? []).length;
  if (dollars % 2 === 1) cut = cut.slice(0, cut.lastIndexOf("$"));
  return `${cut.trimEnd()}…`;
}
