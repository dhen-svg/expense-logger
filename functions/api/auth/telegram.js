import { allowedIds, isAllowed, json, sameOrigin, sessionCookie, signSession, verifyLoginWidget } from "../_utils.js";

// POST /api/auth/telegram   the data that Telegram's "Log in with Telegram" button hands the page.
// If it checks out and the person is on the allowed list, a signed session cookie is set (30 days).
export async function onRequestPost(context) {
  const { request, env } = context;
  const nostore = { "Cache-Control": "no-store" };
  if (!allowedIds(env).size) return json({ error: "web_login_off", message: "Web sign-in is off until ALLOWED_USER_IDS is set on the server." }, 403);
  if (!sameOrigin(request)) return json({ error: "bad_origin" }, 403);
  const data = await request.json().catch(() => null);
  const user = await verifyLoginWidget(data, env.TELEGRAM_BOT_TOKEN);
  if (!user) return json({ error: "unverified", message: "Telegram's answer could not be verified. Try again." }, 401);
  if (!isAllowed(env, user.id)) return json({ error: "not_allowed", id: user.id, message: "This Telegram account is not on the allowed list." }, 403);
  const token = await signSession(env, user);
  return new Response(JSON.stringify({ ok: true, name: user.first_name || user.username || "" }), { status: 200, headers: { "Content-Type": "application/json", "Set-Cookie": sessionCookie(token), ...nostore } });
}
