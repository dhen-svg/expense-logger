import { supabaseRequest, monthRange } from "./_utils.js";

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
const cell = (v) => { const s = v === null || v === undefined ? "" : String(v); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

// Turns "2026-10", "2026" or "all" into a date range and a file name. Returns null for anything else.
export function parsePeriod(arg, today) {
  const a = String(arg || "").trim().toLowerCase();
  if (!a) { const [y, m] = today.split("-"); const [s, e] = monthRange(Number(y), Number(m)); return { from: s, to: e, label: `${y}-${m}` }; }
  if (a === "all") return { from: "1900-01-01", to: "2999-12-31", label: "all" };
  if (/^\d{4}$/.test(a)) return { from: `${a}-01-01`, to: `${a}-12-31`, label: a };
  const m = /^(\d{4})-(\d{1,2})$/.exec(a);
  if (m && Number(m[2]) >= 1 && Number(m[2]) <= 12) { const [s, e] = monthRange(Number(m[1]), Number(m[2])); return { from: s, to: e, label: `${m[1]}-${String(m[2]).padStart(2, "0")}` }; }
  return null;
}

// One CSV of income, expenses and transfers in a period. Excel-friendly (UTF-8 with a BOM).
export async function buildCsv(env, { from, to }) {
  const [cats, subs, accounts, spenders, ledger, transfers] = await Promise.all([
    fetchAll(env, "expense_categories?select=id,name,type"), fetchAll(env, "expense_subcategories?select=id,name"),
    fetchAll(env, "payment_accounts?select=id,name,currency"), fetchAll(env, "spenders?select=id,name"),
    fetchAll(env, `expense_ledger?expense_date=gte.${from}&expense_date=lte.${to}&select=*`),
    fetchAll(env, `transfers?transfer_date=gte.${from}&transfer_date=lte.${to}&select=*`),
  ]);
  if (!cats || !subs || !accounts || !ledger) return null;
  const cat = new Map(cats.map((c) => [c.id, c])), sub = new Map(subs.map((s) => [s.id, s.name])), acc = new Map(accounts.map((a) => [a.id, a])), sp = new Map((spenders || []).map((s) => [s.id, s.name]));
  const header = ["date", "time", "type", "number", "category", "subcategory", "account", "amount", "currency", "description", "tags", "used_by", "to_account", "amount_in", "fee"];
  const rows = [];
  for (const r of ledger) {
    const c = cat.get(r.category_id), a = acc.get(r.account_id);
    rows.push({ key: `${String(r.expense_date).slice(0, 10)} ${String(r.expense_time || "").slice(0, 5)}`, cols: [String(r.expense_date).slice(0, 10), String(r.expense_time || "").slice(0, 5), c?.type === "income" ? "income" : "expense", r.txn_no, c?.name, sub.get(r.subcategory_id), a?.name, r.amount, a?.currency || "IDR", r.description, (r.tags || []).join(" "), (r.used_by_ids || []).map((id) => sp.get(id)).filter(Boolean).join(" "), "", "", ""] });
  }
  for (const t of transfers || []) {
    const f = acc.get(t.from_account_id), to2 = acc.get(t.to_account_id);
    rows.push({ key: `${String(t.transfer_date).slice(0, 10)} ${String(t.transfer_time || "").slice(0, 5)}`, cols: [String(t.transfer_date).slice(0, 10), String(t.transfer_time || "").slice(0, 5), "transfer", t.txn_no, "", "", f?.name, t.amount_out, f?.currency || "IDR", t.description, "", "", to2?.name, t.amount_in, t.fee_amount] });
  }
  rows.sort((a, b) => a.key.localeCompare(b.key));
  const csv = "\uFEFF" + [header, ...rows.map((r) => r.cols)].map((cols) => cols.map(cell).join(",")).join("\r\n") + "\r\n";
  return { csv, rows: rows.length };
}

// Sends a CSV into a Telegram chat as a file.
export async function sendCsv(env, chatId, filename, csv, caption) {
  try {
    const form = new FormData();
    form.append("chat_id", String(chatId)); form.append("caption", caption || filename);
    form.append("document", new Blob([csv], { type: "text/csv" }), filename);
    const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendDocument`, { method: "POST", body: form });
    const data = await res.json();
    return !!data.ok;
  } catch { return false; }
}

// Sends any file to a chat as a document. Returns true when Telegram accepted it.
export async function sendFile(env, chatId, filename, bytes, mime, caption) {
  try {
    const form = new FormData();
    form.append("chat_id", String(chatId)); form.append("caption", caption || filename);
    form.append("document", new Blob([bytes], { type: mime }), filename);
    const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendDocument`, { method: "POST", body: form });
    const data = await res.json();
    return !!data.ok;
  } catch { return false; }
}
