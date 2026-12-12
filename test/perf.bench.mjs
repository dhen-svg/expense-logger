// Backend speed check: every Supabase call costs a simulated 80 ms. Run: FUNCS=../functions node test/perf.bench.mjs
import crypto from "node:crypto";
const FUNCS = process.env.FUNCS || "../functions";
const { onRequestGet: dashGet } = await import(FUNCS + "/api/dashboard.js");
const { onRequestGet: ledgerGet } = await import(FUNCS + "/api/ledger.js");
const { onRequestGet: optGet } = await import(FUNCS + "/api/options.js");
const BOT = "123456:TESTTOKEN", LAT = Number(process.env.LAT || 80);
const env = { TELEGRAM_BOT_TOKEN: BOT, SUPABASE_URL: "http://sb", SUPABASE_SECRET_KEY: "k" };
const p = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify({ id: 7, first_name: "D" }) });
const dcs = [...p.entries()].map(([k, v]) => `${k}=${v}`).sort().join("\n");
p.set("hash", crypto.createHmac("sha256", crypto.createHmac("sha256", "WebAppData").update(BOT).digest()).update(dcs).digest("hex"));
const hdr = { "X-Telegram-Init-Data": p.toString() };
let calls = 0;
const ok = (d) => new Response(JSON.stringify(d), { status: 200, headers: { "Content-Type": "application/json" } });
const cats = [{ id: 1, name: "Income", type: "income" }, { id: 13, name: "Meals", type: "expense" }];
const subs = [{ id: 17, name: "Pay", category_id: 1 }, { id: 50, name: "Dining", category_id: 13 }];
const accounts = [{ id: 1, name: "Jago", currency: "IDR", account_type: "spending", show_in_expense_form: true }];
const led = Array.from({ length: 150 }, (_, i) => ({ id: i + 1, expense_date: `2026-10-${String(1 + (i % 27)).padStart(2, "0")}`, expense_time: "12:00", category_id: 13, subcategory_id: 50, account_id: 1, amount: 10000 + i, tags: [] }));
globalThis.fetch = async (url) => {
  calls++; await new Promise((r) => setTimeout(r, LAT));
  const path = decodeURIComponent(String(url).replace("http://sb/rest/v1/", ""));
  const slice = (rows) => { const off = Number((path.match(/offset=(\d+)/) || [0, 0])[1]); return ok(rows.slice(off, off + 1000)); };
  if (path.startsWith("expense_categories")) return slice(cats);
  if (path.startsWith("expense_subcategories")) return slice(subs);
  if (path.startsWith("payment_accounts")) return slice(accounts);
  if (path.startsWith("spenders") || path.startsWith("tags") || path.startsWith("budgets") || path.startsWith("income_plan") || path.startsWith("asset_snapshots") || path.startsWith("transfers")) return slice([]);
  if (path.startsWith("expense_ledger")) return slice(led);
  return ok([]);
};
async function time(label, fn) { calls = 0; const t = performance.now(); const res = await fn(); const ms = Math.round(performance.now() - t); console.log(label.padEnd(44), String(ms).padStart(5) + " ms", String(calls).padStart(4) + " supabase calls", res && res.status ? "(" + res.status + ")" : ""); return ms; }
const req = (path) => ({ request: new Request("http://x" + path, { headers: hdr }), env });
await time("options (opens the Log form)", () => optGet(req("/api/options")));
await time("dashboard, current month (cold)", () => dashGet(req("/api/dashboard?year=2026&month=10&period=month")));
await time("dashboard, current month (second visit)", () => dashGet(req("/api/dashboard?year=2026&month=10&period=month")));
await time("dashboard, another year (cold path)", () => dashGet(req("/api/dashboard?year=2025&month=3&period=month")));
await time("ledger, one month", () => ledgerGet(req("/api/ledger?year=2026&month=10&type=all&limit=200")));
if (process.env.YEAR !== "0") {
  await time("Explore: whole year via 12 month requests", () => Promise.all(Array.from({ length: 12 }, (_, i) => ledgerGet(req(`/api/ledger?year=2026&month=${i + 1}&type=all&limit=200`)))));
  await time("Explore: whole year via one request (scope=year)", () => ledgerGet(req("/api/ledger?year=2026&scope=year")));
}
