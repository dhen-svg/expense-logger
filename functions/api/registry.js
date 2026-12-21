import { requireAuth, supabaseRequest, json, fetchAll } from "./_utils.js";

// The asset registry: the list of everything you own or owe, and how often each line needs updating.
// It holds no amounts. A row is "current" while its as-of date is within stale_after_days.
const CLASSES = ["Cash", "Investment", "Property", "Vehicle", "Retirement Plan", "Liability"];
const MODES = ["ledger", "priced", "monthly", "calculated", "annual"];
// What each way of updating means in days. A calculated row is worked out by the app, so it never goes stale.
const MODE_DAYS = { ledger: 31, priced: 31, monthly: 31, annual: 365, calculated: null };
const CLASS_MODE = { Cash: "ledger", Investment: "priced", Property: "annual", Vehicle: "annual", "Retirement Plan": "monthly", Liability: "calculated" };

const COLS = "id,platform,name,asset_class,subtype,currency,logger_account,update_mode,stale_after_days,last_updated,is_active,notes";
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + "T00:00:00Z")) && new Date(s + "T00:00:00Z").toISOString().slice(0, 10) === s;
const tomorrowUTC = () => new Date(Date.now() + 86400000).toISOString().slice(0, 10);
const text = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

function readFields(body, { creating }) {
  const out = {};
  if (creating) {
    out.platform = text(body.platform, 60); out.name = text(body.name, 80);
    if (!out.platform || !out.name) return { error: "Give the asset a platform and a name." };
    if (!CLASSES.includes(body.asset_class)) return { error: "Choose what kind of asset it is." };
    out.asset_class = body.asset_class;
    out.subtype = text(body.subtype, 40) || null;
    out.currency = /^[A-Za-z]{3}$/.test(String(body.currency || "IDR")) ? String(body.currency || "IDR").toUpperCase() : null;
    if (!out.currency) return { error: "Currency must be a three-letter code such as IDR or USD." };
    out.logger_account = text(body.logger_account, 80) || null;
  }
  if (body.update_mode !== undefined || creating) {
    const mode = body.update_mode ?? CLASS_MODE[body.asset_class];
    if (!MODES.includes(mode)) return { error: "Unknown update rhythm." };
    out.update_mode = mode;
  }
  if (body.stale_after_days !== undefined) {
    if (body.stale_after_days === null || body.stale_after_days === "") out.stale_after_days = null;
    else {
      const n = Number(body.stale_after_days);
      if (!Number.isInteger(n) || n < 1 || n > 3650) return { error: "Days must be a whole number from 1 to 3650." };
      out.stale_after_days = n;
    }
  } else if (out.update_mode) out.stale_after_days = MODE_DAYS[out.update_mode];
  if (out.update_mode === "calculated") out.stale_after_days = null;
  else if (out.update_mode && out.stale_after_days == null) out.stale_after_days = MODE_DAYS[out.update_mode];
  if (body.last_updated !== undefined) {
    if (body.last_updated === null || body.last_updated === "") out.last_updated = null;
    else if (!isDate(String(body.last_updated))) return { error: "Use a date like 2026-12-31." };
    else if (String(body.last_updated) > tomorrowUTC()) return { error: "The date cannot be in the future." };
    else out.last_updated = String(body.last_updated);
  }
  if (body.is_active !== undefined) out.is_active = !!body.is_active;
  if (body.notes !== undefined) out.notes = text(body.notes, 200) || null;
  return { value: out };
}

// GET /api/registry   every row, each with as_of: the later of last_updated and the newest month-end snapshot that holds the row
export async function onRequestGet(context) {
  const { request, env } = context;
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: "unauthorized" }, 401);
  const res = await supabaseRequest(env, `asset_registry?select=${COLS}&order=asset_class.asc,platform.asc,name.asc`);
  if (!res.ok) return json({ rows: [], not_ready: true });   // the table does not exist yet: the app tells you to run the migration
  const rows = await res.json();
  const snaps = await fetchAll(env, "asset_snapshots?select=snapshot_date,platform,name&order=snapshot_date.desc");
  const latest = new Map();
  for (const s of snaps || []) { const k = `${s.platform}\u0000${s.name}`; if (!latest.has(k)) latest.set(k, s.snapshot_date); }
  for (const r of rows) {
    const snap = latest.get(`${r.platform}\u0000${r.name}`) || null;
    r.as_of = [r.last_updated, snap].filter(Boolean).sort().pop() || null;
    r.as_of_source = r.as_of && r.as_of === snap && snap !== r.last_updated ? "snapshot" : r.as_of ? "manual" : null;
  }
  return json({ rows, today: new Date().toISOString().slice(0, 10) });
}

// POST /api/registry  { platform, name, asset_class, subtype?, currency?, logger_account?, update_mode? }   adds a line
export async function onRequestPost(context) {
  const { request, env } = context;
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: "unauthorized" }, 401);
  const body = await request.json().catch(() => ({}));
  const f = readFields(body, { creating: true }); if (f.error) return json({ error: f.error }, 400);
  const row = f.value; if (row.last_updated === undefined) row.last_updated = null;
  const res = await supabaseRequest(env, `asset_registry?select=${COLS}`, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(row) });
  if (res.status === 409) return json({ error: "That platform and name is already in the registry." }, 409);
  if (!res.ok) return json({ error: "failed to add the asset" }, 502);
  const rows = await res.json();
  return json({ ok: true, row: rows[0] }, 201);
}

// PATCH /api/registry?id=…  or  ?ids=1,2,3   { update_mode?, stale_after_days?, last_updated?, is_active?, notes? }
// Lines are never deleted: archive them instead. The platform, name and kind of an existing line do not change.
export async function onRequestPatch(context) {
  const { request, env } = context;
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: "unauthorized" }, 401);
  const q = new URL(request.url).searchParams;
  const ids = (q.get("ids") || q.get("id") || "").split(",").map((x) => Number(x)).filter((n) => Number.isInteger(n) && n > 0);
  if (!ids.length || ids.length > 200) return json({ error: "missing asset id" }, 400);
  const body = await request.json().catch(() => ({}));
  const f = readFields(body, { creating: false }); if (f.error) return json({ error: f.error }, 400);
  if (!Object.keys(f.value).length) return json({ error: "nothing to change" }, 400);
  const res = await supabaseRequest(env, `asset_registry?id=in.(${ids.join(",")})&select=${COLS}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(f.value) });
  if (!res.ok) return json({ error: "failed to update the asset" }, 502);
  const rows = await res.json();
  if (!rows.length) return json({ error: "asset not found" }, 404);
  return json({ ok: true, rows });
}
