/** Branded HTML email (inline styles, table layout) for SGSU CET emails. Plain text is always sent alongside. */

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export type EmailBlock =
  | { kind: "text"; text: string }
  | { kind: "rows"; title: string; rows: [string, string][] }
  | { kind: "highlight"; title: string; rows: [string, string][]; note?: string }
  | { kind: "button"; label: string; href: string; note?: string }
  | { kind: "list"; title: string; items: string[] };

export function emailHtml(o: { heading: string; greeting: string; intro: string; blocks: EmailBlock[]; appUrl: string }) {
  const PURPLE = "#4D277D";
  const ORANGE = "#E77B31";
  const rows = (r: [string, string][]) =>
    r.map(([k, v]) => `<tr><td style="padding:7px 0;color:#6b6b7b;font-size:14px;width:44%;vertical-align:top">${esc(k)}</td><td style="padding:7px 0;color:#1d1b26;font-size:14px;font-weight:600">${esc(v)}</td></tr>`).join("");
  const block = (b: EmailBlock) => {
    switch (b.kind) {
      case "text":
        return `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#2b2a33">${esc(b.text)}</p>`;
      case "rows":
        return `<h3 style="margin:22px 0 6px;font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:${PURPLE}">${esc(b.title)}</h3><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-top:1px solid #ecebf2">${rows(b.rows)}</table>`;
      case "highlight":
        return `<div style="margin:22px 0;border:2px solid ${ORANGE};border-radius:12px;background:#fff6ef;padding:16px 18px"><p style="margin:0 0 10px;font-size:13px;letter-spacing:.06em;text-transform:uppercase;font-weight:700;color:${ORANGE}">${esc(b.title)}</p>${b.rows
          .map(([k, v]) => `<p style="margin:6px 0;font-size:14px;color:#6b6b7b">${esc(k)}<br><span style="display:inline-block;margin-top:3px;padding:6px 12px;border-radius:8px;background:#ffffff;border:1px solid #f1d2bb;font-family:Consolas,Menlo,monospace;font-size:18px;font-weight:700;letter-spacing:.04em;color:#1d1b26">${esc(v)}</span></p>`)
          .join("")}${b.note ? `<p style="margin:10px 0 0;font-size:12.5px;color:#8a5a33">${esc(b.note)}</p>` : ""}</div>`;
      case "button":
        return `<div style="margin:22px 0;text-align:center"><a href="${esc(b.href)}" style="display:inline-block;padding:13px 26px;border-radius:10px;background:${PURPLE};color:#ffffff;font-size:15px;font-weight:700;text-decoration:none">${esc(b.label)}</a>${b.note ? `<p style="margin:10px 0 0;font-size:12.5px;color:#6b6b7b">${esc(b.note)}</p>` : ""}</div>`;
      case "list":
        return `<h3 style="margin:22px 0 6px;font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:${PURPLE}">${esc(b.title)}</h3><ol style="margin:0;padding-left:20px;color:#2b2a33;font-size:14px;line-height:1.7">${b.items.map((i) => `<li>${esc(i)}</li>`).join("")}</ol>`;
    }
  };
  return `<!doctype html><html><body style="margin:0;padding:0;background:#f4f3f8;font-family:Segoe UI,Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f3f8;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e6e4ef">
<tr><td style="background:#ffffff;padding:14px 26px;border-bottom:1px solid #eee"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="vertical-align:middle"><img src="${esc(o.appUrl)}/branding/sgsu-logo-transparent.png" alt="Scope Global Skills University" height="38" style="display:block;height:38px"></td><td style="vertical-align:middle;padding:0 12px;color:#9a9aa5;font-size:16px">&times;</td><td style="vertical-align:middle"><img src="${esc(o.appUrl)}/branding/gog-logo.png" alt="Geeks of Gurukul" height="38" style="display:block;height:38px"></td></tr></table></td></tr>
<tr><td style="background:${PURPLE};padding:16px 26px"><p style="margin:0;color:#ffffff;font-size:20px;font-weight:700">${esc(o.heading)}</p></td></tr>
<tr><td style="height:4px;background:${ORANGE}"></td></tr>
<tr><td style="padding:24px 26px">
<p style="margin:0 0 12px;font-size:15px;color:#2b2a33">${esc(o.greeting)}</p>
<p style="margin:0 0 6px;font-size:15px;line-height:1.6;color:#2b2a33">${esc(o.intro)}</p>
${o.blocks.map(block).join("")}
<p style="margin:26px 0 0;font-size:14px;color:#2b2a33">Regards,<br><strong>Geeks of Gurukul × Scope Global Skills University</strong></p>
</td></tr>
<tr><td style="background:#faf9fc;padding:14px 26px;font-size:12px;color:#8b8a96;border-top:1px solid #ecebf2">This is an automated email from the SGSU CET Entrance Portal. Please do not share your password with anyone.</td></tr>
</table></td></tr></table></body></html>`;
}
