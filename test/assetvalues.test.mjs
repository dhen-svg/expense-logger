// /api/assetvalues: month values per registry line, month-end snapshot, carry-forward. Run: node test/assetvalues.test.mjs
import crypto from "node:crypto";
import { onRequestGet, onRequestPut } from "../functions/api/assetvalues.js";
import { mortgageAt } from "../functions/api/_mortgage.js";
const BOT = "123456:TESTTOKEN", env = { TELEGRAM_BOT_TOKEN: BOT, SUPABASE_URL: "http://sb", SUPABASE_SECRET_KEY: "k" };
const p = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify({ id: 7, first_name: "D" }) });
const dcs = [...p.entries()].map(([k, v]) => `${k}=${v}`).sort().join("\n");
p.set("hash", crypto.createHmac("sha256", crypto.createHmac("sha256", "WebAppData").update(BOT).digest()).update(dcs).digest("hex"));
const hdr = { "X-Telegram-Init-Data": p.toString(), "Content-Type": "application/json" };
let pass = 0, fail = 0; const check = (n, c, x = "") => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + n + (c ? "" : "  " + JSON.stringify(x))); };
const ok = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { "Content-Type": "application/json" } });
const now = new Date(), TODAY = now.toISOString().slice(0, 10), MONTH = TODAY.slice(0, 7);
const END = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
const NEXT = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString().slice(0, 7);
let reg, snaps, closed, regPatches, snapPosts, snapPatches, regMissing = false;
const reset = () => {
  regMissing = false;
  reg = [
    { id: 1, platform: "Bank Jago", name: "Jago", asset_class: "Cash", currency: "IDR", logger_account: "Jago", update_mode: "ledger", stale_after_days: 31, last_updated: "2020-02-29", is_active: true },
    { id: 2, platform: "Stockbit", name: "ANTM", asset_class: "Investment", currency: "IDR", logger_account: null, update_mode: "priced", stale_after_days: 31, last_updated: "2020-02-29", is_active: true },
    { id: 3, platform: "Wise", name: "USD wallet", asset_class: "Cash", currency: "USD", logger_account: null, update_mode: "monthly", stale_after_days: 31, last_updated: "2020-02-29", is_active: true },
    { id: 4, platform: "Bank BSI", name: "KPR", asset_class: "Liability", currency: "IDR", logger_account: null, update_mode: "calculated", stale_after_days: null, last_updated: null, is_active: true },
    { id: 5, platform: "Bank X", name: "Car loan", asset_class: "Liability", currency: "IDR", logger_account: null, update_mode: "monthly", stale_after_days: 31, last_updated: "2020-02-29", is_active: true },
    { id: 6, platform: "Cert", name: "New fund", asset_class: "Investment", currency: "IDR", logger_account: null, update_mode: "priced", stale_after_days: 31, last_updated: null, is_active: true },
  ];
  const s = (d, plat, name, cls, cur, nat, idr, fx, val) => ({ snapshot_date: d, platform: plat, name, class: cls, currency: cur, value_native: nat, idr_value: idr, fx_rate: fx, valuation_date: val, logger_account: null });
  snaps = [
    s("2020-02-29", "Bank Jago", "Jago", "Cash", "IDR", 1000, 1000, 1, "2020-02-29"), s("2020-02-29", "Stockbit", "ANTM", "Investment", "IDR", 5000, 5000, 1, "2020-02-29"),
    s("2020-02-29", "Wise", "USD wallet", "Cash", "USD", 100, 1500000, 15000, "2020-02-29"), s("2020-02-29", "Bank BSI", "KPR", "Liability", "IDR", -9000, -9000, 1, "2020-02-29"),
    s("2020-02-29", "Bank X", "Car loan", "Liability", "IDR", -400, -400, 1, "2020-02-29"),
    s("2020-01-31", "Bank Jago", "Jago", "Cash", "IDR", 900, 900, 1, "2020-01-31"),
  ];
  closed = false; regPatches = []; snapPosts = []; snapPatches = [];
};
reset();
globalThis.fetch = async (url, init = {}) => {
  const path = decodeURIComponent(String(url).replace("http://sb/rest/v1/", "")), m = (init.method || "GET").toUpperCase();
  if (path.startsWith("month_close")) return ok(closed ? [{ status: "closed" }] : []);
  if (path.startsWith("asset_registry")) {
    if (regMissing) return ok({ message: "relation does not exist" }, 404);
    if (m === "GET") return ok(reg.filter((r) => r.is_active));
    const id = Number(path.match(/id=eq\.(\d+)/)[1]); const b = JSON.parse(init.body); regPatches.push([id, b]); Object.assign(reg.find((r) => r.id === id), b); return ok([]);
  }
  if (path.startsWith("asset_snapshots")) {
    if (m === "GET") return ok(snaps.slice(Number((path.match(/offset=(\d+)/) || [0, 0])[1])));
    if (m === "POST") { const b = JSON.parse(init.body); snapPosts.push(...b); snaps.push(...b); return ok([], 201); }
    if (m === "PATCH") { const d = path.match(/snapshot_date=eq\.([\d-]+)/)[1], pl = path.match(/platform=eq\.([^&]+)/)[1], nm = path.match(/name=eq\.([^&]+)/)[1]; const hit = snaps.filter((r) => r.snapshot_date === d && r.platform === pl && r.name === nm); const b = JSON.parse(init.body); snapPatches.push([pl, nm, b]); hit.forEach((r) => Object.assign(r, b)); return ok([]); }
  }
  return ok([]);
};
const get = (qs) => onRequestGet({ request: new Request("http://x/api/assetvalues" + (qs ? "?" + qs : ""), { headers: hdr }), env });
const put = (body) => onRequestPut({ request: new Request("http://x/api/assetvalues", { method: "PUT", headers: hdr, body: JSON.stringify(body) }), env });
const jr = async (r) => ({ status: r.status, ...(await r.json()) });
const key = (r) => r.platform + "|" + r.name;
const at = (name) => snaps.find((x) => x.snapshot_date === END && x.name === name);

let r = await jr(await onRequestGet({ request: new Request("http://x/api/assetvalues"), env }));
check("unauthorized without a login", r.status === 401);
r = await jr(await get(""));
check("GET lists the active lines with the month-end date", r.status === 200 && r.rows.length === 6 && r.snapshot_date === END && r.month === MONTH, [r.status, r.snapshot_date]);
const jago = r.rows.find((x) => x.name === "Jago"), kpr = r.rows.find((x) => x.name === "KPR"), nf = r.rows.find((x) => x.name === "New fund");
check("GET shows the previous value and flags a stale line", jago.prev.value_native === 1000 && jago.prev.date === "2020-02-29" && jago.stale === true && jago.current === null, jago);
check("a calculated line is read-only, never stale, and shows the scheduled principal", kpr.editable === false && kpr.stale === false && kpr.calculated.value_native === -mortgageAt(END, env).principal_outstanding && kpr.calculated.remaining_payments === mortgageAt(END, env).remaining, kpr);
check("a line never valued has no previous value and is stale", nf.prev === null && nf.stale === true && nf.editable === true);
check("GET gives the latest USD rate carried from the last snapshot", r.fx.USD && r.fx.USD.rate === 15000 && r.fx.USD.source === "carried", r.fx);
check("GET rejects a future month and a bad month", (await get("month=" + NEXT)).status === 400 && (await get("month=2026-13")).status === 400);

check("PUT with no values is rejected", (await put({ month: MONTH, values: [] })).status === 400);
check("PUT rejects a future month", (await put({ month: NEXT, values: [{ platform: "Bank Jago", name: "Jago", value_native: 1 }] })).status === 400);
check("PUT rejects a line that is not in the registry", (await put({ month: MONTH, values: [{ platform: "Nope", name: "X", value_native: 1 }] })).status === 400);
check("PUT rejects a calculated line", (await put({ month: MONTH, values: [{ platform: "Bank BSI", name: "KPR", value_native: 5 }] })).status === 400);
check("PUT rejects a negative asset and a non-number", (await put({ month: MONTH, values: [{ platform: "Bank Jago", name: "Jago", value_native: -5 }] })).status === 400 && (await put({ month: MONTH, values: [{ platform: "Bank Jago", name: "Jago", value_native: "abc" }] })).status === 400);
r = await jr(await put({ month: MONTH, values: [{ platform: "Wise", name: "USD wallet", value_native: 50 }], fx: { USD: -1 } }));
check("PUT rejects a bad rate", r.status === 400, r);
check("nothing was written by any rejected call", snapPosts.length === 0 && snapPatches.length === 0 && regPatches.length === 0);
closed = true; r = await jr(await put({ month: MONTH, values: [{ platform: "Bank Jago", name: "Jago", value_native: 1 }] }));
check("a closed month cannot be changed", r.status === 409 && snapPosts.length === 0, r); closed = false;

r = await jr(await put({ month: MONTH, values: [{ platform: "Bank Jago", name: "Jago", value_native: 2500 }, { platform: "Stockbit", name: "ANTM", value_native: 7000 }] }));
check("PUT saves and reports entered and carried counts", r.status === 200 && r.ok && r.entered === 2 && r.snapshot_date === END && r.carried === 2 && r.calculated === 1, r);
const mine = snaps.filter((x) => x.snapshot_date === END), jg = at("Jago");
check("entered line: value, IDR value, valuation date today", jg.value_native === 2500 && jg.idr_value === 2500 && jg.valuation_date === TODAY && jg.class === "Cash", jg);
const usd = at("USD wallet"), car = at("Car loan"), kp = at("KPR");
check("untouched lines are carried with their old valuation date", usd.valuation_date === "2020-02-29" && car.valuation_date === "2020-02-29" && car.value_native === -400, [usd, car]);
check("the mortgage is written from the schedule (principal outstanding, negative), valued on the snapshot date", kp.value_native === -mortgageAt(END, env).principal_outstanding && kp.idr_value === kp.value_native && kp.valuation_date === END, kp);
check("a never-valued line is skipped, not invented", !mine.some((x) => x.name === "New fund"));
check("the month-end snapshot has one row per line (no duplicates)", mine.length === 5 && new Set(mine.map(key)).size === 5, mine.length);
check("registry last_updated is set only for the lines you typed", regPatches.length === 2 && regPatches.every(([, b]) => b.last_updated === TODAY) && regPatches.map(([id]) => id).sort().join() === "1,2", regPatches);
const j2 = await (await get("")).json(), row = j2.rows.find((x) => x.name === "Jago"), uw = j2.rows.find((x) => x.name === "USD wallet");
check("GET now shows this month's value; carried lines stay stale", row.current.value_native === 2500 && row.stale === false && uw.stale === true && uw.current.value_native === 100, [row, uw]);

snapPosts = []; snapPatches = []; r = await jr(await put({ month: MONTH, values: [{ platform: "Bank Jago", name: "Jago", value_native: 3000 }] }));
check("saving again updates the same row and inserts nothing", r.ok && snapPosts.length === 0 && snapPatches.length === 2 && snaps.filter((x) => x.snapshot_date === END && x.name === "Jago").length === 1 && at("Jago").value_native === 3000, [snapPosts.length, snapPatches.length]);

reset();
r = await jr(await put({ month: MONTH, values: [{ platform: "Wise", name: "USD wallet", value_native: 50 }] }));
check("a foreign line uses the carried rate when none is entered", r.ok && at("USD wallet").idr_value === 750000 && at("USD wallet").fx_rate === 15000, at("USD wallet"));
reset();
r = await jr(await put({ month: MONTH, fx: { USD: 16400 }, values: [{ platform: "Bank Jago", name: "Jago", value_native: 10 }] }));
const w = at("USD wallet");
check("an entered rate revalues a carried USD line, keeping its native amount and date", r.ok && w.value_native === 100 && w.idr_value === 1640000 && w.fx_rate === 16400 && w.valuation_date === "2020-02-29", w);
reset();
r = await jr(await put({ month: MONTH, fx: { USD: 16400 }, values: [{ platform: "Wise", name: "USD wallet", value_native: 50.5 }] }));
check("an entered USD value converts with the entered rate", r.ok && at("USD wallet").idr_value === Math.round(50.5 * 16400));
reset();
r = await jr(await put({ month: MONTH, values: [{ platform: "Bank X", name: "Car loan", value_native: 350 }] }));
check("an entered liability is stored negative", r.ok && at("Car loan").idr_value === -350);
reset(); snaps = snaps.filter((x) => x.currency !== "USD");
r = await jr(await put({ month: MONTH, values: [{ platform: "Wise", name: "USD wallet", value_native: 5 }] }));
check("a foreign line with no known rate asks for it", r.status === 400 && /USD rate/.test(r.error), r);
reset(); regMissing = true;
r = await jr(await get("")); check("GET reports not_ready when the registry table is missing", r.not_ready === true);
r = await jr(await put({ month: MONTH, values: [{ platform: "Bank Jago", name: "Jago", value_native: 1 }] })); check("PUT says not ready when the registry table is missing", r.status === 409);
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
