// Statement reader: reads GoPay and Jago PDF statements, pairs them, classifies each line and compares with the ledger.
// Pure JavaScript, no dependencies. Runs in the browser (pdf.js gives the text) and in Node for tests.
const MON_ID = { januari: 1, februari: 2, maret: 3, april: 4, mei: 5, juni: 6, juli: 7, agustus: 8, september: 9, oktober: 10, november: 11, desember: 12 };
const MON_EN = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const p2 = (n) => String(n).padStart(2, "0");

// "-Rp1.663.000" -> -1663000, "+20.000.000,00" -> 20000000, "3.188.084,20" -> 3188084.2
export function parseMoney(s) {
  let t = String(s).replace(/Rp|IDR|\s/g, ""); const neg = t.startsWith("-"); t = t.replace(/^[+-]/, "");
  t = /,\d{1,2}$/.test(t) ? t.replace(/\./g, "").replace(",", ".") : t.replace(/\./g, "");
  const v = Number(t); return Number.isFinite(v) ? (neg ? -v : v) : NaN;
}
const isoFromSlash = (s) => `${s.slice(6, 10)}-${s.slice(3, 5)}-${s.slice(0, 2)}`;
const isoFromEn = (s) => { const m = /^(\d{2}) ([A-Za-z]{3}) (\d{4})$/.exec(s); return m ? `${m[3]}-${p2(MON_EN[m[2].toLowerCase()])}-${m[1]}` : null; };
const isoFromId = (s) => { const m = /(\d{1,2}) ([A-Za-z]+) (\d{4})/.exec(s); return m && MON_ID[m[2].toLowerCase()] ? `${m[3]}-${p2(MON_ID[m[2].toLowerCase()])}-${p2(m[1])}` : null; };

// Reads a PDF with pdf.js (passed in) and returns pages of positioned text: { w, h, items: [{ x, y, w, s }] } with y measured from the top.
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
export function detect(pages) {
  const text = pages.slice(0, 2).flatMap((p) => p.items.map((i) => i.s)).join(" ");
  if (/E-statement/.test(text) && /Periode transaksi/.test(text)) return "gopay";
  if (/Pockets Transactions History/.test(text) || /Jago/.test(text) && /Source\/Destination/.test(text)) return "jago";
  return null;
}
const byYX = (a, b) => (Math.abs(a.y - b.y) < 3 ? a.x - b.x : a.y - b.y);
const joinText = (items, sep = " ") => items.slice().sort(byYX).map((i) => i.s).join(sep);

// ---------------------------------------------------------------- GoPay
export function parseGoPay(pages) {
  const W = pages[0].w, H = pages[0].h, rows = [], header = {};
  const fx = (i) => i.x / W, right = (i) => (i.x + i.w) / W;
  pages.forEach((pg, pi) => {
    const items = pg.items.filter((i) => i.y < H * 0.925);
    if (pi === 0) {
      const val = (label) => { const l = items.find((i) => i.s === label); if (!l) return null; const v = items.filter((i) => i.y > l.y && i.y < l.y + 30 && Math.abs(i.x - l.x) < 25).sort(byYX)[0]; return v ? v.s : null; };
      header.coinsEarned = parseMoney(val("Total Coins didapatkan") || ""); header.coinsUsed = parseMoney(val("Total Coins dipakai") || "");
      header.income = parseMoney(val("Total pemasukan") || ""); header.expense = parseMoney(val("Total pengeluaran") || "");
      const per = items.find((i) => i.s.startsWith(":") && /\d{4}\s*-/.test(i.s));
      if (per) { const [a, b] = per.s.replace(/^:\s*/, "").split(/\s*-\s*/); header.from = isoFromId(a); header.to = isoFromId(b); }
    }
    const anchors = items.filter((i) => fx(i) < 0.1 && /^\d{2}\/\d{2}\/\d{4}$/.test(i.s)).sort((a, b) => a.y - b.y);
    anchors.forEach((a, k) => {
      const end = k + 1 < anchors.length ? anchors[k + 1].y - 6 : Infinity, band = items.filter((i) => i.y >= a.y - 6 && i.y < end);
      const col = (lo, hi) => band.filter((i) => fx(i) >= lo && fx(i) < hi);
      const amt = band.find((i) => right(i) > 0.9 && /^-?(Rp)?[\d.]+$/.test(i.s));
      if (!amt) return;
      const methodItems = band.filter((i) => fx(i) >= 0.6 && /^(GoPay Coins|GoPay Saldo|Jago)$/.test(i.s)), money = /Rp/.test(amt.s), method = joinText(methodItems), time = (band.find((i) => fx(i) < 0.1 && /^\d{2}:\d{2}$/.test(i.s)) || {}).s || "";
      rows.push({ date: isoFromSlash(a.s), time, desc: joinText(col(0.13, 0.44)), id: joinText(col(0.44, 0.64).filter((i) => !/^(GoPay Coins|GoPay Saldo|Jago)$/.test(i.s)), ""), method, funded: /Jago/.test(method) ? "Jago" : /Saldo/.test(method) ? "GoPay Saldo" : "GoPay Coins",
        type: money ? "money" : "coins", amount: parseMoney(amt.s) });
    });
  });
  const sum = (f) => rows.filter(f).reduce((t, r) => t + r.amount, 0), checks = [];
  const coins = sum((r) => r.type === "coins"), inc = sum((r) => r.type === "money" && r.amount > 0), exp = -sum((r) => r.type === "money" && r.amount < 0);
  checks.push({ id: "coins", ok: header.coinsEarned === undefined || coins === header.coinsEarned, text: `Coins earned ${coins} against ${header.coinsEarned} in the header` });
  checks.push({ id: "income", ok: inc === header.income, text: `Money in ${inc} against ${header.income} in the header` });
  checks.push({ id: "expense", ok: exp === header.expense, text: `Money out ${exp} against ${header.expense} in the header`, gap: header.expense - exp });
  return { kind: "gopay", period: { from: header.from, to: header.to }, header, rows, checks };
}

// ---------------------------------------------------------------- Jago
const JAGO_NOISE = /^(Jago|Syariah|Pockets Transactions History|Page \d+ of \d+|PT Bank Jago|also a member of Indonesia|www\.jago\.com|Disclaimer|This document is your list|based on search result)/;
export function parseJago(pages) {
  const W = pages[0].w, meta = {}, fx = (i) => i.x / W, right = (i) => (i.x + i.w) / W;
  const first = pages[0].items;
  const pocket = first.find((i) => /^[A-Za-z ]+ \d{9,}$/.test(i.s) && fx(i) < 0.2); if (pocket) meta.pocket = pocket.s;
  const per = first.find((i) => /^\d{2} [A-Za-z]{3} \d{4} - \d{2} [A-Za-z]{3} \d{4}$/.test(i.s));
  if (per) { const [x, y] = per.s.split(" - "); meta.from = isoFromEn(x); meta.to = isoFromEn(y); }
  const lb = first.find((i) => /^Latest Balance per /.test(i.s)); if (lb) meta.latestBalanceDate = isoFromEn(lb.s.replace("Latest Balance per ", "").replace(/^(\d) /, "0$1 "));
  const lv = first.find((i) => /^IDR [\d.,]+$/.test(i.s)); if (lv) meta.latestBalance = parseMoney(lv.s);
  // One flat list in reading order. Rows that a page break cuts in two stay together because every row has exactly one balance figure on its main line.
  let off = 0; const all = [];
  pages.forEach((pg) => { pg.items.forEach((i) => { if (!JAGO_NOISE.test(i.s)) all.push({ ...i, g: off + i.y, fx: i.x / pg.w, rx: (i.x + i.w) / pg.w }); }); off += pg.h; });
  all.sort((p, q) => p.g - q.g || p.x - q.x);
  const bals = all.filter((i) => i.rx > 0.94 && i.rx < 0.985 && i.fx > 0.6 && /^[\d.]+(,\d+)?$/.test(i.s));
  const rows = []; let lastDate = null;
  bals.forEach((bal, k) => {
    const end = k + 1 < bals.length ? bals[k + 1].g - 14 : Infinity, band = all.filter((i) => i.g >= bal.g - 14 && i.g < end);
    const col = (lo, hi) => band.filter((i) => i.fx >= lo && i.fx < hi);
    const amt = band.find((i) => i.rx > 0.76 && i.rx < 0.82 && Math.abs(i.g - bal.g) < 10 && /^[+-]?[\d.]+(,\d+)?$/.test(i.s));
    const dt = band.find((i) => i.fx < 0.12 && /^\d{2} [A-Z][a-z]{2} \d{4}$/.test(i.s) && Math.abs(i.g - bal.g) < 14) || band.find((i) => i.fx < 0.12 && /^\d{2} [A-Z][a-z]{2} \d{4}$/.test(i.s));
    if (dt) lastDate = isoFromEn(dt.s);
    const det = col(0.30, 0.47).sort((p, q) => p.g - q.g || p.x - q.x), ref = det.find((i) => /^ID#/.test(i.s));
    const type = det.filter((i) => !/^ID#/.test(i.s)).sort((p, q) => Math.abs(p.g - bal.g) - Math.abs(q.g - bal.g))[0];
    const src = col(0.12, 0.30).sort((p, q) => p.g - q.g || p.x - q.x);
    rows.push({ date: lastDate, time: (band.find((i) => i.fx < 0.12 && /^\d{2}:\d{2}$/.test(i.s)) || {}).s || "", src: src[0] ? src[0].s : "", src2: src.slice(1).map((i) => i.s).join(" "),
      type: type ? type.s : "", ref: ref ? ref.s.replace(/^ID#\s*/, "") : "", notes: col(0.47, 0.76).filter((i) => i !== amt).sort((p, q) => p.g - q.g || p.x - q.x).map((i) => i.s).join(" "),
      amount: amt ? parseMoney(amt.s) : NaN, balance: parseMoney(bal.s) });
  });
  const checks = [], breaks = [];
  let prev = rows.length ? rows[0].balance - rows[0].amount : 0;
  rows.forEach((r) => { if (Number.isNaN(r.amount) || Math.abs(prev + r.amount - r.balance) > 0.01) breaks.push(r); prev = r.balance; });
  checks.push({ id: "balance", ok: breaks.length === 0, text: breaks.length ? `${breaks.length} line(s) break the running balance` : `Running balance is correct on all ${rows.length} lines`, breaks });
  return { kind: "jago", period: { from: meta.from, to: meta.to }, meta, rows, checks, opening: rows.length ? Math.round((rows[0].balance - rows[0].amount) * 100) / 100 : null, closing: rows.length ? rows[rows.length - 1].balance : null };
}

// ---------------------------------------------------------------- Classification
// Each rule decides what a counterparty is. Edit this list, or pass your own to buildEvents.
export const DEFAULT_RULES = [
  { test: (r) => /livia maharani/i.test(`${r.src} ${r.src2}`), action: "transfer", other: "Livia_Duit_temporary" },
  { test: (r) => /dheny\s*catur\s*kristanto/i.test(r.src) && /syariah indonesia/i.test(r.src2), action: "transfer", other: "Bank BSI Mudharabah" },
];
export const KEYWORDS = [
  [/spbu|pertamina|shell\b/i, "Vehicle"], [/bluebird|blue bird|gocar|gojek|grab\b|taxi/i, "Daily Transportation"],
  [/alfamart|alfamidi|alfamidi|indomaret|yova mart|toko |minimarket|supermarket/i, "Groceries"],
  [/pln|token listrik/i, "Utilities & Bills"], [/\bim3\b|telkomsel|indosat|xl axiata|pulsa|paket data/i, "Connectivity"],
  [/apple\.com|itunes|netflix|spotify|youtube|subscription/i, "Digital Services"], [/barber|salon|haircut|cukur/i, "Personal Services"], [/laundry/i, "Household Services"],
  [/fun city|bioskop|cinema|tiket|konser/i, "Entertainment"],
  [/coffee|kopi|koppi|cafe|kafe|resto|restaurant|warung|nasi|bakso|mie |mixue|sushi|ramen|burger|ayam|depot|angkringan|kitchen|bakul|kedai|go-?food|soto|coto|tahu|bakery|patisserie|oleh-oleh|dapur|sambal|chicken|pondok|esb /i, "Dining & Meals"],
];
export function suggest(text) { for (const [re, sub] of KEYWORDS) if (re.test(text)) return sub; return null; }
const cleanNote = (n) => String(n || "").replace(/^00\d - /, "").replace(/\bJago payment\b/i, "").replace(/\bGopay - Generic\b/i, "").replace(/\s{2,}/g, " ").trim();

// Turns the statements into one list of events. A payment made in the GoPay app with Jago money is one event, seen from both sides.
export function buildEvents(statements, rules = DEFAULT_RULES) {
  const gp = statements.find((s) => s.kind === "gopay"), jg = statements.find((s) => s.kind === "jago");
  const base = (id) => String(id).replace(/-\d+$/, ""), jmap = new Map();
  if (jg) jg.rows.forEach((r) => { if (/Payment with Jago Pay/i.test(r.type) && r.ref) jmap.set(base(r.ref), r); });
  const events = [], usedJago = new Set();
  const push = (e) => { e.flags = e.flags || []; events.push(e); return e; };
  const subOf = (e) => suggest(`${e.desc} ${e.comment || ""}`);
  if (gp) gp.rows.forEach((r) => {
    if (r.type !== "money") return;
    const jr = jmap.get(r.id); if (jr) usedJago.add(jr);
    const out = r.amount < 0, amt = Math.abs(r.amount), account = r.funded === "GoPay Saldo" ? "Gopay" : "Jago";
    if (/^GoPay Saldo Top Up/i.test(r.desc)) return push({ id: r.id, date: r.date, time: r.time, kind: "transfer", account: "Jago", amount: amt, desc: "Top-up of GoPay balance", transfer: { from: "Jago", to: "Gopay", fee: 0 }, src: jr ? "both" : "gopay" });
    const person = /^Ditransfer ke /i.exec(r.desc), comment = cleanNote(jr ? jr.notes : "");
    const e = { flags: [], id: r.id, date: r.date, time: r.time, kind: out ? "expense" : "income", account, amount: amt, desc: person ? r.desc.replace(/^Ditransfer ke /i, "") : r.desc, comment: person ? "" : comment, src: jr ? "both" : "gopay", person: !!person };
    if (account === "Jago" && jg && !jr) e.flags.push("Not in the Jago statement you gave (maybe another pocket)");
    e.sub = person ? null : subOf(e);
    push(e);
  });
  // Jago rows that are not the Jago side of a GoPay line
  const jrows = jg ? jg.rows : [], consumedRefund = new Set();
  jrows.forEach((r, i) => {
    if (usedJago.has(r)) return;
    const amt = Math.abs(r.amount), out = r.amount < 0, who = `${r.src} ${r.src2}`.trim();
    if (/Pocket Money|Movement between Pockets/i.test(r.type)) return push({ id: r.ref, date: r.date, time: r.time, kind: "ignore", account: "Jago", amount: amt, desc: "Move between your Jago pockets", reason: "pocket", src: "jago" });
    if (/Transfer Fee$/i.test(r.type) || /^Outgoing Transfer Fee/i.test(r.src)) { const prev = [...events].reverse().find((e) => e.src === "jago" && e.transfer && e.kind !== "ignore") || [...events].reverse().find((e) => e.src === "jago" && e.kind !== "ignore"); if (prev) { prev.fee = (prev.fee || 0) + amt; if (prev.transfer) prev.transfer.fee = prev.fee; } return; }
    if (/Cash Withdrawal/i.test(r.type)) return push({ id: r.ref, date: r.date, time: r.time, kind: "transfer", account: "Jago", amount: amt, desc: "Cash withdrawal", transfer: { from: "Jago", to: "Cash", fee: 0 }, src: "jago" });
    if (/^QRD01-R/i.test(r.type)) { const m = jrows.slice(0, i).reverse().find((x) => /QRIS Payment/i.test(x.type) && -x.amount === r.amount && x.src === r.src && !consumedRefund.has(x)); if (m) { consumedRefund.add(m); const ev = events.find((e) => e.id === m.ref); if (ev) { ev.kind = "ignore"; ev.reason = "reversed"; ev.desc += " (paid, then reversed)"; } } return push({ id: r.ref, date: r.date, time: r.time, kind: "ignore", account: "Jago", amount: amt, desc: `Reversal from ${r.src}`, reason: "reversal", src: "jago" }); }
    const rule = /Transfer|Top Up Wallet/i.test(r.type) ? rules.find((x) => x.test(r)) : null;
    if (rule) return push({ id: r.ref, date: r.date, time: r.time, kind: "transfer", account: "Jago", amount: amt, desc: `${out ? "To" : "From"} ${rule.other}`, comment: r.notes, transfer: out ? { from: "Jago", to: rule.other, fee: 0 } : { from: rule.other, to: "Jago", fee: 0 }, src: "jago" });
    const e = { flags: [], id: r.ref, date: r.date, time: r.time, kind: out ? "expense" : "income", account: "Jago", amount: amt, desc: r.src, comment: r.notes, src: "jago", person: /Transfer|Top Up Wallet/i.test(r.type) };
    if (/APPLE\.COM|ITUNES/i.test(r.src)) e.sub = "Digital Services";
    else if (!out && /hadiah|kado|gift|angpau|ampao/i.test(r.notes)) e.sub = "Gift/Hibah";
    else if (!e.person) e.sub = subOf(e);
    if (/Payment with Jago Pay/i.test(r.type)) { e.desc = cleanNote(r.notes) || "GoPay payment"; e.flags.push("GoPay payment with no GoPay line in the file you gave"); e.sub = subOf(e); }
    push(e);
  });
  events.forEach((e) => { if (e.kind === "expense" && e.sub == null && !e.person && !e.sub) e.sub = null; });
  return events.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}

// Compares events with ledger entries (the list from /api/ledger). Returns what is already logged, what is missing, and what the statement does not show.
export function matchLedger(events, entries, accountNames = ["Jago", "Gopay"]) {
  const used = new Set(), matched = [], missing = [], ignored = [], dd = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400000;
  for (const e of events) {
    if (e.kind === "ignore") { ignored.push(e); continue; }
    const hit = entries.find((x) => !used.has(x) && dd(x.date, e.date) <= 2 && Math.abs(x.amount - e.amount) < 1 &&
      (e.kind === "transfer" ? x.kind === "transfer" && x.from === e.transfer.from && x.to === e.transfer.to : x.kind === e.kind && x.account === e.account));
    if (hit) { used.add(hit); matched.push({ event: e, entry: hit }); } else missing.push(e);
  }
  const lo = events.length ? events.reduce((m, e) => (e.date < m ? e.date : m), events[0].date) : null, hi = events.length ? events.reduce((m, e) => (e.date > m ? e.date : m), events[0].date) : null;
  const extra = entries.filter((x) => !used.has(x) && lo && x.date >= lo && x.date <= hi && (x.kind === "transfer" ? accountNames.includes(x.from) || accountNames.includes(x.to) : accountNames.includes(x.account)) && !(x.tags || []).includes("transfer-fee"));
  return { matched, missing, ignored, extra };
}
