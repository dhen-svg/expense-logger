import { requireAuth, supabaseRequest, json, fetchAll } from "./_utils.js";
import { closedMonthError } from "./_close.js";
import { mortgageAt } from "./_mortgage.js";

// Asset values by month: one value per registry line, saved into that month's end-of-month snapshot (asset_snapshots).
// The registry itself still holds no amounts. Lines you do not touch are carried forward from their latest earlier snapshot
// and keep their original valuation_date, so "needs update" stays honest. No schema change: rows are looked up, then patched or inserted.
const day = (v) => String(v).slice(0, 10);
const todayUTC = () => new Date().toISOString().slice(0, 10);
const monthEnd = (y, m) => new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
const key = (r) => `${r.platform}\u0000${r.name}`;
const num = (v) => (v === null || v === undefined || v === "" ? NaN : Number(v));
const COLS = "id,platform,name,asset_class,currency,logger_account,update_mode,stale_after_days,last_updated,is_active";
const SNAP = "snapshot_date,platform,name,class,currency,value_native,idr_value,fx_rate,valuation_date,logger_account";

function readMonth(raw) {
  const t = todayUTC();
  const s = raw && /^\d{4}-\d{2}$/.test(raw) ? raw : t.slice(0, 7);
  const y = Number(s.slice(0, 4)), m = Number(s.slice(5, 7));
  if (m < 1 || m > 12 || y < 2000) return { error: "Use a month like 2026-12." };
  if (s > t.slice(0, 7)) return { error: "That month has not started yet." };
  return { y, m, month: s, date: monthEnd(y, m) };
}
// A calculated liability is the mortgage: its value is the principal still outstanding on the snapshot date, from the schedule.
const isMortgage = (r) => r.update_mode === "calculated" && r.asset_class === "Liability";
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

async function load(env) {
  const reg = await supabaseRequest(env, `asset_registry?select=${COLS}&is_active=eq.true&order=asset_class.asc,platform.asc,name.asc`);
  if (!reg.ok) return null;
  const snaps = await fetchAll(env, `asset_snapshots?select=${SNAP}&order=snapshot_date.desc`);
  if (!snaps) return null;
  return { rows: await reg.json(), snaps };
}
// Latest rate per currency: this month's own rows first, then the newest earlier row.
function fxTable(snaps, date) {
  const out = {};
  for (const r of snaps) {
    const c = r.currency; if (!c || c === "IDR") continue; const rate = num(r.fx_rate); if (!(rate > 0)) continue;
    const d = day(r.snapshot_date); if (d > date) continue;
    if (!out[c] || d > out[c].date) out[c] = { rate, date: d, source: d === date ? "month" : "carried" };
  }
  return out;
}

// GET /api/assetvalues?month=YYYY-MM
export async function onRequestGet(context) {
  const { request, env } = context;
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: "unauthorized" }, 401);
  const mo = readMonth(new URL(request.url).searchParams.get("month")); if (mo.error) return json({ error: mo.error }, 400);
  const data = await load(env); if (!data) return json({ rows: [], not_ready: true });
  const today = todayUTC(), closed = await closedMonthError(env, mo.date);
  const prevOf = new Map(), thisOf = new Map();
  for (const s of data.snaps) {   // newest first
    const d = day(s.snapshot_date), k = key(s);
    if (d === mo.date) thisOf.set(k, s); else if (d < mo.date && !prevOf.has(k)) prevOf.set(k, s);
  }
  const rows = data.rows.map((r) => {
    const cur = thisOf.get(key(r)) || null, prev = prevOf.get(key(r)) || null, src = cur || prev;
    const valuedOn = src ? day(src.valuation_date || src.snapshot_date) : null;
    const limit = r.update_mode === "calculated" ? null : r.stale_after_days;
    const age = valuedOn ? daysBetween(valuedOn, today) : null;
    return {
      id: r.id, platform: r.platform, name: r.name, asset_class: r.asset_class, currency: r.currency, update_mode: r.update_mode,
      editable: r.update_mode !== "calculated",
      calculated: isMortgage(r) ? (() => { const m = mortgageAt(mo.date, env); return { value_native: -m.principal_outstanding, idr_value: -m.principal_outstanding, remaining_payments: m.remaining, committed: m.committed }; })() : null,
      prev: prev ? { date: day(prev.snapshot_date), value_native: num(prev.value_native), idr_value: num(prev.idr_value) } : null,
      current: cur ? { value_native: num(cur.value_native), idr_value: num(cur.idr_value), valued_on: day(cur.valuation_date || cur.snapshot_date) } : null,
      valued_on: valuedOn, age_days: age, stale: limit != null && (age == null || age > limit),
    };
  });
  return json({ month: mo.month, snapshot_date: mo.date, today, closed: closed || null, fx: fxTable(data.snaps, mo.date), rows });
}

// PUT /api/assetvalues  { month, fx?: { USD: 16400 }, values: [{ platform, name, value_native }] }
export async function onRequestPut(context) {
  const { request, env } = context;
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: "unauthorized" }, 401);
  const body = await request.json().catch(() => ({}));
  const mo = readMonth(body.month); if (mo.error) return json({ error: mo.error }, 400);
  const values = Array.isArray(body.values) ? body.values : [];
  if (!values.length || values.length > 200) return json({ error: "Enter at least one value." }, 400);
  const locked = await closedMonthError(env, mo.date); if (locked) return json({ error: locked }, 409);
  const data = await load(env); if (!data) return json({ error: "The registry is not ready." }, 409);
  const today = todayUTC(), regBy = new Map(data.rows.map((r) => [key(r), r]));
  const fx = fxTable(data.snaps, mo.date);
  for (const [c, v] of Object.entries(body.fx || {})) {
    const rate = num(v); if (!/^[A-Z]{3}$/.test(c) || !(rate > 0) || rate > 1e7) return json({ error: `The ${c} rate must be a positive number.` }, 400);
    fx[c] = { rate, date: mo.date, source: "entered" };
  }
  const entered = new Map();
  for (const v of values) {
    const r = regBy.get(key(v || {})); if (!r) return json({ error: `${v && v.name ? v.name : "That line"} is not in the registry.` }, 400);
    if (r.update_mode === "calculated") return json({ error: `${r.name} is worked out by the app, so it has no value to enter.` }, 400);
    const raw = num(v.value_native); if (!Number.isFinite(raw) || Math.abs(raw) > 1e15) return json({ error: `Enter a number for ${r.name}.` }, 400);
    if (raw < 0 && r.asset_class !== "Liability") return json({ error: `${r.name} cannot be negative.` }, 400);
    entered.set(key(r), r.asset_class === "Liability" ? -Math.abs(raw) : raw);
  }
  const idr = (cur, native) => (cur === "IDR" ? native : native * fx[cur].rate);
  for (const [k] of entered) { const c = regBy.get(k).currency; if (c !== "IDR" && !fx[c]) return json({ error: `Enter the ${c} rate for ${mo.month}.` }, 400); }

  const monthRows = new Map(), latestEarlier = new Map();
  for (const s of data.snaps) { const d = day(s.snapshot_date), k = key(s); if (d === mo.date) monthRows.set(k, s); else if (d < mo.date && !latestEarlier.has(k)) latestEarlier.set(k, s); }
  const inserts = [], patches = []; let carried = 0, calculated = 0;
  for (const r of data.rows) {
    const k = key(r), have = monthRows.get(k);
    if (entered.has(k)) {
      const native = entered.get(k), row = { snapshot_date: mo.date, platform: r.platform, name: r.name, class: r.asset_class, currency: r.currency, value_native: native, idr_value: Math.round(idr(r.currency, native)), fx_rate: r.currency === "IDR" ? 1 : fx[r.currency].rate, valuation_date: today, logger_account: r.logger_account || null };
      if (have) patches.push([r, row]); else inserts.push(row);
    } else if (isMortgage(r)) {
      const m = mortgageAt(mo.date, env), v = -m.principal_outstanding, row = { snapshot_date: mo.date, platform: r.platform, name: r.name, class: r.asset_class, currency: r.currency, value_native: v, idr_value: v, fx_rate: 1, valuation_date: mo.date, logger_account: null };
      if (have) patches.push([r, row]); else inserts.push(row);
      calculated++;
    } else if (!have) {
      const prev = latestEarlier.get(k); if (!prev) continue;       // never valued: nothing to carry
      const cur = r.currency, native = num(prev.value_native);
      const refresh = cur !== "IDR" && fx[cur] && fx[cur].source === "entered" && Number.isFinite(native);
      inserts.push({ snapshot_date: mo.date, platform: r.platform, name: r.name, class: prev.class || r.asset_class, currency: prev.currency || cur, value_native: prev.value_native, idr_value: refresh ? Math.round(native * fx[cur].rate) : prev.idr_value, fx_rate: refresh ? fx[cur].rate : prev.fx_rate, valuation_date: prev.valuation_date || day(prev.snapshot_date), logger_account: prev.logger_account || null });
      carried++;
    }
  }
  if (inserts.length) {
    const res = await supabaseRequest(env, "asset_snapshots", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(inserts) });
    if (!res.ok) return json({ error: "failed to save the values" }, 502);
  }
  for (const [r, row] of patches) {
    const q = `asset_snapshots?snapshot_date=eq.${mo.date}&platform=eq.${encodeURIComponent(r.platform)}&name=eq.${encodeURIComponent(r.name)}`;
    const { snapshot_date, platform, name, ...changes } = row;
    const res = await supabaseRequest(env, q, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(changes) });
    if (!res.ok) return json({ error: "failed to save the values" }, 502);
  }
  for (const k of entered.keys()) {   // the registry's own "last updated" is the day you typed the value
    const r = regBy.get(k);
    await supabaseRequest(env, `asset_registry?id=eq.${r.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ last_updated: today }) });
  }
  return json({ ok: true, snapshot_date: mo.date, entered: entered.size, carried, calculated });
}
