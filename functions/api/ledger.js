import { requireAuth, json, monthRange, fetchAll } from "./_utils.js";

const n = (v) => Number(v) || 0;

// GET /api/ledger?year=2026&month=10&type=all|expense|income|transfer&account_id=&q=&date=2026-10-26&offset=0&limit=100
// Every entry of the month, newest first, with expenses, income and transfers in one list.
export async function onRequestGet(context) {
  const { request, env } = context;
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: "unauthorized" }, 401);

  const url = new URL(request.url);
  const now = new Date(Date.now() + Number(env.TZ_OFFSET_HOURS ?? 8) * 3600 * 1000);
  const year = Number(url.searchParams.get("year")) || now.getUTCFullYear();
  const month = Number(url.searchParams.get("month")) || now.getUTCMonth() + 1;
  if (!Number.isInteger(year) || year < 2000 || year > 2100 || !Number.isInteger(month) || month < 1 || month > 12) return json({ error: "year and month must be valid numbers" }, 400);
  const type = ["expense", "income", "transfer"].includes(url.searchParams.get("type")) ? url.searchParams.get("type") : "all";
  const accountId = Number(url.searchParams.get("account_id")) || null;
  const q = (url.searchParams.get("q") || "").trim().toLowerCase();
  // flag: untagged = spending nobody is ticked on under "Used by"; noremarks = entries with an empty description
  const flag = url.searchParams.get("flag") || "";
  const dateFilter = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get("date") || "") ? url.searchParams.get("date") : null;
  const offset = Math.max(0, Number(url.searchParams.get("offset")) || 0);
  const limit = Math.min(200, Math.max(1, Number(url.searchParams.get("limit")) || 100));
  // scope=year returns the whole calendar year in one response (used by Explore), instead of twelve month requests.
  const scopeYear = url.searchParams.get("scope") === "year";
  const [start, end] = scopeYear ? [`${year}-01-01`, `${year}-12-31`] : monthRange(year, month);

  const [cats, subs, accounts, ledger, transfers] = await Promise.all([
    fetchAll(env, "expense_categories?select=id,name,type"),
    fetchAll(env, "expense_subcategories?select=id,name,category_id"),
    fetchAll(env, "payment_accounts?select=id,name,currency"),
    fetchAll(env, `expense_ledger?expense_date=gte.${start}&expense_date=lte.${end}&select=*,events(name)`),
    fetchAll(env, `transfers?transfer_date=gte.${start}&transfer_date=lte.${end}&select=*`),
  ]);
  if (!cats || !subs || !accounts || !ledger) return json({ error: "could not load data" }, 502);
  const tr = transfers || [];
  const catById = new Map(cats.map((c) => [c.id, c])), subById = new Map(subs.map((s) => [s.id, s])), accById = new Map(accounts.map((a) => [a.id, a]));
  const feeIds = new Set(tr.map((t) => t.fee_ledger_id).filter(Boolean));

  const entries = [];
  for (const r of ledger) {
    const cat = catById.get(r.category_id), sub = subById.get(r.subcategory_id), acc = accById.get(r.account_id);
    const income = cat?.type === "income";
    entries.push({
      key: `e${r.id}`, kind: income ? "income" : "expense", id: r.id, txn_no: r.txn_no || null,
      date: String(r.expense_date).slice(0, 10), time: String(r.expense_time || "").slice(0, 5),
      category_id: r.category_id, category: cat?.name || "", subcategory_id: r.subcategory_id, subcategory: sub?.name || "",
      account_id: r.account_id, account: acc?.name || "", currency: acc?.currency || "IDR",
      amount: n(r.amount), description: r.description || "", tags: r.tags || [], used_by_ids: r.used_by_ids || [],
      repayment: income && cat?.name === "Debt Repayment", locked: feeIds.has(r.id), is_claimable: r.is_claimable ?? null,
      event_id: r.event_id || null, event: r.events?.name || null,
    });
  }
  for (const t of tr) {
    const f = accById.get(t.from_account_id), to = accById.get(t.to_account_id);
    entries.push({
      key: `t${t.id}`, kind: "transfer", id: t.id, txn_no: t.txn_no || null,
      date: String(t.transfer_date).slice(0, 10), time: String(t.transfer_time || "").slice(0, 5),
      from_account_id: t.from_account_id, from: f?.name || "", to_account_id: t.to_account_id, to: to?.name || "",
      currency: f?.currency || "IDR", to_currency: to?.currency || "IDR",
      amount: n(t.amount_out), amount_in: n(t.amount_in), fee_amount: n(t.fee_amount), description: t.description || "", locked: false,
    });
  }

  const matches = (e) => {
    if (type !== "all" && e.kind !== type) return false;
    if (dateFilter && e.date !== dateFilter) return false;
    if (flag === "untagged" && !(e.kind === "expense" && !(e.used_by_ids || []).length)) return false;
    if (flag === "noremarks" && !(e.kind !== "transfer" && !(e.description || "").trim())) return false;
    if (accountId && !(e.kind === "transfer" ? e.from_account_id === accountId || e.to_account_id === accountId : e.account_id === accountId)) return false;
    if (q) {
      const hay = [e.description, e.category, e.subcategory, e.account, e.from, e.to, e.txn_no, ...(e.tags || [])].filter(Boolean).join(" ").toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  };
  const filtered = entries.filter(matches).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time) || String(b.key).localeCompare(String(a.key)));

  const summary = { count: filtered.length, income: 0, expense: 0, repayments: 0, transfers: 0 };
  for (const e of filtered) {
    if (e.kind === "income") { if (e.repayment) summary.repayments += e.amount; else summary.income += e.amount; }
    else if (e.kind === "expense") summary.expense += e.amount;
    else summary.transfers++;
  }
  if (scopeYear) return json({ year, entries: filtered, total: filtered.length, offset: 0, limit: filtered.length, has_more: false, summary });
  return json({ year, month, entries: filtered.slice(offset, offset + limit), total: filtered.length, offset, limit, has_more: offset + limit < filtered.length, summary });
}
