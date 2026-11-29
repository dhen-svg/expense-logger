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
let db, sent, nextId, missing, tick = 0, docs = [], failDocs = false;
const E = (id, date, cat, sub, acc, amount, extra = {}) => ({ id, expense_date: date, expense_time: "12:00", category_id: cat, subcategory_id: sub, account_id: acc, amount, description: "", tags: [], used_by_ids: [], txn_no: "2610" + String(id).padStart(4, "0"), ...extra });
const S = (date, name, cls, acc, idr, native = null, cur = "IDR", fx = 1, val = date) => ({ snapshot_date: date, platform: "x", name, class: cls, currency: cur, value_native: native ?? idr, idr_value: idr, fx_rate: fx, valuation_date: val, logger_account: acc });
const reset = () => {
  nextId = { expense_ledger: 100, transfers: 10, deleted_entries: 1, month_close: 1 }; sent = []; docs = []; failDocs = false; missing = new Set();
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
  if (url.startsWith("https://api.telegram.org")) { if (o.body instanceof FormData) { docs.push({ chat: o.body.get("chat_id"), caption: o.body.get("caption"), file: o.body.get("document") }); return ok({ ok: !failDocs }); } sent.push(body); return ok({ ok: true }); }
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


export { env, hdr, reset, E, S, call, post, getClose, by, check, tickAll, db, sent, docs, missing };
export const setFailDocs = (v) => { failDocs = v; };
export const done = () => { console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };
