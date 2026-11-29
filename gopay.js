// GoPay e-statement loader. Reads a GoPay "E-statement" PDF and returns clean, checked lines.
// Pure JavaScript. pdf.js is passed in, so it runs in the browser and in Node.
import { readPdf, parseMoney } from "./jago.js";
const MON = { januari: 1, februari: 2, maret: 3, april: 4, mei: 5, juni: 6, juli: 7, agustus: 8, september: 9, oktober: 10, november: 11, desember: 12 };
const p2 = (n) => String(n).padStart(2, "0");
const isoId = (s) => { const m = /(\d{1,2}) ([A-Za-z]+) (\d{4})/.exec(s || ""); return m && MON[m[2].toLowerCase()] ? `${m[3]}-${p2(MON[m[2].toLowerCase()])}-${p2(m[1])}` : null; };
const isoSlash = (s) => `${s.slice(6, 10)}-${s.slice(3, 5)}-${s.slice(0, 2)}`;
const byYX = (a, b) => (Math.abs(a.y - b.y) < 3 ? a.x - b.x : a.y - b.y);
const joinText = (items, sep = " ") => items.slice().sort(byYX).map((i) => i.s).join(sep);
const METHOD = /^(GoPay Coins|GoPay Saldo|Jago)$/;
export const isGoPay = (pages) => { const t = pages.slice(0, 2).flatMap((p) => p.items.map((i) => i.s)).join(" "); return /E-statement/.test(t) && /Periode transaksi/.test(t); };

export function kindOf(r) {
  if (r.unit === "coins") return "cashback";
  if (/^GoPay Saldo Top Up/i.test(r.desc)) return "topup";
  if (/^Ditransfer ke /i.test(r.desc)) return "transfer_person";
  if (/^GoTagihan/i.test(r.desc)) return "bill";
  if (/^Subscription$/i.test(r.desc)) return "subscription";
  return "merchant";
}

export function parseGoPay(pages) {
  const W = pages[0].w, H = pages[0].h, rows = [], header = {}, fx = (i) => i.x / W, right = (i) => (i.x + i.w) / W;
  pages.forEach((pg, pi) => {
    const items = pg.items.filter((i) => i.y < H * 0.925);
    if (pi === 0) {
      const val = (label) => { const l = items.find((i) => i.s === label); if (!l) return null; const v = items.filter((i) => i.y > l.y && i.y < l.y + 30 && Math.abs(i.x - l.x) < 25).sort(byYX)[0]; return v ? v.s : null; };
      header.coinsEarned = parseMoney(val("Total Coins didapatkan") || ""); header.coinsUsed = parseMoney(val("Total Coins dipakai") || "");
      header.income = parseMoney(val("Total pemasukan") || ""); header.expense = parseMoney(val("Total pengeluaran") || "");
      const per = items.find((i) => i.s.startsWith(":") && /\d{4}\s*-/.test(i.s));
      if (per) { const [a, b] = per.s.replace(/^:\s*/, "").split(/\s*-\s*/); header.from = isoId(a); header.to = isoId(b); }
    }
    const anchors = items.filter((i) => fx(i) < 0.1 && /^\d{2}\/\d{2}\/\d{4}$/.test(i.s)).sort((a, b) => a.y - b.y);
    anchors.forEach((a, k) => {
      const end = k + 1 < anchors.length ? anchors[k + 1].y - 6 : Infinity, band = items.filter((i) => i.y >= a.y - 6 && i.y < end), col = (lo, hi) => band.filter((i) => fx(i) >= lo && fx(i) < hi);
      const amt = band.find((i) => right(i) > 0.9 && /^-?(Rp)?[\d.]+$/.test(i.s)); if (!amt) return;
      const method = joinText(band.filter((i) => fx(i) >= 0.6 && METHOD.test(i.s))), money = /Rp/.test(amt.s);
      const r = { date: isoSlash(a.s), time: (band.find((i) => fx(i) < 0.1 && /^\d{2}:\d{2}$/.test(i.s)) || {}).s || "", desc: joinText(col(0.13, 0.44)),
        id: joinText(col(0.44, 0.64).filter((i) => !METHOD.test(i.s)), ""), method, funded: /Jago/.test(method) ? "Jago" : /Saldo/.test(method) ? "GoPay Saldo" : "GoPay Coins", unit: money ? "IDR" : "coins", amount: parseMoney(amt.s) };
      r.kind = kindOf(r); r.counterparty = r.kind === "transfer_person" ? r.desc.replace(/^Ditransfer ke /i, "") : r.kind === "topup" ? "GoPay Saldo" : r.desc.replace(/^Cashback /i, ""); r.key = r.id || `${r.date}T${r.time}|${r.amount}`;
      rows.push(r);
    });
  });
  const money = rows.filter((r) => r.unit === "IDR"), coins = rows.filter((r) => r.unit === "coins"), issues = [];
  const sum = (a) => a.reduce((t, r) => t + r.amount, 0), cs = sum(coins), inc = sum(money.filter((r) => r.amount > 0)), exp = -sum(money.filter((r) => r.amount < 0));
  if (!rows.length) issues.push({ level: "error", text: "No transaction lines were found" });
  if (Number.isFinite(header.coinsEarned) && cs !== header.coinsEarned) issues.push({ level: "warn", text: `Coins earned add up to ${cs}, the header says ${header.coinsEarned}` });
  if (Number.isFinite(header.income) && inc !== header.income) issues.push({ level: "warn", text: `Money in adds up to Rp ${inc}, the header says Rp ${header.income}`, gap: header.income - inc });
  if (Number.isFinite(header.expense) && exp !== header.expense) issues.push({ level: "warn", text: `Money out adds up to Rp ${exp}, the header says Rp ${header.expense}. The header is Rp ${header.expense - exp} ${header.expense > exp ? "higher" : "lower"}; the cause is not in the file`, gap: header.expense - exp });
  const ids = new Map(); rows.forEach((r) => ids.set(r.id, (ids.get(r.id) || 0) + 1)); const dup = [...ids].filter(([, n]) => n > 1); if (dup.length) issues.push({ level: "warn", text: `${dup.length} transaction id(s) appear more than once` });
  if (rows.some((r) => !/ID$/.test(r.id))) issues.push({ level: "warn", text: "Some transaction ids look incomplete" });
  const byKind = {}, byFunding = {}; rows.forEach((r) => { const b = (byKind[r.kind] = byKind[r.kind] || { n: 0, in: 0, out: 0, unit: r.unit }); b.n++; if (r.amount > 0) b.in += r.amount; else b.out += -r.amount; });
  money.forEach((r) => { const b = (byFunding[r.funded] = byFunding[r.funded] || { n: 0, in: 0, out: 0 }); b.n++; if (r.amount > 0) b.in += r.amount; else b.out += -r.amount; });
  return { kind: "gopay", ok: !issues.some((i) => i.level === "error"), header, meta: { from: header.from, to: header.to }, rows, issues, byKind, byFunding, totals: { in: inc, out: exp, coins: cs }, from: rows.length ? rows[rows.length - 1].date : null, to: rows.length ? rows[0].date : null };
}
export async function loadGoPay(pdfjs, data, askPassword) {
  const pages = await readPdf(pdfjs, data, askPassword);
  if (!isGoPay(pages)) return { ok: false, error: "This does not look like a GoPay e-statement PDF." };
  return parseGoPay(pages);
}
export const CSV_HEAD = ["row_key", "date", "time", "kind", "counterparty", "funded_by", "amount", "unit", "description"];
export function toCsv(st) {
  const cell = (v) => { const s = v === null || v === undefined ? "" : String(v); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return "\uFEFF" + [CSV_HEAD.join(",")].concat(st.rows.map((r) => [r.key, r.date, r.time, r.kind, r.counterparty, r.funded, r.amount, r.unit, r.desc].map(cell).join(","))).join("\r\n") + "\r\n";
}
