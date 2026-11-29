import { supabaseRequest } from "./_utils.js";

export const escapeHtml = (str) => String(str).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));

// Validates an income or expense entry body (used when editing). Mirrors the checks of POST /api/expenses.
export async function validateExpenseBody(env, body) {
  const { expense_date, expense_time, category_id, subcategory_id, account_id, used_by_ids, amount, description, tags } = body || {};
  const bad = (error, status = 400) => ({ ok: false, status, error });
  if (!expense_date || !/^\d{4}-\d{2}-\d{2}$/.test(expense_date)) return bad("expense_date must be YYYY-MM-DD");
  const time = /^\d{2}:\d{2}(:\d{2})?$/.test(expense_time || "") ? expense_time : "12:00";
  const catId = Number(category_id), subId = Number(subcategory_id), accId = Number(account_id), amt = Number(amount);
  const usedByIds = Array.isArray(used_by_ids) ? [...new Set(used_by_ids.map(Number).filter(Number.isInteger))] : [];
  if (!Number.isInteger(catId) || !Number.isInteger(subId) || !Number.isInteger(accId)) return bad("category_id, subcategory_id, account_id must be integers");
  if (!Number.isFinite(amt) || amt === 0) return bad("amount must be a non-zero number");
  const desc = typeof description === "string" ? description.slice(0, 500) : null;
  const tagNames = Array.isArray(tags) ? [...new Set(tags.map((t) => String(t).trim().toLowerCase()).filter(Boolean))].slice(0, 10) : [];

  const lookups = [
    supabaseRequest(env, `expense_subcategories?id=eq.${subId}&select=id,category_id,name`),
    supabaseRequest(env, `expense_categories?id=eq.${catId}&select=id,name,type`),
    supabaseRequest(env, `payment_accounts?id=eq.${accId}&select=id,name`),
  ];
  if (usedByIds.length) lookups.push(supabaseRequest(env, `spenders?id=in.(${usedByIds.join(",")})&select=id,name`));
  const [subRes, catRes, accRes, spRes] = await Promise.all(lookups);
  if (!subRes.ok || !catRes.ok || !accRes.ok || (usedByIds.length && !spRes.ok)) return bad("validation lookup failed", 502);
  const sub = (await subRes.json())[0], cat = (await catRes.json())[0], acc = (await accRes.json())[0];
  const spenders = usedByIds.length ? await spRes.json() : [];
  if (!sub || sub.category_id !== catId) return bad("subcategory does not belong to the given category");
  if (!cat) return bad("unknown category");
  if (!acc) return bad("unknown payment account");
  if (usedByIds.length && spenders.length !== usedByIds.length) return bad("one or more used_by_ids is unknown");
  return { ok: true, v: { expense_date, time, catId, subId, accId, amt, desc, tagNames, usedByIds, cat, sub, acc, spenders } };
}

// Validates a transfer body (used when creating and when editing).
export async function validateTransferBody(env, body) {
  const { transfer_date, transfer_time, from_account_id, to_account_id, amount_out, amount_in, fee_amount, description } = body || {};
  const bad = (error, status = 400) => ({ ok: false, status, error });
  if (!transfer_date || !/^\d{4}-\d{2}-\d{2}$/.test(transfer_date)) return bad("transfer_date must be YYYY-MM-DD");
  const time = /^\d{2}:\d{2}(:\d{2})?$/.test(transfer_time || "") ? transfer_time : "12:00";
  const fromId = Number(from_account_id), toId = Number(to_account_id);
  if (!Number.isInteger(fromId) || !Number.isInteger(toId)) return bad("from_account_id and to_account_id must be integers");
  if (fromId === toId) return bad("from and to account must be different");
  const out = Number(amount_out);
  if (!Number.isFinite(out) || out <= 0) return bad("amount_out must be a positive number");
  const fee = fee_amount === undefined || fee_amount === null || fee_amount === "" ? 0 : Number(fee_amount);
  if (!Number.isFinite(fee) || fee < 0) return bad("fee_amount must be zero or a positive number");
  const desc = typeof description === "string" && description.trim() ? description.trim().slice(0, 500) : null;
  const accRes = await supabaseRequest(env, `payment_accounts?id=in.(${fromId},${toId})&select=id,name,currency`);
  if (!accRes.ok) return bad("validation lookup failed", 502);
  const rows = await accRes.json();
  const from = rows.find((a) => a.id === fromId), to = rows.find((a) => a.id === toId);
  if (!from || !to) return bad("unknown payment account");
  const sameCurrency = (from.currency || "IDR") === (to.currency || "IDR");
  const inAmt = sameCurrency ? out : Number(amount_in);
  if (!Number.isFinite(inAmt) || inAmt <= 0) return bad(`amount_in is required because ${from.name} and ${to.name} use different currencies`);
  return { ok: true, v: { transfer_date, time, fromId, toId, out, inAmt, fee, desc, from, to, sameCurrency } };
}

// Keeps a copy of an entry before it is deleted, so it can be restored for 30 days. Never blocks the delete.
export async function snapshotDeleted(env, kind, snapshot, userId) {
  try {
    const original = kind === "transfer" ? snapshot.transfer?.id : snapshot.id;
    const r = await supabaseRequest(env, "deleted_entries", { method: "POST", body: JSON.stringify({ kind, original_id: original, snapshot, deleted_by: userId ?? null }) });
    return r.ok;
  } catch { return false; }
}
