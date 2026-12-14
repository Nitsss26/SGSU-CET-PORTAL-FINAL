/**
 * Word (.docx) question-paper parser for the Training & Placement bank.
 *
 * Understands the layouts used by typical college question papers:
 *  - "1. Question" / "Q1. Question" / "1) Question"
 *  - options one per line ("A. x", "(A) x", "A) x") or several on one line ("(A) x   (B) y")
 *  - section headings ("SECTION A — PHYSICS (Q1–Q30)") used as a subject hint
 *  - reading passages ("Read the passage and answer Questions 1–5") shared by several questions
 *  - answer keys after an "ANSWER KEY" heading, as text ("1-C  2-A", "1. C") or as tables
 *    ("Q | Ans | Key step / working"), whose working column becomes the explanation
 *  - pictures inside a question (attached to that question in order)
 * Pure: no database or network access.
 */
import JSZip from "jszip";

export interface DocxBlock {
  kind: "p" | "table";
  text: string;
  images: string[];
  rows?: string[][];
}

export interface ParsedQuestion {
  number: number;
  /** Position in the file (0-based), used when numbers repeat. */
  index: number;
  text: string;
  options: string[];
  /** Media file names (word/media/...) referenced inside the question. */
  images: string[];
  section: string;
  passage: { key: string; text: string } | null;
  /** 1-based correct option from the answer key, if present. */
  answer: number | null;
  explanation: string;
}

export interface ParsedPaper {
  title: string;
  questions: ParsedQuestion[];
  media: Map<string, { data: Uint8Array; mime: string }>;
  /** Questions that had no answer in the key. */
  missingAnswers: number[];
  warnings: string[];
}

const decode = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, "&");

function paragraphText(xml: string): { text: string; embeds: string[] } {
  let text = "";
  const embeds: string[] = [];
  const re = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\/>|<w:br\/>|<w:cr\/>|r:embed="([^"]+)"|<m:t(?:\s[^>]*)?>([\s\S]*?)<\/m:t>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) {
    if (m[1] !== undefined) text += decode(m[1]);
    else if (m[2]) embeds.push(m[2]);
    else if (m[3] !== undefined) text += decode(m[3]);
    else if (m[0] === "<w:tab/>") text += "\t";
    else text += "\n";
  }
  return { text, embeds };
}

/** Splits the document body into paragraphs and tables, in order. */
export function bodyBlocks(documentXml: string, rels: Map<string, string>): DocxBlock[] {
  const body = documentXml.slice(documentXml.indexOf("<w:body"), documentXml.lastIndexOf("</w:body>"));
  const blocks: DocxBlock[] = [];
  // Top-level <w:tbl> and <w:p> elements (tables are not nested in these papers; nested ones are flattened).
  const re = /<w:tbl>[\s\S]*?<\/w:tbl>|<w:p[ >][\s\S]*?<\/w:p>|<w:p\/>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body))) {
    const chunk = m[0];
    if (chunk.startsWith("<w:tbl>")) {
      const rows = [...chunk.matchAll(/<w:tr[ >][\s\S]*?<\/w:tr>/g)].map((r) => [...r[0].matchAll(/<w:tc>[\s\S]*?<\/w:tc>/g)].map((c) => paragraphText(c[0]).text.trim()));
      const embeds = [...chunk.matchAll(/r:embed="([^"]+)"/g)].map((e) => rels.get(e[1])).filter(Boolean) as string[];
      blocks.push({ kind: "table", text: rows.map((r) => r.join(" | ")).join("\n"), images: embeds, rows });
    } else {
      const { text, embeds } = paragraphText(chunk);
      blocks.push({ kind: "p", text, images: embeds.map((e) => rels.get(e)).filter(Boolean) as string[] });
    }
  }
  return blocks;
}

const Q_START = /^\s*(?:Q(?:uestion)?\s*\.?\s*)?(\d{1,3})\s*[.)]\s*(?=\S)([\s\S]*)$/i;
const SECTION = /^\s*SECTION\s+[A-Z0-9]+\b\s*[:—–-]?\s*(.*)$/i;
const KEY_HEADING = /^\s*ANSWER\s*KEY\b/i;
const PASSAGE_HINT = /(read|unseen)\b.*\bpassage|passage\b.*\b(answer|following)/i;

/** "(A) x   (B) y" → ["x","y"]; keeps option text with inner brackets intact. */
export function splitOptions(line: string): { letter: string; text: string }[] {
  const s = line.replace(/\t+/g, "    ");
  const marks = [...s.matchAll(/(^|\s{2,}|\t|\s(?=\([A-D]\)))\(?([A-D])[).]\s+/g)];
  if (!marks.length || marks[0].index !== 0 && s.slice(0, marks[0].index).trim()) return [];
  const out: { letter: string; text: string }[] = [];
  for (let i = 0; i < marks.length; i++) {
    const start = (marks[i].index ?? 0) + marks[i][0].length;
    const end = i + 1 < marks.length ? (marks[i + 1].index ?? s.length) : s.length;
    out.push({ letter: marks[i][2].toUpperCase(), text: s.slice(start, end).trim() });
  }
  // Must be consecutive letters starting at A, B, … to count as an option line.
  const expected = "ABCD".slice(0, out.length);
  return out.map((o) => o.letter).join("") === expected || (out.length === 1 && /[A-D]/.test(out[0].letter)) ? out : [];
}

const LETTER = (l: string) => "ABCD".indexOf(l.toUpperCase()) + 1;

/** Reads "1-C 2-A", "1. C  2. A", "1) C" and Q/Ans tables. Returns number → {answer, working}. */
export function parseAnswerKey(blocks: DocxBlock[]): Map<number, { answer: number; working: string }> {
  const key = new Map<number, { answer: number; working: string }>();
  for (const b of blocks) {
    if (b.kind === "table" && b.rows?.length) {
      const header = b.rows[0].map((h) => h.toLowerCase());
      const ansCols = header.map((h, i) => (/^(ans|answer|correct( option)?|key)\.?$/.test(h.trim()) ? i : -1)).filter((i) => i >= 0);
      if (!ansCols.length) continue;
      const workCol = header.findIndex((h) => /working|explanation|solution|step/.test(h));
      for (const row of b.rows.slice(1)) {
        for (const ac of ansCols) {
          const n = Number((row[ac - 1] ?? "").replace(/\D/g, ""));
          const letter = (row[ac] ?? "").trim().match(/^\(?([A-Da-d])\)?$/)?.[1];
          if (n && letter) key.set(n, { answer: LETTER(letter), working: workCol >= 0 && ansCols.length === 1 ? (row[workCol] ?? "").trim() : "" });
        }
      }
      continue;
    }
    for (const m of b.text.matchAll(/(?:^|[\s,;|])Q?(\d{1,3})\s*(?:[-–—.):=]|\s)\s*\(?([A-Da-d])\)?(?=$|[\s,;|])/g)) {
      const n = Number(m[1]);
      if (!key.has(n)) key.set(n, { answer: LETTER(m[2]), working: "" });
    }
  }
  return key;
}

function sectionSubject(title: string) {
  return title.replace(/\((?:Q?\s*\d+\s*[-–—]\s*Q?\s*\d+|\d+\s*questions?)\)/gi, "").replace(/\s+/g, " ").trim();
}

export function parseBlocks(blocks: DocxBlock[]): Omit<ParsedPaper, "media"> {
  const warnings: string[] = [];
  const keyAt = blocks.findIndex((b) => b.kind === "p" && KEY_HEADING.test(b.text));
  const body = keyAt >= 0 ? blocks.slice(0, keyAt) : blocks;
  const answerKey = keyAt >= 0 ? parseAnswerKey(blocks.slice(keyAt)) : parseAnswerKey(blocks.filter((b) => b.kind === "table"));
  const title = (blocks.find((b) => b.kind === "p" && b.text.trim().length > 3)?.text ?? "").trim().slice(0, 200);

  const questions: ParsedQuestion[] = [];
  let section = "";
  let passage: { key: string; text: string; until: number | null } | null = null;
  let pendingPassageRange: [number, number] | null = null;
  let cur: ParsedQuestion | null = null;
  let collectingPassage = false;

  const lines: { text: string; images: string[] }[] = [];
  for (const b of body) {
    if (b.kind === "table") {
      // A table inside the question area (e.g. data interpretation) belongs to the current text.
      lines.push({ text: b.text, images: b.images });
      continue;
    }
    const parts = b.text.split(/\n/);
    parts.forEach((t, i) => lines.push({ text: t, images: i === parts.length - 1 ? b.images : [] }));
  }

  for (const { text: raw, images } of lines) {
    const text = raw.replace(/ /g, " ").trimEnd();
    const trimmed = text.trim();
    if (!trimmed && !images.length) continue;

    const sec = trimmed.match(SECTION);
    if (sec && trimmed.length < 160) {
      section = sectionSubject(sec[1] || trimmed);
      cur = null;
      passage = null;
      collectingPassage = false;
      continue;
    }
    if (PASSAGE_HINT.test(trimmed) && trimmed.length < 200) {
      const r = trimmed.match(/(\d{1,3})\s*[–—-]\s*(\d{1,3})/);
      pendingPassageRange = r ? [Number(r[1]), Number(r[2])] : null;
      passage = { key: `p${questions.length}`, text: "", until: pendingPassageRange?.[1] ?? null };
      collectingPassage = true;
      cur = null;
      continue;
    }

    const q = trimmed.match(Q_START);
    const opts = splitOptions(trimmed);
    if (q && !opts.length && Number(q[1]) > 0) {
      collectingPassage = false;
      const number = Number(q[1]);
      if (passage?.until != null && number > passage.until) passage = null;
      cur = { number, index: questions.length, text: q[2].trim(), options: [], images: [...images], section, passage: passage?.text ? { key: passage.key, text: passage.text.trim() } : null, answer: null, explanation: "" };
      questions.push(cur);
      continue;
    }
    if (collectingPassage && passage) {
      passage.text += (passage.text ? "\n\n" : "") + trimmed;
      continue;
    }
    if (!cur) {
      // Long text after a section heading with no explicit hint is treated as a passage only when the
      // next question refers to it ("According to the passage"); otherwise it is an instruction line.
      if (trimmed.length > 300) {
        passage = { key: `p${questions.length}`, text: trimmed, until: null };
      }
      continue;
    }
    if (opts.length) {
      for (const o of opts) {
        const idx = LETTER(o.letter) - 1;
        cur.options[idx] = o.text;
      }
      cur.images.push(...images);
      continue;
    }
    // Continuation of the question text (multi-line statements) or a picture.
    if (!cur.options.length) {
      if (trimmed) cur.text += `\n${trimmed}`;
      cur.images.push(...images);
    } else {
      // Text after the options: usually an option that wrapped onto the next line.
      const last = cur.options.length - 1;
      if (trimmed) cur.options[last] = `${cur.options[last]} ${trimmed}`.trim();
      cur.images.push(...images);
    }
  }

  // Answer key: by number; if numbers repeat, fall back to position.
  const numbers = questions.map((q) => q.number);
  const unique = new Set(numbers).size === numbers.length;
  const missingAnswers: number[] = [];
  questions.forEach((q, i) => {
    const k = answerKey.get(unique ? q.number : i + 1);
    if (k && k.answer >= 1 && k.answer <= Math.max(q.options.length, 1)) {
      q.answer = k.answer;
      q.explanation = k.working;
    } else missingAnswers.push(q.number);
    q.options = Array.from({ length: q.options.length }, (_, j) => (q.options[j] ?? "").trim());
  });
  if (!unique) warnings.push("Question numbers repeat in this file; the answer key was matched by position.");
  return { title, questions, missingAnswers, warnings };
}

const MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", emf: "image/emf", wmf: "image/wmf", svg: "image/svg+xml" };

export async function parseDocx(buffer: ArrayBuffer | Uint8Array): Promise<ParsedPaper> {
  const zip = await JSZip.loadAsync(buffer);
  const doc = await zip.file("word/document.xml")?.async("string");
  if (!doc) throw new Error("This is not a valid Word (.docx) file.");
  const relsXml = (await zip.file("word/_rels/document.xml.rels")?.async("string")) ?? "";
  const rels = new Map<string, string>();
  for (const m of relsXml.matchAll(/<Relationship\b[^>]*>/g)) {
    const id = m[0].match(/Id="([^"]+)"/)?.[1];
    const target = m[0].match(/Target="([^"]+)"/)?.[1];
    if (id && target && /media\//.test(target)) rels.set(id, target.replace(/^\.?\/?(word\/)?/, ""));
  }
  const parsed = parseBlocks(bodyBlocks(doc, rels));
  const media = new Map<string, { data: Uint8Array; mime: string }>();
  for (const q of parsed.questions)
    for (const img of q.images) {
      if (media.has(img)) continue;
      const f = zip.file(`word/${img}`);
      if (!f) continue;
      const ext = img.split(".").pop()?.toLowerCase() ?? "";
      media.set(img, { data: await f.async("uint8array"), mime: MIME[ext] ?? "application/octet-stream" });
    }
  return { ...parsed, media };
}
