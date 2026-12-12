import { requireAuth, supabaseRequest, json, APP_VERSION } from "./_utils.js";

export async function onRequestGet(context) {
  const { request, env } = context;

  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: "unauthorized" }, 401);

  // The recent-entries query does not depend on the others, so it starts now and is read further down.
  const recentReq = supabaseRequest(env, "expense_ledger?select=id,category_id,subcategory_id,account_id,tags&order=id.desc&limit=80").catch(() => null);
  const [catRes, subRes, accRes, spenderRes, tagRes] = await Promise.all([
    supabaseRequest(env, "expense_categories?select=id,name,type&order=type.asc,sort_order.asc,name.asc"),
    supabaseRequest(env, "expense_subcategories?select=id,category_id,name&order=sort_order.asc,name.asc"),
    supabaseRequest(env, "payment_accounts?select=id,name,currency,account_type,show_in_expense_form&order=sort_order.asc,name.asc"),
    supabaseRequest(env, "spenders?select=id,name&order=sort_order.asc,name.asc"),
    supabaseRequest(env, "tags?select=name&order=name.asc"),
  ]);

  // If migration_v3_transfers.sql has not been run yet, the new account columns do not exist.
  // Fall back to the old columns so the expense form keeps working (transfers stay off).
  let accRows = accRes;
  let migrated = true;
  if (!accRes.ok) {
    accRows = await supabaseRequest(env, "payment_accounts?select=id,name&order=sort_order.asc,name.asc");
    migrated = false;
  }

  if (!catRes.ok || !subRes.ok || !accRows.ok || !spenderRes.ok || !tagRes.ok) {
    return json({ error: "failed to load options" }, 502);
  }

  const [categories, subcategories, accounts, spenders, tagRows] = await Promise.all([
    catRes.json(),
    subRes.json(),
    accRows.json(),
    spenderRes.json(),
    tagRes.json(),
  ]);

  // Recent categories and the last account used, from your latest entries. Never fatal.
  const recent = [];
  let lastAccountId = null;
  try {
    const recRes = await recentReq;
    if (recRes && recRes.ok) {
      const rows = (await recRes.json()).sort((a, b) => b.id - a.id);
      const typeOf = new Map(categories.map((c) => [c.id, c.type]));
      const formAccounts = new Set(accounts.filter((a) => a.show_in_expense_form !== false).map((a) => a.id));
      const seen = new Set();
      for (const r of rows) {
        if (typeOf.get(r.category_id) !== "expense" || (r.tags || []).includes("transfer-fee")) continue;
        if (lastAccountId === null && formAccounts.has(r.account_id)) lastAccountId = r.account_id;
        const key = `${r.category_id}|${r.subcategory_id}`;
        if (seen.has(key) || recent.length >= 6) continue;
        seen.add(key); recent.push({ category_id: r.category_id, subcategory_id: r.subcategory_id });
      }
    }
  } catch { /* the form works without recents */ }

  return json({
    categories,
    subcategories,
    accounts,
    transfers_enabled: migrated,
    spenders,
    tags: tagRows.map((t) => t.name),
    recent,
    last_account_id: lastAccountId,
    version: APP_VERSION,
  });
}
