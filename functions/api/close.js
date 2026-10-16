import { requireAuth, supabaseRequest, json, notifyChat } from "./_utils.js";
import { computeClose, loadMonthRow, MANUAL, MONTHS } from "./_close.js";
import { escapeHtml } from "./_entry.js";

const today = (env) => { const d = new Date(Date.now() + Number(env.TZ_OFFSET_HOURS ?? 8) * 3600 * 1000); return d.toISOString().slice(0, 10); };

async function saveRow(env, year, month, patch) {
  const cur = await loadMonthRow(env, year, month);
  if (!cur.available) return false;
  const res = cur.row
    ? await supabaseRequest(env, `month_close?year=eq.${year}&month=eq.${month}`, { method: "PATCH", body: JSON.stringify(patch) })
    : await supabaseRequest(env, "month_close", { method: "POST", body: JSON.stringify({ year, month, ...patch }) });
  return res.ok;
}

// GET /api/close?year=2026&month=10  The checklist of a month: automatic checks, reconciliation and manual ticks.
export async function onRequestGet(context) {
  const { request, env } = context;
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: "unauthorized" }, 401);
  const url = new URL(request.url), now = today(env);
  const year = Number(url.searchParams.get("year")) || Number(now.slice(0, 4)), month = Number(url.searchParams.get("month")) || Number(now.slice(5, 7));
  if (!Number.isInteger(year) || year < 2000 || year > 2100 || !Number.isInteger(month) || month < 1 || month > 12) return json({ error: "year and month must be valid numbers" }, 400);
  const data = await computeClose(env, year, month, now);
  if (!data) return json({ error: "could not load data" }, 502);
  return json(data);
}

// POST /api/close  { year, month, action: "tick" | "notes" | "close" | "reopen", id?, value?, notes? }
export async function onRequestPost(context) {
  const { request, env } = context;
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: "unauthorized" }, 401);
  let body; try { body = await request.json(); } catch { return json({ error: "invalid JSON body" }, 400); }
  const year = Number(body?.year), month = Number(body?.month), action = body?.action, now = today(env);
  if (!Number.isInteger(year) || year < 2000 || year > 2100 || !Number.isInteger(month) || month < 1 || month > 12) return json({ error: "year and month must be valid numbers" }, 400);
  const by = auth.user.first_name || auth.user.username || "Someone";
  const cur = await loadMonthRow(env, year, month);
  if (!cur.available) return json({ error: "Run migration_v8_close.sql in Supabase first." }, 409);
  const closed = cur.row?.status === "closed";

  if (action === "tick" || action === "notes") {
    if (closed) return json({ error: "This month is closed. Reopen it to change the checklist." }, 409);
    let patch;
    if (action === "tick") {
      if (!MANUAL.some((m) => m.id === body.id)) return json({ error: "unknown checklist item" }, 400);
      patch = { ticks: { ...((cur.row && cur.row.ticks) || {}), [body.id]: body.value === true } };
    } else patch = { notes: String(body.notes || "").slice(0, 2000) };
    if (!(await saveRow(env, year, month, patch))) return json({ error: "could not save" }, 502);
  } else if (action === "close") {
    if (closed) return json({ error: "This month is already closed." }, 409);
    const data = await computeClose(env, year, month, now);
    if (!data) return json({ error: "could not load data" }, 502);
    if (!data.ready) return json({ error: "The checklist is not complete yet.", blocking_open: data.blocking_open, manual_open: data.manual.filter((m) => !m.done).map((m) => m.id) }, 409);
    if (!(await saveRow(env, year, month, { status: "closed", closed_at: new Date().toISOString(), closed_by: by }))) return json({ error: "could not save" }, 502);
    await notifyChat(env, `<b>MONTH CLOSED</b> · ${MONTHS[month - 1]} ${year}\n- Checked and signed off by ${escapeHtml(by)}\n- Entries for this month are now locked. Reopen the month in Dashboard, Close to change them.`);
  } else if (action === "reopen") {
    if (!closed) return json({ error: "This month is not closed." }, 409);
    if (!(await saveRow(env, year, month, { status: "open", reopened_at: new Date().toISOString() }))) return json({ error: "could not save" }, 502);
    await notifyChat(env, `<b>MONTH REOPENED</b> · ${MONTHS[month - 1]} ${year}\n- Reopened by ${escapeHtml(by)}. Entries can change again until it is closed.`);
  } else return json({ error: "unknown action" }, 400);

  const data = await computeClose(env, year, month, now);
  return json(data || { ok: true });
}
