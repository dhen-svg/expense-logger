import { allowedIds, requireAuth, supabaseRequest, json, APP_VERSION } from "./_utils.js";

export async function onRequestGet(context) {
  const { request, env } = context;

  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: "unauthorized" }, 401);

  // The recent-entries query does not depend on the others, so it starts now and is read further down.
  const recentReq = supabaseRequest(env, "expense_ledger?select=id,category_id,subcategory_id,account_id,tags&order=id.desc&limit=80").catch(() => null);
  // The routes you transfer along most (Jago to Gopay and so on), from your latest transfers. The table may not exist yet.
  const routesReq = supabaseRequest(env, "transfers?select=from_account_id,to_account_id&order=id.desc&limit=60").catch(() => null);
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
  const accountUse = {}; // how often each account appears in your latest spending, used to show the usual accounts first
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
        accountUse[r.account_id] = (accountUse[r.account_id] || 0) + 1;
        const key = `${r.category_id}|${r.subcategory_id}`;
        if (seen.has(key) || recent.length >= 6) continue;
        seen.add(key); recent.push({ category_id: r.category_id, subcategory_id: r.subcategory_id });
      }
    }
  } catch { /* the form works without recents */ }

  const routes = [];
  try {
    const rr = await routesReq;
    if (rr && rr.ok) {
      const count = new Map();
      for (const t of await rr.json()) { if (t.from_account_id === t.to_account_id) continue; const k = `${t.from_account_id}>${t.to_account_id}`; count.set(k, (count.get(k) || 0) + 1); }
      [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).forEach(([k]) => { const [f, t] = k.split(">").map(Number); routes.push({ from_account_id: f, to_account_id: t }); });
    }
  } catch { /* transfers work without shortcuts */ }

  return json({
    restricted: allowedIds(env).size > 0, via: auth.via || "telegram",
    categories,
    subcategories,
    accounts,
    transfers_enabled: migrated,
    spenders,
    tags: tagRows.map((t) => t.name),
    recent,
    routes,
    account_use: accountUse,
    last_account_id: lastAccountId,
    version: APP_VERSION,
  });
}
