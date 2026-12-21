// Month-end close: checks, reconciliation, ticks, closing, reopening and the closed-month lock. Run: node test/close.test.mjs
import crypto from "node:crypto";
import { onRequestGet as closeGet, onRequestPost as closePost } from "../functions/api/close.js";
import { onRequestPost as expPost, onRequestPatch as expPatch, onRequestDelete as expDelete } from "../functions/api/expenses.js";
import { onRequestPost as trPost, onRequestPatch as trPatch, onRequestDelete as trDelete } from "../functions/api/transfers.js";
import { onRequestPost as restorePost } from "../functions/api/restore.js";

const BOT = "123456:TESTTOKEN";
const env = { TELEGRAM_BOT_TOKEN: BOT, SUPABASE_URL: "http://sb", SUPABASE_SECRET_KEY: "k", NOTIFY_CHAT_ID: "-100", MINI_APP_LINK: "https://t.me/b/a" };
function initData() {
  const p = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify({ id: 7, first_name: "Dheny" }) });
  const dcs = [...p.entries()].map(([k, v]) => `${k}=${v}`).sort().join("\n");
  const secret = crypto.createHmac("sha256", "WebAppData").update(BOT).digest();
  p.set("hash", crypto.createHmac("sha256", secret).update(dcs).digest("hex")); return p.toString();
}
const hdr = { "X-Telegram-Init-Data": initData() };
let db, sent, nextId, missing, tick = 0;
const E = (id, date, cat, sub, acc, amount, extra = {}) => ({ id, expense_date: date, expense_time: "12:00", category_id: cat, subcategory_id: sub, account_id: acc, amount, description: "", tags: [], used_by_ids: [], txn_no: "2610" + String(id).padStart(4, "0"), ...extra });
const S = (date, name, cls, acc, idr, native = null, cur = "IDR", fx = 1, val = date) => ({ snapshot_date: date, platform: "x", name, class: cls, currency: cur, value_native: native ?? idr, idr_value: idr, fx_rate: fx, valuation_date: val, logger_account: acc });
const reset = () => {
  nextId = { expense_ledger: 100, transfers: 10, deleted_entries: 1, month_close: 1 }; sent = []; missing = new Set();
  db = {
    expense_categories: [{ id: 1, name: "Active Income", type: "income" }, { id: 2, name: "Debt Repayment", type: "income" }, { id: 13, name: "Meals", type: "expense" }, { id: 15, name: "Financial Obligations", type: "expense" }, { id: 20, name: "Others", type: "expense" }],
    expense_subcategories: [{ id: 17, name: "Routine Base Pay", category_id: 1 }, { id: 50, name: "Dining & Meals", category_id: 13 }, { id: 33, name: "Debt & Financing", category_id: 15 }, { id: 36, name: "Taxes & Fees", category_id: 15 }, { id: 70, name: "Other Deductions", category_id: 20 }],
    payment_accounts: [{ id: 1, name: "Jago", currency: "IDR", account_type: "spending" }, { id: 2, name: "Stockbit", currency: "IDR", account_type: "investment" }, { id: 3, name: "DBS USD Account", currency: "USD", account_type: "savings" }],
    spenders: [{ id: 1, name: "Dheny" }], tags: [], deleted_entries: [], month_close: [],
    budgets: [{ year: 2026, month: 10, planned_amount: 100 }],
    expense_ledger: [
      E(1, "2026-10-03", 13, 50, 1, 45000),                       // before the opening snapshot: not part of the movement
      E(2, "2026-10-10", 13, 50, 1, 100000),
      E(3, "2026-10-25", 1, 17, 1, 50000000, { description: "payslip" }),
      E(4, "2026-10-25", 15, 33, 1, 8015682, { description: "mortgage" }),
      E(5, "2026-10-26", 15, 36, 1, 6500, { description: "Transfer fee T2610001", tags: ["transfer-fee"] }),
    ],
    transfers: [
      { id: 1, txn_no: "T2610001", transfer_date: "2026-10-26", transfer_time: "10:00", from_account_id: 1, to_account_id: 2, amount_out: 7000000, amount_in: 7000000, fee_amount: 6500, fee_ledger_id: 5, description: "contribution" },
      { id: 2, txn_no: "T2610002", transfer_date: "2026-10-27", transfer_time: "10:00", from_account_id: 1, to_account_id: 3, amount_out: 1780000, amount_in: 100, fee_amount: 0, fee_ledger_id: null, description: "usd" },
    ],
    asset_snapshots: [
      S("2026-10-07", "Jago", "Cash", "Jago", 20000000), S("2026-10-07", "Fund", "Investment", "Stockbit", 100000000), S("2026-10-07", "USD", "Cash", "DBS USD Account", 89000000, 5000, "USD", 17800),
      S("2026-10-31", "Jago", "Cash", "Jago", 20000000 + 50000000 - 8015682 - 100000 - 7000000 - 6500 - 1780000), S("2026-10-31", "Fund", "Investment", "Stockbit", 108000000), S("2026-10-31", "USD", "Cash", "DBS USD Account", 90780000, 5100, "USD", 17800),
    ],
  };
};
const ok = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { "Content-Type": "application/json" } });
const match = (row, key, expr) => { const m = /^(eq|gte|lte|gt|lt|in|neq|is)\.(.*)$/.exec(expr); if (!m) return true; const [, op, raw] = m, v = row[key];
  if (op === "eq") return String(v) === raw; if (op === "neq") return String(v) !== raw; if (op === "gte") return String(v) >= raw; if (op === "lte") return String(v) <= raw; if (op === "gt") return String(v) > raw; if (op === "lt") return String(v) < raw;
  if (op === "in") return raw.replace(/[()]/g, "").split(",").includes(String(v)); if (op === "is") return raw === "null" ? v === null || v === undefined : true; return true; };
globalThis.fetch = async (url, o = {}) => {
  url = String(url); const method = o.method || "GET"; const body = o.body && typeof o.body === "string" ? JSON.parse(o.body) : null;
  if (url.startsWith("https://api.telegram.org")) { sent.push(body); return ok({ ok: true }); }
  const [tbl, qs = ""] = url.replace("http://sb/rest/v1/", "").split("?");
  if (tbl === "rpc/next_txn_no") return ok("26100099");
  const t = db[tbl]; if (!t || missing.has(tbl)) return ok({ message: "no table " + tbl }, 404);
  const params = qs.split("&").filter(Boolean).map((p) => { const i = p.indexOf("="); return [decodeURIComponent(p.slice(0, i)), decodeURIComponent(p.slice(i + 1))]; });
  const filters = params.filter(([k]) => !["select", "order", "limit", "offset"].includes(k)); const hit = (r) => filters.every(([k, e]) => match(r, k, e));
  if (method === "GET") { const off = Number(params.find(([k]) => k === "offset")?.[1] || 0), lim = Number(params.find(([k]) => k === "limit")?.[1] || 1000); return ok(t.filter(hit).slice(off, off + lim).map((r) => ({ ...r }))); }
  if (method === "POST") { const arr = Array.isArray(body) ? body : [body]; if (arr.some((b) => b.id !== undefined && t.some((x) => x.id === b.id))) return ok({ message: "duplicate key" }, 409);
    const out = arr.map((b) => { const r = { id: nextId[tbl] ? nextId[tbl]++ : undefined, ...b }; if (tbl === "deleted_entries" && !r.deleted_at) r.deleted_at = new Date(Date.now() + tick++).toISOString(); t.push(r); return r; }); return ok(out); }
  if (method === "PATCH") { const rows = t.filter(hit); rows.forEach((r) => Object.assign(r, body)); return ok(rows.map((r) => ({ ...r }))); }
  if (method === "DELETE") { db[tbl] = t.filter((r) => !hit(r)); return ok({}); }
  return ok({}, 405);
};
const call = (fn, qs, method, body) => fn({ request: new Request("http://x/api/x?" + qs, { method, headers: { ...hdr, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }), env });
const getClose = async (qs = "year=2026&month=10") => (await closeGet({ request: new Request("http://x/api/close?" + qs, { headers: hdr }), env })).json();
const post = async (b) => { const r = await call(closePost, "", "POST", { year: 2026, month: 10, ...b }); return { status: r.status, data: await r.json() }; };
const by = (d, id) => d.checks.find((c) => c.id === id);
let pass = 0, fail = 0; const check = (n, c, x = "") => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + n + (c ? "" : "  " + JSON.stringify(x))); };
const tickAll = async () => { for (const id of ["m1", "m2", "m3", "m4", "m5", "m6", "m7"]) await post({ action: "tick", id, value: true }); };

// ---- checks on a good month
reset(); let r = await closeGet({ request: new Request("http://x/api/close?year=2026&month=10"), env }); check("close: auth required", r.status === 401);
let d = await getClose();
check("close: every automatic check passes on a clean month", d.checks.filter((c) => c.blocking).every((c) => c.state === "pass"), d.checks.map((c) => c.id + ":" + c.state));
check("close: salary, mortgage and contribution are recognised", by(d, "salary").state === "pass" && by(d, "mortgage").state === "pass" && by(d, "contrib").state === "pass" && by(d, "fees").state === "pass", d.checks);
check("close: reconciliation uses the opening snapshot and only the movement after it", d.recon.opening_date === "2026-10-07" && d.recon.closing_date === "2026-10-31" && d.recon.from === "2026-10-08", d.recon);
const jago = d.recon.rows.find((x) => x.account === "Jago"), stock = d.recon.rows.find((x) => x.account === "Stockbit"), usd = d.recon.rows.find((x) => x.account === "DBS USD Account");
check("close: Jago opening plus movement equals closing", jago.state === "pass" && jago.diff === 0 && jago.inflow === 50000000 && jago.outflow === 8015682 + 100000 + 7000000 + 6500 + 1780000, jago);
check("close: an investment account is information, not a strict match", stock.state === "info" && stock.diff === 1000000 && stock.strict === false, stock);
check("close: a USD account reconciles in dollars", usd.state === "info" && usd.expected === 5100 && usd.diff === 0, usd);
check("close: not ready until the manual list is ticked", d.ready === false && d.manual.length === 7 && d.manual.every((m) => !m.done) && d.status === "open", d.ready);

// ---- things that go wrong
reset(); db.asset_snapshots.find((x) => x.snapshot_date === "2026-10-31" && x.name === "Jago").idr_value += 25000; d = await getClose();
check("close: a wrong balance fails the reconciliation and blocks closing", by(d, "recon").state === "fail" && by(d, "recon").blocking && /Jago differs by Rp 25\.000/.test(by(d, "recon").detail) && d.blocking_open.includes("recon"), by(d, "recon"));
reset(); db.asset_snapshots.find((x) => x.snapshot_date === "2026-10-31" && x.name === "Jago").idr_value += 900; d = await getClose(); check("close: a difference inside the tolerance passes", by(d, "recon").state === "pass");
reset(); db.asset_snapshots = db.asset_snapshots.filter((x) => x.snapshot_date !== "2026-10-31"); d = await getClose();
check("close: no month-end snapshot blocks closing", by(d, "snapshot").state === "fail" && by(d, "valued").state === "skip" && by(d, "recon").state === "skip" && /31 Oct 2026/.test(by(d, "snapshot").detail) && /7 Oct 2026/.test(by(d, "snapshot").detail), by(d, "snapshot"));
reset(); db.asset_snapshots.find((x) => x.snapshot_date === "2026-10-31" && x.name === "USD").valuation_date = "2026-10-30"; d = await getClose(); check("close: a row valued on another day fails", by(d, "valued").state === "fail" && /1 row/.test(by(d, "valued").detail), by(d, "valued"));
// v2.8.1 Phase B: Close asks only about lines whose own rhythm says they are overdue.
reset(); db.asset_registry = [{ platform: "x", name: "Jago", update_mode: "ledger", stale_after_days: 31, is_active: true }, { platform: "x", name: "Fund", update_mode: "priced", stale_after_days: 31, is_active: true }, { platform: "x", name: "USD", update_mode: "monthly", stale_after_days: 31, is_active: true }];
{ const r31 = (n) => db.asset_snapshots.find((x) => x.snapshot_date === "2026-10-31" && x.name === n);
  r31("Jago").valuation_date = "2026-10-05"; r31("Fund").valuation_date = "2026-11-02"; r31("USD").valuation_date = "2026-10-31";
  d = await getClose(); check("close: lines valued inside their own rhythm, or typed afterwards, pass", by(d, "valued").state === "pass", by(d, "valued"));
  r31("Fund").valuation_date = "2026-08-01"; d = await getClose(); check("close: a line past its rhythm is named", by(d, "valued").state === "fail" && /Fund/.test(by(d, "valued").detail) && !/Jago/.test(by(d, "valued").detail), by(d, "valued"));
  db.asset_registry.find((g) => g.name === "Fund").update_mode = "calculated"; d = await getClose(); check("close: a calculated line is carried and never blocks", by(d, "valued").state === "pass", by(d, "valued"));
  db.asset_registry.find((g) => g.name === "Fund").update_mode = "priced"; db.asset_registry = db.asset_registry.filter((g) => g.name !== "Fund"); d = await getClose(); check("close: a line outside the registry still has to be valued on the date", by(d, "valued").state === "fail", by(d, "valued")); }
reset(); db.asset_snapshots.find((x) => x.snapshot_date === "2026-10-31" && x.name === "USD").fx_rate = 0; d = await getClose(); check("close: a foreign row without a rate fails", by(d, "valued").state === "fail" && /1 foreign/.test(by(d, "valued").detail));
reset(); missing.add("asset_snapshots"); d = await getClose(); check("close: a missing snapshot table is explained", by(d, "snapshot").state === "fail" && /migration_v6/.test(by(d, "snapshot").fix));
reset(); db.expense_ledger = db.expense_ledger.filter((x) => x.id !== 3); d = await getClose(); check("close: no salary fails", by(d, "salary").state === "fail" && by(d, "salary").blocking);
reset(); db.expense_ledger = db.expense_ledger.filter((x) => x.id !== 4); d = await getClose(); check("close: no mortgage entry fails", by(d, "mortgage").state === "fail");
reset(); db.transfers[0].fee_ledger_id = null; d = await getClose(); check("close: a fee that is not booked fails", by(d, "fees").state === "fail" && /1 transfer/.test(by(d, "fees").detail));
reset(); db.transfers = db.transfers.filter((x) => x.id !== 1); d = await getClose(); check("close: below the contribution floor is a warning, not a block", by(d, "contrib").state === "warn" && by(d, "contrib").blocking === false, by(d, "contrib"));
reset(); db.expense_ledger.push(E(9, "2026-10-12", 20, 70, 1, 5000), E(10, "2026-10-10", 13, 50, 1, 100000)); d = await getClose();
check("close: Others entries and possible duplicates are warnings", by(d, "others").state === "warn" && /1 entries/.test(by(d, "others").detail) && by(d, "dupes").state === "warn" && by(d, "dupes").blocking === false, [by(d, "others"), by(d, "dupes")]);
check("close: days with no entries are listed", by(d, "gaps").state === "warn" && /No entries on 1, 2, 4/.test(by(d, "gaps").detail), by(d, "gaps"));
reset(); db.budgets = []; d = await getClose(); check("close: no budget for the month is a warning", by(d, "plan").state === "warn");

// ---- ticks, closing, reopening
reset(); missing.add("month_close"); d = await getClose(); let p = await post({ action: "tick", id: "m1", value: true });
check("close: without the migration the checks still show and ticking is refused", d.available === false && p.status === 409 && /migration_v8/.test(p.data.error), p);
reset(); p = await post({ action: "tick", id: "m1", value: true });
check("tick: saved and returned", p.status === 200 && p.data.manual.find((m) => m.id === "m1").done === true && db.month_close.length === 1 && db.month_close[0].ticks.m1 === true, p.data.manual);
p = await post({ action: "tick", id: "zz", value: true }); check("tick: unknown item rejected", p.status === 400);
p = await post({ action: "tick", id: "m1", value: false }); check("tick: can be unticked", p.data.manual.find((m) => m.id === "m1").done === false);
p = await post({ action: "notes", notes: "Entertainment up after the trip" }); check("notes: saved", p.data.notes === "Entertainment up after the trip");
p = await post({ action: "close" }); check("closing: refused while the list is incomplete, and says what is open", p.status === 409 && p.data.manual_open.length === 7 && db.month_close[0].status !== "closed", p);
await tickAll(); db.asset_snapshots.find((x) => x.snapshot_date === "2026-10-31" && x.name === "Jago").idr_value += 25000;
p = await post({ action: "close" }); check("closing: refused while a blocking check fails", p.status === 409 && p.data.blocking_open.includes("recon"), p.data);
db.asset_snapshots.find((x) => x.snapshot_date === "2026-10-31" && x.name === "Jago").idr_value -= 25000;
p = await post({ action: "close" });
check("closing: allowed when every check and tick is done, and the group is told", p.status === 200 && p.data.status === "closed" && p.data.closed_by === "Dheny" && db.month_close[0].status === "closed" && sent.some((m) => m.text.includes("MONTH CLOSED")), p.data.status);
p = await post({ action: "tick", id: "m1", value: false }); check("a closed month's checklist cannot change", p.status === 409);
p = await post({ action: "close" }); check("closing twice is refused", p.status === 409);

// ---- lock
const exp = (date, extra = {}) => ({ expense_date: date, expense_time: "12:00", category_id: 13, subcategory_id: 50, account_id: 1, used_by_ids: [1], amount: 12000, description: "x", tags: [], ...extra });
r = await call(expPost, "", "POST", exp("2026-10-12")); check("lock: adding an entry to a closed month is refused", r.status === 409 && /Oct 2026 is closed/.test((await r.json()).error));
r = await call(expPatch, "id=2", "PATCH", exp("2026-10-10")); check("lock: editing an entry of a closed month is refused", r.status === 409);
r = await call(expPatch, "id=2", "PATCH", exp("2026-11-02")); check("lock: moving an entry out of a closed month is refused", r.status === 409);
r = await call(expDelete, "id=2", "DELETE", null); check("lock: deleting an entry of a closed month is refused", r.status === 409 && db.expense_ledger.some((x) => x.id === 2));
r = await call(trDelete, "id=2", "DELETE", null); check("lock: deleting a transfer of a closed month is refused", r.status === 409 && db.transfers.some((x) => x.id === 2));
r = await call(trPatch, "id=2", "PATCH", { transfer_date: "2026-10-27", from_account_id: 1, to_account_id: 3, amount_out: 1780000, amount_in: 100 }); check("lock: editing a transfer of a closed month is refused", r.status === 409);
r = await call(trPost, "", "POST", { transfer_date: "2026-10-28", from_account_id: 1, to_account_id: 2, amount_out: 1000 }); check("lock: adding a transfer to a closed month is refused", r.status === 409);
r = await call(expPost, "", "POST", exp("2026-11-02")); check("lock: another month is still open for entries", r.status === 200);
db.deleted_entries.push({ id: 50, kind: "expense", original_id: 99, snapshot: E(99, "2026-10-15", 13, 50, 1, 777), deleted_by: 7, deleted_at: new Date().toISOString() });
r = await call(restorePost, "id=50", "POST", null); check("lock: restoring an entry into a closed month is refused", r.status === 409 && !db.expense_ledger.some((x) => x.id === 99));
p = await post({ action: "reopen" }); check("reopen: unlocks the month and tells the group", p.status === 200 && p.data.status === "open" && sent.some((m) => m.text.includes("MONTH REOPENED")), p.data.status);
r = await call(expPatch, "id=2", "PATCH", exp("2026-10-10")); check("lock: after reopening, edits work again", r.status === 200);
p = await post({ action: "reopen" }); check("reopen: only a closed month can be reopened", p.status === 409);
missing.add("month_close"); r = await call(expPost, "", "POST", exp("2026-10-12")); check("lock: fails open when the close table is missing", r.status === 200);
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
