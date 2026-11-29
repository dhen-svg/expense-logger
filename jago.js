// Jago statement loader. Reads a Jago "Pockets Transactions History" PDF and returns clean, checked rows.
// Pure JavaScript, no dependencies. pdf.js is passed in, so it runs in the browser and in Node.
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const p2 = (n) => String(n).padStart(2, "0");
export const isoFromEn = (s) => { const m = /^(\d{1,2}) ([A-Za-z]{3}) (\d{4})$/.exec(String(s).trim()); return m ? `${m[3]}-${p2(MON[m[2].toLowerCase()])}-${p2(m[1])}` : null; };
// "-200.000" -> -200000, "+20.000.000,00" -> 20000000, "3.188.084,20" -> 3188084.2
export function parseMoney(s) {
  let t = String(s).replace(/IDR|Rp|\s/g, ""); const neg = t.startsWith("-"); t = t.replace(/^[+-]/, "");
  t = /,\d{1,2}$/.test(t) ? t.replace(/\./g, "").replace(",", ".") : t.replace(/\./g, "");
  const v = Number(t); return Number.isFinite(v) ? (neg ? -v : v) : NaN;
}
const NOISE = /^(Jago|Syariah|Date & Time|Source\/Destination|Transaction Details|Notes|Amount|Balance)$|^((January|February|March|April|May|June|July|August|September|October|November|December) \d{4}$|Pockets Transactions History|Page \d+ of \d+|PT Bank Jago|also a member of Indonesia|www\.jago\.com|Disclaimer|This document is your list|based on search result)/;
const BANKS = /bank|jago|bca|bni|bri|mandiri|btn|permata|panin|cimb|smbc|syariah|gopay|shopeepay|ovo|dana|doku|seabank|jenius|linkaja/i;

// Text with positions: pages of { w, h, items: [{ x, y, w, s }] }, y measured from the top.
export async function readPdf(pdfjs, data, askPassword) {
  const task = pdfjs.getDocument({ data: new Uint8Array(data), useSystemFonts: true });
  task.onPassword = (update, reason) => {
    const wrong = reason === (pdfjs.PasswordResponses ? pdfjs.PasswordResponses.INCORRECT_PASSWORD : 2);
    Promise.resolve(askPassword ? askPassword(wrong) : null).then((pw) => { if (pw == null || pw === "") task.destroy(); else update(pw); });
  };
  const doc = await task.promise, pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n), vp = page.getViewport({ scale: 1 }), tc = await page.getTextContent();
    pages.push({ w: vp.width, h: vp.height, items: tc.items.filter((i) => i.str && i.str.trim()).map((i) => ({ x: i.transform[4], y: vp.height - i.transform[5], w: i.width, s: i.str.trim() })) });
  }
  return pages;
}
export const isJago = (pages) => pages.slice(0, 2).some((p) => p.items.some((i) => /Pockets Transactions History/.test(i.s))) && pages[0].items.some((i) => i.s === "Source/Destination");

const KIND = [[/Payment with Jago Pay/i, "gopay"], [/Transfer Fee$/i, "fee"], [/Outgoing Transfer/i, "transfer_out"], [/Incoming Transfer/i, "transfer_in"], [/QRIS Payment/i, "qris"],
  [/^QRD01-R/i, "reversal"], [/POS Transaction/i, "card"], [/Cash Withdrawal/i, "cash"], [/Pocket Money|Movement between Pockets/i, "pocket"], [/Top Up Wallet/i, "wallet_topup"]];
export const kindOf = (type) => (KIND.find(([re]) => re.test(type)) || [0, "other"])[1];

// "LIVIA MAHARANI" / "SEPTIANI" / "Bank SMBC Indonesia" / "90130022203" -> name, bank, account. The account line can sit anywhere among the lines.
export function splitParty(lines) {
  const rest = lines.slice(); let account = "", bank = "", idx = -1;
  for (let k = rest.length - 1; k >= 0; k--) if (/(^|\s)[\d•][\d• ]{3,}\d$/.test(rest[k]) && !/ID-\d/.test(rest[k])) { idx = k; break; }
  if (idx >= 0) {
    const m = /^(.*?)\s*([\d•][\d• ]{3,}\d)$/.exec(rest[idx]); account = m[2].replace(/\s/g, ""); rest.splice(idx, 1);
    if (m[1]) bank = m[1]; else if (idx > 0 && !/\d/.test(rest[idx - 1]) && BANKS.test(rest[idx - 1])) { bank = rest[idx - 1]; rest.splice(idx - 1, 1); }
  }
  const name = rest.join(" ").trim();
  return { name, nameKey: name.toLowerCase().replace(/[^a-z0-9]/g, ""), bank, account };
}

// Groups items into visual lines (by height), then orders each line left to right.
function textLines(items) {
  const lines = []; items.slice().sort((p, q) => p.g - q.g).forEach((i) => { const l = lines[lines.length - 1]; if (l && i.g - l.g0 <= 6) l.items.push(i); else lines.push({ g0: i.g, items: [i] }); });
  return lines.map((l) => l.items.sort((p, q) => p.x - q.x).map((i) => i.s).join(" "));
}
export function parseJago(pages) {
  const W = pages[0].w, meta = {}, first = pages[0].items.slice().sort((p, q) => p.y - q.y || p.x - q.x), fx = (i) => i.x / W;
  const owner = first.find((i) => /^[A-Z][A-Z ]{5,}$/.test(i.s) && fx(i) < 0.12);
  if (owner) {
    meta.owner = owner.s;
    // the pocket name and its number are the next line below the owner, sometimes as two separate text pieces
    const line = first.filter((i) => i.y > owner.y + 5 && i.y < owner.y + 70 && fx(i) < 0.3).sort((p, q) => p.y - q.y || p.x - q.x).map((i) => i.s).join(" ");
    const m = /^(.*?)\s*(\d{9,})/.exec(line); if (m) { meta.pocket = m[1].trim(); meta.pocketNo = m[2]; }
  }
  const per = first.find((i) => /^\d{2} [A-Za-z]{3} \d{4} - \d{2} [A-Za-z]{3} \d{4}$/.test(i.s));
  if (per) { const [a, b] = per.s.split(" - "); meta.from = isoFromEn(a); meta.to = isoFromEn(b); }
  const lb = first.find((i) => /^Latest Balance per /.test(i.s)); if (lb) meta.latestBalanceDate = isoFromEn(lb.s.replace("Latest Balance per ", ""));
  const lv = first.find((i) => /^IDR [\d.,]+$/.test(i.s)); if (lv) meta.latestBalance = parseMoney(lv.s);
  // One flat list in reading order. A row that a page break cuts in two stays whole because each row has exactly one balance figure on its main line.
  let off = 0; const all = [];
  pages.forEach((pg) => { pg.items.forEach((i) => { if (!NOISE.test(i.s)) all.push({ ...i, g: off + i.y, fx: i.x / pg.w, rx: (i.x + i.w) / pg.w }); }); off += pg.h; });
  all.sort((p, q) => p.g - q.g || p.x - q.x);
  const bals = all.filter((i) => i.rx > 0.94 && i.rx < 0.985 && i.fx > 0.6 && /^[\d.]+(,\d+)?$/.test(i.s));
  const rows = []; let lastDate = null;
  bals.forEach((bal, k) => {
    const end = k + 1 < bals.length ? bals[k + 1].g - 14 : Infinity, band = all.filter((i) => i.g >= bal.g - 14 && i.g < end);
    const col = (lo, hi) => band.filter((i) => i.fx >= lo && i.fx < hi), byPos = (p, q) => p.g - q.g || p.x - q.x;
    const amt = band.find((i) => i.rx > 0.76 && i.rx < 0.82 && Math.abs(i.g - bal.g) < 10 && /^[+-]?[\d.]+(,\d+)?$/.test(i.s));
    const isDate = (i) => i.fx < 0.12 && /^\d{2} [A-Z][a-z]{2} \d{4}$/.test(i.s);
    const dt = band.find((i) => isDate(i) && Math.abs(i.g - bal.g) < 14) || band.find(isDate);
    if (dt) lastDate = isoFromEn(dt.s);
    const det = col(0.30, 0.47).sort(byPos), ref = det.find((i) => /^ID#/.test(i.s));
    const type = det.filter((i) => !/^ID#/.test(i.s)).sort((p, q) => Math.abs(p.g - bal.g) - Math.abs(q.g - bal.g))[0];
    const srcLines = textLines(col(0.12, 0.30));
    rows.push({ date: lastDate, time: (band.find((i) => i.fx < 0.12 && /^\d{2}:\d{2}$/.test(i.s)) || {}).s || "", srcLines,
      type: type ? type.s : "", ref: ref ? ref.s.replace(/^ID#\s*/, "") : "", notes: textLines(col(0.47, 0.76).filter((i) => i !== amt)).join(" "),
      amount: amt ? parseMoney(amt.s) : NaN, balance: parseMoney(bal.s) });
  });
  rows.forEach((r) => { r.kind = kindOf(r.type); r.key = r.ref || `${r.date}T${r.time}|${r.amount}|${r.balance}`; r.party = splitParty(r.kind === "gopay" ? ["GoPay"] : r.srcLines); r.party.line1 = r.srcLines[0] || "";
    if (r.kind === "pocket") r.pocket = r.srcLines[0] || ""; if (r.kind === "gopay") { r.gopayId = r.ref.replace(/-\d+$/, ""); const m = /^(00\d) - (.*)$/.exec(r.notes); if (m) { r.gopayCode = m[1]; r.gopayNote = m[2].replace(/\bJago payment\b/i, "").replace(/\bGopay - Generic\b/i, "").trim(); } } });
  // checks
  const issues = []; let prev = rows.length ? rows[0].balance - rows[0].amount : 0; const breaks = [];
  rows.forEach((r) => { if (Number.isNaN(r.amount) || Math.abs(prev + r.amount - r.balance) > 0.01) breaks.push(r); prev = r.balance; });
  if (breaks.length) issues.push({ level: "error", text: `${breaks.length} line(s) break the running balance, so a line may be missing or misread`, rows: breaks.map((b) => `${b.date} ${b.time} ${b.type} ${b.amount}`) });
  const noDate = rows.filter((r) => !r.date); if (noDate.length) issues.push({ level: "error", text: `${noDate.length} line(s) without a date` });
  const refs = new Map(); rows.forEach((r) => { if (r.ref) refs.set(r.ref, (refs.get(r.ref) || 0) + 1); }); const dup = [...refs].filter(([, n]) => n > 1);
  if (dup.length) issues.push({ level: "warn", text: `${dup.length} reference(s) appear more than once`, rows: dup.map(([k]) => k) });
  const noRef = rows.filter((r) => !r.ref && r.kind !== "pocket"); if (noRef.length) issues.push({ level: "warn", text: `${noRef.length} line(s) without a reference` });
  if (meta.from && rows.some((r) => r.date < meta.from || r.date > meta.to)) issues.push({ level: "warn", text: "Some lines fall outside the period in the header" });
  if (meta.latestBalanceDate && meta.to && meta.latestBalanceDate > meta.to) issues.push({ level: "info", text: `The header balance (${meta.latestBalance}) is as of ${meta.latestBalanceDate}, after the period. The balance at the end of the period is the last line: ${rows.length ? rows[rows.length - 1].balance : "n/a"}` });
  const sum = (f) => rows.filter(f).reduce((t, r) => t + r.amount, 0), byKind = {};
  rows.forEach((r) => { const b = (byKind[r.kind] = byKind[r.kind] || { n: 0, in: 0, out: 0 }); b.n++; if (r.amount > 0) b.in += r.amount; else b.out += -r.amount; });
  return { kind: "jago", meta, rows, issues, ok: !issues.some((i) => i.level === "error"), opening: rows.length ? Math.round((rows[0].balance - rows[0].amount) * 100) / 100 : null, closing: rows.length ? rows[rows.length - 1].balance : null,
    from: rows.length ? rows[0].date : null, to: rows.length ? rows[rows.length - 1].date : null, totals: { in: sum((r) => r.amount > 0), out: -sum((r) => r.amount < 0) }, byKind };
}

// The one call the app makes.
export async function loadJago(pdfjs, data, askPassword) {
  const pages = await readPdf(pdfjs, data, askPassword);
  if (!isJago(pages)) return { ok: false, error: "This does not look like a Jago pocket history PDF." };
  return parseJago(pages);
}

export const CSV_HEAD = ["row_key", "statement", "date", "time", "direction", "amount", "kind", "counterparty", "bank", "account_no", "pocket", "notes", "gopay_id", "gopay_code", "gopay_note", "balance", "type"];
export function toCsv(st) {
  const cell = (v) => { const s = v === null || v === undefined ? "" : String(v); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const stmt = `${st.meta.pocket || "Jago"} ${st.meta.pocketNo || ""}`.trim();
  return "\uFEFF" + [CSV_HEAD.join(",")].concat(st.rows.map((r) => [r.key, stmt, r.date, r.time, r.amount < 0 ? "out" : "in", Math.abs(r.amount), r.kind, r.kind === "gopay" ? "GoPay" : (r.party.name || ""), r.party.bank, r.party.account, r.pocket || "", r.notes, r.gopayId || "", r.gopayCode || "", r.gopayNote || "", r.balance, r.type].map(cell).join(","))).join("\r\n") + "\r\n";
}
