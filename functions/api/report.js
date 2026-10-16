import { requireAuth, json, notifyChat } from "./_utils.js";
import { loadReportData, shortReport, sendReportFiles } from "./_report.js";

const today = (env) => new Date(Date.now() + Number(env.TZ_OFFSET_HOURS ?? 8) * 3600 * 1000).toISOString().slice(0, 10);

// POST /api/report  { year, month, formats?: ["pdf","xlsx","csv"], group?: boolean, action?: "preview" }
// Sends the full report files to your chat with the bot, and can post the short report to the group (closed months only).
export async function onRequestPost(context) {
  const { request, env } = context;
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: "unauthorized" }, 401);
  let body; try { body = await request.json(); } catch { return json({ error: "invalid JSON body" }, 400); }
  const year = Number(body?.year), month = Number(body?.month);
  if (!Number.isInteger(year) || year < 2000 || year > 2100 || !Number.isInteger(month) || month < 1 || month > 12) return json({ error: "year and month must be valid numbers" }, 400);
  const d = await loadReportData(env, year, month, today(env));
  if (!d) return json({ error: "could not load data" }, 502);
  if (body.action === "preview") return json({ text: shortReport(d), closed: d.meta.closed, open_items: d.meta.open_items });

  const formats = Array.isArray(body.formats) && body.formats.length ? body.formats.filter((f) => ["pdf", "xlsx", "csv"].includes(f)) : ["pdf", "xlsx", "csv"];
  if (body.group && !d.meta.closed) return json({ error: "Close the month before posting to the group. Files can be sent as drafts." }, 409);
  let result = { sent: [], failed: [] };
  if (formats.length) result = await sendReportFiles(env, auth.user.id, d, formats);
  if (formats.length && result.sent.length === 0) return json({ error: "Could not send the files. Open a chat with the bot and send it /start first." }, 502);
  let posted = false;
  if (body.group) { await notifyChat(env, shortReport(d)); posted = true; }
  return json({ ok: true, sent: result.sent, failed: result.failed, posted, draft: !d.meta.closed });
}
