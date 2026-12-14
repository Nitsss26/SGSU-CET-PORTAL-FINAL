import JSZip from "jszip";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Builds a minimal Word document: one paragraph per line, optional answer-key table rows, optional PNG after a line. */
export async function makeDocx(lines: string[], opts: { table?: string[][]; imageAfter?: number } = {}) {
  const zip = new JSZip();
  const para = (t: string, img = false) =>
    `<w:p><w:r><w:t xml:space="preserve">${esc(t)}</w:t></w:r>${img ? '<w:r><w:drawing><a:blip xmlns:a="x" r:embed="rIdImg1"/></w:drawing></w:r>' : ""}</w:p>`;
  const table = opts.table ? `<w:tbl>${opts.table.map((r) => `<w:tr>${r.map((c) => `<w:tc>${para(c)}</w:tc>`).join("")}</w:tr>`).join("")}</w:tbl>` : "";
  const body = lines.map((l, i) => para(l, opts.imageAfter === i)).join("") + table;
  zip.file("[Content_Types].xml", '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>');
  zip.file("word/document.xml", `<?xml version="1.0"?><w:document xmlns:w="w" xmlns:r="r"><w:body>${body}</w:body></w:document>`);
  zip.file("word/_rels/document.xml.rels", '<?xml version="1.0"?><Relationships><Relationship Id="rIdImg1" Type="image" Target="media/image1.png"/></Relationships>');
  zip.file("word/media/image1.png", Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64"));
  return new Uint8Array(await zip.generateAsync({ type: "uint8array" }));
}
