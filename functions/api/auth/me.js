import { requireAuth, json } from "../_utils.js";

// GET /api/auth/me   who is signed in (cookie or Telegram)? 401 when nobody.
export async function onRequestGet(context) {
  const { request, env } = context;
  const auth = await requireAuth(request, env);
  if (!auth) return new Response(JSON.stringify({ ok: false }), { status: 401, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
  return json({ ok: true, via: auth.via, user: { id: auth.user.id, first_name: auth.user.first_name || "", username: auth.user.username || "" } });
}
