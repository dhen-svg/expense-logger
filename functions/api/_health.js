import { supabaseRequest, APP_VERSION } from "./_utils.js";

// What each table needs, and which file creates it.
const TABLES = [
  ["expense_categories", true, "the original schema"], ["expense_subcategories", true, "the original schema"], ["expense_ledger", true, "the original schema"],
  ["payment_accounts", true, "the original schema"], ["spenders", true, "the original schema"], ["tags", true, "the original schema"], ["budgets", true, "the budgets CSV import"],
  ["transfers", true, "migration_v3_transfers.sql"], ["income_plan", false, "migration_v5_income_plan.sql"], ["asset_snapshots", false, "migration_v6_snapshots.sql"], ["deleted_entries", false, "migration_v7_deleted.sql"], ["asset_registry", false, "migration_v11_asset_registry.sql"],
];
const ENV = [["TELEGRAM_BOT_TOKEN", true], ["ALLOWED_USER_IDS", true], ["SUPABASE_URL", true], ["SUPABASE_SECRET_KEY", true], ["NOTIFY_CHAT_ID", true], ["MINI_APP_LINK", true], ["DIGEST_SECRET", false], ["TELEGRAM_WEBHOOK_SECRET", false]];

// Returns { version, ok, problems[], checks[] }. Never returns a secret value, only whether it is set.
export async function runHealth(env) {
  const checks = [];
  for (const name of ["TELEGRAM_BOT_TOKEN", "ALLOWED_USER_IDS", "SUPABASE_URL", "SUPABASE_SECRET_KEY", "NOTIFY_CHAT_ID", "MINI_APP_LINK", "DIGEST_SECRET", "TELEGRAM_WEBHOOK_SECRET"]) {
    const required = ENV.find((e) => e[0] === name)[1];
    checks.push({ name: `setting ${name}`, ok: !!env[name], required, hint: env[name] ? "" : name === "ALLOWED_USER_IDS" ? "Not set, so anyone who finds the bot can open the app. Add the Telegram ids that may use it, e.g. 111111111,222222222." : "Add it under Cloudflare, Settings, Environment variables." });
  }
  const results = await Promise.all(TABLES.map(async ([table, required, file]) => {
    try { const r = await supabaseRequest(env, `${table}?select=*&limit=1`); return { table, required, file, ok: r.ok }; }
    catch { return { table, required, file, ok: false }; }
  }));
  for (const r of results) checks.push({ name: `table ${r.table}`, ok: r.ok, required: r.required, hint: r.ok ? "" : `Missing. It comes from ${r.file}.` });
  try {
    const r = await supabaseRequest(env, "payment_accounts?select=currency,account_type,show_in_expense_form&limit=1");
    checks.push({ name: "payment_accounts has currency, type and form flag", ok: r.ok, required: true, hint: r.ok ? "" : "Run migration_v3_transfers.sql." });
  } catch { checks.push({ name: "payment_accounts has currency, type and form flag", ok: false, required: true, hint: "Run migration_v3_transfers.sql." }); }
  const problems = checks.filter((c) => !c.ok && c.required).map((c) => `${c.name}: ${c.hint}`);
  const optional = checks.filter((c) => !c.ok && !c.required).map((c) => `${c.name}: ${c.hint}`);
  return { version: APP_VERSION, ok: problems.length === 0, problems, optional, checks };
}
export function healthText(h) {
  const lines = [`<b>Health check</b> · version ${h.version}`, h.ok ? "Everything required is in place." : "Needs attention:"];
  for (const p of h.problems) lines.push("- " + p);
  if (h.optional.length) { lines.push("Optional features not set up:"); for (const o of h.optional) lines.push("- " + o); }
  return lines.join("\n");
}
