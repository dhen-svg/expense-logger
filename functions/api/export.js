import { requireAuth, json } from "./_utils.js";
import { buildCsv, sendCsv, parsePeriod } from "./_export.js";

// POST /api/export  { year, month? }  Sends a CSV of the month (or the whole year) to your chat with the bot.
export async function onRequestPost(context) {
  const { request, env } = context;
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: "unauthorized" }, 401);
  let body; try { body = await request.json(); } catch { return json({ error: "invalid JSON body" }, 400); }
  const year = Number(body?.year), month = body?.month ? Number(body.month) : null;
  if (!Number.isInteger(year) || year < 2000 || year > 2100 || (month !== null && (!Number.isInteger(month) || month < 1 || month > 12))) return json({ error: "year and month must be valid numbers" }, 400);
  const period = parsePeriod(month ? `${year}-${month}` : String(year));
  const built = await buildCsv(env, period);
  if (!built) return json({ error: "could not load data" }, 502);
  const filename = `ledger-${period.label}.csv`;
  const sent = await sendCsv(env, auth.user.id, filename, built.csv, `Ledger ${period.label}: ${built.rows} entries`);
  if (!sent) return json({ error: "Could not send the file. Open a chat with the bot and send it /start first." }, 502);
  return json({ ok: true, rows: built.rows, filename });
}
