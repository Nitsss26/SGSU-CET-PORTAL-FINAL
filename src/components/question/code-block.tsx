"use client";

import hljs from "highlight.js/lib/core";
import c from "highlight.js/lib/languages/c";
import cpp from "highlight.js/lib/languages/cpp";
import java from "highlight.js/lib/languages/java";
import python from "highlight.js/lib/languages/python";
import { useMemo } from "react";
import { cn } from "@/lib/utils";

hljs.registerLanguage("python", python);
hljs.registerLanguage("c", c);
hljs.registerLanguage("cpp", cpp);
hljs.registerLanguage("java", java);

const LABELS: Record<string, string> = { python: "Python", py: "Python", c: "C", cpp: "C++", "c++": "C++", java: "Java" };
const ALIAS: Record<string, string> = { py: "python", "c++": "cpp" };

/**
 * Read-only code listing for questions. highlight.js escapes the source before adding its spans,
 * so the generated HTML contains no markup from the question text.
 */
export function CodeBlock({ code, language, className }: { code: string; language?: string; className?: string }) {
  const lang = ALIAS[language ?? ""] ?? language ?? "";
  const html = useMemo(() => {
    try {
      return hljs.getLanguage(lang) ? hljs.highlight(code, { language: lang, ignoreIllegals: true }).value : null;
    } catch {
      return null;
    }
  }, [code, lang]);
  const lines = code.split("\n").length;
  return (
    <figure className={cn("code-block my-3 overflow-hidden rounded-lg border bg-[var(--code-bg)] text-left", className)} data-testid="code-block" data-language={lang || "text"}>
      <figcaption className="flex items-center justify-between border-b bg-muted/60 px-3 py-1 text-[11.5px] font-medium text-muted-foreground">
        <span>{LABELS[lang] ?? "Code"}</span>
        <span>{lines} line{lines === 1 ? "" : "s"}</span>
      </figcaption>
      <pre className="overflow-x-auto px-4 py-3 text-[13.5px] leading-[1.55]" tabIndex={0} aria-label={`${LABELS[lang] ?? "Code"} listing`}>
        {html ? <code className={`hljs language-${lang}`} dangerouslySetInnerHTML={{ __html: html }} /> : <code>{code}</code>}
      </pre>
    </figure>
  );
}
