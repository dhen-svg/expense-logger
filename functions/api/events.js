import { requireAuth, supabaseRequest, json } from "./_utils.js";

export async function onRequestGet(context) {
  const { request, env } = context;
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: "unauthorized" }, 401);
  const res = await supabaseRequest(env, "events?is_active=eq.true&order=name.asc&select=id,name,slug,budget");
  if (!res.ok) return json({ error: "failed to fetch events" }, 502);
  return json({ events: await res.json() });
}
