import { requireAuth, supabaseRequest, json, monthRange } from "./_utils.js";

async function fetchAll(env, path) {
  const rows = [];
  for (let offset = 0; offset < 50000; offset += 1000) {
    const res = await supabaseRequest(env, `${path}${path.includes("?") ? "&" : "?"}limit=1000&offset=${offset}`);
    if (!res.ok) return null;
    const page = await res.json();
    rows.push(...page);
    if (page.length < 1000) break;
  }
  return rows;
}
const n = (v) => Number(v) || 0;

// GET /api/calendar?year=2026&month=10
// One row per day that has entries: spending, income (loan repayments kept apart), transfers and entry count.
// Transfers are never income or spending. The page draws the grid and opens a day through /api/ledger.
export async function onRequestGet(context) {
  const { request, env } = context;
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: "unauthorized" }, 401);

  const url = new URL(request.url);
  const now = new Date(Date.now() + Number(env.TZ_OFFSET_HOURS ?? 8) * 3600 * 1000);
  const year = Number(url.searchParams.get("year")) || now.getUTCFullYear();
  const month = Number(url.searchParams.get("month")) || now.getUTCMonth() + 1;
  if (!Number.isInteger(year) || year < 2000 || year > 2100 || !Number.isInteger(month) || month < 1 || month > 12) {
    return json({ error: "year and month must be valid numbers" }, 400);
  }
  const [start, end] = monthRange(year, month);
  const [cats, ledger, transfers] = await Promise.all([
    fetchAll(env, "expense_categories?select=id,name,type"),
    fetchAll(env, `expense_ledger?expense_date=gte.${start}&expense_date=lte.${end}&select=expense_date,category_id,amount`),
    fetchAll(env, `transfers?transfer_date=gte.${start}&transfer_date=lte.${end}&select=transfer_date`),
  ]);
  if (!cats || !ledger) return json({ error: "could not load data" }, 502);

  const catById = new Map(cats.map((c) => [c.id, c]));
  const days = new Map();
  const day = (d) => { if (!days.has(d)) days.set(d, { date: d, expense: 0, income: 0, repayments: 0, transfers: 0, count: 0 }); return days.get(d); };
  for (const r of ledger) {
    const d = day(String(r.expense_date).slice(0, 10)), cat = catById.get(r.category_id);
    d.count++;
    if (cat?.type === "income") { if (cat.name === "Debt Repayment") d.repayments += n(r.amount); else d.income += n(r.amount); }
    else d.expense += n(r.amount);
  }
  for (const t of transfers || []) { const d = day(String(t.transfer_date).slice(0, 10)); d.transfers++; d.count++; }

  const list = [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
  const totals = list.reduce((s, d) => ({ expense: s.expense + d.expense, income: s.income + d.income, entries: s.entries + d.count }), { expense: 0, income: 0, entries: 0 });
  const today = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-${String(now.getUTCDate()).padStart(2, "0")}`;
  return json({ year, month, today, days: list, totals, daysInMonth: new Date(Date.UTC(year, month, 0)).getUTCDate(), firstWeekday: new Date(Date.UTC(year, month - 1, 1)).getUTCDay() });
}
