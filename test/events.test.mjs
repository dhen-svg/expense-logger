// Events API and the options extras (routes, account_use). Run: node test/events.test.mjs
import crypto from "node:crypto";
import { onRequestGet as evGet, onRequestPost as evPost, onRequestPatch as evPatch } from "../functions/api/events.js";
import { onRequestGet as optionsGet } from "../functions/api/options.js";
const BOT = "123456:TESTTOKEN", env = { TELEGRAM_BOT_TOKEN: BOT, SUPABASE_URL: "http://sb", SUPABASE_SECRET_KEY: "k" };
const mkInit = (uid = 7) => { const p = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify({ id: uid, first_name: "D" }) }); const dcs = [...p.entries()].map(([k, v]) => `${k}=${v}`).sort().join("\n"); p.set("hash", crypto.createHmac("sha256", crypto.createHmac("sha256", "WebAppData").update(BOT).digest()).update(dcs).digest("hex")); return p.toString(); };
const hdr = { "X-Telegram-Init-Data": mkInit(), "Content-Type": "application/json" };
let pass = 0, fail = 0; const check = (n, c, x = "") => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + n + (c ? "" : "  " + JSON.stringify(x))); };
const ok = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { "Content-Type": "application/json" } });
let events, ledger, transfers, expenseRows, nextId;
const reset = () => {
  events = [{ id: 1, name: "Bali trip", slug: "bali-trip", budget: 2000000, is_active: true }, { id: 2, name: "Old party", slug: "old-party", budget: null, is_active: false }];
  expenseRows = [{ event_id: 1, amount: 300000, category_id: 13 }, { event_id: 1, amount: 200000, category_id: 13 }, { event_id: 1, amount: 50000, category_id: 1 }, { event_id: 2, amount: 10, category_id: 13 }];
  ledger = [{ id: 9, category_id: 13, subcategory_id: 50, account_id: 2, tags: [] }, { id: 8, category_id: 13, subcategory_id: 50, account_id: 2, tags: [] }, { id: 7, category_id: 13, subcategory_id: 50, account_id: 1, tags: [] }, { id: 6, category_id: 13, subcategory_id: 50, account_id: 3, tags: ["transfer-fee"] }];
  transfers = [{ from_account_id: 1, to_account_id: 2 }, { from_account_id: 1, to_account_id: 2 }, { from_account_id: 2, to_account_id: 1 }, { from_account_id: 3, to_account_id: 3 }]; nextId = 10;
};
globalThis.fetch = async (url, opt = {}) => {
  url = String(url); const path = decodeURIComponent(url.replace("http://sb/rest/v1/", "")); const method = opt.method || "GET";
  const off = Number((path.match(/offset=(\d+)/) || [0, 0])[1]); const slice = (r) => ok(r.slice(off, off + 1000));
  if (path.startsWith("events")) {
    if (method === "POST") { const b = JSON.parse(opt.body); const row = { id: nextId++, ...b }; events.push(row); return ok([row], 201); }
    if (method === "PATCH") { const id = Number(path.match(/id=eq\\.(\d+)/)?.[1] ?? path.match(/id=eq\.(\d+)/)[1]); const row = events.find((e) => e.id === id); if (!row) return ok([]); Object.assign(row, JSON.parse(opt.body)); return ok([row]); }
    let rows = events; if (path.includes("is_active=eq.true")) rows = rows.filter((e) => e.is_active); return slice(rows.slice().sort((a, b) => a.name.localeCompare(b.name)));
  }
  if (path.startsWith("expense_categories")) return slice([{ id: 1, name: "Active Income", type: "income" }, { id: 13, name: "Meals", type: "expense" }]);
  if (path.startsWith("expense_subcategories")) return slice([{ id: 50, name: "Dining", category_id: 13 }]);
  if (path.startsWith("payment_accounts")) return slice([{ id: 1, name: "Jago", currency: "IDR", account_type: "spending", show_in_expense_form: true }, { id: 2, name: "Gopay", currency: "IDR", account_type: "spending", show_in_expense_form: true }, { id: 3, name: "Cash", currency: "IDR", account_type: "spending", show_in_expense_form: true }]);
  if (path.startsWith("expense_ledger") && path.includes("event_id=not.is.null")) return slice(expenseRows);
  if (path.startsWith("expense_ledger")) return slice(ledger);
  if (path.startsWith("transfers")) return slice(transfers);
  return slice([]);
};
const call = (fn, qs, method, body, h = hdr) => fn({ request: new Request("http://x/api/events" + qs, { method, headers: h, body: body ? JSON.stringify(body) : undefined }), env }).then(async (r) => ({ status: r.status, data: await r.json() }));
reset();
let r = await call(evGet, "", "GET");
check("GET lists active events only (what the Log form needs)", r.status === 200 && r.data.events.length === 1 && r.data.events[0].name === "Bali trip", r.data);
r = await call(evGet, "?all=1", "GET");
check("GET all=1 includes archived events with is_active", r.data.events.length === 2 && r.data.events.find((e) => e.id === 2).is_active === false, r.data);
r = await call(evGet, "?all=1&totals=1", "GET");
const bali = r.data.events.find((e) => e.id === 1);
check("totals: what was spent on an event (income left out): 300k + 200k", bali.spent === 500000 && bali.entries === 2, bali);
{ const keep = expenseRows; expenseRows = []; const z = await call(evGet, "?all=1&totals=1", "GET"); expenseRows = keep; check("totals: an event with no spending shows 0 and no entries", z.data.events.every((e) => e.spent === 0 && e.entries === 0), z.data); }
check("totals are only added when asked for", (await call(evGet, "?all=1", "GET")).data.events[0].spent === undefined);
r = await call(evGet, "", "GET", null, {}); check("no login, no events", r.status === 401);
// create
reset(); r = await call(evPost, "", "POST", { name: "  Family   trip 2027 ", budget: "5000000" });
check("POST creates an event with a tidy name, a slug and the budget", r.status === 201 && r.data.event.name === "Family trip 2027" && r.data.event.slug === "family-trip-2027" && r.data.event.budget === 5000000 && r.data.event.is_active === true, r.data);
r = await call(evPost, "", "POST", { name: "Quiet one" });
check("a budget is optional", r.status === 201 && r.data.event.budget === null, r.data);
r = await call(evPost, "", "POST", { name: "bali TRIP" });
check("the same name (any capitals) is refused", r.status === 409 && /already exists/.test(r.data.error), r);
r = await call(evPost, "", "POST", { name: "Bali  trip!" }); check("a near-duplicate that makes a different name is allowed and gets its own slug", r.status === 201 && r.data.event.slug === "bali-trip-2", r.data);
r = await call(evPost, "", "POST", { name: "   " }); check("an empty name is refused", r.status === 400, r);
r = await call(evPost, "", "POST", { name: "x".repeat(61) }); check("a name over 60 characters is refused", r.status === 400, r);
r = await call(evPost, "", "POST", { name: "Bad budget", budget: "abc" }); check("a budget that is not a number is refused", r.status === 400, r);
r = await call(evPost, "", "POST", { name: "Negative", budget: -5 }); check("a negative budget is refused", r.status === 400, r);
r = await call(evPost, "", "POST", { name: "Zero budget", budget: 0 }); check("a budget of 0 is allowed", r.status === 201 && r.data.event.budget === 0, r);
// edit
reset(); r = await call(evPatch, "?id=1", "PATCH", { budget: 3500000 }); check("PATCH changes the budget", r.status === 200 && r.data.event.budget === 3500000, r);
r = await call(evPatch, "?id=1", "PATCH", { budget: null }); check("and clears it", r.data.event.budget === null, r.data);
r = await call(evPatch, "?id=1", "PATCH", { name: "Bali holiday" }); check("renames without changing the slug", r.data.event.name === "Bali holiday" && r.data.event.slug === "bali-trip", r.data);
r = await call(evPatch, "?id=1", "PATCH", { name: "old PARTY" }); check("renaming to another event's name is refused", r.status === 409, r);
r = await call(evPatch, "?id=1", "PATCH", { name: "Bali holiday" }); check("keeping its own name is fine", r.status === 200, r);
r = await call(evPatch, "?id=1", "PATCH", { is_active: false }); check("archive", r.data.event.is_active === false, r.data);
r = await call(evPatch, "?id=1", "PATCH", { is_active: true }); check("restore", r.data.event.is_active === true, r.data);
r = await call(evPatch, "?id=99", "PATCH", { budget: 1 }); check("an unknown event is a 404", r.status === 404, r);
r = await call(evPatch, "", "PATCH", { budget: 1 }); check("no id is a 400", r.status === 400, r);
r = await call(evPatch, "?id=1", "PATCH", {}); check("nothing to change is a 400", r.status === 400, r);
r = await call(evPatch, "?id=1", "PATCH", { budget: 1 }, {}); check("no login, no changes", r.status === 401, r);
// options extras
reset(); const o = await optionsGet({ request: new Request("http://x", { headers: hdr }), env }).then((x) => x.json());
check("options: transfer routes, most used first, a transfer to itself ignored", JSON.stringify(o.routes) === JSON.stringify([{ from_account_id: 1, to_account_id: 2 }, { from_account_id: 2, to_account_id: 1 }]), o.routes);
check("options: how often each account is used in recent spending (transfer-fee lines left out)", o.account_use["2"] === 2 && o.account_use["1"] === 1 && o.account_use["3"] === undefined, o.account_use);
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
