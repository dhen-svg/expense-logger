import { json, sameOrigin, sessionCookie } from "../_utils.js";

// POST /api/auth/logout   forgets the browser sign-in.
export async function onRequestPost(context) {
  const { request } = context;
  if (!sameOrigin(request)) return json({ error: "bad_origin" }, 403);
  return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "Content-Type": "application/json", "Set-Cookie": sessionCookie("", 0), "Cache-Control": "no-store" } });
}
