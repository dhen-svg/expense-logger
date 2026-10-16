// A small dependency-free PDF writer: A4 pages, the built-in Helvetica fonts, text, lines and rectangles.
const PAGE_W = 595.28, PAGE_H = 841.89;
const REG = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const BOLD = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];
const SPECIAL = { "\u2022": "\x95", "\u2013": "\x96", "\u2026": "...", "\u2192": "to", "\u2019": "'", "\u2018": "'", "\u201c": '"', "\u201d": '"', "\u2014": "-", "\u00a0": " " };
// Text is written as WinAnsi: Latin-1 plus a few specials. Anything else becomes a question mark.
function win(s) { let o = ""; for (const ch of String(s)) { const c = ch.charCodeAt(0); if (SPECIAL[ch] !== undefined) o += SPECIAL[ch]; else if (c >= 32 && c < 127) o += ch; else if (c >= 160 && c < 256) o += ch; else o += "?"; } return o; }
const esc = (s) => s.replace(/[\\()]/g, "\\$&");
const num = (n) => (Math.round(n * 100) / 100).toString();

export class Pdf {
  constructor() { this.pages = []; this.cur = null; this.w = PAGE_W; this.h = PAGE_H; }
  addPage() { this.cur = []; this.pages.push(this.cur); return this.cur; }
  width(str, size, bold) { const t = bold ? BOLD : REG; let w = 0; for (const ch of win(str)) { const c = ch.charCodeAt(0); w += c >= 32 && c < 127 ? t[c - 32] : 556; } return (w * size) / 1000; }
  fit(str, size, bold, maxW) { let s = String(str); if (this.width(s, size, bold) <= maxW) return s; while (s.length > 1 && this.width(s + "...", size, bold) > maxW) s = s.slice(0, -1); return s + "..."; }
  color(c) { return c.map((v) => num(v / 255)).join(" "); }
  // y is measured from the top of the page, to the baseline of the text.
  text(x, y, str, o = {}) {
    const size = o.size || 10, bold = !!o.bold, col = o.color || [20, 26, 46];
    let s = o.maxW ? this.fit(str, size, bold, o.maxW) : String(str);
    const w = this.width(s, size, bold); let px = x; if (o.align === "right") px = x - w; else if (o.align === "center") px = x - w / 2;
    this.cur.push(`BT /${bold ? "F2" : "F1"} ${num(size)} Tf ${this.color(col)} rg ${num(px)} ${num(PAGE_H - y)} Td (${esc(win(s))}) Tj ET`);
  }
  rect(x, y, w, h, o = {}) {
    const ops = [];
    if (o.fill) ops.push(`${this.color(o.fill)} rg`);
    if (o.stroke) ops.push(`${this.color(o.stroke)} RG ${num(o.lw || 0.5)} w`);
    ops.push(`${num(x)} ${num(PAGE_H - y - h)} ${num(w)} ${num(h)} re ${o.fill && o.stroke ? "B" : o.fill ? "f" : "S"}`);
    this.cur.push(ops.join(" "));
  }
  line(x1, y1, x2, y2, o = {}) { this.cur.push(`${this.color(o.color || [225, 230, 240])} RG ${num(o.lw || 0.5)} w ${num(x1)} ${num(PAGE_H - y1)} m ${num(x2)} ${num(PAGE_H - y2)} l S`); }
  output() {
    const objs = [];
    const add = (body) => { objs.push(body); return objs.length; };
    add("<< /Type /Catalog /Pages 2 0 R >>");                              // 1
    add("PAGES");                                                           // 2 (filled below)
    add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");        // 3
    add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");   // 4
    const kids = [];
    for (const ops of this.pages) {
      const content = ops.join("\n");
      const cid = add({ stream: content });
      const pid = add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${cid} 0 R >>`);
      kids.push(`${pid} 0 R`);
    }
    objs[1] = `<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${kids.length} >>`;
    const chunks = [], offsets = []; let pos = 0;
    const push = (str) => { const b = new Uint8Array(str.length); for (let i = 0; i < str.length; i++) b[i] = str.charCodeAt(i) & 255; chunks.push(b); pos += b.length; };
    push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
    objs.forEach((o, i) => {
      offsets.push(pos);
      if (typeof o === "string") push(`${i + 1} 0 obj\n${o}\nendobj\n`);
      else push(`${i + 1} 0 obj\n<< /Length ${o.stream.length} >>\nstream\n${o.stream}\nendstream\nendobj\n`);
    });
    const xref = pos;
    push(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    const out = new Uint8Array(pos); let o = 0; for (const c of chunks) { out.set(c, o); o += c.length; }
    return out;
  }
}
