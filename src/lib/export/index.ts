import "server-only";
import fs from "node:fs";
import path from "node:path";
import Papa from "papaparse";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { getBranding } from "@/services/system-settings.service";

export interface Column<T> {
  header: string;
  value: (row: T) => string | number | boolean | null | undefined | Date;
  width?: number;
  /** Relative width used for PDF tables. */
  pdfWidth?: number;
  align?: "left" | "right";
  /** Makes the Excel cell a clickable link (CSV gets the URL itself). */
  link?: (row: T) => string | null | undefined;
}

export const PURPLE = rgb(0x4d / 255, 0x27 / 255, 0x7d / 255);
export const ORANGE = rgb(0xe7 / 255, 0x7b / 255, 0x31 / 255);
export const GREY = rgb(0.42, 0.42, 0.47);
const LIGHT = rgb(0.96, 0.95, 0.98);

function cellText(v: ReturnType<Column<unknown>["value"]>): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
  if (typeof v === "boolean") return v ? "Yes" : "No";
  return String(v);
}

const GOOD = new Set(["verified", "paid", "successful", "success", "sent", "submitted", "pass", "passed", "confirmed", "active", "published", "completed", "yes"]);
const WARN = new Set(["not verified", "not uploaded", "re-upload requested", "pending", "reserved", "held", "scheduled", "in progress", "in_progress", "queued", "draft", "auto submitted", "auto_submitted", "rescheduled"]);
const BAD = new Set(["failed", "fail", "terminated", "cancelled", "expired", "absent", "rejected", "inactive", "disabled", "no"]);

/** Colour for status-like cells in Excel exports (green / amber / red). */
function statusTone(text: string): { fg: string; bg: string } | null {
  const t = text.trim().toLowerCase();
  if (!t || t.length > 20) return null;
  if (GOOD.has(t)) return { fg: "FF166534", bg: "FFDCFCE7" };
  if (WARN.has(t)) return { fg: "FF92400E", bg: "FFFEF3C7" };
  if (BAD.has(t)) return { fg: "FF991B1B", bg: "FFFEE2E2" };
  return null;
}

/** CSV with protection against spreadsheet formula injection. */
export function toCsv<T>(rows: T[], columns: Column<T>[]) {
  const safe = (s: string) => (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? `'${s}` : s);
  return Papa.unparse({
    fields: columns.map((c) => c.header),
    data: rows.map((r) => columns.map((c) => safe(c.link ? (c.link(r) ?? cellText(c.value(r))) : cellText(c.value(r))))),
  });
}

export async function toXlsx<T>(rows: T[], columns: Column<T>[], opts: { sheetName: string; title: string; subtitle?: string }) {
  const wb = new ExcelJS.Workbook();
  wb.creator = `SGSU ${(await getBranding()).moduleName}`;
  wb.created = new Date();
  const ws = wb.addWorksheet(opts.sheetName.slice(0, 31), { views: [{ state: "frozen", ySplit: 4 }] });
  ws.mergeCells(1, 1, 1, columns.length);
  ws.getCell(1, 1).value = opts.title;
  ws.getCell(1, 1).font = { bold: true, size: 14, color: { argb: "FF4D277D" } };
  ws.mergeCells(2, 1, 2, columns.length);
  ws.getCell(2, 1).value = opts.subtitle ?? `Geeks of Gurukul × Scope Global Skills University · Generated ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}`;
  ws.getCell(2, 1).font = { size: 10, color: { argb: "FF6B6B78" } };
  // Orange accent line under the title block.
  for (let i = 1; i <= columns.length; i++) ws.getCell(3, i).border = { bottom: { style: "medium", color: { argb: "FFE77B31" } } };
  ws.getRow(3).height = 6;
  const thin = { style: "thin" as const, color: { argb: "FFD9D3E6" } };
  const border = { top: thin, left: thin, bottom: thin, right: thin };
  const header = ws.getRow(4);
  const widths = columns.map((c) => c.header.length + 4);
  columns.forEach((c, i) => {
    const cell = header.getCell(i + 1);
    cell.value = c.header;
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF4D277D" } };
    cell.alignment = { vertical: "middle", horizontal: c.align === "right" ? "right" : "left", wrapText: true };
    cell.border = border;
  });
  header.height = 24;
  rows.forEach((r, ri) => {
    const row = ws.addRow(
      columns.map((c) => {
        const v = c.value(r);
        if (v instanceof Date) return v;
        if (typeof v === "boolean") return v ? "Yes" : "No";
        return v ?? "";
      }),
    );
    columns.forEach((c, i) => {
      const v = c.value(r);
      const cell = row.getCell(i + 1);
      if (v instanceof Date) cell.numFmt = "dd-mmm-yyyy hh:mm";
      const href = c.link?.(r);
      if (href) {
        cell.value = { text: cellText(v) || "Open", hyperlink: href };
        cell.font = { color: { argb: "FF4D277D" }, underline: true };
      }
      cell.alignment = { vertical: "middle", horizontal: c.align === "right" ? "right" : "left", wrapText: true };
      cell.border = border;
      // Zebra rows for easy reading.
      if (ri % 2 === 1) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF6F3FB" } };
      const tone = statusTone(cellText(v));
      if (tone) {
        cell.font = { bold: true, color: { argb: tone.fg } };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: tone.bg } };
      }
      widths[i] = Math.max(widths[i], Math.min(45, cellText(v).length + 2));
    });
  });
  columns.forEach((c, i) => (ws.getColumn(i + 1).width = c.width ?? Math.max(12, widths[i])));
  ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4 + rows.length, column: columns.length } };
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** pdf-lib standard fonts only support WinAnsi; replace characters it cannot encode. */
export function sanitize(text: string, font: PDFFont) {
  let out = "";
  for (const ch of text.replace(/[\r\n\t]+/g, " ")) {
    try {
      font.encodeText(ch);
      out += ch;
    } catch {
      out += "?";
    }
  }
  return out;
}

function truncate(text: string, font: PDFFont, size: number, maxWidth: number) {
  let t = sanitize(text, font);
  if (font.widthOfTextAtSize(t, size) <= maxWidth) return t;
  while (t.length > 1 && font.widthOfTextAtSize(t + "…", size) > maxWidth) t = t.slice(0, -1);
  return t + "…";
}

export async function loadLogo(pdf: PDFDocument) {
  try {
    const bytes = fs.readFileSync(path.join(process.cwd(), "public", "branding", "sgsu-logo-transparent.png"));
    return await pdf.embedPng(bytes);
  } catch {
    return null;
  }
}

export interface PdfReportOptions<T> {
  title: string;
  subtitle?: string;
  summary?: { label: string; value: string }[];
  rows: T[];
  columns: Column<T>[];
}

/** Landscape A4 tabular report with SGSU branding, repeated headers and page numbers. */
export async function toPdf<T>(opts: PdfReportOptions<T>) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(opts.title);
  const moduleLabel = `CET Entrance Cell · ${(await getBranding()).moduleName}`;
  pdf.setProducer(`SGSU ${(await getBranding()).moduleName}`);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const logo = await loadLogo(pdf);
  const W = 842;
  const H = 595;
  const M = 36;
  const tableWidth = W - 2 * M;
  const totalRel = opts.columns.reduce((a, c) => a + (c.pdfWidth ?? 1), 0);
  const widths = opts.columns.map((c) => ((c.pdfWidth ?? 1) / totalRel) * tableWidth);
  const rowH = 18;
  const pages: PDFPage[] = [];

  const newPage = (first: boolean) => {
    const page = pdf.addPage([W, H]);
    pages.push(page);
    let y = H - M;
    if (logo) {
      const scale = 28 / logo.height;
      page.drawImage(logo, { x: M, y: y - 28, width: logo.width * scale, height: 28 });
    }
    page.drawText(sanitize(moduleLabel, font), { x: W - M - font.widthOfTextAtSize(sanitize(moduleLabel, font), 9), y: y - 12, size: 9, font, color: GREY });
    y -= 40;
    page.drawRectangle({ x: M, y, width: tableWidth, height: 1.5, color: ORANGE });
    y -= 22;
    if (first) {
      page.drawText(truncate(opts.title, bold, 16, tableWidth), { x: M, y, size: 16, font: bold, color: PURPLE });
      y -= 16;
      if (opts.subtitle) {
        page.drawText(truncate(opts.subtitle, font, 10, tableWidth), { x: M, y, size: 10, font, color: GREY });
        y -= 18;
      }
      if (opts.summary?.length) {
        const boxW = Math.min(150, tableWidth / opts.summary.length - 8);
        opts.summary.forEach((s, i) => {
          const x = M + i * (boxW + 8);
          page.drawRectangle({ x, y: y - 34, width: boxW, height: 38, color: LIGHT });
          page.drawText(truncate(s.label, font, 8, boxW - 12), { x: x + 6, y: y - 8, size: 8, font, color: GREY });
          page.drawText(truncate(s.value, bold, 13, boxW - 12), { x: x + 6, y: y - 26, size: 13, font: bold, color: PURPLE });
        });
        y -= 50;
      }
    }
    // Table header
    page.drawRectangle({ x: M, y: y - rowH + 5, width: tableWidth, height: rowH, color: PURPLE });
    let x = M;
    opts.columns.forEach((c, i) => {
      const t = truncate(c.header, bold, 8.5, widths[i] - 8);
      const tx = c.align === "right" ? x + widths[i] - 4 - bold.widthOfTextAtSize(t, 8.5) : x + 4;
      page.drawText(t, { x: tx, y: y - 8, size: 8.5, font: bold, color: rgb(1, 1, 1) });
      x += widths[i];
    });
    return { page, y: y - rowH };
  };

  let { page, y } = newPage(true);
  if (!opts.rows.length) page.drawText("No records.", { x: M + 4, y: y - 8, size: 9, font, color: GREY });
  opts.rows.forEach((row, idx) => {
    if (y < M + 30) ({ page, y } = newPage(false));
    if (idx % 2 === 1) page.drawRectangle({ x: M, y: y - rowH + 5, width: tableWidth, height: rowH, color: LIGHT });
    let x = M;
    opts.columns.forEach((c, i) => {
      const t = truncate(cellText(c.value(row)), font, 8.5, widths[i] - 8);
      const tx = c.align === "right" ? x + widths[i] - 4 - font.widthOfTextAtSize(t, 8.5) : x + 4;
      page.drawText(t, { x: tx, y: y - 8, size: 8.5, font, color: rgb(0.1, 0.1, 0.12) });
      x += widths[i];
    });
    y -= rowH;
  });

  pages.forEach((p, i) => {
    const label = `Page ${i + 1} of ${pages.length}`;
    p.drawText(label, { x: W - M - font.widthOfTextAtSize(label, 8), y: 20, size: 8, font, color: GREY });
    p.drawText(sanitize(`Generated ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST`, font), { x: M, y: 20, size: 8, font, color: GREY });
  });
  return Buffer.from(await pdf.save());
}

export function fileResponse(body: Buffer | string, filename: string, contentType: string) {
  const data = typeof body === "string" ? body : new Uint8Array(body);
  return new Response(data, {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="${filename.replace(/[^\w.-]+/g, "_")}"`,
      "Cache-Control": "no-store",
    },
  });
}

const xmlEsc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");

/**
 * Word (.docx) report: SGSU logo, title, subtitle, summary line and a table with a repeated header row.
 * Landscape A4. Built with JSZip (no extra dependency); opens in Word, Google Docs and LibreOffice.
 */
export async function toDocx<T>(opts: PdfReportOptions<T>) {
  const zip = new JSZip();
  let logo: Buffer | null = null;
  try {
    logo = fs.readFileSync(path.join(process.cwd(), "public", "branding", "sgsu-logo-transparent.png"));
  } catch {
    logo = null;
  }
  const run = (t: string, o: { b?: boolean; sz?: number; color?: string } = {}) =>
    `<w:r><w:rPr>${o.b ? "<w:b/>" : ""}${o.color ? `<w:color w:val="${o.color}"/>` : ""}${o.sz ? `<w:sz w:val="${o.sz}"/>` : ""}</w:rPr><w:t xml:space="preserve">${xmlEsc(t)}</w:t></w:r>`;
  const para = (inner: string, after = 120) => `<w:p><w:pPr><w:spacing w:after="${after}"/></w:pPr>${inner}</w:p>`;
  const totalRel = opts.columns.reduce((a, c) => a + (c.pdfWidth ?? 1), 0);
  const tableTw = 14400; // landscape A4 text width in twips
  const widths = opts.columns.map((c) => Math.round(((c.pdfWidth ?? 1) / totalRel) * tableTw));
  const cell = (t: string, w: number, head: boolean, right: boolean, shade?: string) =>
    `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${shade ? `<w:shd w:val="clear" w:color="auto" w:fill="${shade}"/>` : ""}</w:tcPr><w:p><w:pPr><w:spacing w:after="0"/>${right ? '<w:jc w:val="right"/>' : ""}</w:pPr>${run(t, { b: head, sz: 17, color: head ? "FFFFFF" : undefined })}</w:p></w:tc>`;
  const header = `<w:tr><w:trPr><w:tblHeader/></w:trPr>${opts.columns.map((c, i) => cell(c.header, widths[i], true, c.align === "right", "4D277D")).join("")}</w:tr>`;
  const body = opts.rows
    .map((r, idx) => `<w:tr>${opts.columns.map((c, i) => cell(cellText(c.value(r)), widths[i], false, c.align === "right", idx % 2 ? "F5F2FA" : undefined)).join("")}</w:tr>`)
    .join("");
  const table = `<w:tbl><w:tblPr><w:tblW w:w="${tableTw}" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="4" w:color="DDDDDD"/><w:bottom w:val="single" w:sz="4" w:color="DDDDDD"/><w:insideH w:val="single" w:sz="4" w:color="EEEEEE"/></w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>${header}${body}</w:tbl>`;
  const logoXml = logo
    ? `<w:p><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="1828800" cy="329184"/><wp:docPr id="1" name="SGSU"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="1" name="logo.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rLogo"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="1828800" cy="329184"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`
    : "";
  const summary = opts.summary?.length ? para(opts.summary.map((x, i) => `${i ? run("   ·   ", { color: "888888" }) : ""}${run(`${x.label}: `, { color: "666666", sz: 20 })}${run(x.value, { b: true, sz: 20, color: "4D277D" })}`).join(""), 200) : "";
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>${logoXml}${para(run(opts.title, { b: true, sz: 32, color: "4D277D" }))}${opts.subtitle ? para(run(opts.subtitle, { sz: 20, color: "666666" })) : ""}${summary}${table}${para(run(`Generated ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST`, { sz: 16, color: "888888" }), 0)}<w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="1000" w:right="1000" w:bottom="1000" w:left="1000" w:header="500" w:footer="500" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  zip.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`);
  zip.file("_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
  zip.file("word/_rels/document.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${logo ? '<Relationship Id="rLogo" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/logo.png"/>' : ""}</Relationships>`);
  if (logo) zip.file("word/media/logo.png", logo);
  zip.file("word/document.xml", doc);
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

export const MIME = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  csv: "text/csv; charset=utf-8",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pdf: "application/pdf",
};