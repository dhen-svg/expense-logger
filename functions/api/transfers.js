import { requireAuth, supabaseRequest, json, notifyChat, fmtMoney, fmtDateHuman } from "./_utils.js";
import { escapeHtml, validateTransferBody, snapshotDeleted } from "./_entry.js";
import { closedMonthError } from "./_close.js";

const byName = (auth) => auth.user.first_name || auth.user.username || "Someone";

// POST /api/transfers
// Moves money between two accounts. A transfer is NOT income or expense, so it never touches budgets
// or the income/expense reports. The only exception is the fee: when the source account is in IDR the
// fee is also booked as a normal Taxes & Fees expense, so every report and budget alert includes it.
export async function onRequestPost(context) {
  const { request, env } = context;
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: "unauthorized" }, 401);
  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid JSON body" }, 400); }

  const val = await validateTransferBody(env, body);
  if (!val.ok) return json({ error: val.error }, val.status);
  const { transfer_date, time, fromId, toId, out, inAmt, fee, desc, from, to, sameCurrency } = val.v;
  { const lock = await closedMonthError(env, transfer_date); if (lock) return json({ error: lock }, 409); }

  const insertRes = await supabaseRequest(env, "transfers", {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({
      transfer_date, transfer_time: time, from_account_id: fromId, to_account_id: toId,
      amount_out: out, amount_in: inAmt, fee_amount: fee, description: desc, telegram_user_id: auth.user.id,
    }),
  });
  if (!insertRes.ok) return json({ error: "insert failed", detail: await insertRes.text() }, 502);
  const [row] = await insertRes.json();

  let feeNote = "-";
  if (fee > 0) {
    if ((from.currency || "IDR") !== "IDR") {
      feeNote = `${fmtMoney(fee, from.currency)} (kept on the transfer only, the expense ledger is IDR)`;
    } else {
      const ledgerId = await bookFeeExpense(env, { row, fee, from, transfer_date, time, userId: auth.user.id });
      if (!ledgerId) {
        // Roll back so a transfer never exists with a fee that is missing from the reports.
        await supabaseRequest(env, `transfers?id=eq.${row.id}`, { method: "DELETE" });
        return json({ error: "could not book the fee as an expense; transfer was not saved" }, 502);
      }
      feeNote = `${fmtMoney(fee, "IDR")} (booked as a Taxes & Fees expense)`;
    }
  }

  const moved = sameCurrency
    ? `${fmtMoney(out, from.currency)} from ${escapeHtml(from.name)} to ${escapeHtml(to.name)}`
    : `${fmtMoney(out, from.currency)} out of ${escapeHtml(from.name)}, ${fmtMoney(inAmt, to.currency)} into ${escapeHtml(to.name)}`;
  await notifyChat(env, [
    `<b>TRANSFER LOGGED</b> · #${row.txn_no || row.id}`,
    `- at ${fmtDateHuman(transfer_date)} ${time} by ${escapeHtml(byName(auth))}`,
    `- ${moved}`,
    `- Fee: ${feeNote}`,
    `- Note: ${desc ? escapeHtml(desc) : "-"}`,
  ].join("\n"));

  return json({ ok: true, transfer: row });
}

// PATCH /api/transfers?id=  (same body as POST). Keeps the fee expense in step with the transfer.
export async function onRequestPatch(context) {
  const { request, env } = context;
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: "unauthorized" }, 401);
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isInteger(id)) return json({ error: "id is required" }, 400);
  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid JSON body" }, 400); }

  const oldRes = await supabaseRequest(env, `transfers?id=eq.${id}&select=*`);
  const old = oldRes.ok ? (await oldRes.json())[0] : null;
  if (!old) return json({ error: "transfer not found" }, 404);

  const val = await validateTransferBody(env, body);
  if (!val.ok) return json({ error: val.error }, val.status);
  const { transfer_date, time, fromId, toId, out, inAmt, fee, desc, from, to } = val.v;
  { const lock = await closedMonthError(env, old.transfer_date); if (lock) return json({ error: lock }, 409); }
  { const lock = await closedMonthError(env, transfer_date); if (lock) return json({ error: lock }, 409); }

  const patchRes = await supabaseRequest(env, `transfers?id=eq.${id}`, {
    method: "PATCH",
    body: JSON.stringify({ transfer_date, transfer_time: time, from_account_id: fromId, to_account_id: toId, amount_out: out, amount_in: inAmt, fee_amount: fee, description: desc }),
  });
  if (!patchRes.ok) return json({ error: "update failed", detail: await patchRes.text() }, 502);

  const revert = () => supabaseRequest(env, `transfers?id=eq.${id}`, {
    method: "PATCH",
    body: JSON.stringify({ transfer_date: old.transfer_date, transfer_time: old.transfer_time, from_account_id: old.from_account_id, to_account_id: old.to_account_id, amount_out: old.amount_out, amount_in: old.amount_in, fee_amount: old.fee_amount, description: old.description, fee_ledger_id: old.fee_ledger_id }),
  });

  const wantsFeeExpense = fee > 0 && (from.currency || "IDR") === "IDR";
  let feeLedgerId = old.fee_ledger_id || null;
  try {
    if (wantsFeeExpense && feeLedgerId) {
      const r = await supabaseRequest(env, `expense_ledger?id=eq.${feeLedgerId}`, {
        method: "PATCH",
        body: JSON.stringify({ expense_date: transfer_date, expense_time: time, account_id: fromId, amount: fee, description: `Transfer fee ${old.txn_no || id}` }),
      });
      if (!r.ok) throw new Error("fee update failed");
    } else if (wantsFeeExpense) {
      feeLedgerId = await bookFeeExpense(env, { row: { ...old, id }, fee, from, transfer_date, time, userId: auth.user.id });
      if (!feeLedgerId) throw new Error("fee booking failed");
    } else if (feeLedgerId) {
      await supabaseRequest(env, `transfers?id=eq.${id}`, { method: "PATCH", body: JSON.stringify({ fee_ledger_id: null }) });
      await supabaseRequest(env, `expense_ledger?id=eq.${feeLedgerId}`, { method: "DELETE" });
      feeLedgerId = null;
    }
  } catch {
    await revert();
    return json({ error: "could not update the fee expense; the transfer was left unchanged" }, 502);
  }

  await notifyChat(env, [
    `<b>TRANSFER EDITED</b> · #${old.txn_no || id}`,
    `- ${fmtDateHuman(transfer_date)} ${time} by ${escapeHtml(byName(auth))}`,
    `- ${fmtMoney(out, from.currency)} from ${escapeHtml(from.name)} to ${escapeHtml(to.name)}${from.currency !== to.currency ? ` (${fmtMoney(inAmt, to.currency)} received)` : ""}`,
    `- Fee: ${fee > 0 ? fmtMoney(fee, from.currency) : "-"}`,
    `- Before: ${fmtMoney(old.amount_out, from.currency)}, ${fmtDateHuman(old.transfer_date)}`,
  ].join("\n"));
  return json({ ok: true });
}

// DELETE /api/transfers?id=  (also removes the fee expense that was booked with it)
export async function onRequestDelete(context) {
  const { request, env } = context;
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: "unauthorized" }, 401);
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isInteger(id)) return json({ error: "id is required" }, 400);
  const res = await supabaseRequest(env, `transfers?id=eq.${id}&select=*`);
  const row = res.ok ? (await res.json())[0] : null;
  if (!row) return json({ error: "transfer not found" }, 404);
  { const lock = await closedMonthError(env, row.transfer_date); if (lock) return json({ error: lock }, 409); }
  let feeRow = null;
  if (row.fee_ledger_id) { const fr = await supabaseRequest(env, `expense_ledger?id=eq.${row.fee_ledger_id}&select=*`); feeRow = fr.ok ? (await fr.json())[0] || null : null; }
  const kept = await snapshotDeleted(env, "transfer", { transfer: row, fee: feeRow }, auth.user.id);
  if (row.fee_ledger_id) await supabaseRequest(env, `expense_ledger?id=eq.${row.fee_ledger_id}`, { method: "DELETE" });
  const del = await supabaseRequest(env, `transfers?id=eq.${id}`, { method: "DELETE" });
  if (!del.ok) return json({ error: "delete failed" }, 502);
  await notifyChat(env, [
    `<b>TRANSFER DELETED</b> · #${row.txn_no || id}`,
    `- ${fmtDateHuman(row.transfer_date)} by ${escapeHtml(byName(auth))}`,
    `- Amount ${row.amount_out}, from account ${row.from_account_id} to account ${row.to_account_id}${Number(row.fee_amount) > 0 ? ", with its fee" : ""}`,
    kept ? "- You can bring it back in Ledger, Recently deleted, for 30 days." : "- No copy was kept, so it cannot be restored.",
  ].join("\n"));
  return json({ ok: true });
}

async function bookFeeExpense(env, { row, fee, from, transfer_date, time, userId }) {
  try {
    const subRes = await supabaseRequest(env, `expense_subcategories?name=eq.${encodeURIComponent("Taxes & Fees")}&select=id,category_id`);
    if (!subRes.ok) return null;
    const [sub] = await subRes.json();
    if (!sub) return null;
    const [y, m] = transfer_date.split("-").map(Number);
    const noRes = await supabaseRequest(env, "rpc/next_txn_no", { method: "POST", body: JSON.stringify({ p_year: y, p_month: m }) });
    const txnNo = noRes.ok ? await noRes.json() : null;
    const ledgerRes = await supabaseRequest(env, "expense_ledger", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({
        expense_date: transfer_date, expense_time: time, category_id: sub.category_id, subcategory_id: sub.id, account_id: from.id,
        used_by_ids: [], amount: fee, description: `Transfer fee ${row.txn_no || row.id}`, tags: ["transfer-fee"], txn_no: txnNo,
        telegram_user_id: userId, source: "telegram",
      }),
    });
    if (!ledgerRes.ok) return null;
    const [ledger] = await ledgerRes.json();
    const linkRes = await supabaseRequest(env, `transfers?id=eq.${row.id}`, { method: "PATCH", body: JSON.stringify({ fee_ledger_id: ledger.id }) });
    if (!linkRes.ok) { await supabaseRequest(env, `expense_ledger?id=eq.${ledger.id}`, { method: "DELETE" }); return null; }
    return ledger.id;
  } catch { return null; }
}
