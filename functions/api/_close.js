import { supabaseRequest, monthRange, fmtIDR } from "./_utils.js";

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const MANUAL = [
  { id: "m1", title: "I logged every cash and e-wallet payment of the month" },
  { id: "m2", title: "The payslip entries match the real payslip (gross pay, Pph21, deductions)" },
  { id: "m3", title: "My partner's entries are reviewed" },
  { id: "m4", title: "Refunds, reimbursements and loans paid back to me are recorded" },
  { id: "m5", title: "The balances in the snapshot match my bank and broker apps at month-end" },
  { id: "m6", title: "The USD rate used is the JISDOR rate of the last business day" },
  { id: "m7", title: "I wrote a reason for the biggest plan deviations in the notes" },
];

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
const day = (d) => String(d).slice(0, 10);
const pad = (v) => String(v).padStart(2, "0");
const dateLabel = (iso) => { const [y, m, d] = iso.split("-").map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };
const addDays = (iso, k) => new Date(Date.parse(iso + "T00:00:00Z") + k * 86400000).toISOString().slice(0, 10);

// The saved ticks, notes and status of a month. available is false until migration_v8_close.sql has been run.
export async function loadMonthRow(env, year, month) {
  const res = await supabaseRequest(env, `month_close?year=eq.${year}&month=eq.${month}&select=*`);
  if (!res.ok) return { available: false, row: null };
  return { available: true, row: (await res.json())[0] || null };
}

// A closed month is locked. Returns a message when the date falls in a closed month, otherwise null. Fails open.
export async function closedMonthError(env, dateStr) {
  try {
    const d = day(dateStr), y = Number(d.slice(0, 4)), m = Number(d.slice(5, 7));
    const { available, row } = await loadMonthRow(env, y, m);
    if (available && row && row.status === "closed") return `${MONTHS[m - 1]} ${y} is closed. Reopen it in Dashboard, Close before changing its entries.`;
  } catch { /* never block on a lookup failure */ }
  return null;
}

// Every automatic check of a month, the account reconciliation, and the manual checklist.
export async function computeClose(env, year, month, todayStr) {
  const [from, to] = monthRange(year, month);
  const floor = Number(env.CONTRIBUTION_FLOOR ?? 7000000), tol = Number(env.RECON_TOLERANCE ?? 1000);
  const [cats, subs, accounts, snaps, budgets, registry] = await Promise.all([
    fetchAll(env, "expense_categories?select=id,name,type"),
    fetchAll(env, "expense_subcategories?select=id,name,category_id"),
    fetchAll(env, "payment_accounts?select=id,name,currency,account_type"),
    fetchAll(env, "asset_snapshots?select=snapshot_date,platform,name,class,currency,value_native,idr_value,fx_rate,valuation_date,logger_account"),
    fetchAll(env, `budgets?year=eq.${year}&month=eq.${month}&select=planned_amount`),
    fetchAll(env, "asset_registry?select=platform,name,update_mode,stale_after_days&is_active=eq.true").catch(() => null),
  ]);
  if (!cats || !subs || !accounts) return null;
  const mrow = await loadMonthRow(env, year, month);
  const ticks = (mrow.row && mrow.row.ticks) || {};
  const catById = new Map(cats.map((c) => [c.id, c])), subName = new Map(subs.map((s) => [s.id, s.name])), accById = new Map(accounts.map((a) => [a.id, a]));

  // Snapshots: closing = dated on the last day of the month, opening = the latest one before that.
  const snapDates = snaps ? [...new Set(snaps.map((r) => day(r.snapshot_date)))].sort() : [];
  const closingDate = snapDates.includes(to) ? to : null;
  const openingDate = [...snapDates].filter((d) => d < to).pop() || null;
  const rowsOn = (d) => (snaps || []).filter((r) => day(r.snapshot_date) === d);

  const flowFrom = openingDate ? addDays(openingDate, 1) : from;
  const [ledgerMonth, ledgerFlow, transfersMonth, transfersFlow] = await Promise.all([
    fetchAll(env, `expense_ledger?expense_date=gte.${from}&expense_date=lte.${to}&select=id,expense_date,category_id,subcategory_id,account_id,amount,description`),
    fetchAll(env, `expense_ledger?expense_date=gte.${flowFrom}&expense_date=lte.${to}&select=id,expense_date,category_id,subcategory_id,account_id,amount`),
    fetchAll(env, `transfers?transfer_date=gte.${from}&transfer_date=lte.${to}&select=id,transfer_date,from_account_id,to_account_id,amount_out,amount_in,fee_amount,fee_ledger_id`),
    fetchAll(env, `transfers?transfer_date=gte.${flowFrom}&transfer_date=lte.${to}&select=id,transfer_date,from_account_id,to_account_id,amount_out,amount_in,fee_amount,fee_ledger_id`),
  ]);
  if (!ledgerMonth || !ledgerFlow) return null;
  const tr = transfersMonth || [], trFlow = transfersFlow || [];
  const checks = [];
  const add = (id, title, state, detail, blocking, fix) => checks.push({ id, title, state, detail, blocking: !!blocking, fix: fix || "" });

  // 1 entries logged
  const days = new Set([...ledgerMonth.map((r) => day(r.expense_date)), ...tr.map((t) => day(t.transfer_date))]);
  add("entries", "Entries are logged", ledgerMonth.length + tr.length > 0 ? "pass" : "fail", `${ledgerMonth.length + tr.length} entries on ${days.size} days`, true, "Log the month's entries first.");
  // 2 gaps
  const lastDay = todayStr && todayStr.slice(0, 7) === `${year}-${pad(month)}` && todayStr < to ? todayStr : to;
  const gaps = [];
  for (let d = from; d <= lastDay; d = addDays(d, 1)) if (!days.has(d)) gaps.push(Number(d.slice(8, 10)));
  add("gaps", "Days with no entries", gaps.length === 0 ? "pass" : "warn", gaps.length === 0 ? "Every day has an entry" : `No entries on ${gaps.slice(0, 8).join(", ")}${gaps.length > 8 ? ` and ${gaps.length - 8} more` : ""} ${MONTHS[month - 1]}`, false, "Check whether those days really had no spending.");
  // 3 salary
  const salary = ledgerMonth.filter((r) => subName.get(r.subcategory_id) === "Routine Base Pay");
  add("salary", "Salary is logged", salary.length ? "pass" : "fail", salary.length ? `${salary.length} entry, ${fmtIDR(salary.reduce((t, r) => t + n(r.amount), 0))}` : "No Routine Base Pay entry", true, "Log the payslip: gross pay, Pph21 and deductions.");
  // 4 mortgage
  const mort = ledgerMonth.filter((r) => subName.get(r.subcategory_id) === "Debt & Financing");
  add("mortgage", "Mortgage installment is logged", mort.length ? "pass" : "fail", mort.length ? fmtIDR(mort.reduce((t, r) => t + n(r.amount), 0)) : "No Debt & Financing entry", true, "Log the installment from the bank account.");
  // 5 contributions: transfers from a spending account into an investment or savings account
  const contrib = tr.filter((t) => { const a = accById.get(t.from_account_id), b = accById.get(t.to_account_id); return a && b && a.account_type === "spending" && ["investment", "savings"].includes(b.account_type); }).reduce((s, t) => s + n(t.amount_out), 0);
  add("contrib", "Monthly contribution is made", contrib >= floor ? "pass" : "warn", `${fmtIDR(contrib)} of ${fmtIDR(floor)}`, false, "Log the contributions as transfers, or note why the month had none.");
  // 6 fees
  const noFee = tr.filter((t) => n(t.fee_amount) > 0 && (accById.get(t.from_account_id)?.currency || "IDR") === "IDR" && !t.fee_ledger_id);
  add("fees", "Transfer fees are booked as expenses", noFee.length === 0 ? "pass" : "fail", noFee.length === 0 ? "Every fee is booked" : `${noFee.length} transfer(s) with a fee that is not booked`, true, "Edit those transfers and save them again.");
  // 7 others
  const othersId = cats.find((c) => c.name === "Others")?.id;
  const others = othersId ? ledgerMonth.filter((r) => r.category_id === othersId) : [];
  add("others", "Entries left in Others", others.length === 0 ? "pass" : "warn", others.length === 0 ? "None" : `${others.length} entries, ${fmtIDR(others.reduce((t, r) => t + n(r.amount), 0))}`, false, "Move them to a proper category if you can.");
  // 8 duplicates
  const seen = new Map();
  for (const r of ledgerMonth) { const k = [day(r.expense_date), r.amount, r.account_id, r.subcategory_id].join("|"); seen.set(k, (seen.get(k) || 0) + 1); }
  const dupes = [...seen.values()].filter((c) => c > 1).length;
  add("dupes", "Possible double entries", dupes === 0 ? "pass" : "warn", dupes === 0 ? "None found" : `${dupes} group(s) with the same day, amount, account and subcategory`, false, "Open the Ledger and delete any real duplicate.");
  // 9 budget loaded
  add("plan", "A budget exists for the month", budgets && budgets.length ? "pass" : "warn", budgets && budgets.length ? `${budgets.length} budget lines` : "No budget lines for this month", false, "Load the plan so the report can compare.");
  // 10 snapshot
  if (snaps === null) add("snapshot", "Month-end snapshot is imported", "fail", "The snapshot table is missing", true, "Run migration_v6_snapshots.sql and import the snapshot.");
  else add("snapshot", "Month-end snapshot is imported", closingDate ? "pass" : "fail", closingDate ? `Snapshot of ${dateLabel(closingDate)}, ${rowsOn(closingDate).length} rows` : `Expected a snapshot dated ${dateLabel(to)}${snapDates.length ? `, the latest is ${dateLabel(snapDates[snapDates.length - 1])}` : ""}`, true, "Update the registry to the month-end date and import it.");
  // 11 valuations
  if (closingDate) {
    const rows = rowsOn(closingDate);
    // A line in the registry only needs a fresh value when its own rhythm says so (a monthly line valued within the last 31 days before
    // the snapshot is fine, and so is a value typed afterwards). Calculated lines are carried. A line outside the registry must be valued on the date.
    const regBy = new Map((Array.isArray(registry) ? registry : []).map((g) => [`${g.platform}\u0000${g.name}`, g]));
    const gap = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
    const unvalued = rows.filter((r) => {
      const g = regBy.get(`${r.platform}\u0000${r.name}`), vd = r.valuation_date ? day(r.valuation_date) : null;
      if (!g) return !vd || vd !== closingDate;
      if (g.update_mode === "calculated") return false;
      const limit = g.stale_after_days ?? 31;
      return !vd || gap(vd, closingDate) > limit;
    });
    const stale = unvalued.length;
    const noFx = rows.filter((r) => (r.currency || "IDR") !== "IDR" && !n(r.fx_rate)).length;
    add("valued", "Every row is valued on the snapshot date", stale + noFx === 0 ? "pass" : "fail", stale + noFx === 0 ? `${rows.length} rows valued with a rate where needed` : `${stale} row(s) need a value${stale ? ": " + unvalued.slice(0, 4).map((r) => r.name).join(", ") + (stale > 4 ? " and more" : "") : ""}, ${noFx} foreign row(s) without a rate`, true, "Enter those values in Assets, Asset values.");
  } else add("valued", "Every row is valued on the snapshot date", "skip", "Needs the month-end snapshot", true, "");

  // Reconciliation: opening snapshot + movement in the logger = closing snapshot, for every spending account
  const recon = { opening_date: openingDate, closing_date: closingDate, from: flowFrom, to, rows: [] };
  if (closingDate && openingDate) {
    const sumBy = (rows, name, f) => rows.filter((r) => r.logger_account === name).reduce((t, r) => t + n(r[f]), 0);
    const has = (rows, name) => rows.some((r) => r.logger_account === name);
    const open = rowsOn(openingDate), close = rowsOn(closingDate);
    for (const a of accounts) {
      if (!has(open, a.name) && !has(close, a.name)) continue;
      const foreign = (a.currency || "IDR") !== "IDR", field = foreign ? "value_native" : "idr_value";
      let inflow = 0, outflow = 0;
      if (!foreign) for (const r of ledgerFlow) if (r.account_id === a.id) { if (catById.get(r.category_id)?.type === "income") inflow += n(r.amount); else outflow += n(r.amount); }
      for (const t of trFlow) { if (t.from_account_id === a.id) outflow += n(t.amount_out); if (t.to_account_id === a.id) inflow += n(t.amount_in); }
      const opening = sumBy(open, a.name, field), closing = sumBy(close, a.name, field), expected = opening + inflow - outflow, diff = closing - expected;
      const strict = a.account_type === "spending", limit = foreign ? 1 : tol;
      const complete = has(open, a.name) && has(close, a.name);
      recon.rows.push({ account: a.name, currency: a.currency || "IDR", type: a.account_type, strict, opening, inflow, outflow, expected, closing, diff, state: !complete ? "warn" : !strict ? "info" : Math.abs(diff) <= limit ? "pass" : "fail" });
    }
    const bad = recon.rows.filter((r) => r.state === "fail"), partial = recon.rows.filter((r) => r.state === "warn");
    add("recon", "Spending accounts reconcile", bad.length ? "fail" : "pass", bad.length ? bad.map((r) => `${r.account} differs by ${r.currency === "IDR" ? fmtIDR(r.diff) : r.diff.toFixed(2) + " " + r.currency}`).join("; ") : `${recon.rows.filter((r) => r.strict).length} accounts match within ${fmtIDR(tol)}${partial.length ? `, ${partial.length} missing from one snapshot` : ""}`, true, "A difference means a missing or wrong entry. Fix it in the logger, not in the snapshot.");
  } else add("recon", "Spending accounts reconcile", "skip", closingDate ? "No opening snapshot to start from" : "Needs the month-end snapshot", true, "");

  const manual = MANUAL.map((m) => ({ ...m, done: ticks[m.id] === true }));
  const blockingOpen = checks.filter((c) => c.blocking && c.state !== "pass");
  const done = manual.filter((m) => m.done).length + checks.filter((c) => c.state === "pass").length;
  const total = manual.length + checks.length;
  return {
    year, month, label: `${MONTHS[month - 1]} ${year}`, period: { from, to }, available: mrow.available,
    status: mrow.row?.status || "open", closed_at: mrow.row?.closed_at || null, closed_by: mrow.row?.closed_by || null, notes: mrow.row?.notes || "",
    checks, recon, manual, ready: blockingOpen.length === 0 && manual.every((m) => m.done), blocking_open: blockingOpen.map((c) => c.id), progress: { done, total },
  };
}
