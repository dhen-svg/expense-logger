// Dashboard API checks with a fake Supabase. Run: node test/dashboard.test.mjs
import crypto from "node:crypto";
import { onRequestGet as dashGet } from "../functions/api/dashboard.js";
const BOT = "123456:TESTTOKEN";
const env = { TELEGRAM_BOT_TOKEN: BOT, SUPABASE_URL: "http://sb", SUPABASE_SECRET_KEY: "k" };
function initData() {
  const p = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify({ id: 7, first_name: "D" }) });
  const dcs = [...p.entries()].map(([k, v]) => `${k}=${v}`).sort().join("\n");
  const secret = crypto.createHmac("sha256", "WebAppData").update(BOT).digest();
  p.set("hash", crypto.createHmac("sha256", secret).update(dcs).digest("hex")); return p.toString();
}
const cats = [{ id: 1, name: "Active Income", type: "income" }, { id: 2, name: "Debt Repayment", type: "income" }, { id: 13, name: "Meals", type: "expense" }, { id: 15, name: "Financial Obligations", type: "expense" }];
const subs = [{ id: 17, name: "Routine Base Pay", category_id: 1 }, { id: 50, name: "Dining & Meals", category_id: 13 }, { id: 33, name: "Debt & Financing", category_id: 15 }, { id: 36, name: "Taxes & Fees", category_id: 15 }];
const accounts = [{ id: 1, name: "Jago", currency: "IDR", account_type: "spending" }, { id: 2, name: "Stockbit", currency: "IDR", account_type: "investment" }];
let ledger = [], budgets = [], transfers = [], incomePlan = [], snaps = [], pages = 0, failBudgets = false, noIncomePlan = false, noSnaps = false;
const ok = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { "Content-Type": "application/json" } });
globalThis.fetch = async (url) => {
  url = String(url); const path = decodeURIComponent(url.replace("http://sb/rest/v1/", ""));
  const slice = (rows) => { const off = Number(path.match(/offset=(\d+)/)[1]); pages++; return ok(rows.slice(off, off + 1000)); };
  if (path.startsWith("expense_categories")) return slice(cats);
  if (path.startsWith("expense_subcategories")) return slice(subs);
  if (path.startsWith("budgets")) return failBudgets ? ok({ message: "x" }, 500) : slice(budgets);
  if (path.startsWith("asset_snapshots")) return noSnaps ? ok({ message: "relation does not exist" }, 404) : slice(snaps);
  if (path.startsWith("income_plan")) return noIncomePlan ? ok({ message: "relation does not exist" }, 404) : slice(incomePlan);
  if (path.startsWith("expense_ledger")) return slice(ledger);
  if (path.startsWith("transfers")) return slice(transfers);
  if (path.startsWith("payment_accounts?select=id,name,currency")) return slice(accounts);
  return ok({ message: "unexpected " + path }, 404);
};
Date.now = () => new Date("2026-10-26T03:00:00Z").getTime(); // 26 Oct 2026, 11:00 in WITA
const call = (qs, hdr = { "X-Telegram-Init-Data": initData() }) => dashGet({ request: new Request("http://x/api/dashboard?" + qs, { headers: hdr }), env });
let pass = 0, fail = 0; const check = (n, c, x = "") => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + n + (c ? "" : "  " + JSON.stringify(x))); };

budgets = [
  { category_id: 13, subcategory_id: 50, month: 10, planned_amount: 3000000 }, { category_id: 15, subcategory_id: 33, month: 10, planned_amount: 8015682 },
  { category_id: 15, subcategory_id: 36, month: 10, planned_amount: 10000000 }, { category_id: 13, subcategory_id: 50, month: 11, planned_amount: 3000000 },
];
ledger = [
  { expense_date: "2026-10-03", category_id: 13, subcategory_id: 50, account_id: 1, amount: 4500000 },
  { expense_date: "2026-10-25", category_id: 15, subcategory_id: 33, account_id: 1, amount: 8015682 },
  { expense_date: "2026-10-25", category_id: 1, subcategory_id: 17, account_id: 1, amount: 50000000 },
  { expense_date: "2026-10-26", category_id: 15, subcategory_id: 36, account_id: 1, amount: 9000000 },
  { expense_date: "2026-09-28", category_id: 13, subcategory_id: 50, account_id: 1, amount: 1000000 },
  { expense_date: "2026-10-10", category_id: 2, subcategory_id: 17, account_id: 1, amount: 30000000 },
];
incomePlan = [
  { category_id: 1, subcategory_id: 17, month: 9, planned_amount: 50000000 }, { category_id: 1, subcategory_id: 17, month: 10, planned_amount: 55000000 },
  { category_id: 2, subcategory_id: 17, month: 10, planned_amount: 30000000 },
];
transfers = [{ from_account_id: 1, to_account_id: 2, amount_out: 1400000, amount_in: 1400000, fee_amount: 6500, fee_ledger_id: null }];

const row = (d, cls, name, acc, idr, native = null) => ({ snapshot_date: d, platform: "x", name, class: cls, currency: native === null ? "IDR" : "USD", value_native: native ?? idr, idr_value: idr, logger_account: acc });
snaps = [
  row("2026-09-30", "Cash", "Jago", "Jago", 8000000), row("2026-09-30", "Cash", "DBS USD", "DBS USD Account", 80000000, 4500), row("2026-09-30", "Investment", "Fund", "Bibit", 30000000),
  row("2026-09-30", "Investment", "Core", "KBVS-ARA", 280000000), row("2026-09-30", "Property", "House", null, 1000000000), row("2026-09-30", "Liability", "Mortgage", null, -710000000),
  row("2026-10-07", "Cash", "Jago", "Jago", 10000000), row("2026-10-07", "Cash", "DBS USD", "DBS USD Account", 89000000, 5000), row("2026-10-07", "Investment", "Fund", "Bibit", 40000000),
  row("2026-10-07", "Investment", "Core", "KBVS-ARA", 300000000), row("2026-10-07", "Investment", "Sat", "Stockbit", 400000000), row("2026-10-07", "Investment", "ETF", "IBKR", 100000000),
  row("2026-10-07", "Cash", "Stockbit cash", "Stockbit", 20000000), row("2026-10-07", "Investment", "BTC", "Binance", 5000000),
  row("2026-10-07", "Property", "House", null, 1000000000), row("2026-10-07", "Liability", "Mortgage", null, -700000000),
];
const SNAPS_FIXTURE = snaps.map((x) => ({ ...x }));
let r = await call("year=2026&month=10", {}); check("missing auth is rejected", r.status === 401);
r = await call("year=2026&month=13"); check("bad month is rejected", r.status === 400);
r = await call("year=2026&month=10"); const d = await r.json();
check("200 with plan and actual totals", r.status === 200 && d.totals.expense_plan === 21015682 && d.totals.expense_actual === 21515682 && d.totals.income_actual === 50000000 && d.totals.net_actual === 50000000 - 21515682 && d.totals.expense_variance === 500000, d.totals);
check("categories sorted by size with plan and actual", d.categories[0].name === "Financial Obligations" && d.categories[0].plan === 18015682 && d.categories[0].actual === 17015682 && d.categories[1].name === "Meals" && d.categories[1].plan === 3000000 && d.categories[1].actual === 4500000, d.categories);
check("top variances ordered by size, with signs", d.top_variances[0].name === "Dining & Meals" && d.top_variances[0].variance === 1500000 && d.top_variances[1].name === "Taxes & Fees" && d.top_variances[1].variance === -1000000, d.top_variances);
check("income is not inside the expense categories", d.categories.every((c) => c.name !== "Active Income"));
check("subcategories sit inside their category", d.categories[0].subs.length === 2 && d.categories[0].subs[0].name === "Taxes & Fees" && d.categories[1].subs[0].variance === 1500000, d.categories);
check("year to date is cumulative over 12 months", d.ytd.length === 12 && d.ytd[8].actual === 1000000 && d.ytd[8].plan === 0 && d.ytd[9].plan === 21015682 && d.ytd[9].actual === 22515682 && d.ytd[11].plan === 24015682, d.ytd);
check("months not yet reached have no actual", d.ytd[11].actual === null || new Date().getUTCMonth() + 1 >= 12, d.ytd[11]);
check("meta: first entry date and entries in the month", d.meta.first_entry_date === "2026-09-28" && d.meta.entries_in_month === 5 && d.meta.transfers_available === true, d.meta);
const jago = d.accounts.find((a) => a.name === "Jago"), sb = d.accounts.find((a) => a.name === "Stockbit");
check("account movement: income in, expenses and transfers out", jago.inflow === 80000000 && jago.outflow === 4500000 + 8015682 + 9000000 + 1400000 + 6500 && jago.net === jago.inflow - jago.outflow, jago);
check("transfer is not counted as expense", d.totals.expense_actual === 21515682 && sb.inflow === 1400000 && sb.outflow === 0, sb);
r = await call("year=2026&month=9"); const d9 = await r.json();
check("other month: only September entries", d9.totals.expense_actual === 1000000 && d9.totals.expense_plan === 0);
check("right now: today, month and year, with repayments kept out of income", d.now.date === "2026-10-26" && d.now.today.expense === 9000000 && d.now.today.income === 0 && d.now.month.income === 50000000 && d.now.month.expense === 21515682 && d.now.year.expense === 22515682 && d.now.year.income === 50000000 && d.now.repay_year === 30000000, d.now);
check("month composition by category, biggest first", d.composition.period === "month" && d.composition.expense[0].name === "Financial Obligations" && d.composition.expense[0].amount === 17015682 && d.composition.expense[1].name === "Meals" && d.composition.expense[1].amount === 4500000 && d.composition.income.length === 1 && d.composition.income[0].name === "Active Income", d.composition);
check("trend has 12 months with September and October", d.trend.length === 12 && d.trend[8].expense === 1000000 && d.trend[9].expense === 21515682 && d.trend[9].income === 50000000 && d.trend[0].expense === 0, d.trend[9]);
r = await call("year=2026&month=10&period=year"); const dy = await r.json();
check("year composition adds September to October", dy.composition.period === "year" && dy.composition.expense.find((c) => c.name === "Meals").amount === 5500000 && dy.composition.label.includes("2026-01 to 2026-10"), dy.composition);
r = await call("year=2025&month=12"); const dold = await r.json();
check("exploring another year still reports right now for the current date", dold.now.date === "2026-10-26" && dold.now.year.expense === 22515682 && dold.totals.expense_actual === 0, dold.now);
check("income plan against actual for the month, loan repayments left out", d.income_budget && d.income_budget.plan === 55000000 && d.income_budget.actual === 50000000 && d.income_budget.variance === -5000000 && d.income_budget.categories.length === 1 && d.income_budget.categories[0].name === "Active Income", d.income_budget);
check("totals carry the month when period is month", d.period === "month" && d.totals.expense_plan === 21015682 && d.totals.expense_actual === 21515682, d.totals);
check("year to date totals add September to October", dy.totals.expense_actual === 22515682 && dy.totals.expense_plan === 21015682 && dy.totals.income_actual === 50000000, dy.totals);
check("year to date income plan adds both months", dy.income_budget.plan === 105000000 && dy.income_budget.actual === 50000000, dy.income_budget);
check("year to date categories sum both months of spending", dy.categories.find((c) => c.name === "Meals").actual === 5500000 && dy.categories.find((c) => c.name === "Meals").plan === 3000000, dy.categories);
noIncomePlan = true; r = await call("year=2026&month=10"); const dn = await r.json();
check("missing income plan table: still 200, income budget is null", r.status === 200 && dn.income_budget === null && dn.totals.expense_plan === 21015682, dn.income_budget);
noIncomePlan = false;
const A = d.assets;
check("assets: latest snapshot, net worth and change since the previous one", A.latest_date === "2026-10-07" && A.previous_date === "2026-09-30" && A.net_worth === 1264000000 && A.previous_net_worth === 688000000 && A.history.length === 2, A);
check("assets: by class leaves liabilities out and reports them apart", A.by_class[0].name === "Property" && A.by_class[0].amount === 1000000000 && !A.by_class.some((c) => c.name === "Liability") && A.liabilities === 700000000, A.by_class);
check("assets: emergency funds against targets (USD from native amounts)", A.emergency.idr.value === 40000000 && Math.abs(A.emergency.idr.funded - 0.4) < 1e-9 && A.emergency.fx.value_usd === 5000 && Math.abs(A.emergency.fx.funded - 5000 / 15000) < 1e-9, A.emergency);
check("assets: stage 1 and the split of the floor", A.stage === 1 && A.split[0] === 3500000 && A.split[1] === 2100000 && A.split[2] === 1400000 && A.floor === 7000000, [A.stage, A.split]);
check("assets: investment split by bucket", A.invested[0].name === "IDX Core" && A.invested[0].amount === 300000000 && Math.abs(A.invested[1].share - 0.5) < 1e-9 && A.invested_total === 800000000 && A.others.some((o) => o.name === "Platform cash buffer" && o.amount === 20000000) && A.others.some((o) => o.name === "Other (crypto)"), A.invested);
check("assets: age of the snapshot in days", A.age_days === 19, A.age_days);
noSnaps = true; r = await call("year=2026&month=10"); const dns = await r.json();
check("missing snapshot table: still 200 and assets is null", r.status === 200 && dns.assets === null);
noSnaps = false; snaps = []; r = await call("year=2026&month=10"); const dem = await r.json();
check("empty snapshot table: assets says empty", r.status === 200 && dem.assets && dem.assets.empty === true);
snaps = [row("2026-10-07", "Investment", "Fund", "Bibit", 110000000), row("2026-10-07", "Cash", "DBS USD", "DBS USD Account", 1, 15000)]; r = await call("year=2026&month=10"); const dst = await r.json();
check("stage 3 once both emergency funds reach their targets", dst.assets.stage === 3 && dst.assets.split[2] === 7000000 && dst.assets.split[0] === 0, dst.assets);
check("composition adds last month's amount per category (month view, not January)", d.composition.expense.find((c) => c.name === "Meals").prev === 1000000 && d.composition.expense.find((c) => c.name === "Financial Obligations").prev === 0 && d.composition.income.every((c) => c.prev === undefined), d.composition.expense);
check("year view carries no last-month amounts", dy.composition.expense.every((c) => c.prev === undefined), dy.composition.expense);
check("daily spending for the month", d.daily.length === 31 && d.daily[2] === 4500000 && d.daily[24] === 8015682 && d.daily[25] === 9000000 && d.daily[9] === 0 && d.daily.reduce((a, b) => a + b, 0) === 21515682, d.daily);
r = await call("year=2026&month=1"); const dj = await r.json(); check("January has no last-month amounts", dj.composition.expense.every((c) => c.prev === undefined));
check("assets: compare with the previous month-end, and no year-end yet", A.compare.month.date === "2026-09-30" && A.compare.month.net_worth === 688000000 && A.compare.month.by_class.Property === 1000000000 && A.compare.year === null && A.compare.now_by_class.Liability === -700000000, A.compare);
snaps = [...SNAPS_FIXTURE, row("2025-12-31", "Cash", "Jago", "Jago", 5000000), row("2025-12-31", "Property", "House", null, 1000000000), row("2025-12-31", "Liability", "Mortgage", null, -720000000)];
r = await call("year=2026&month=10"); const dyr = await r.json();
check("assets: compare with the end of last year once a 31 December snapshot exists", dyr.assets.compare.year.date === "2025-12-31" && dyr.assets.compare.year.net_worth === 285000000 && dyr.assets.compare.year.by_class.Liability === -720000000 && dyr.assets.net_worth - dyr.assets.compare.year.net_worth === 979000000, dyr.assets.compare);
// pagination
ledger = Array.from({ length: 2500 }, (_, i) => ({ expense_date: "2026-10-05", category_id: 13, subcategory_id: 50, account_id: 1, amount: 1000 })); pages = 0;
r = await call("year=2026&month=10"); const dp = await r.json();
check("reads more than 1000 rows by paging", dp.totals.expense_actual === 2500000, dp.totals);
failBudgets = true; r = await call("year=2026&month=10"); check("database failure returns 502", r.status === 502);
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
