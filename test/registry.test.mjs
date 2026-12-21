// /api/registry: list with as-of dates, add, change. Run: node test/registry.test.mjs
import crypto from "node:crypto";
import { onRequestGet, onRequestPost, onRequestPatch } from "../functions/api/registry.js";
const BOT = "123456:TESTTOKEN", env = { TELEGRAM_BOT_TOKEN: BOT, SUPABASE_URL: "http://sb", SUPABASE_SECRET_KEY: "k" };
const p = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify({ id: 7, first_name: "D" }) });
const dcs = [...p.entries()].map(([k, v]) => `${k}=${v}`).sort().join("\n");
p.set("hash", crypto.createHmac("sha256", crypto.createHmac("sha256", "WebAppData").update(BOT).digest()).update(dcs).digest("hex"));
const hdr = { "X-Telegram-Init-Data": p.toString(), "Content-Type": "application/json" };
let pass = 0, fail = 0; const check = (n, c, x = "") => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + n + (c ? "" : "  " + JSON.stringify(x))); };
const ok = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { "Content-Type": "application/json" } });
let table = null, nextId = 100;
const reset = () => { table = [
  { id: 1, platform: "Bank Jago", name: "Jago", asset_class: "Cash", subtype: "Bank Deposit", currency: "IDR", logger_account: "Jago", update_mode: "ledger", stale_after_days: 31, last_updated: "2026-10-07", is_active: true, notes: null },
  { id: 2, platform: "Stockbit", name: "ANTM", asset_class: "Investment", subtype: "Equity/Stock", currency: "IDR", logger_account: "Stockbit", update_mode: "priced", stale_after_days: 31, last_updated: "2026-10-07", is_active: true, notes: null },
  { id: 3, platform: "Bank BSI", name: "BSI Mudharabah - KPR", asset_class: "Liability", subtype: "Mortgage", currency: "IDR", logger_account: null, update_mode: "calculated", stale_after_days: null, last_updated: "2026-10-07", is_active: true, notes: null },
]; };
let snapshots = [{ snapshot_date: "2026-11-30", platform: "Stockbit", name: "ANTM" }, { snapshot_date: "2026-09-30", platform: "Stockbit", name: "ANTM" }, { snapshot_date: "2026-09-30", platform: "Bank Jago", name: "Jago" }];
globalThis.fetch = async (url, init = {}) => {
  const path = decodeURIComponent(String(url).replace("http://sb/rest/v1/", "")), m = (init.method || "GET").toUpperCase();
  if (path.startsWith("asset_snapshots")) return ok(snapshots.slice(Number((path.match(/offset=(\d+)/) || [0, 0])[1])));
  if (path.startsWith("asset_registry")) {
    if (table === null) return ok({ message: "relation does not exist" }, 404);
    if (m === "GET") return ok(table);
    if (m === "POST") { const b = JSON.parse(init.body); if (table.some((r) => r.platform === b.platform && r.name === b.name)) return ok({ code: "23505" }, 409); const row = { id: nextId++, is_active: true, notes: null, subtype: null, ...b }; table.push(row); return ok([row], 201); }
    if (m === "PATCH") { const ids = (path.match(/id=in\.\(([\d,]+)\)/) || [0, ""])[1].split(",").map(Number); const hit = table.filter((r) => ids.includes(r.id)); hit.forEach((r) => Object.assign(r, JSON.parse(init.body))); return ok(hit); }
  }
  return ok([]);
};
const call = (fn, qs, body) => fn({ request: new Request("http://x/api/registry" + (qs ? "?" + qs : ""), { method: body ? (fn === onRequestPost ? "POST" : "PATCH") : "GET", headers: hdr, body: body ? JSON.stringify(body) : undefined }), env });
const jr = async (r) => ({ status: r.status, ...(await r.json()) });

table = null;
let d = await jr(await call(onRequestGet));
check("before the migration the app is told so instead of failing", d.status === 200 && d.not_ready === true && d.rows.length === 0, d);
reset();
d = await jr(await call(onRequestGet));
check("lists the rows", d.rows.length === 3, d.rows.length);
const by = Object.fromEntries(d.rows.map((r) => [r.name, r]));
check("as-of is the manual date when no snapshot is newer", by["Jago"].as_of === "2026-10-07" && by["Jago"].as_of_source === "manual", by["Jago"]);
check("a newer month-end snapshot wins and is named as the source", by["ANTM"].as_of === "2026-11-30" && by["ANTM"].as_of_source === "snapshot", by["ANTM"]);
check("it reports today's date for the stale check", /^\d{4}-\d{2}-\d{2}$/.test(d.today));
const noauth = await onRequestGet({ request: new Request("http://x/api/registry"), env });
check("needs login", noauth.status === 401);

d = await jr(await call(onRequestPost, "", { platform: "Bibit", name: "Fund A", asset_class: "Investment", currency: "idr" }));
check("add: an investment defaults to priced, checked every 31 days", d.status === 201 && d.row.update_mode === "priced" && d.row.stale_after_days === 31 && d.row.currency === "IDR", d);
d = await jr(await call(onRequestPost, "", { platform: "Certificate", name: "Land", asset_class: "Property" }));
check("add: property defaults to yearly (365 days)", d.row.update_mode === "annual" && d.row.stale_after_days === 365, d);
d = await jr(await call(onRequestPost, "", { platform: "Bank X", name: "Loan", asset_class: "Liability" }));
check("add: a liability defaults to calculated, which never goes stale", d.row.update_mode === "calculated" && d.row.stale_after_days === null, d);
d = await jr(await call(onRequestPost, "", { platform: "Bibit", name: "Fund A", asset_class: "Investment" }));
check("add: the same platform and name twice is refused", d.status === 409, d);
d = await jr(await call(onRequestPost, "", { platform: "", name: "x", asset_class: "Cash" }));
check("add: a platform is required", d.status === 400, d);
d = await jr(await call(onRequestPost, "", { platform: "A", name: "B", asset_class: "Gold" }));
check("add: the kind must be one of the known ones", d.status === 400, d);
d = await jr(await call(onRequestPost, "", { platform: "A", name: "B", asset_class: "Cash", currency: "RUPIAH" }));
check("add: the currency must be a three-letter code", d.status === 400, d);
d = await jr(await call(onRequestPost, "", { platform: "A", name: "B", asset_class: "Cash", update_mode: "weekly" }));
check("add: an unknown rhythm is refused", d.status === 400, d);

d = await jr(await call(onRequestPatch, "id=1", { last_updated: "2026-12-16" }));
check("change: mark updated today", d.status === 200 && d.rows[0].last_updated === "2026-12-16" && table[0].last_updated === "2026-12-16", d);
d = await jr(await call(onRequestPatch, "ids=1,2", { last_updated: "2026-12-15" }));
check("change: several lines at once", d.rows.length === 2 && table[1].last_updated === "2026-12-15", d);
d = await jr(await call(onRequestPatch, "id=1", { update_mode: "annual" }));
check("change: switching to yearly sets 365 days", d.rows[0].update_mode === "annual" && d.rows[0].stale_after_days === 365, d);
d = await jr(await call(onRequestPatch, "id=1", { update_mode: "calculated" }));
check("change: switching to calculated clears the days", d.rows[0].stale_after_days === null, d);
d = await jr(await call(onRequestPatch, "id=1", { update_mode: "monthly", stale_after_days: 45 }));
check("change: your own number of days is kept", d.rows[0].stale_after_days === 45, d);
d = await jr(await call(onRequestPatch, "id=1", { stale_after_days: 0 }));
check("change: 0 days is refused", d.status === 400, d);
d = await jr(await call(onRequestPatch, "id=1", { last_updated: "2999-01-01" }));
check("change: a future date is refused", d.status === 400, d);
d = await jr(await call(onRequestPatch, "id=1", { last_updated: "2026-02-30" }));
check("change: an impossible date is refused", d.status === 400, d);
d = await jr(await call(onRequestPatch, "id=1", { is_active: false }));
check("change: archive", d.rows[0].is_active === false);
d = await jr(await call(onRequestPatch, "", { is_active: true }));
check("change: an id is required", d.status === 400, d);
d = await jr(await call(onRequestPatch, "id=1", {}));
check("change: an empty change is refused", d.status === 400, d);
d = await jr(await call(onRequestPatch, "id=9999", { is_active: true }));
check("change: an unknown id is a 404", d.status === 404, d);
d = await jr(await call(onRequestPatch, "id=1", { platform: "Hacked", asset_class: "Cash" }));
check("change: platform and kind cannot be changed this way", d.status === 400 || !("platform" in (d.rows?.[0] ? { platform: d.rows[0].platform === "Hacked" ? 1 : undefined } : {})), d);
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
