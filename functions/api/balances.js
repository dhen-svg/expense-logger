import { requireAuth, json, fetchAll } from "./_utils.js";

// Live balance of every account: the latest snapshot (the starting point) plus everything logged after it.
// Same rules as the month-end reconciliation: income is money in, any other entry is money out; a transfer is out of one account and into another.
// Money entered after the snapshot date counts; money on or before it is already inside the snapshot.
const day = (v) => String(v).slice(0, 10);
const n = (v) => (v === null || v === undefined || v === "" ? 0 : Number(v));
const addDays = (iso, k) => new Date(Date.parse(iso) + k * 86400000).toISOString().slice(0, 10);

export async function onRequestGet(context) {
  const { request, env } = context;
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: "unauthorized" }, 401);
  const today = new Date().toISOString().slice(0, 10), upTo = addDays(today, 1);   // +1: the phone's date can be a day ahead of the server's
  const [cats, accounts, snaps] = await Promise.all([
    fetchAll(env, "expense_categories?select=id,type"),
    fetchAll(env, "payment_accounts?select=id,name,currency,account_type&order=id.asc"),
    fetchAll(env, "asset_snapshots?select=snapshot_date,currency,value_native,idr_value,logger_account&order=snapshot_date.desc"),
  ]);
  if (!cats || !accounts) return json({ error: "failed to load balances" }, 502);
  const spending = accounts;   // every account; one without a starting value gets no balance
  const anchorOf = new Map();   // account name -> the latest snapshot date (not after today) that has rows for it
  for (const s of snaps || []) { const d = day(s.snapshot_date); if (d > today || !s.logger_account) continue; if (!anchorOf.has(s.logger_account) || d > anchorOf.get(s.logger_account)) anchorOf.set(s.logger_account, d); }
  const dates = spending.map((a) => anchorOf.get(a.name)).filter(Boolean).sort();
  const anyUnanchored = spending.some((a) => !anchorOf.get(a.name));
  const from = anyUnanchored ? "1900-01-01" : dates.length ? addDays(dates[0], 1) : null;   // an account with no starting value is counted from the very first entry
  const [ledger, transfers] = from ? await Promise.all([
    fetchAll(env, `expense_ledger?expense_date=gte.${from}&expense_date=lte.${upTo}&select=id,expense_date,category_id,account_id,amount`),
    fetchAll(env, `transfers?transfer_date=gte.${from}&transfer_date=lte.${upTo}&select=id,transfer_date,from_account_id,to_account_id,amount_out,amount_in`),
  ]) : [[], []];
  if (!ledger || !transfers) return json({ error: "failed to load balances" }, 502);
  const typeOf = new Map(cats.map((c) => [c.id, c.type])), rows = [];
  for (const a of spending) {
    const anchor = anchorOf.get(a.name) || null, foreign = (a.currency || "IDR") !== "IDR";
    const row = { id: a.id, account: a.name, currency: a.currency || "IDR", anchor_date: anchor, has_start: !!anchor, opening: 0, inflow: 0, outflow: 0, balance: 0 };
    {
      // with a starting value: that value plus everything after its date. Without one: zero plus everything ever logged, so a missing starting value shows up as a wrong (often negative) balance instead of hiding
      if (anchor) { const mine = (snaps || []).filter((s) => s.logger_account === a.name && day(s.snapshot_date) === anchor); row.opening = mine.reduce((t, s) => t + n(foreign ? s.value_native : s.idr_value), 0); }
      const after = (d) => (!anchor || d > anchor) && d <= upTo;
      if (!foreign) for (const r of ledger) if (r.account_id === a.id && after(day(r.expense_date))) { if (typeOf.get(r.category_id) === "income") row.inflow += n(r.amount); else row.outflow += n(r.amount); }
      for (const t of transfers) { if (!after(day(t.transfer_date))) continue; if (t.from_account_id === a.id) row.outflow += n(t.amount_out); if (t.to_account_id === a.id) row.inflow += n(t.amount_in); }
      row.balance = Math.round((row.opening + row.inflow - row.outflow) * 100) / 100;
    }
    rows.push(row);
  }
  return json({ as_of: today, accounts: rows });
}
