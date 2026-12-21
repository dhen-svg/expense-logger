import { requireAuth, json, monthRange, fetchAll } from "./_utils.js";
import { mortgageAt } from "./_mortgage.js";

const n = (v) => Number(v) || 0;

// Assets view: built from month-end snapshots in asset_snapshots. Liabilities are already negative in idr_value.
const STAGE_SPLITS = [[0.5, 0.3, 0.2], [0, 0.5, 0.5], [0, 0, 1]]; // IDR emergency fund, foreign emergency fund, global ETF
const BUCKETS = {
  "KBVS-ARA|Investment": "IDX Core", "Stockbit|Investment": "IDX Satellite", "IBKR|Investment": "Global ETF",
  "KBVS-ARA|Cash": "Platform cash buffer", "Stockbit|Cash": "Platform cash buffer", "IBKR|Cash": "Platform cash buffer",
  "Binance|Investment": "Other (crypto)", "Binance|Cash": "Other (crypto)",
};
export function buildAssets(rows, env, todayStr) {
  if (!rows.length) return { empty: true };
  const efIdrTarget = Number(env.EF_IDR_TARGET ?? 100000000), efUsdTarget = Number(env.EF_USD_TARGET ?? 15000), floor = Number(env.CONTRIBUTION_FLOOR ?? 7000000);
  const byDate = new Map();
  for (const r of rows) {
    const d = String(r.snapshot_date).slice(0, 10);
    if (!byDate.has(d)) byDate.set(d, []);
    byDate.get(d).push(r);
  }
  const dates = [...byDate.keys()].sort();
  const sum = (list, f = (r) => n(r.idr_value)) => list.reduce((t, r) => t + f(r), 0);
  const history = dates.map((d) => ({ date: d, net_worth: sum(byDate.get(d)) }));
  const latestDate = dates[dates.length - 1], prevDate = dates.length > 1 ? dates[dates.length - 2] : null;
  const latest = byDate.get(latestDate);

  const classTotals = new Map();
  for (const r of latest) classTotals.set(r.class, (classTotals.get(r.class) || 0) + n(r.idr_value));
  const byClass = [...classTotals.entries()].filter(([c, v]) => c !== "Liability" && v > 0).map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount);
  const liabilities = -(classTotals.get("Liability") || 0);

  const idrFund = sum(latest.filter((r) => r.logger_account === "Bibit" && r.class === "Investment"));
  const fxRows = latest.filter((r) => r.logger_account === "DBS USD Account" && r.class === "Cash");
  const fxUsd = sum(fxRows, (r) => n(r.value_native)), fxIdr = sum(fxRows);
  const idrFunded = efIdrTarget ? idrFund / efIdrTarget : 0, fxFunded = efUsdTarget ? fxUsd / efUsdTarget : 0;
  const stage = idrFunded >= 1 ? (fxFunded >= 1 ? 3 : 2) : fxFunded >= 1 ? "Out of sequence" : 1;
  const split = Number.isInteger(stage) ? STAGE_SPLITS[stage - 1].map((sh) => sh * floor) : null;

  const buckets = new Map();
  for (const r of latest) {
    const b = BUCKETS[`${r.logger_account}|${r.class}`];
    if (b) buckets.set(b, (buckets.get(b) || 0) + n(r.idr_value));
  }
  const invested = ["IDX Core", "IDX Satellite", "Global ETF"].map((name) => ({ name, amount: buckets.get(name) || 0 }));
  const investedTotal = invested.reduce((t, b) => t + b.amount, 0);
  const others = ["Platform cash buffer", "Other (crypto)"].map((name) => ({ name, amount: buckets.get(name) || 0 })).filter((b) => b.amount);

  // Drift: against the previous month-end and against the end of last year (31 December), when those snapshots exist.
  const prevMonthEnd = new Date(Date.UTC(Number(latestDate.slice(0, 4)), Number(latestDate.slice(5, 7)) - 1, 0)).toISOString().slice(0, 10);
  const classMap = (d) => { const m = {}; for (const r of byDate.get(d)) m[r.class] = (m[r.class] || 0) + n(r.idr_value); return m; };
  const cmp = (d) => (byDate.has(d) ? { date: d, net_worth: sum(byDate.get(d)), by_class: classMap(d) } : null);
  const compare = { now_by_class: classMap(latestDate), month: latestDate === prevMonthEnd ? null : cmp(prevMonthEnd), year: cmp(`${Number(latestDate.slice(0, 4)) - 1}-12-31`) };
  const days = Math.max(0, Math.round((Date.parse(todayStr) - Date.parse(latestDate)) / 86400000));
  return {
    mortgage: mortgageAt(latestDate, env),
    latest_date: latestDate, previous_date: prevDate, age_days: days,
    net_worth: history[history.length - 1].net_worth,
    previous_net_worth: prevDate ? history[history.length - 2].net_worth : null,
    history, by_class: byClass, liabilities, compare,
    emergency: {
      idr: { value: idrFund, target: efIdrTarget, funded: idrFunded },
      fx: { value_usd: fxUsd, value_idr: fxIdr, target_usd: efUsdTarget, funded: fxFunded },
    },
    stage, floor, split,
    invested: invested.map((b) => ({ ...b, share: investedTotal ? b.amount / investedTotal : 0 })), invested_total: investedTotal, others,
  };
}
const pad = (v) => String(v).padStart(2, "0");

// GET /api/dashboard?year=2026&month=10&period=month|year
// Real figures first (today, this month, this year), then composition and trend for the chosen
// period, then plan against actual. Transfers are not income or expense, and loan repayments
// received (category "Debt Repayment") are kept out of income.
export async function onRequestGet(context) {
  const { request, env } = context;
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: "unauthorized" }, 401);

  const url = new URL(request.url);
  const now = new Date(Date.now() + Number(env.TZ_OFFSET_HOURS ?? 8) * 3600 * 1000);
  const nowY = now.getUTCFullYear(), nowM = now.getUTCMonth() + 1, nowD = now.getUTCDate();
  const todayStr = `${nowY}-${pad(nowM)}-${pad(nowD)}`;
  const year = Number(url.searchParams.get("year")) || nowY;
  const month = Number(url.searchParams.get("month")) || nowM;
  const period = url.searchParams.get("period") === "year" ? "year" : "month";
  if (!Number.isInteger(year) || year < 2000 || year > 2100 || !Number.isInteger(month) || month < 1 || month > 12) {
    return json({ error: "year and month must be valid numbers" }, 400);
  }
  const [mStart, mEnd] = monthRange(year, month);
  const ledgerPath = (y) => `expense_ledger?expense_date=gte.${y}-01-01&expense_date=lte.${y}-12-31&select=expense_date,category_id,subcategory_id,account_id,amount,event_id,events(name)`;

  // Everything is requested at once. The slowest single query decides the time, not the sum of all of them.
  // "Right now" always means the current year, whatever month is being explored.
  const [cats, subs, budgets, ledger, transfers, accountsFull, incomePlan, snaps, ledgerOther] = await Promise.all([
    fetchAll(env, "expense_categories?select=id,name,type"),
    fetchAll(env, "expense_subcategories?select=id,name,category_id"),
    fetchAll(env, `budgets?year=eq.${year}&select=category_id,subcategory_id,month,planned_amount`),
    fetchAll(env, ledgerPath(year)),
    fetchAll(env, `transfers?transfer_date=gte.${mStart}&transfer_date=lte.${mEnd}&select=from_account_id,to_account_id,amount_out,amount_in,fee_amount,fee_ledger_id`),
    fetchAll(env, "payment_accounts?select=id,name,currency,account_type&order=sort_order.asc,name.asc"),
    // Optional: the income plan. If the table does not exist yet, the Budget view simply has no income plan.
    fetchAll(env, `income_plan?year=eq.${year}&select=category_id,subcategory_id,month,planned_amount`),
    // Optional: month-end asset snapshots. If the table does not exist yet, the Assets view says so.
    fetchAll(env, "asset_snapshots?select=snapshot_date,platform,name,class,currency,value_native,idr_value,logger_account"),
    year === nowY ? Promise.resolve(null) : fetchAll(env, ledgerPath(nowY)),
  ]);
  let accounts = accountsFull;
  if (!accounts) accounts = await fetchAll(env, "payment_accounts?select=id,name&order=sort_order.asc,name.asc"); // before migration_v3
  if (!cats || !subs || !budgets || !ledger || !accounts) return json({ error: "could not load data" }, 502);
  const ledgerNow = year === nowY ? ledger : ledgerOther;
  if (!ledgerNow) return json({ error: "could not load data" }, 502);

  const catById = new Map(cats.map((c) => [c.id, c]));
  const subById = new Map(subs.map((s) => [s.id, s]));
  const monthOf = (d) => Number(String(d).slice(5, 7));
  const kindOf = (r) => {
    const c = catById.get(r.category_id);
    if (!c || c.type !== "income") return "expense";
    return c.name === "Debt Repayment" ? "repay" : "income";
  };

  // ---- Right now: today, this month, this year to date
  const zero = () => ({ income: 0, expense: 0 });
  const nowBlock = { date: todayStr, today: zero(), month: zero(), year: zero(), repay_year: 0 };
  for (const r of ledgerNow) {
    const k = kindOf(r), amt = n(r.amount);
    if (k === "repay") { nowBlock.repay_year += amt; continue; }
    nowBlock.year[k] += amt;
    if (monthOf(r.expense_date) === nowM) nowBlock.month[k] += amt;
    if (r.expense_date === todayStr) nowBlock.today[k] += amt;
  }

  // ---- Composition for the chosen period (month, or year to date through the chosen month)
  const inPeriod = (r) => (period === "month" ? monthOf(r.expense_date) === month : monthOf(r.expense_date) <= month);
  const compExp = new Map(), compInc = new Map();
  for (const r of ledger) {
    if (!inPeriod(r)) continue;
    const k = kindOf(r);
    if (k === "repay") continue;
    const target = k === "income" ? compInc : compExp;
    target.set(r.category_id, (target.get(r.category_id) || 0) + n(r.amount));
  }
  // Last month's spending per category, to show the change. Only for the Month view, and not for January (the ledger loaded is one year).
  let prevExp = null;
  if (period === "month" && month > 1) {
    prevExp = new Map();
    for (const r of ledger) {
      if (monthOf(r.expense_date) !== month - 1 || kindOf(r) !== "expense") continue;
      prevExp.set(r.category_id, (prevExp.get(r.category_id) || 0) + n(r.amount));
    }
  }
  if (prevExp && prevExp.size === 0) prevExp = null; // no spending last month: nothing to compare with
  const toList = (m, prev) => [...m.entries()].map(([id, amount]) => ({ name: catById.get(id)?.name || "Other", amount, ...(prev ? { prev: prev.get(id) || 0 } : {}) })).sort((a, b) => b.amount - a.amount);
  // Event breakdown: sum expenses by event_id for entries in the chosen period
  const compEvt = new Map();
  for (const r of ledger) {
    if (!r.event_id || kindOf(r) !== "expense") continue;
    if (period === "month" && monthOf(r.expense_date) !== month) continue;
    const evtName = r["events"] ? (Array.isArray(r["events"]) ? r["events"][0]?.name : r["events"]?.name) : null;
    if (!evtName) continue;
    compEvt.set(evtName, (compEvt.get(evtName) || 0) + n(r.amount));
  }
  const composition = {
    period,
    label: period === "month" ? `${year}-${pad(month)}` : `${year}-01 to ${year}-${pad(month)}`,
    expense: toList(compExp, prevExp),
    income: toList(compInc),
    events: [...compEvt.entries()].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount),
  };
  // Spending per day of the chosen month, for the bar strip.
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const daily = Array(daysInMonth).fill(0);
  for (const r of ledger) {
    if (monthOf(r.expense_date) !== month || kindOf(r) !== "expense") continue;
    daily[Number(String(r.expense_date).slice(8, 10)) - 1] += n(r.amount);
  }

  // ---- Trend: income and expense per month of the chosen year
  const trend = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, income: 0, expense: 0 }));
  for (const r of ledger) {
    const k = kindOf(r);
    if (k === "repay") continue;
    trend[monthOf(r.expense_date) - 1][k] += n(r.amount);
  }

  // ---- Plan against actual for the chosen period (expenses from budgets, income from income_plan)
  const inP = (m) => (period === "month" ? m === month : m <= month);
  // plan_from: plan for months before this month counts as 0 (used for "records start in September 2026").
  const planFrom = Math.min(12, Math.max(1, parseInt(url.searchParams.get("plan_from"), 10) || 1));
  const planByMonth = Array(13).fill(0), actualExpByMonth = Array(13).fill(0);
  const planBySub = new Map(), actualBySub = new Map(), incPlanCat = new Map(), incActCat = new Map();
  let incomeActual = 0, firstActual = null, entriesInMonth = 0;
  for (const b of budgets) {
    const cat = catById.get(b.category_id);
    if (cat && cat.type === "income") continue;
    if (b.month < planFrom) continue;
    planByMonth[b.month] += n(b.planned_amount);
    if (inP(b.month)) { const key = b.subcategory_id ?? `c${b.category_id}`; planBySub.set(key, (planBySub.get(key) || 0) + n(b.planned_amount)); }
  }
  if (incomePlan) {
    for (const b of incomePlan) {
      const cat = catById.get(b.category_id);
      if (b.month < planFrom || !inP(b.month) || !cat || cat.name === "Debt Repayment") continue;
      incPlanCat.set(b.category_id, (incPlanCat.get(b.category_id) || 0) + n(b.planned_amount));
    }
  }
  for (const r of ledger) {
    const m = monthOf(r.expense_date);
    if (!firstActual || r.expense_date < firstActual) firstActual = r.expense_date;
    if (m === month) entriesInMonth++;
    const k = kindOf(r);
    if (k === "repay") continue;
    if (k === "income") {
      if (inP(m)) { incomeActual += n(r.amount); incActCat.set(r.category_id, (incActCat.get(r.category_id) || 0) + n(r.amount)); }
      continue;
    }
    actualExpByMonth[m] += n(r.amount);
    if (inP(m)) actualBySub.set(r.subcategory_id, (actualBySub.get(r.subcategory_id) || 0) + n(r.amount));
  }

  const catRows = new Map();
  const subRows = [];
  for (const sid of new Set([...planBySub.keys(), ...actualBySub.keys()])) {
    const plan = planBySub.get(sid) || 0, actual = actualBySub.get(sid) || 0;
    const s = subById.get(sid);
    if (!s) continue;
    const cat = catById.get(s.category_id);
    if (cat && cat.type === "income") continue;
    if (!catRows.has(s.category_id)) catRows.set(s.category_id, { id: s.category_id, name: cat?.name || "Other", plan: 0, actual: 0, variance: 0, subs: [] });
    const c = catRows.get(s.category_id);
    c.plan += plan; c.actual += actual; c.variance = c.actual - c.plan;
    c.subs.push({ id: sid, name: s.name, plan, actual, variance: actual - plan });
    subRows.push({ name: s.name, category: cat?.name || "", plan, actual, variance: actual - plan });
  }
  const bySize = (a, b) => Math.max(b.plan, b.actual) - Math.max(a.plan, a.actual);
  const categories = [...catRows.values()].sort(bySize);
  for (const c of categories) c.subs.sort(bySize);
  const topVariances = subRows.filter((r) => r.variance !== 0).sort((a, b) => Math.abs(b.variance) - Math.abs(a.variance)).slice(0, 5);

  // ---- Money in and out per account for the chosen month
  const accById = new Map(accounts.map((a) => [a.id, { name: a.name, currency: a.currency || "IDR", inflow: 0, outflow: 0 }]));
  for (const r of ledger) {
    if (monthOf(r.expense_date) !== month) continue;
    const a = accById.get(r.account_id); if (!a) continue;
    if (catById.get(r.category_id)?.type === "income") a.inflow += n(r.amount); else a.outflow += n(r.amount);
  }
  for (const t of transfers || []) {
    const f = accById.get(t.from_account_id), to = accById.get(t.to_account_id);
    if (f) { f.outflow += n(t.amount_out); if (!t.fee_ledger_id) f.outflow += n(t.fee_amount); }
    if (to) to.inflow += n(t.amount_in);
  }
  const accountsOut = [...accById.values()].filter((a) => a.inflow || a.outflow).map((a) => ({ ...a, net: a.inflow - a.outflow }));

  // ---- Plan year to date, cumulative; actual stays null for months that have not happened yet
  const shown = year < nowY ? 12 : year === nowY ? nowM : 0;
  const ytd = [];
  let cp = 0, ca = 0;
  for (let m = 1; m <= 12; m++) {
    cp += planByMonth[m]; ca += actualExpByMonth[m];
    ytd.push({ month: m, plan: cp, actual: m <= shown ? ca : null });
  }

  let expensePlan = 0, expenseActual = 0;
  for (let m = 1; m <= 12; m++) if (inP(m)) { expensePlan += planByMonth[m]; expenseActual += actualExpByMonth[m]; }
  let incomeBudget = null;
  if (incomePlan) {
    const ids = new Set([...incPlanCat.keys(), ...incActCat.keys()]);
    const catsOut = [...ids].map((id) => ({ name: catById.get(id)?.name || "Income", plan: incPlanCat.get(id) || 0, actual: incActCat.get(id) || 0 }))
      .map((c) => ({ ...c, variance: c.actual - c.plan })).sort((a, b) => Math.max(b.plan, b.actual) - Math.max(a.plan, a.actual));
    const planTotal = catsOut.reduce((sum, c) => sum + c.plan, 0);
    incomeBudget = { plan: planTotal, actual: incomeActual, variance: incomeActual - planTotal, categories: catsOut };
  }
  return json({
    year, month, period,
    now: nowBlock,
    assets: snaps === null ? null : buildAssets(snaps, env, todayStr),
    composition, trend, daily,
    totals: { expense_plan: expensePlan, expense_actual: expenseActual, expense_variance: expenseActual - expensePlan, income_actual: incomeActual, net_actual: incomeActual - expenseActual },
    categories, top_variances: topVariances, income_budget: incomeBudget, ytd, accounts: accountsOut,
    meta: { entries_in_month: entriesInMonth, first_entry_date: firstActual, transfers_available: transfers !== null, plan_from: planFrom },
  });
}
