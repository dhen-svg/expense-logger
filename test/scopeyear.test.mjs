// /api/ledger?scope=year returns the whole year in one response. Run: node test/scopeyear.test.mjs
import crypto from "node:crypto";
import { onRequestGet as ledgerGet } from "../functions/api/ledger.js";
import { fetchAll } from "../functions/api/_utils.js";
const BOT = "123456:TESTTOKEN", env = { TELEGRAM_BOT_TOKEN: BOT, SUPABASE_URL: "http://sb", SUPABASE_SECRET_KEY: "k" };
const p = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify({ id: 7, first_name: "D" }) });
const dcs = [...p.entries()].map(([k, v]) => `${k}=${v}`).sort().join("\n");
p.set("hash", crypto.createHmac("sha256", crypto.createHmac("sha256", "WebAppData").update(BOT).digest()).update(dcs).digest("hex"));
const hdr = { "X-Telegram-Init-Data": p.toString() };
let pass = 0, fail = 0; const check = (n, c, x = "") => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + n + (c ? "" : "  " + JSON.stringify(x))); };
const ok = (d) => new Response(JSON.stringify(d), { status: 200, headers: { "Content-Type": "application/json" } });
const rows = [];
for (let m = 1; m <= 12; m++) for (let i = 0; i < 3; i++) rows.push({ id: m * 10 + i, expense_date: `2026-${String(m).padStart(2, "0")}-${String(10 + i).padStart(2, "0")}`, expense_time: "12:00", category_id: 13, subcategory_id: 50, account_id: 1, amount: 1000 * m, tags: [], events: m === 3 ? { name: "Bali" } : null });
rows.push({ id: 999, expense_date: "2025-12-31", expense_time: "12:00", category_id: 13, subcategory_id: 50, account_id: 1, amount: 5, tags: [] });
let urls = [];
globalThis.fetch = async (url) => {
  url = String(url); urls.push(url); const path = decodeURIComponent(url.replace("http://sb/rest/v1/", ""));
  const slice = (r) => { const off = Number(path.match(/offset=(\d+)/)[1]); return ok(r.slice(off, off + 1000)); };
  if (path.startsWith("expense_categories")) return slice([{ id: 13, name: "Meals", type: "expense" }]);
  if (path.startsWith("expense_subcategories")) return slice([{ id: 50, name: "Dining", category_id: 13 }]);
  if (path.startsWith("payment_accounts")) return slice([{ id: 1, name: "Jago", currency: "IDR" }]);
  if (path.startsWith("transfers")) return slice([{ id: 1, transfer_date: "2026-06-05", transfer_time: "09:00", from_account_id: 1, to_account_id: 1, amount_out: 5, amount_in: 5 }]);
  if (path.startsWith("expense_ledger")) { const g = path.match(/expense_date=gte\.(\d{4}-\d{2}-\d{2})&expense_date=lte\.(\d{4}-\d{2}-\d{2})/); return slice(rows.filter((r) => r.expense_date >= g[1] && r.expense_date <= g[2])); }
  return ok([]);
};
const get = (qs) => ledgerGet({ request: new Request("http://x/api/ledger?" + qs, { headers: hdr }), env }).then((r) => r.json());
let d = await get("year=2026&scope=year");
check("scope=year returns every entry of the year in one response (36 expenses + 1 transfer)", d.entries.length === 37 && d.total === 37, d.entries.length);
check("entries from other years are left out", !d.entries.some((e) => e.date.startsWith("2025")));
check("has_more is false and nothing is cut off at 100 or 200", d.has_more === false && d.limit === 37);
check("newest first", d.entries[0].date >= d.entries.at(-1).date && d.entries[0].date === "2026-12-12", d.entries[0].date);
check("event names come back in the event field", d.entries.some((e) => e.event === "Bali"));
check("it takes 5 database queries, however many months", urls.length === 5, urls.length);
d = await get("year=2026&month=3&type=all");
check("without scope, one month still works as before", d.entries.length === 4 && d.month === 3, d.entries.length);
// paging helper: a long table is read in pages, three at a time after the first
urls = [];
const big = Array.from({ length: 3500 }, (_, i) => ({ id: i }));
globalThis.fetch = async (url) => { urls.push(String(url)); const off = Number(String(url).match(/offset=(\d+)/)[1]); return ok(big.slice(off, off + 1000)); };
const all = await fetchAll(env, "t?select=id");
check("fetchAll reads all 3500 rows", all && all.length === 3500, all && all.length);
check("fetchAll keeps the order", all.every((r, i) => r.id === i));
check("fetchAll used 4 pages (first, then three at once)", urls.length === 4, urls.length);
globalThis.fetch = async () => new Response("{}", { status: 500 });
check("fetchAll returns null when the database fails", (await fetchAll(env, "t?select=id")) === null);
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
