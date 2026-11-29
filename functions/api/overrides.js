import { requireAuth, supabaseRequest, json, fmtIDR, notifyChat } from "./_utils.js";

export async function onRequestGet(context) {
  const { request, env } = context;
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: "unauthorized" }, 401);
  const url = new URL(request.url), year = url.searchParams.get("year"), month = url.searchParams.get("month");
  if (!year || !month) return json({ error: "year and month are required" }, 400);
  const start = `${year}-${String(month).padStart(2,"0")}-01`, end = new Date(year, month, 0).toISOString().slice(0,10);
  const res = await supabaseRequest(env, `balance_overrides?override_date=gte.${start}&override_date=lte.${end}&select=id,account_id,payment_accounts(name),override_date,amount,description&order=override_date.asc`);
  if (!res.ok) return json({ error: "failed" }, 502);
  return json({ overrides: await res.json() });
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: "unauthorized" }, 401);
  let body; try { body = await request.json(); } catch { return json({ error: "invalid JSON" }, 400); }
  const { account_id, override_date, amount, description } = body || {};
  if (!account_id || !override_date || !/^\d{4}-\d{2}-\d{2}$/.test(override_date)) return json({ error: "account_id and override_date (YYYY-MM-DD) are required" }, 400);
  const amt = Number(amount);
  if (!Number.isFinite(amt) || amt === 0) return json({ error: "amount must be non-zero" }, 400);
  if (Math.abs(amt) > 500000) return json({ error: "override limited to Rp 500.000 per entry. Use a regular entry for larger amounts." }, 400);
  const desc = typeof description === "string" && description.trim() ? description.trim().slice(0,200) : "Modified balance";
  const res = await supabaseRequest(env, "balance_overrides", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ account_id: Number(account_id), override_date, amount: amt, description: desc }) });
  if (!res.ok) { const e = await res.json().catch(() => ({})); return json({ error: e.message || "insert failed" }, 502); }
  const row = (await res.json())[0];
  await notifyChat(env, `💡 <b>Balance override</b>\n- ${amt > 0 ? "+" : ""}${fmtIDR(Math.abs(amt))} on ${override_date}\n- ${desc}`);
  return json({ ok: true, id: row.id });
}
