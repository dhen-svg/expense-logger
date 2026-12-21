import { requireAuth, supabaseRequest, json, fetchAll } from "./_utils.js";

const slugify = (s) => String(s).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "event";

// Budget: empty or null means "no budget". Otherwise a number of 0 or more.
function readBudget(v) {
  if (v === undefined) return { skip: true };
  if (v === null || v === "") return { value: null };
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 1e13) return { error: "Budget must be a number of 0 or more." };
  return { value: Math.round(n * 100) / 100 };
}
function readName(v) {
  const name = String(v ?? "").replace(/\s+/g, " ").trim();
  if (!name) return { error: "Give the event a name." };
  if (name.length > 60) return { error: "Keep the name to 60 characters or fewer." };
  return { value: name };
}

// GET /api/events                 active events (used by the Log form)
// GET /api/events?all=1&totals=1  every event, with is_active, and what has been spent on each so far
export async function onRequestGet(context) {
  const { request, env } = context;
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: "unauthorized" }, 401);
  const url = new URL(request.url);
  const all = url.searchParams.get("all") === "1", totals = url.searchParams.get("totals") === "1";
  const res = await supabaseRequest(env, `events?${all ? "" : "is_active=eq.true&"}order=name.asc&select=id,name,slug,budget,is_active`);
  if (!res.ok) return json({ error: "failed to fetch events" }, 502);
  const events = await res.json();
  if (totals && events.length) {
    const [cats, rows] = await Promise.all([
      fetchAll(env, "expense_categories?select=id,type"),
      fetchAll(env, "expense_ledger?event_id=not.is.null&select=event_id,amount,category_id"),
    ]);
    if (!cats || !rows) return json({ error: "failed to total the events" }, 502);
    const type = new Map(cats.map((c) => [c.id, c.type]));
    const by = new Map();
    for (const r of rows) {
      if (type.get(r.category_id) === "income") continue;
      const t = by.get(r.event_id) || { spent: 0, entries: 0 };
      t.spent += Number(r.amount) || 0; t.entries++; by.set(r.event_id, t);
    }
    for (const e of events) { const t = by.get(e.id) || { spent: 0, entries: 0 }; e.spent = Math.round(t.spent * 100) / 100; e.entries = t.entries; }
  }
  return json({ events });
}

// POST /api/events  { name, budget? }   creates an event
export async function onRequestPost(context) {
  const { request, env } = context;
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: "unauthorized" }, 401);
  const body = await request.json().catch(() => ({}));
  const name = readName(body.name); if (name.error) return json({ error: name.error }, 400);
  const budget = readBudget(body.budget); if (budget.error) return json({ error: budget.error }, 400);
  const cur = await supabaseRequest(env, "events?select=id,name,slug");
  if (!cur.ok) return json({ error: "failed to check existing events" }, 502);
  const existing = await cur.json();
  if (existing.some((e) => e.name.toLowerCase() === name.value.toLowerCase())) return json({ error: "An event with this name already exists." }, 409);
  const taken = new Set(existing.map((e) => e.slug)); let slug = slugify(name.value), i = 2;
  while (taken.has(slug)) slug = slugify(name.value) + "-" + i++;
  const res = await supabaseRequest(env, "events?select=id,name,slug,budget,is_active", {
    method: "POST", headers: { Prefer: "return=representation" },
    body: JSON.stringify({ name: name.value, slug, budget: budget.skip ? null : budget.value, is_active: true }),
  });
  if (!res.ok) return json({ error: "failed to create the event" }, 502);
  const rows = await res.json();
  return json({ ok: true, event: rows[0] }, 201);
}

// PATCH /api/events?id=…  { name?, budget?, is_active? }   rename, change the budget, archive or restore. Events are never deleted.
export async function onRequestPatch(context) {
  const { request, env } = context;
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: "unauthorized" }, 401);
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) return json({ error: "missing event id" }, 400);
  const body = await request.json().catch(() => ({}));
  const patch = {};
  if (body.name !== undefined) { const n = readName(body.name); if (n.error) return json({ error: n.error }, 400); patch.name = n.value; }
  const budget = readBudget(body.budget); if (budget.error) return json({ error: budget.error }, 400); if (!budget.skip) patch.budget = budget.value;
  if (body.is_active !== undefined) patch.is_active = !!body.is_active;
  if (!Object.keys(patch).length) return json({ error: "nothing to change" }, 400);
  if (patch.name) {
    const cur = await supabaseRequest(env, "events?select=id,name");
    if (!cur.ok) return json({ error: "failed to check existing events" }, 502);
    if ((await cur.json()).some((e) => e.id !== id && e.name.toLowerCase() === patch.name.toLowerCase())) return json({ error: "An event with this name already exists." }, 409);
  }
  const res = await supabaseRequest(env, `events?id=eq.${id}&select=id,name,slug,budget,is_active`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(patch) });
  if (!res.ok) return json({ error: "failed to update the event" }, 502);
  const rows = await res.json();
  if (!rows.length) return json({ error: "event not found" }, 404);
  return json({ ok: true, event: rows[0] });
}
