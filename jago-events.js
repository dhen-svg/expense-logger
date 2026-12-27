// Turns Jago statement lines into ledger events (expense, income, transfer or skip) and compares them with the ledger.
import { suggest } from "./suggest.js";
export const ACCOUNT = "Jago";
export const RDN_ACCOUNT = "Stockbit";   // the RDN pocket belongs to this account, not to Jago
// Your own accounts, so a move between them is never read as income. Edit this list, or pass your own.
export const DEFAULT_RULES = [
  { name: /^dhenycaturkristanto/, bank: /syariah/i, account: "Bank BSI Mudharabah" },
  { name: /^liviamaharani/, account: "Livia_Duit_temporary" },
];
const GIFT = /hadiah|kado|gift|angpau|ampao/i;
export function buildEvents(rows, rules = DEFAULT_RULES) {
  const events = [];
  rows.forEach((r) => {
    const amt = Math.abs(r.amount), out = r.amount < 0, p = r.party || {}, e = { key: r.key, date: r.date, time: r.time, amount: amt, comment: r.notes || "", desc: "", kind: out ? "expense" : "income", sub: null, row: r, flags: [] };
    const own = ["transfer_out", "transfer_in", "wallet_topup"].includes(r.kind) ? rules.find((x) => x.name.test(p.nameKey || "") && (!x.bank || x.bank.test(p.bank || ""))) : null;
    if (r.kind === "pocket") { e.kind = "skip"; e.reason = "Move between your Jago pockets"; e.desc = r.pocket || "Pocket"; }
    else if (r.kind === "fee") { e.kind = "expense"; e.desc = /Insufficient/i.test(r.type) ? "Insufficient funds fee" : "Transfer fee"; e.comment = ""; e.sub = "Taxes & Fees"; }
    else if (r.kind === "rdn") {
      if (/RDN/i.test(r.fromPocket || "")) { e.kind = "skip"; e.reason = "The Stockbit RDN side of a move to or from Jago (counted on the Main pocket line)"; e.desc = "RDN move"; }
      else { e.kind = "transfer"; e.desc = out ? "To " + RDN_ACCOUNT : "From " + RDN_ACCOUNT; e.from = out ? ACCOUNT : RDN_ACCOUNT; e.to = out ? RDN_ACCOUNT : ACCOUNT; e.comment = ""; }
    }
    else if (r.kind === "cash") { e.kind = "transfer"; e.desc = "Cash withdrawal"; e.from = ACCOUNT; e.to = "Cash"; e.comment = ""; }
    else if (r.kind === "reversal") {
      e.kind = "skip"; e.reason = "Reversal of a payment"; e.desc = p.name || "Reversal";
      const m = [...events].reverse().find((x) => x.row.kind === "qris" && x.amount === amt && x.row.party.name === p.name && x.kind !== "skip"); if (m) { m.kind = "skip"; m.reason = "Paid, then reversed"; }
    } else if (own) { e.kind = "transfer"; e.desc = (out ? "To " : "From ") + own.account; e.from = out ? ACCOUNT : own.account; e.to = out ? own.account : ACCOUNT; }
    else if (r.kind === "gopay") { e.desc = r.gopayNote || "GoPay payment"; e.comment = ""; e.sub = suggest(e.desc); }
    else if (r.kind === "qris" || r.kind === "card") { e.desc = p.name || p.line1 || r.type; e.sub = e.kind === "expense" ? (/APPLE\.COM|ITUNES/i.test(e.desc) ? "Digital Services" : suggest(`${e.desc} ${e.comment}`)) : null; }
    else { e.desc = p.name || p.line1 || r.type; e.sub = !out && GIFT.test(e.comment) ? "Gift/Hibah" : out ? suggest(e.comment) : null; }
    if (r.fromPocket && e.kind === "expense") e.pocket = r.fromPocket;   // the pocket that paid: a hint for the category
    events.push(e);
  });
  return events;
}
// Compares events with ledger entries from /api/ledger. A line is "in the ledger" when an unused entry has the same account, amount and a
// date within 2 days. Same-day matches are taken first, then the nearest day, so two equal amounts on different days pair up correctly.
// Each matched event gets e.match (the ledger entry). ledgerOnly lists the Jago entries in the statement's period that no line matched (jagoEntries is every Jago entry in the period, for re-pairing).
const isJago = (x) => (x.kind === "transfer" ? x.from === ACCOUNT || x.to === ACCOUNT : x.account === ACCOUNT);
const dayGap = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400000;
const same = (x, e) => Math.abs(x.amount - e.amount) < 1 && (e.kind === "transfer" ? x.kind === "transfer" && x.from === e.from && x.to === e.to : x.kind === e.kind && x.account === ACCOUNT);
export function matchLedger(events, entries) {
  const used = new Set(), skipped = [], todo = events.filter((e) => { if (e.kind === "skip") { skipped.push(e); return false; } e.match = null; return true; });
  for (const limit of [0, 1, 2]) for (const e of todo) {
    if (e.match) continue;
    const hit = entries.find((x) => !used.has(x) && dayGap(x.date, e.date) <= limit && same(x, e));
    if (hit) { used.add(hit); e.match = hit; }
  }
  const dates = events.map((e) => e.date).sort(), from = dates[0], to = dates[dates.length - 1];
  return { inLedger: todo.filter((e) => e.match).map((e) => ({ event: e, entry: e.match })), toAdd: todo.filter((e) => !e.match), skipped,
    ledgerOnly: entries.filter((x) => !used.has(x) && isJago(x) && x.date >= from && x.date <= to),
    jagoEntries: entries.filter((x) => isJago(x) && x.date >= from && x.date <= to) };
}
// A CSV from the reader (jago.js toCsv) back into rows, so a processed file can be loaded instead of the PDF.
export function parseCsv(text) {
  const rows = []; let row = [], cell = "", q = false; const s = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) { const c = s[i];
    if (q) { if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true; else if (c === ",") { row.push(cell); cell = ""; } else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; } else if (c !== "\r") cell += c; }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const head = rows.shift() || [];
  return rows.filter((r) => r.length > 1).map((r) => { const o = Object.fromEntries(head.map((h, i) => [h, r[i]]));
    const amount = (o.direction === "out" ? -1 : 1) * Number(o.amount), name = o.counterparty || "";
    return { key: o.row_key, date: o.date, time: o.time, kind: o.kind, type: o.type, amount, balance: Number(o.balance), notes: o.notes || "", pocket: o.pocket || "", gopayId: o.gopay_id, gopayNote: o.gopay_note || "", ref: o.row_key,
      party: { name, line1: name, nameKey: name.toLowerCase().replace(/[^a-z0-9]/g, ""), bank: o.bank || "", account: o.account_no || "" } }; });
}
