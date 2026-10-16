import { supabaseRequest, monthRange } from "./_utils.js";
import { computeClose, MONTHS } from "./_close.js";
import { buildAssets } from "./dashboard.js";
import { buildXlsx } from "./_xlsx.js";
import { Pdf } from "./_pdf.js";
import { buildCsv, parsePeriod, sendFile } from "./_export.js";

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
const dateLabel = (iso) => { const [y, m, d] = iso.split("-").map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };
const rp = (v) => (v < 0 ? "-" : "") + "Rp " + Math.round(Math.abs(v)).toLocaleString("id-ID");
const nat = (v, cur) => (!cur || cur === "IDR" ? rp(v) : `${cur} ${Number(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
export const compact = (v) => { const a = Math.abs(v), s = v < 0 ? "-" : ""; if (a >= 1e9) return `${s}Rp ${(a / 1e9).toFixed(2).replace(".", ",")} mlr`; if (a >= 1e6) return `${s}Rp ${(a / 1e6).toFixed(1).replace(".", ",")} jt`; return rp(v); };
const pts = (k) => `${k} point${k === 1 ? "" : "s"}`;
const pct = (x, d = 0) => (x === null || x === undefined ? "n/a" : `${(x * 100).toFixed(d).replace(".", ",")}%`);
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));

// Everything the reports need, for one month. Returns null if the data cannot be loaded.
export async function loadReportData(env, year, month, todayStr) {
  const close = await computeClose(env, year, month, todayStr);
  if (!close) return null;
  const [from, to] = monthRange(year, month);
  const [cats, subs, accounts, spenders, ytdRows, transfers, budgets, incPlan, snaps] = await Promise.all([
    fetchAll(env, "expense_categories?select=id,name,type"), fetchAll(env, "expense_subcategories?select=id,name,category_id"),
    fetchAll(env, "payment_accounts?select=id,name,currency,account_type"), fetchAll(env, "spenders?select=id,name"),
    fetchAll(env, `expense_ledger?expense_date=gte.${year}-01-01&expense_date=lte.${to}&select=*`),
    fetchAll(env, `transfers?transfer_date=gte.${from}&transfer_date=lte.${to}&select=*`),
    fetchAll(env, `budgets?year=eq.${year}&month=lte.${month}&select=category_id,subcategory_id,month,planned_amount`),
    fetchAll(env, `income_plan?year=eq.${year}&month=lte.${month}&select=category_id,month,planned_amount`),
    fetchAll(env, "asset_snapshots?select=*"),
  ]);
  if (!cats || !subs || !accounts || !ytdRows) return null;
  const catBy = new Map(cats.map((c) => [c.id, c])), subBy = new Map(subs.map((s) => [s.id, s])), accBy = new Map(accounts.map((a) => [a.id, a])), spBy = new Map((spenders || []).map((s) => [s.id, s.name]));
  const kind = (r) => { const c = catBy.get(r.category_id); if (!c || c.type !== "income") return "expense"; return c.name === "Debt Repayment" ? "repay" : "income"; };
  const mo = (r) => Number(day(r.expense_date).slice(5, 7));
  const tot = (rows) => rows.reduce((s, r) => { s[kind(r)] += n(r.amount); return s; }, { income: 0, expense: 0, repay: 0 });
  const monthRows = ytdRows.filter((r) => mo(r) === month);
  let prevRows = month > 1 ? ytdRows.filter((r) => mo(r) === month - 1) : null;
  if (prevRows && prevRows.length === 0) prevRows = null; // nothing was logged last month, so there is nothing to compare with
  const cur = tot(monthRows), prev = prevRows ? tot(prevRows) : null, ytd = tot(ytdRows);
  const rate = (t) => (t && t.income > 0 ? (t.income - t.expense) / t.income : null);

  // Spending by category and subcategory, with last month and the plan
  const cat = new Map();
  const ensure = (id) => { if (!cat.has(id)) cat.set(id, { id, name: catBy.get(id)?.name || "Other", amount: 0, prev: prevRows ? 0 : null, plan: 0, subs: new Map() }); return cat.get(id); };
  const ensureSub = (c, id) => { if (!c.subs.has(id)) c.subs.set(id, { name: subBy.get(id)?.name || "Other", amount: 0, plan: 0 }); return c.subs.get(id); };
  for (const r of monthRows) if (kind(r) === "expense") { const c = ensure(r.category_id); c.amount += n(r.amount); ensureSub(c, r.subcategory_id).amount += n(r.amount); }
  if (prevRows) for (const r of prevRows) if (kind(r) === "expense") ensure(r.category_id).prev += n(r.amount);
  let planMonth = 0, planYtd = 0;
  for (const b of budgets || []) {
    if (catBy.get(b.category_id)?.type === "income") continue;
    planYtd += n(b.planned_amount);
    if (b.month !== month) continue;
    planMonth += n(b.planned_amount); const c = ensure(b.category_id); c.plan += n(b.planned_amount); if (b.subcategory_id) ensureSub(c, b.subcategory_id).plan += n(b.planned_amount);
  }
  const categories = [...cat.values()].map((c) => ({ id: c.id, name: c.name, amount: c.amount, prev: c.prev, plan: c.plan, variance: c.amount - c.plan, share: cur.expense > 0 ? c.amount / cur.expense : 0,
    subs: [...c.subs.values()].map((s) => ({ ...s, variance: s.amount - s.plan })).sort((a, b) => Math.max(b.amount, b.plan) - Math.max(a.amount, a.plan)) })).sort((a, b) => Math.max(b.amount, b.plan) - Math.max(a.amount, a.plan));

  // Income against its plan (loan repayments are not income)
  const inc = new Map();
  for (const r of monthRows) if (kind(r) === "income") inc.set(r.category_id, { name: catBy.get(r.category_id)?.name, amount: (inc.get(r.category_id)?.amount || 0) + n(r.amount), plan: inc.get(r.category_id)?.plan || 0 });
  for (const p of incPlan || []) { if (p.month !== month || catBy.get(p.category_id)?.name === "Debt Repayment") continue; const e = inc.get(p.category_id) || { name: catBy.get(p.category_id)?.name, amount: 0, plan: 0 }; e.plan += n(p.planned_amount); inc.set(p.category_id, e); }
  const income = [...inc.values()].sort((a, b) => Math.max(b.amount, b.plan) - Math.max(a.amount, a.plan));

  // Contributions: transfers from a spending account into an investment or savings account
  const contributions = (transfers || []).filter((t) => accBy.get(t.from_account_id)?.account_type === "spending" && ["investment", "savings"].includes(accBy.get(t.to_account_id)?.account_type))
    .map((t) => ({ date: day(t.transfer_date), to: accBy.get(t.to_account_id)?.name, amount: n(t.amount_out), currency: accBy.get(t.from_account_id)?.currency || "IDR" }));

  // Transactions, newest last
  const tx = [];
  for (const r of monthRows) tx.push({ date: day(r.expense_date), time: String(r.expense_time || "").slice(0, 5), type: kind(r) === "expense" ? "Expense" : kind(r) === "income" ? "Income" : "Loan repayment", no: r.txn_no || "", category: catBy.get(r.category_id)?.name || "", subcategory: subBy.get(r.subcategory_id)?.name || "", account: accBy.get(r.account_id)?.name || "", from: "", to: "", amount: n(r.amount), currency: accBy.get(r.account_id)?.currency || "IDR", received: null, fee: null, description: r.description || "", tags: (r.tags || []).join(" "), used_by: (r.used_by_ids || []).map((id) => spBy.get(id)).filter(Boolean).join(", ") });
  for (const t of transfers || []) tx.push({ date: day(t.transfer_date), time: String(t.transfer_time || "").slice(0, 5), type: "Transfer", no: t.txn_no || "", category: "", subcategory: "", account: "", from: accBy.get(t.from_account_id)?.name || "", to: accBy.get(t.to_account_id)?.name || "", amount: n(t.amount_out), currency: accBy.get(t.from_account_id)?.currency || "IDR", received: n(t.amount_in), fee: n(t.fee_amount), description: t.description || "", tags: "", used_by: "" });
  tx.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));

  const closingDate = close.recon.closing_date;
  const valuations = closingDate && snaps ? snaps.filter((r) => day(r.snapshot_date) === closingDate) : [];
  const assets = closingDate && snaps ? buildAssets(snaps.filter((r) => day(r.snapshot_date) <= closingDate), env, todayStr || to) : null;
  const closed = close.status === "closed";
  return {
    meta: { year, month, label: `${MONTHS[month - 1]} ${year}`, prevLabel: month > 1 ? MONTHS[month - 2] : null, from, to, generated_at: new Date().toISOString(), closed, closed_at: close.closed_at, closed_by: close.closed_by, open_items: close.manual.filter((m) => !m.done).length + close.checks.filter((c) => c.blocking && c.state !== "pass").length },
    summary: { income: cur.income, expense: cur.expense, kept: cur.income - cur.expense, rate: rate(cur), repayments: cur.repay, prev: prev ? { income: prev.income, expense: prev.expense, kept: prev.income - prev.expense, rate: rate(prev) } : null,
      ytd: { income: ytd.income, expense: ytd.expense, kept: ytd.income - ytd.expense, rate: rate(ytd), plan: planYtd }, plan: planMonth, contributions: contributions.reduce((s, c) => s + c.amount, 0), entries: monthRows.length + (transfers || []).length },
    categories, income, contributions, accounts: close.recon.rows, recon: { opening: close.recon.opening_date, closing: close.recon.closing_date, from: close.recon.from },
    assets, valuations, transactions: tx, checks: close.checks, manual: close.manual, notes: close.notes,
  };
}

export const valuationsCsv = (d) => {
  const cell = (v) => { const s = v === null || v === undefined ? "" : String(v); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const head = ["snapshot_date", "platform", "name", "class", "subtype", "currency", "qty", "price", "value_native", "fx_rate", "idr_value", "valuation_date", "logger_account"];
  const lines = [head.join(",")].concat(d.valuations.map((r) => head.map((h) => cell(h.endsWith("date") ? (r[h] ? day(r[h]) : "") : r[h])).join(",")));
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
};

export function shortReport(d) {
  const s = d.summary, L = [];
  L.push(`<b>MONTH REPORT · ${d.meta.label}</b>${d.meta.closed ? "" : " (DRAFT, not closed yet)"}`);
  L.push(`Came in ${compact(s.income)} · Spent ${compact(s.expense)} · Kept ${compact(s.kept)}${s.rate === null ? "" : ` (${pct(s.rate)})`}`);
  if (s.prev) {
    const bits = [];
    if (s.prev.expense > 0) { const ch = Math.round(((s.expense - s.prev.expense) / s.prev.expense) * 100); bits.push(`spending ${ch === 0 ? "unchanged" : (ch > 0 ? "up " : "down ") + Math.abs(ch) + "%"}`); }
    if (s.rate !== null && s.prev.rate !== null) { const df = Math.round((s.rate - s.prev.rate) * 100); bits.push(`savings rate ${df === 0 ? "unchanged" : (df > 0 ? "up " : "down ") + pts(Math.abs(df))}`); }
    if (bits.length) L.push(`Against ${d.meta.prevLabel}: ${bits.join(", ")}`);
  }
  const top = d.categories.filter((c) => c.amount > 0).slice(0, 4).map((c) => { const ch = c.prev === null ? "" : c.prev === 0 ? ", new" : `, ${Math.round(((c.amount - c.prev) / c.prev) * 100) >= 0 ? "+" : ""}${Math.round(((c.amount - c.prev) / c.prev) * 100)}%`; return `${esc(c.name)} ${compact(c.amount)} (${pct(c.share)}${ch})`; });
  if (top.length) L.push(`Biggest: ${top.join("; ")}`);
  if (s.plan > 0) {
    L.push(`Against plan: spent ${compact(s.expense)} of ${compact(s.plan)} (${pct(s.expense / s.plan)})`);
    const over = d.categories.filter((c) => c.plan > 0 || c.amount > 0).sort((a, b) => b.variance - a.variance);
    const o = over.filter((c) => c.variance > 0).slice(0, 2).map((c) => `${esc(c.name)} +${compact(c.variance)}`), u = [...over].reverse().filter((c) => c.variance < 0).slice(0, 1).map((c) => `${esc(c.name)} ${compact(c.variance)}`);
    if (o.length || u.length) L.push(`Over plan: ${o.join(", ") || "none"}. Under: ${u.join(", ") || "none"}`);
  }
  if (d.income.some((i) => i.plan > 0)) { const ip = d.income.reduce((t, i) => t + i.plan, 0), ia = d.income.reduce((t, i) => t + i.amount, 0); L.push(`Income against plan: ${compact(ia)} of ${compact(ip)}`); }
  L.push(`Contributions: ${compact(s.contributions)}`);
  if (d.assets && !d.assets.empty) {
    const a = d.assets, parts = [], mv = (from) => { const df = a.net_worth - from; return `${df >= 0 ? "up " : "down "}${compact(Math.abs(df))}${from ? ` (${df >= 0 ? "+" : "-"}${pct(Math.abs(df / from), 1)})` : ""}`; };
    if (a.compare && a.compare.month) parts.push(`${mv(a.compare.month.net_worth)} on last month`); else if (a.previous_net_worth !== null) parts.push(`${a.net_worth >= a.previous_net_worth ? "up " : "down "}${compact(Math.abs(a.net_worth - a.previous_net_worth))} since ${dateLabel(a.previous_date)}`);
    if (a.compare && a.compare.year) parts.push(`${mv(a.compare.year.net_worth)} since Dec ${d.meta.year - 1}`);
    L.push(`Net worth ${compact(a.net_worth)}${parts.length ? ": " + parts.join(", ") : ""}`); L.push(`Emergency funds: IDR ${Math.round(a.emergency.idr.funded * 100)}%, USD ${Math.round(a.emergency.fx.funded * 100)}%`); }
  const warns = d.checks.filter((c) => c.state === "warn").length;
  L.push(d.meta.closed ? `Checked and closed by ${esc(d.meta.closed_by || "?")}${d.meta.closed_at ? " on " + dateLabel(String(d.meta.closed_at).slice(0, 10)) : ""}${warns ? `. ${warns} note(s) in the full report.` : "."}` : `Draft: ${d.meta.open_items} checklist item(s) still open.`);
  return L.join("\n");
}

export function buildReportXlsx(d) {
  const s = d.summary, st = d.meta.closed ? `Closed by ${d.meta.closed_by || "?"} on ${d.meta.closed_at ? dateLabel(String(d.meta.closed_at).slice(0, 10)) : "?"}` : `DRAFT: ${d.meta.open_items} checklist item(s) still open`;
  const kv = (k, v, sty, note) => [k, sty ? { v, s: sty } : v, note || ""];
  const sheets = [];
  sheets.push({ name: "Summary", widths: [34, 20, 46], rows: [
    [{ v: `Month report ${d.meta.label}`, s: "title" }], [st], [`Period ${dateLabel(d.meta.from)} to ${dateLabel(d.meta.to)}. Amounts in rupiah. Loan repayments received are not income.`], [],
    [{ v: "Measure", s: "head" }, { v: "Amount", s: "head" }, { v: "Note", s: "head" }],
    kv("Came in", s.income, "money", "Gross, before Pph21 and deductions"), kv("Spent", s.expense, "money", "Includes Pph21 and payslip deductions"), kv("Kept", s.kept, "moneybold"), kv("Savings rate", s.rate, "pct"),
    kv("Loan repayments received", s.repayments, "money", "Not counted above"), kv("Contributions to investments and savings", s.contributions, "money", "Transfers from spending accounts"),
    kv("Plan for the month (spending)", s.plan, "money"), kv("Spent against plan", s.plan > 0 ? s.expense / s.plan : null, "pct"), [],
    [{ v: s.prev ? `Last month (${d.meta.prevLabel})` : "Last month", s: "bold" }],
    ...(s.prev ? [kv("Came in", s.prev.income, "money"), kv("Spent", s.prev.expense, "money"), kv("Kept", s.prev.kept, "money"), kv("Savings rate", s.prev.rate, "pct")] : [["No earlier month this year"]]), [],
    [{ v: "Year to date", s: "bold" }], kv("Came in", s.ytd.income, "money"), kv("Spent", s.ytd.expense, "money"), kv("Kept", s.ytd.kept, "money"), kv("Savings rate", s.ytd.rate, "pct"), kv("Plan to date (spending)", s.ytd.plan, "money"),
    ...(d.assets && !d.assets.empty ? [[], [{ v: `Net worth at ${dateLabel(d.assets.latest_date)}`, s: "bold" }], kv("Net worth", d.assets.net_worth, "moneybold"), kv("Change since the previous snapshot", d.assets.previous_net_worth === null ? null : d.assets.net_worth - d.assets.previous_net_worth, "money", d.assets.previous_date ? `Since ${dateLabel(d.assets.previous_date)}` : ""), kv("IDR emergency fund funded", d.assets.emergency.idr.funded, "pct"), kv("Foreign emergency fund funded", d.assets.emergency.fx.funded, "pct")] : []),
  ] });
  const crow = [["Category", "Subcategory", "Plan", "Spent", "Share", "Over (+) or under (-) plan", "Last month", "Change"]];
  for (const c of d.categories) {
    crow.push([{ v: c.name, s: "bold" }, "", c.plan, { v: c.amount, s: "moneybold" }, { v: c.share, s: "pct" }, { v: c.variance, s: "money" }, c.prev === null ? "" : c.prev, c.prev ? { v: (c.amount - c.prev) / c.prev, s: "pct" } : c.prev === 0 && c.amount > 0 ? "new" : ""]);
    for (const x of c.subs) crow.push(["", x.name, x.plan, x.amount, "", x.variance, "", ""]);
  }
  crow.push([{ v: "Total", s: "bold" }, "", { v: s.plan, s: "moneybold" }, { v: s.expense, s: "moneybold" }, "", { v: s.expense - s.plan, s: "moneybold" }, s.prev ? s.prev.expense : "", ""]);
  sheets.push({ name: "Spending", header: true, freeze: 1, filter: true, widths: [26, 30, 16, 16, 9, 24, 16, 10], formats: ["default", "default", "money", "money", "pct", "money", "money", "pct"], rows: crow });
  sheets.push({ name: "Income", header: true, freeze: 1, widths: [30, 18, 18, 18], formats: ["default", "money", "money", "money"], rows: [["Category", "Came in", "Plan", "Difference"], ...d.income.map((i) => [i.name, i.amount, i.plan, i.amount - i.plan]), [{ v: "Total", s: "bold" }, { v: d.income.reduce((t, i) => t + i.amount, 0), s: "moneybold" }, { v: d.income.reduce((t, i) => t + i.plan, 0), s: "moneybold" }, ""], [], ["Loan repayments received (not income)", s.repayments]] });
  const arows = [["Account", "Type", "Currency", "Opening", "In", "Out", "Expected closing", "Closing in snapshot", "Difference", "Result"]];
  for (const a of d.accounts) { const f = (v) => ({ v, s: a.currency === "IDR" ? "money" : "dec" }); arows.push([a.account, a.type, a.currency, f(a.opening), f(a.inflow), f(a.outflow), f(a.expected), f(a.closing), f(a.diff), a.state === "pass" ? "Matches" : a.state === "fail" ? "DIFFERENCE" : a.state === "info" ? "Information (market value moves)" : "Missing from one snapshot"]); }
  arows.push([], [d.recon.opening ? `Opening snapshot ${dateLabel(d.recon.opening)}, movement from ${dateLabel(d.recon.from)} to ${dateLabel(d.meta.to)}, closing snapshot ${d.recon.closing ? dateLabel(d.recon.closing) : "missing"}.` : "No opening snapshot, so accounts could not be reconciled."]);
  sheets.push({ name: "Accounts", header: true, freeze: 1, widths: [24, 12, 10, 18, 16, 16, 18, 20, 14, 30], rows: arows });
  {
    const a = d.assets, mo = a && a.compare && a.compare.month, ye = a && a.compare && a.compare.year;
    const classes = a ? [...new Set([...Object.keys(a.compare.now_by_class), ...Object.keys(mo ? mo.by_class : {}), ...Object.keys(ye ? ye.by_class : {})])] : [];
    const order = ["Cash", "Investment", "Property", "Vehicle", "Retirement Plan", "Liability"], list = [...order.filter((c) => classes.includes(c)), ...classes.filter((c) => !order.includes(c))];
    const ch = (now, was) => (was === undefined || was === null ? "" : now - was), pc = (now, was) => (was ? { v: (now - was) / Math.abs(was), s: "pct" } : "");
    const nrows = [["Class", "Now", mo ? `Last month (${dateLabel(mo.date)})` : "Last month", "Change", "Change %", ye ? `Year end (${dateLabel(ye.date)})` : `Year end (31 Dec ${d.meta.year - 1})`, "Change since year end", "Change % since year end"]];
    if (a) {
      for (const c of list) { const now = a.compare.now_by_class[c] || 0, m = mo ? mo.by_class[c] || 0 : null, y = ye ? ye.by_class[c] || 0 : null; nrows.push([c, now, m === null ? "" : m, ch(now, m), pc(now, m), y === null ? "" : y, ch(now, y), pc(now, y)]); }
      nrows.push([{ v: "Net worth", s: "bold" }, { v: a.net_worth, s: "moneybold" }, mo ? { v: mo.net_worth, s: "moneybold" } : "", mo ? { v: a.net_worth - mo.net_worth, s: "moneybold" } : "", mo ? pc(a.net_worth, mo.net_worth) : "", ye ? { v: ye.net_worth, s: "moneybold" } : "", ye ? { v: a.net_worth - ye.net_worth, s: "moneybold" } : "", ye ? pc(a.net_worth, ye.net_worth) : ""]);
      nrows.push([], [mo ? "" : `No snapshot dated the last day of the previous month, so there is no month-on-month comparison.${a.previous_date ? ` The previous snapshot is ${dateLabel(a.previous_date)}.` : ""}`], [ye ? "" : `No snapshot dated 31 Dec ${d.meta.year - 1}, so there is no comparison with the end of last year. Import one to see the drift.`]);
    } else nrows.push(["No month-end snapshot for this month."]);
    sheets.push({ name: "Net worth", header: true, freeze: 1, widths: [22, 18, 30, 18, 12, 30, 22, 22], formats: ["default", "money", "money", "money", "pct", "money", "money", "pct"], rows: nrows });
  }
  const v = d.valuations, vrows = [["Platform", "Name", "Class", "Subtype", "Currency", "Quantity", "Price", "Value in own currency", "Rate to IDR", "Value in IDR", "Valued on", "Logger account"]];
  for (const r of v) vrows.push([r.platform, r.name, r.class, r.subtype || "", r.currency, { v: n(r.qty), s: "dec" }, { v: n(r.price), s: "dec" }, { v: n(r.value_native), s: "dec" }, { v: n(r.fx_rate), s: "dec" }, { v: n(r.idr_value), s: "money" }, r.valuation_date ? day(r.valuation_date) : "", r.logger_account || ""]);
  vrows.push([{ v: "Net worth", s: "bold" }, "", "", "", "", "", "", "", "", { v: v.reduce((t, r) => t + n(r.idr_value), 0), s: "moneybold" }]);
  const cls = new Map(); for (const r of v) cls.set(r.class, (cls.get(r.class) || 0) + n(r.idr_value));
  vrows.push([], [{ v: "By class", s: "bold" }], ...[...cls.entries()].map(([k, x]) => [k, "", "", "", "", "", "", "", "", x]));
  sheets.push({ name: "Valuations", header: true, freeze: 1, filter: true, widths: [16, 30, 16, 16, 9, 12, 14, 20, 12, 20, 12, 22], rows: vrows });
  const trows = [["Date", "Time", "Type", "No", "Category", "Subcategory", "Account", "From", "To", "Amount", "Currency", "Received", "Fee", "Description", "Tags", "Used by"]];
  for (const t of d.transactions) { const sty = t.currency === "IDR" ? "money" : "dec"; trows.push([t.date, t.time, t.type, t.no, t.category, t.subcategory, t.account, t.from, t.to, { v: t.amount, s: sty }, t.currency, t.received === null ? "" : { v: t.received, s: "dec" }, t.fee === null ? "" : { v: t.fee, s: sty }, t.description, t.tags, t.used_by]); }
  sheets.push({ name: "Transactions", header: true, freeze: 1, filter: true, widths: [11, 7, 14, 11, 22, 26, 20, 18, 18, 16, 9, 12, 10, 40, 18, 14], rows: trows });
  const krows = [["Check", "Result", "Detail", "Blocks closing"], ...d.checks.map((c) => [c.title, c.state === "pass" ? "Pass" : c.state === "fail" ? "FAIL" : c.state === "warn" ? "Note" : "Skipped", c.detail, c.blocking ? "Yes" : "No"]), [], [{ v: "Checklist signed off by hand", s: "bold" }], ...d.manual.map((m) => [m.title, m.done ? "Done" : "Open"]), [], [{ v: "Notes", s: "bold" }], [d.notes || "(none)"], [], [st]];
  sheets.push({ name: "Checks", header: true, widths: [58, 12, 70, 16], rows: krows });
  return buildXlsx(sheets);
}

export function buildReportPdf(d) {
  const pdf = new Pdf(), M = 40, W = pdf.w - 2 * M, INK = [20, 26, 46], MUTED = [85, 96, 122], LINE = [225, 230, 240], BRAND = [79, 70, 229], GOOD = [15, 118, 110], BAD = [194, 65, 12], RED = [201, 58, 63];
  const s = d.summary; let y = 0;
  const newPage = () => { pdf.addPage(); pdf.rect(0, 0, pdf.w, 6, { fill: BRAND }); pdf.text(M, 34, `Month report ${d.meta.label}`, { size: 9, color: MUTED }); pdf.text(pdf.w - M, 34, d.meta.closed ? "CLOSED" : "DRAFT", { size: 9, bold: true, color: d.meta.closed ? GOOD : BAD, align: "right" }); y = 62; };
  const need = (h) => { if (y + h > pdf.h - 50) newPage(); };
  const h2 = (t) => { need(40); pdf.text(M, y + 12, t, { size: 13, bold: true }); y += 24; };
  const table = (cols, rows, o = {}) => {
    const rh = o.rh || 17, size = o.size || 8.5;
    const head = () => { pdf.rect(M, y, W, rh + 2, { fill: [236, 235, 253] }); let x = M; for (const c of cols) { pdf.text(c.align === "right" ? x + c.w - 4 : x + 4, y + rh - 4, c.label, { size, bold: true, align: c.align, color: [67, 56, 202], maxW: c.w - 8 }); x += c.w; } y += rh + 2; };
    need(rh * 3); head();
    rows.forEach((r, i) => {
      if (y + rh > pdf.h - 50) { newPage(); head(); }
      if (r.fill) pdf.rect(M, y, W, rh, { fill: r.fill }); else if (i % 2) pdf.rect(M, y, W, rh, { fill: [248, 249, 253] });
      let x = M;
      cols.forEach((c, k) => { const v = r.cells[k]; if (v !== "" && v !== null && v !== undefined) pdf.text(c.align === "right" ? x + c.w - 4 : x + 4, y + rh - 5, v, { size, bold: !!r.bold, align: c.align, maxW: c.w - 8, color: r.colors?.[k] || INK }); x += c.w; });
      y += rh;
    });
    pdf.line(M, y, M + W, y, { color: LINE }); y += 8;
  };
  const kpi = (x, w, label, value, sub, col) => { pdf.rect(x, y, w, 62, { fill: [247, 248, 253], stroke: LINE }); pdf.text(x + 10, y + 16, label, { size: 8.5, color: MUTED }); pdf.text(x + 10, y + 38, value, { size: 15, bold: true, color: col || INK, maxW: w - 16 }); if (sub) pdf.text(x + 10, y + 54, sub, { size: 7.5, color: MUTED, maxW: w - 16 }); };
  newPage();
  pdf.text(M, y + 18, `Month report`, { size: 24, bold: true }); pdf.text(M, y + 40, d.meta.label, { size: 16, color: BRAND, bold: true }); y += 52;
  pdf.text(M, y + 10, `${dateLabel(d.meta.from)} to ${dateLabel(d.meta.to)}. Amounts in rupiah. Loan repayments received are not counted as income.`, { size: 8.5, color: MUTED }); y += 18;
  pdf.text(M, y + 10, d.meta.closed ? `Checked and closed by ${d.meta.closed_by || "?"}${d.meta.closed_at ? " on " + dateLabel(String(d.meta.closed_at).slice(0, 10)) : ""}.` : `DRAFT. ${d.meta.open_items} checklist item(s) are still open, so this month is not closed.`, { size: 9.5, bold: true, color: d.meta.closed ? GOOD : BAD }); y += 26;
  const bw = (W - 24) / 4;
  const dlt = (a, b) => (b === undefined || b === null || b === 0 ? "" : `${a >= b ? "up" : "down"} ${Math.abs(Math.round(((a - b) / b) * 100))}% on ${d.meta.prevLabel}`);
  kpi(M, bw, "Came in", compact(s.income), s.prev ? dlt(s.income, s.prev.income) : "", GOOD); kpi(M + bw + 8, bw, "Spent", compact(s.expense), s.prev ? dlt(s.expense, s.prev.expense) : "");
  kpi(M + 2 * (bw + 8), bw, "Kept", compact(s.kept), s.prev ? `${rp(s.prev.kept)} in ${d.meta.prevLabel}` : "", s.kept >= 0 ? GOOD : RED); kpi(M + 3 * (bw + 8), bw, "Savings rate", pct(s.rate), s.prev && s.prev.rate !== null && s.rate !== null ? `${Math.round((s.rate - s.prev.rate) * 100) >= 0 ? "up" : "down"} ${pts(Math.abs(Math.round((s.rate - s.prev.rate) * 100)))}` : "");
  y += 74;
  pdf.text(M, y + 10, `Year to date: came in ${rp(s.ytd.income)}, spent ${rp(s.ytd.expense)}, kept ${rp(s.ytd.kept)} (${pct(s.ytd.rate)}). Contributions this month: ${rp(s.contributions)}.`, { size: 9, color: INK }); y += 24;
  h2("Where the money went");
  const sh = (x, p) => (p === null || p === undefined ? "" : x);
  table([{ label: "Category", w: 128 }, { label: "Plan", w: 74, align: "right" }, { label: "Spent", w: 78, align: "right" }, { label: "Share", w: 40, align: "right" }, { label: "Over / under", w: 71, align: "right" }, { label: "Last month", w: 78, align: "right" }, { label: "Change", w: 46, align: "right" }],
    [...d.categories.filter((c) => c.amount > 0 || c.plan > 0).map((c) => ({ cells: [c.name, c.plan ? rp(c.plan) : "", rp(c.amount), pct(c.share), c.plan ? rp(c.variance) : "", c.prev === null ? "" : rp(c.prev), c.prev ? `${Math.round(((c.amount - c.prev) / c.prev) * 100) >= 0 ? "+" : ""}${Math.round(((c.amount - c.prev) / c.prev) * 100)}%` : c.prev === 0 && c.amount > 0 ? "new" : ""], colors: { 4: c.variance > 0 ? BAD : GOOD } })),
      { cells: ["Total", s.plan ? rp(s.plan) : "", rp(s.expense), "", s.plan ? rp(s.expense - s.plan) : "", s.prev ? rp(s.prev.expense) : "", ""], bold: true, fill: [236, 235, 253] }]);
  h2("Income against plan");
  table([{ label: "Category", w: 200 }, { label: "Came in", w: 105, align: "right" }, { label: "Plan", w: 105, align: "right" }, { label: "Difference", w: 105, align: "right" }], d.income.length ? d.income.map((i) => ({ cells: [i.name, rp(i.amount), i.plan ? rp(i.plan) : "", i.plan ? rp(i.amount - i.plan) : ""] })) : [{ cells: ["No income logged", "", "", ""] }]);
  h2("Spending by subcategory against plan");
  const subRows = []; for (const c of d.categories) { if (!(c.amount > 0 || c.plan > 0)) continue; subRows.push({ cells: [c.name, c.plan ? rp(c.plan) : "", rp(c.amount), c.plan ? rp(c.variance) : "", c.plan ? pct(c.amount / c.plan) : ""], bold: true, fill: [244, 245, 252] }); for (const x of c.subs) if (x.amount > 0 || x.plan > 0) subRows.push({ cells: ["   " + x.name, x.plan ? rp(x.plan) : "", rp(x.amount), x.plan ? rp(x.variance) : "", x.plan ? pct(x.amount / x.plan) : ""], colors: { 3: x.variance > 0 ? BAD : GOOD } }); }
  table([{ label: "Category and subcategory", w: 215 }, { label: "Plan", w: 82, align: "right" }, { label: "Spent", w: 82, align: "right" }, { label: "Over / under", w: 82, align: "right" }, { label: "Used", w: 54, align: "right" }], subRows, { rh: 15, size: 8 });
  h2("Account reconciliation");
  pdf.text(M, y + 2, d.recon.opening ? `Opening snapshot ${dateLabel(d.recon.opening)}, movement from ${dateLabel(d.recon.from)}, closing snapshot ${d.recon.closing ? dateLabel(d.recon.closing) : "missing"}.` : "No opening snapshot, so accounts could not be reconciled.", { size: 8.5, color: MUTED }); y += 12;
  table([{ label: "Account", w: 105 }, { label: "Opening", w: 72, align: "right" }, { label: "In", w: 66, align: "right" }, { label: "Out", w: 66, align: "right" }, { label: "Expected", w: 72, align: "right" }, { label: "Closing", w: 72, align: "right" }, { label: "Result", w: 62, align: "right" }],
    d.accounts.length ? d.accounts.map((a) => ({ cells: [a.account, nat(a.opening, a.currency), nat(a.inflow, a.currency), nat(a.outflow, a.currency), nat(a.expected, a.currency), nat(a.closing, a.currency), a.state === "pass" ? "Matches" : a.state === "fail" ? "DIFFERS" : a.state === "info" ? "Info" : "Missing"], colors: { 6: a.state === "fail" ? RED : a.state === "pass" ? GOOD : MUTED } })) : [{ cells: ["Nothing to reconcile", "", "", "", "", "", ""] }], { rh: 15, size: 7.5 });
  h2("Checklist");
  table([{ label: "Check", w: 190 }, { label: "Result", w: 48 }, { label: "Detail", w: 277 }], d.checks.map((c) => ({ cells: [c.title, c.state === "pass" ? "Pass" : c.state === "fail" ? "FAIL" : c.state === "warn" ? "Note" : "Skipped", c.detail], colors: { 1: c.state === "pass" ? GOOD : c.state === "fail" ? RED : c.state === "warn" ? BAD : MUTED } })), { rh: 15, size: 8 });
  table([{ label: "Signed off by hand", w: 455 }, { label: "Done", w: 60, align: "right" }], d.manual.map((m) => ({ cells: [m.title, m.done ? "Yes" : "Open"], colors: { 1: m.done ? GOOD : BAD } })), { rh: 15, size: 8 });
  need(60); pdf.text(M, y + 10, "Notes", { size: 10, bold: true }); y += 16;
  for (const line of (d.notes || "(none)").split(/\r?\n/)) { let rest = line; do { let cut = rest.length; while (cut > 1 && pdf.width(rest.slice(0, cut), 9, false) > W) cut--; need(14); pdf.text(M, y + 9, rest.slice(0, cut), { size: 9 }); y += 13; rest = rest.slice(cut); } while (rest.length); }
  // Valuations
  newPage(); h2(d.assets && !d.assets.empty ? `Net worth at ${dateLabel(d.assets.latest_date)}` : "Net worth");
  if (d.assets && !d.assets.empty) {
    const a = d.assets;
    pdf.text(M, y + 18, rp(a.net_worth), { size: 24, bold: true }); y += 30;
    const mo = a.compare && a.compare.month, ye = a.compare && a.compare.year;
    const move = (from) => { const df = a.net_worth - from; return `${df >= 0 ? "up" : "down"} ${rp(Math.abs(df))}${from ? ` (${df >= 0 ? "+" : "-"}${pct(Math.abs(df / from), 1)})` : ""}`; };
    pdf.text(M, y + 8, mo ? `On last month (${dateLabel(mo.date)}): ${move(mo.net_worth)}.` : a.previous_net_worth === null ? "First snapshot, nothing to compare yet." : `No snapshot for the end of last month. Since the previous snapshot (${dateLabel(a.previous_date)}): ${move(a.previous_net_worth)}.`, { size: 9.5, bold: true, color: INK }); y += 14;
    pdf.text(M, y + 8, ye ? `Since the end of last year (${dateLabel(ye.date)}): ${move(ye.net_worth)}.` : `No snapshot dated 31 Dec ${d.meta.year - 1}, so no comparison with the end of last year. Import one to see the drift.`, { size: 9.5, bold: !!ye, color: ye ? INK : MUTED }); y += 14;
    pdf.text(M, y + 8, `Debts (mortgage) ${rp(a.liabilities)}.`, { size: 8.5, color: MUTED }); y += 18;
    const order = ["Cash", "Investment", "Property", "Vehicle", "Retirement Plan", "Liability"], names = [...new Set([...Object.keys(a.compare.now_by_class), ...Object.keys(mo ? mo.by_class : {}), ...Object.keys(ye ? ye.by_class : {})])];
    const list = [...order.filter((c) => names.includes(c)), ...names.filter((c) => !order.includes(c))];
    const dv = (now, was) => (was === null || was === undefined ? "" : rp(now - was));
    table([{ label: "What you own", w: 108 }, { label: "Now", w: 84, align: "right" }, { label: mo ? "Last month" : "Last month", w: 84, align: "right" }, { label: "Change", w: 74, align: "right" }, { label: `Dec ${d.meta.year - 1}`, w: 84, align: "right" }, { label: "Change", w: 81, align: "right" }],
      [...list.map((c) => { const now = a.compare.now_by_class[c] || 0, m = mo ? mo.by_class[c] || 0 : null, y = ye ? ye.by_class[c] || 0 : null; return { cells: [c === "Liability" ? "Debts (mortgage)" : c, rp(now), m === null ? "" : rp(m), dv(now, m), y === null ? "" : rp(y), dv(now, y)], colors: { 3: m !== null && now - m < 0 ? BAD : GOOD, 5: y !== null && now - y < 0 ? BAD : GOOD } }; }),
        { cells: ["Net worth", rp(a.net_worth), mo ? rp(mo.net_worth) : "", mo ? rp(a.net_worth - mo.net_worth) : "", ye ? rp(ye.net_worth) : "", ye ? rp(a.net_worth - ye.net_worth) : ""], bold: true, fill: [236, 235, 253] }]);
    table([{ label: "Emergency fund", w: 195 }, { label: "Now", w: 110, align: "right" }, { label: "Target", w: 110, align: "right" }, { label: "Funded", w: 100, align: "right" }], [{ cells: ["IDR emergency fund", rp(a.emergency.idr.value), rp(a.emergency.idr.target), pct(a.emergency.idr.funded)] }, { cells: ["Foreign emergency fund", nat(a.emergency.fx.value_usd, "USD"), nat(a.emergency.fx.target_usd, "USD"), pct(a.emergency.fx.funded)] }]);
    table([{ label: "Investments", w: 255 }, { label: "Value", w: 150, align: "right" }, { label: "Share", w: 110, align: "right" }], [...a.invested.map((b) => ({ cells: [b.name, rp(b.amount), pct(b.share)] })), { cells: ["Invested money", rp(a.invested_total), ""], bold: true, fill: [236, 235, 253] }, ...a.others.map((b) => ({ cells: [b.name + " (not counted above)", rp(b.amount), ""] }))]);
  } else { pdf.text(M, y + 10, "No month-end snapshot was imported for this month.", { size: 10, color: BAD }); y += 24; }
  h2("Valuation rows");
  table([{ label: "Platform", w: 70 }, { label: "Name", w: 135 }, { label: "Class", w: 62 }, { label: "Cur", w: 28 }, { label: "Value in own currency", w: 88, align: "right" }, { label: "Rate", w: 52, align: "right" }, { label: "Value in IDR", w: 80, align: "right" }],
    [...d.valuations.map((r) => ({ cells: [r.platform, r.name, r.class, r.currency, n(r.value_native).toLocaleString("en-US", { maximumFractionDigits: 2 }), n(r.fx_rate).toLocaleString("en-US", { maximumFractionDigits: 2 }), rp(n(r.idr_value))] })), { cells: ["Net worth", "", "", "", "", "", rp(d.valuations.reduce((t, r) => t + n(r.idr_value), 0))], bold: true, fill: [236, 235, 253] }], { rh: 14, size: 7.5 });
  const total = pdf.pages.length;
  pdf.pages.forEach((ops, i) => { pdf.cur = ops; pdf.line(M, pdf.h - 36, pdf.w - M, pdf.h - 36); pdf.text(M, pdf.h - 24, `Expense Logger · generated ${dateLabel(d.meta.generated_at.slice(0, 10))}`, { size: 7.5, color: MUTED }); pdf.text(pdf.w - M, pdf.h - 24, `Page ${i + 1} of ${total}`, { size: 7.5, color: MUTED, align: "right" }); });
  return pdf.output();
}

const MIME = { pdf: "application/pdf", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", csv: "text/csv" };
// Builds the chosen files and sends them to one chat. Returns { sent: [names], failed: [names] }.
export async function sendReportFiles(env, chatId, d, formats) {
  const tag = d.meta.closed ? "" : "-DRAFT", label = `${d.meta.year}-${String(d.meta.month).padStart(2, "0")}`, sent = [], failed = [];
  const out = [];
  if (formats.includes("pdf")) out.push([`report-${label}${tag}.pdf`, buildReportPdf(d), MIME.pdf, `Report ${d.meta.label} (PDF)${d.meta.closed ? "" : ", draft"}`]);
  if (formats.includes("xlsx")) out.push([`report-${label}${tag}.xlsx`, buildReportXlsx(d), MIME.xlsx, `Report ${d.meta.label} (Excel, all details)${d.meta.closed ? "" : ", draft"}`]);
  if (formats.includes("csv")) {
    const built = await buildCsv(env, parsePeriod(label));
    if (built) out.push([`transactions-${label}${tag}.csv`, new TextEncoder().encode(built.csv), MIME.csv, `Transactions ${d.meta.label}: ${built.rows} rows`]);
    out.push([`valuations-${label}${tag}.csv`, new TextEncoder().encode(valuationsCsv(d)), MIME.csv, `Valuations at the end of ${d.meta.label}: ${d.valuations.length} rows`]);
  }
  for (const [name, bytes, mime, caption] of out) ((await sendFile(env, chatId, name, bytes, mime, caption)) ? sent : failed).push(name);
  return { sent, failed };
}
