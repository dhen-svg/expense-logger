import { requireAuth, supabaseRequest, json } from "./_utils.js";

const DAYS = 30;
// GET /api/deleted : entries deleted in the last 30 days, newest first. Older copies are cleaned up.
export async function onRequestGet(context) {
  const { request, env } = context;
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: "unauthorized" }, 401);
  const cutoff = new Date(Date.now() - DAYS * 86400000).toISOString();
  const res = await supabaseRequest(env, `deleted_entries?deleted_at=gte.${cutoff}&order=deleted_at.desc&limit=50&select=*`);
  if (!res.ok) return json({ available: false, items: [] });
  const rows = await res.json();
  supabaseRequest(env, `deleted_entries?deleted_at=lt.${cutoff}`, { method: "DELETE" }).catch(() => {});
  const [catsR, subsR, accR] = await Promise.all([supabaseRequest(env, "expense_categories?select=id,name,type"), supabaseRequest(env, "expense_subcategories?select=id,name"), supabaseRequest(env, "payment_accounts?select=id,name,currency")]);
  const cats = catsR.ok ? await catsR.json() : [], subs = subsR.ok ? await subsR.json() : [], accs = accR.ok ? await accR.json() : [];
  const cat = new Map(cats.map((c) => [c.id, c])), sub = new Map(subs.map((s) => [s.id, s.name])), acc = new Map(accs.map((a) => [a.id, a]));
  const items = rows.sort((a, b) => String(b.deleted_at).localeCompare(String(a.deleted_at))).map((r) => {
    const snap = r.snapshot || {};
    if (r.kind === "transfer") {
      const t = snap.transfer || {};
      return { id: r.id, kind: "transfer", title: "Transfer", subtitle: `${acc.get(t.from_account_id)?.name || "?"} to ${acc.get(t.to_account_id)?.name || "?"}`, amount: Number(t.amount_out) || 0, currency: acc.get(t.from_account_id)?.currency || "IDR", date: String(t.transfer_date || "").slice(0, 10), deleted_at: r.deleted_at };
    }
    const c = cat.get(snap.category_id);
    return { id: r.id, kind: c?.type === "income" ? "income" : "expense", title: sub.get(snap.subcategory_id) || c?.name || "Entry", subtitle: [c?.name, acc.get(snap.account_id)?.name, snap.description].filter(Boolean).join(" · "), amount: Number(snap.amount) || 0, currency: acc.get(snap.account_id)?.currency || "IDR", date: String(snap.expense_date || "").slice(0, 10), deleted_at: r.deleted_at };
  });
  return json({ available: true, days: DAYS, items });
}
