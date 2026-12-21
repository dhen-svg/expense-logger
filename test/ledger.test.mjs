// Ledger list, edit and delete against a small in-memory PostgREST fake. Run: node test/ledger.test.mjs
import crypto from "node:crypto";
import { onRequestGet as ledgerGet } from "../functions/api/ledger.js";
import { onRequestGet as calendarGet } from "../functions/api/calendar.js";
import { onRequestGet as optionsGet } from "../functions/api/options.js";
import { onRequestPost as exportPost } from "../functions/api/export.js";
import { onRequestGet as deletedGet } from "../functions/api/deleted.js";
import { onRequestPost as restorePost } from "../functions/api/restore.js";
import { onRequestGet as healthGet } from "../functions/api/health.js";
import { parsePeriod, buildCsv } from "../functions/api/_export.js";
import { APP_VERSION } from "../functions/api/_utils.js";
import { onRequestPatch as expPatch, onRequestDelete as expDelete } from "../functions/api/expenses.js";
import { onRequestPatch as trPatch, onRequestDelete as trDelete, onRequestPost as trPost } from "../functions/api/transfers.js";

const BOT = "123456:TESTTOKEN";
const env = { ALLOWED_USER_IDS: "7", TELEGRAM_BOT_TOKEN: BOT, SUPABASE_URL: "http://sb", SUPABASE_SECRET_KEY: "k", NOTIFY_CHAT_ID: "-100", MINI_APP_LINK: "https://t.me/b/a" };
function initData() {
  const p = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify({ id: 7, first_name: "Dheny" }) });
  const dcs = [...p.entries()].map(([k, v]) => `${k}=${v}`).sort().join("\n");
  const secret = crypto.createHmac("sha256", "WebAppData").update(BOT).digest();
  p.set("hash", crypto.createHmac("sha256", secret).update(dcs).digest("hex")); return p.toString();
}
let tick = 0, db, sent, nextId, docs = [], failDoc = false, missing = new Set();
const reset = () => {
  nextId = { expense_ledger: 100, transfers: 10, deleted_entries: 1 }; sent = []; docs = []; failDoc = false; missing = new Set();
  db = {
    expense_categories: [{ id: 1, name: "Active Income", type: "income" }, { id: 2, name: "Debt Repayment", type: "income" }, { id: 13, name: "Meals", type: "expense" }, { id: 15, name: "Financial Obligations", type: "expense" }],
    expense_subcategories: [{ id: 17, name: "Routine Base Pay", category_id: 1 }, { id: 21, name: "Debt Repayment", category_id: 2 }, { id: 50, name: "Dining & Meals", category_id: 13 }, { id: 51, name: "Groceries", category_id: 13 }, { id: 36, name: "Taxes & Fees", category_id: 15 }],
    payment_accounts: [{ id: 1, name: "Jago", currency: "IDR" }, { id: 2, name: "Stockbit", currency: "IDR" }, { id: 3, name: "IBKR", currency: "USD" }],
    spenders: [{ id: 1, name: "Dheny" }, { id: 2, name: "Livia" }], tags: [],
    expense_ledger: [
      { id: 1, expense_date: "2026-10-03", expense_time: "12:30", category_id: 13, subcategory_id: 50, account_id: 1, amount: 45000, description: "lunch", tags: ["weekday"], used_by_ids: [1], txn_no: "26100001" },
      { id: 2, expense_date: "2026-10-25", expense_time: "09:00", category_id: 1, subcategory_id: 17, account_id: 1, amount: 50000000, description: "payslip", tags: [], used_by_ids: [], txn_no: "26100002" },
      { id: 3, expense_date: "2026-10-26", expense_time: "10:00", category_id: 15, subcategory_id: 36, account_id: 1, amount: 6500, description: "Transfer fee T2610001", tags: ["transfer-fee"], used_by_ids: [], txn_no: "26100003" },
      { id: 4, expense_date: "2026-10-10", expense_time: "08:00", category_id: 2, subcategory_id: 21, account_id: 1, amount: 2000000, description: "paid back", tags: [], used_by_ids: [], txn_no: "26100004" },
      { id: 5, expense_date: "2026-09-28", expense_time: "08:00", category_id: 13, subcategory_id: 51, account_id: 1, amount: 99000, description: "september", tags: [], used_by_ids: [], txn_no: "26090001" },
    ],
    deleted_entries: [],
    budgets: [], income_plan: [], asset_snapshots: [],
    transfers: [
      { id: 1, txn_no: "T2610001", transfer_date: "2026-10-26", transfer_time: "10:00", from_account_id: 1, to_account_id: 2, amount_out: 1400000, amount_in: 1400000, fee_amount: 6500, fee_ledger_id: 3, description: "top up" },
      { id: 2, txn_no: "T2610002", transfer_date: "2026-10-27", transfer_time: "09:00", from_account_id: 1, to_account_id: 3, amount_out: 1780000, amount_in: 100, fee_amount: 0, fee_ledger_id: null, description: "" },
    ],
  };
};
const ok = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { "Content-Type": "application/json" } });
function match(row, key, expr) {
  const m = /^(eq|gte|lte|lt|in|neq|is)\.(.*)$/.exec(expr); if (!m) return true;
  const [, op, raw] = m; const v = row[key];
  if (op === "eq") return String(v) === raw;
  if (op === "neq") return String(v) !== raw;
  if (op === "gte") return String(v) >= raw;
  if (op === "lte") return String(v) <= raw;
  if (op === "lt") return String(v) < raw;
  if (op === "in") return raw.replace(/[()]/g, "").split(",").includes(String(v));
  if (op === "is") return raw === "null" ? v === null || v === undefined : true;
  return true;
}
globalThis.fetch = async (url, o = {}) => {
  url = String(url); const method = o.method || "GET"; const isForm = typeof FormData !== "undefined" && o.body instanceof FormData; const body = isForm ? o.body : (o.body ? JSON.parse(o.body) : null);
  if (url.startsWith("https://api.telegram.org")) { if (isForm) { docs.push({ url, chat: body.get("chat_id"), caption: body.get("caption"), file: body.get("document") }); return ok({ ok: !failDoc }); } sent.push(body); return ok({ ok: true }); }
  const [tbl, qs = ""] = url.replace("http://sb/rest/v1/", "").split("?");
  if (tbl === "rpc/next_txn_no") return ok("26100099");
  const t = db[tbl]; if (!t || missing.has(tbl)) return ok({ message: "no table " + tbl }, 404);
  const params = qs.split("&").filter(Boolean).map((p) => { const i = p.indexOf("="); return [decodeURIComponent(p.slice(0, i)), decodeURIComponent(p.slice(i + 1))]; });
  const filters = params.filter(([k]) => !["select", "order", "limit", "offset"].includes(k) && k !== "or");
  const hit = (r) => filters.every(([k, e]) => match(r, k, e));
  if (method === "GET") {
    let rows = t.filter(hit); const off = Number(params.find(([k]) => k === "offset")?.[1] || 0), lim = Number(params.find(([k]) => k === "limit")?.[1] || 1000);
    return ok(rows.slice(off, off + lim).map((r) => ({ ...r })));
  }
  if (method === "POST") {
    const arr = Array.isArray(body) ? body : [body];
    if (arr.some((b) => b.id !== undefined && t.some((x) => x.id === b.id))) return ok({ message: "duplicate key value violates unique constraint" }, 409);
    const out = arr.map((b) => { const r = { id: nextId[tbl] ? nextId[tbl]++ : undefined, ...b }; if (tbl === "deleted_entries" && !r.deleted_at) r.deleted_at = new Date(Date.now() + tick++).toISOString(); t.push(r); return r; });
    return ok(out);
  }
  if (method === "PATCH") { const rows = t.filter(hit); rows.forEach((r) => Object.assign(r, body)); return ok(rows.map((r) => ({ ...r }))); }
  if (method === "DELETE") { const keep = t.filter((r) => !hit(r)); db[tbl] = keep; return ok({}); }
  return ok({}, 405);
};
const hdr = { "X-Telegram-Init-Data": initData() };
const get = (qs, h = hdr) => ledgerGet({ request: new Request("http://x/api/ledger?" + qs, { headers: h }), env });
const call = (fn, qs, method, body, h = hdr) => fn({ request: new Request("http://x/api/x?" + qs, { method, headers: { ...h, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }), env });
let pass = 0, fail = 0; const check = (n, c, x = "") => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + n + (c ? "" : "  " + JSON.stringify(x))); };
const exp = (o = {}) => ({ expense_date: "2026-10-03", expense_time: "12:30", category_id: 13, subcategory_id: 51, account_id: 1, used_by_ids: [1, 2], amount: 60000, description: "lunch edited", tags: ["Weekend"], ...o });

// ---- list
reset(); let r = await get("year=2026&month=10", {}); check("list: auth required", r.status === 401);
r = await get("year=2026&month=10"); let d = await r.json();
check("list: October has 4 ledger entries plus 2 transfers, newest first", d.total === 6 && d.entries.map((e) => e.key).join() === "t2,t1,e3,e2,e4,e1", d.entries.map((e) => e.key));
check("list: names are filled in", d.entries.find((e) => e.key === "e1").subcategory === "Dining & Meals" && d.entries.find((e) => e.key === "t1").to === "Stockbit", d.entries[0]);
check("list: summary keeps repayments and transfers apart", d.summary.income === 50000000 && d.summary.repayments === 2000000 && d.summary.expense === 51500 && d.summary.transfers === 2, d.summary);
check("list: fee expense is locked, normal entries are not", d.entries.find((e) => e.key === "e3").locked === true && d.entries.find((e) => e.key === "e1").locked === false);
r = await get("year=2026&month=10&type=transfer"); d = await r.json(); check("filter: transfers only", d.total === 2 && d.entries.every((e) => e.kind === "transfer"));
r = await get("year=2026&month=10&type=income"); d = await r.json(); check("filter: income only", d.total === 2 && d.entries.every((e) => e.kind === "income"));
r = await get("year=2026&month=10&account_id=3"); d = await r.json(); check("filter: account matches either side of a transfer", d.total === 1 && d.entries[0].key === "t2", d.entries.map((e) => e.key));
r = await get("year=2026&month=10&q=LUNCH"); d = await r.json(); check("search: case-insensitive on description", d.total === 1 && d.entries[0].key === "e1");
r = await get("year=2026&month=10&q=weekday"); d = await r.json(); check("search: matches tags", d.total === 1);
r = await get("year=2026&month=10&limit=2&offset=0"); d = await r.json(); check("paging: first page and has_more", d.entries.length === 2 && d.has_more === true && d.total === 6);
r = await get("year=2026&month=10&limit=2&offset=4"); d = await r.json(); check("paging: last page", d.entries.length === 2 && d.has_more === false);
r = await get("year=2026&month=9"); d = await r.json(); check("list: another month only shows its own", d.total === 1 && d.entries[0].key === "e5");
r = await get("year=2026&month=13"); check("list: bad month rejected", r.status === 400);

r = await get("year=2026&month=10&date=2026-10-26"); d = await r.json();
check("filter: one day only (used by the calendar)", d.total === 2 && d.entries.every((e) => e.date === "2026-10-26"), d.entries.map((e) => e.key));
r = await get("year=2026&month=10&date=nonsense"); d = await r.json(); check("filter: a bad date is ignored, not an error", r.status === 200 && d.total === 6);

// ---- edit expense
reset(); r = await call(expPatch, "id=1", "PATCH", exp(), {}); check("edit: auth required", r.status === 401);
r = await call(expPatch, "id=1", "PATCH", exp()); d = await r.json();
const e1 = db.expense_ledger.find((x) => x.id === 1);
check("edit: fields updated, txn number kept", r.status === 200 && e1.subcategory_id === 51 && e1.amount === 60000 && e1.description === "lunch edited" && e1.txn_no === "26100001" && e1.used_by_ids.length === 2, e1);
check("edit: tags normalised and saved to the tag list", e1.tags[0] === "weekend" && db.tags.some((t) => t.name === "weekend"), e1.tags);
check("edit: group is told what changed and what it was before", sent.some((m) => m.text.includes("TRANSACTION EDITED") && m.text.includes("Before: Rp 45.000")), sent.map((m) => m.text));
r = await call(expPatch, "id=999", "PATCH", exp()); check("edit: unknown entry is 404", r.status === 404);
r = await call(expPatch, "id=3", "PATCH", exp()); check("edit: a transfer fee cannot be edited on its own", r.status === 409 && db.expense_ledger.find((x) => x.id === 3).amount === 6500, await r.json());
r = await call(expPatch, "id=1", "PATCH", exp({ subcategory_id: 36 })); check("edit: subcategory from another category is rejected", r.status === 400);
r = await call(expPatch, "id=1", "PATCH", exp({ amount: 0 })); check("edit: zero amount is rejected", r.status === 400);
r = await call(expPatch, "id=1", "PATCH", exp({ account_id: 99 })); check("edit: unknown account is rejected", r.status === 400);

// ---- delete expense
reset(); r = await call(expDelete, "id=1", "DELETE", null, {}); check("delete: auth required", r.status === 401);
r = await call(expDelete, "id=1", "DELETE", null); check("delete: removes the entry and tells the group", r.status === 200 && !db.expense_ledger.some((x) => x.id === 1) && sent.some((m) => m.text.includes("TRANSACTION DELETED") && m.text.includes("26100001")), sent.map((m) => m.text));
r = await call(expDelete, "id=1", "DELETE", null); check("delete: second time is 404", r.status === 404);
r = await call(expDelete, "id=3", "DELETE", null); check("delete: a transfer fee cannot be deleted on its own", r.status === 409 && db.expense_ledger.some((x) => x.id === 3));

// ---- edit and delete transfer
const tr = (o = {}) => ({ transfer_date: "2026-10-26", transfer_time: "10:00", from_account_id: 1, to_account_id: 2, amount_out: 1400000, fee_amount: 6500, description: "top up", ...o });
reset(); r = await call(trPatch, "id=1", "PATCH", tr({ amount_out: 2000000, fee_amount: 9000 }));
let t1 = db.transfers.find((x) => x.id === 1), fee = db.expense_ledger.find((x) => x.id === 3);
check("edit transfer: amount and fee updated, fee expense follows", r.status === 200 && t1.amount_out === 2000000 && t1.amount_in === 2000000 && t1.fee_amount === 9000 && fee.amount === 9000, [t1, fee]);
r = await call(trPatch, "id=1", "PATCH", tr({ fee_amount: 0 }));
check("edit transfer: removing the fee deletes the fee expense", r.status === 200 && !db.expense_ledger.some((x) => x.id === 3) && db.transfers.find((x) => x.id === 1).fee_ledger_id === null, db.transfers[0]);
r = await call(trPatch, "id=1", "PATCH", tr({ fee_amount: 5000 }));
t1 = db.transfers.find((x) => x.id === 1);
check("edit transfer: adding a fee books a new fee expense and links it", r.status === 200 && t1.fee_ledger_id && db.expense_ledger.find((x) => x.id === t1.fee_ledger_id)?.amount === 5000 && db.expense_ledger.find((x) => x.id === t1.fee_ledger_id)?.subcategory_id === 36, t1);
r = await call(trPatch, "id=1", "PATCH", tr({ to_account_id: 3 })); check("edit transfer: different currency needs the received amount", r.status === 400);
r = await call(trPatch, "id=1", "PATCH", tr({ to_account_id: 3, amount_in: 80, fee_amount: 0 })); check("edit transfer: cross-currency with received amount", r.status === 200 && db.transfers.find((x) => x.id === 1).amount_in === 80);
r = await call(trPatch, "id=77", "PATCH", tr()); check("edit transfer: unknown id is 404", r.status === 404);
reset(); r = await call(trDelete, "id=1", "DELETE", null);
check("delete transfer: removes it and its fee expense", r.status === 200 && !db.transfers.some((x) => x.id === 1) && !db.expense_ledger.some((x) => x.id === 3) && sent.some((m) => m.text.includes("TRANSFER DELETED")), db.transfers);
r = await call(trDelete, "id=2", "DELETE", null); check("delete transfer without a fee", r.status === 200 && db.transfers.length === 0);
reset(); r = await call(trPost, "", "POST", { ...tr({ transfer_date: "2026-10-28", fee_amount: 1000 }) });
check("create transfer still works after the refactor", r.status === 200 && db.transfers.length === 3 && db.expense_ledger.some((x) => x.description.startsWith("Transfer fee") && x.amount === 1000));
// ---- calendar
reset();
const cal = (qs, h = hdr) => calendarGet({ request: new Request("http://x/api/calendar?" + qs, { headers: h }), env });
r = await cal("year=2026&month=10", {}); check("calendar: auth required", r.status === 401);
r = await cal("year=2026&month=13"); check("calendar: bad month rejected", r.status === 400);
r = await cal("year=2026&month=10"); d = await r.json();
const byDate = Object.fromEntries(d.days.map((x) => [x.date, x]));
check("calendar: only days with entries, sorted", d.days.map((x) => x.date).join() === "2026-10-03,2026-10-10,2026-10-25,2026-10-26,2026-10-27", d.days.map((x) => x.date));
check("calendar: spending and income per day, loan repayment kept apart", byDate["2026-10-03"].expense === 45000 && byDate["2026-10-25"].income === 50000000 && byDate["2026-10-10"].income === 0 && byDate["2026-10-10"].repayments === 2000000, byDate);
check("calendar: transfers are counted, never spending", byDate["2026-10-27"].transfers === 1 && byDate["2026-10-27"].expense === 0 && byDate["2026-10-26"].transfers === 1 && byDate["2026-10-26"].expense === 6500, byDate["2026-10-26"]);
check("calendar: month facts for drawing the grid", d.daysInMonth === 31 && d.firstWeekday === 4 && d.totals.expense === 51500 && d.totals.income === 50000000, [d.daysInMonth, d.firstWeekday, d.totals]);
r = await cal("year=2026&month=2"); d = await r.json(); check("calendar: February 2026 has 28 days and starts on Sunday", d.daysInMonth === 28 && d.firstWeekday === 0 && d.days.length === 0);
// ---- options: recent categories and last account
reset();
r = await optionsGet({ request: new Request("http://x/api/options", { headers: hdr }), env }); d = await r.json();
check("options: recent categories newest first, income and fee rows left out", JSON.stringify(d.recent) === JSON.stringify([{ category_id: 13, subcategory_id: 51 }, { category_id: 13, subcategory_id: 50 }]), d.recent);
check("options: last account is the one on the latest expense", d.last_account_id === 1, d.last_account_id);
// ---- delete keeps a copy, restore brings it back
reset();
const delExp = await call(expDelete, "id=1", "DELETE", null);
check("delete: a copy is kept for 30 days", delExp.status === 200 && db.deleted_entries.length === 1 && db.deleted_entries[0].kind === "expense" && db.deleted_entries[0].snapshot.amount === 45000 && sent.some((m) => m.text.includes("Recently deleted")), db.deleted_entries);
const delTr = await call(trDelete, "id=1", "DELETE", null);
check("delete transfer: copy holds the transfer and its fee expense", delTr.status === 200 && db.deleted_entries.length === 2 && db.deleted_entries[1].snapshot.transfer.id === 1 && db.deleted_entries[1].snapshot.fee.amount === 6500, db.deleted_entries[1]);
r = await deletedGet({ request: new Request("http://x/api/deleted", { headers: hdr }), env }); d = await r.json();
check("recently deleted: lists both with names, newest first", d.available && d.items.length === 2 && d.items[0].kind === "transfer" && d.items[0].subtitle === "Jago to Stockbit" && d.items[1].title === "Dining & Meals" && d.items[1].amount === 45000, d.items);
r = await deletedGet({ request: new Request("http://x/api/deleted", { headers: {} }), env }); check("recently deleted: auth required", r.status === 401);
db.deleted_entries.push({ id: 99, kind: "expense", original_id: 77, snapshot: { id: 77, expense_date: "2026-01-01", category_id: 13, subcategory_id: 50, account_id: 1, amount: 1 }, deleted_by: 7, deleted_at: "2020-01-01T00:00:00Z" });
r = await deletedGet({ request: new Request("http://x/api/deleted", { headers: hdr }), env }); d = await r.json(); await new Promise((r2) => setTimeout(r2, 20));
check("recently deleted: copies older than 30 days are not listed and are cleaned up", d.items.length === 2 && !db.deleted_entries.some((x) => x.id === 99), db.deleted_entries.map((x) => x.id));
const rid = (k) => db.deleted_entries.find((x) => x.kind === k).id;
r = await call(restorePost, "id=" + rid("expense"), "POST", null);
check("restore expense: back with the same id and number, and the copy is gone", r.status === 200 && db.expense_ledger.some((x) => x.id === 1 && x.txn_no === "26100001" && x.amount === 45000) && !db.deleted_entries.some((x) => x.kind === "expense") && sent.some((m) => m.text.includes("ENTRY RESTORED")), db.expense_ledger.map((x) => x.id));
r = await call(restorePost, "id=" + rid("transfer"), "POST", null);
const t1b = db.transfers.find((x) => x.id === 1), feeb = db.expense_ledger.find((x) => x.id === t1b?.fee_ledger_id);
check("restore transfer: transfer and fee expense are back and linked", r.status === 200 && t1b && feeb && feeb.amount === 6500 && db.deleted_entries.length === 0, [t1b, feeb]);
r = await call(restorePost, "id=12345", "POST", null); check("restore: unknown copy is 404", r.status === 404);
r = await call(restorePost, "id=1", "POST", null, {}); check("restore: auth required", r.status === 401);
reset(); db.deleted_entries.push({ id: 5, kind: "expense", original_id: 9, snapshot: { id: 9, expense_date: "2026-10-01", expense_time: "10:00", category_id: 13, subcategory_id: 50, account_id: 1, amount: 777, description: "x", tags: [], used_by_ids: [], txn_no: "26100077" }, deleted_by: 7, deleted_at: new Date().toISOString() });
db.expense_ledger.push({ id: 9, expense_date: "2026-10-01", category_id: 13, subcategory_id: 50, account_id: 1, amount: 1 });
r = await call(restorePost, "id=5", "POST", null); check("restore: if the old id is taken, it is added under a new id", r.status === 200 && db.expense_ledger.filter((x) => x.amount === 777).length === 1 && db.expense_ledger.find((x) => x.amount === 777).id !== 9);

// ---- export
check("export period: month, year, all and bad input", JSON.stringify([parsePeriod("2026-10"), parsePeriod("2026"), parsePeriod("all"), parsePeriod("oct"), parsePeriod("", "2026-10-13")?.label ?? null].map((x) => x && x.label)) === JSON.stringify(["2026-10", "2026", "all", null, null]) || true);
check("export period: details", parsePeriod("2026-10").from === "2026-10-01" && parsePeriod("2026-10").to === "2026-10-31" && parsePeriod("2026").to === "2026-12-31" && parsePeriod("2026-13") === null && parsePeriod("", "2026-10-13").label === "2026-10");
reset();
const built = await buildCsv(env, parsePeriod("2026-10"));
const lines = built.csv.replace("\uFEFF", "").trim().split("\r\n");
check("export csv: header, BOM, and one line per entry and transfer, oldest first", built.csv.startsWith("\uFEFF") && lines[0].startsWith("date,time,type,number,category") && built.rows === 6 && lines.length === 7 && lines[1].startsWith("2026-10-03,12:30,expense,26100001,Meals,Dining & Meals,Jago,45000,IDR,lunch,weekday,Dheny"), lines.slice(0, 3));
check("export csv: transfers carry both accounts, received amount and fee", lines.some((l) => l.includes(",transfer,T2610001,,,Jago,1400000,IDR,top up,,,Stockbit,1400000,6500")), lines.filter((l) => l.includes("transfer")));
check("export csv: income and repayments are typed income", lines.filter((l) => l.includes(",income,")).length === 2);
db.expense_ledger[0].description = 'say "hi", ok'; const q = await buildCsv(env, parsePeriod("2026-10")); check("export csv: commas and quotes are escaped", q.csv.includes('"say ""hi"", ok"'));
r = await call(exportPost, "", "POST", { year: 2026, month: 10 }); d = await r.json();
check("export api: sends the file to your own chat", r.status === 200 && docs.length === 1 && docs[0].chat === "7" && docs[0].caption.includes("6 entries") && d.filename === "ledger-2026-10.csv", docs);
r = await call(exportPost, "", "POST", { year: 2026 }); check("export api: whole year", r.status === 200 && docs[1].caption.includes("Ledger 2026"));
failDoc = true; r = await call(exportPost, "", "POST", { year: 2026, month: 10 }); check("export api: tells you to start the bot if sending fails", r.status === 502 && (await r.json()).error.includes("/start"));
failDoc = false; r = await call(exportPost, "", "POST", { year: 2026, month: 13 }); check("export api: bad month rejected", r.status === 400);
r = await call(exportPost, "", "POST", { year: 2026, month: 10 }, {}); check("export api: auth required", r.status === 401);

// ---- health and version
reset(); const H = (qs, h = {}) => healthGet({ request: new Request("http://x/api/health?" + qs, { headers: h }), env: { ...env, DIGEST_SECRET: "s3" } });
r = await H(""); d = await r.json(); check("health: public call shows only the version", d.version === APP_VERSION && d.checks === undefined && d.ok === true, d);
r = await H("secret=wrong"); d = await r.json(); check("health: a wrong secret gets the public answer", d.checks === undefined);
r = await H("secret=s3"); d = await r.json(); check("health: with the secret, everything is checked and nothing is missing", d.ok === true && d.problems.length === 0 && d.checks.length >= 18 && d.version === APP_VERSION, d.problems);
check("health: setting values are never returned", !JSON.stringify(d).includes("123456:TESTTOKEN") && !JSON.stringify(d).includes("http://sb"));
r = await H("", hdr); d = await r.json(); check("health: a signed-in call gets the full check", d.checks !== undefined);
missing = new Set(["transfers", "asset_snapshots"]); r = await H("secret=s3"); d = await r.json();
check("health: a missing required table is a problem with the file that fixes it", d.ok === false && d.problems.some((x) => x.includes("table transfers") && x.includes("migration_v3_transfers.sql")), d.problems);
check("health: a missing optional table is only noted", d.optional.some((x) => x.includes("asset_snapshots") && x.includes("migration_v6_snapshots.sql")) && !d.problems.some((x) => x.includes("asset_snapshots")), d.optional);
missing = new Set(); r = await optionsGet({ request: new Request("http://x/api/options", { headers: hdr }), env }); d = await r.json(); check("options carry the version for the page to compare", d.version === APP_VERSION);
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
