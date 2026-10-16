import { requireAuth, supabaseRequest, json, notifyChat, fmtIDR, fmtDateHuman } from "./_utils.js";
import { closedMonthError } from "./_close.js";

async function insert(env, table, row, keepId) {
  const body = keepId ? row : Object.fromEntries(Object.entries(row).filter(([k]) => k !== "id"));
  const r = await supabaseRequest(env, table, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(body) });
  return r.ok ? (await r.json())[0] : null;
}

// POST /api/restore?id=  Puts a deleted entry (or transfer with its fee) back, exactly as it was.
export async function onRequestPost(context) {
  const { request, env } = context;
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: "unauthorized" }, 401);
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isInteger(id)) return json({ error: "id is required" }, 400);
  const res = await supabaseRequest(env, `deleted_entries?id=eq.${id}&select=*`);
  const rec = res.ok ? (await res.json())[0] : null;
  if (!rec) return json({ error: "That copy no longer exists." }, 404);
  const snap = rec.snapshot || {};
  { const when = rec.kind === "transfer" ? snap.transfer?.transfer_date : snap.expense_date; const lock = when ? await closedMonthError(env, when) : null; if (lock) return json({ error: lock }, 409); }
  let summary = "";
  if (rec.kind === "transfer") {
    const t = snap.transfer;
    if (!t) return json({ error: "The saved copy is incomplete." }, 409);
    const { fee_ledger_id, ...tRow } = t;
    const back = (await insert(env, "transfers", tRow, true)) || (await insert(env, "transfers", tRow, false));
    if (!back) return json({ error: "Could not restore the transfer. An account it used may no longer exist." }, 502);
    if (snap.fee) {
      const fee = (await insert(env, "expense_ledger", snap.fee, true)) || (await insert(env, "expense_ledger", snap.fee, false));
      if (!fee) { await supabaseRequest(env, `transfers?id=eq.${back.id}`, { method: "DELETE" }); return json({ error: "Could not restore the fee expense, so the transfer was left deleted." }, 502); }
      await supabaseRequest(env, `transfers?id=eq.${back.id}`, { method: "PATCH", body: JSON.stringify({ fee_ledger_id: fee.id }) });
    }
    summary = `Transfer ${t.txn_no || ""} ${t.amount_out}, ${fmtDateHuman(String(t.transfer_date).slice(0, 10))}`;
  } else {
    const back = (await insert(env, "expense_ledger", snap, true)) || (await insert(env, "expense_ledger", snap, false));
    if (!back) return json({ error: "Could not restore the entry. Its category or account may no longer exist." }, 502);
    summary = `#${snap.txn_no || back.id} ${fmtIDR(snap.amount)}, ${fmtDateHuman(String(snap.expense_date).slice(0, 10))}`;
  }
  await supabaseRequest(env, `deleted_entries?id=eq.${id}`, { method: "DELETE" });
  const by = auth.user.first_name || auth.user.username || "Someone";
  await notifyChat(env, `<b>ENTRY RESTORED</b> by ${by}\n- ${summary}`);
  return json({ ok: true });
}
