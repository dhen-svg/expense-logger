import { requireAuth, json, APP_VERSION } from "./_utils.js";
import { runHealth } from "./_health.js";

// GET /api/health               public: only the version
// GET /api/health  (signed in)  or  ?secret=DIGEST_SECRET : the full check
export async function onRequestGet(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const bySecret = env.DIGEST_SECRET && url.searchParams.get("secret") === env.DIGEST_SECRET;
  const auth = bySecret ? true : await requireAuth(request, env);
  if (!auth) return json({ ok: true, version: APP_VERSION });
  return json(await runHealth(env));
}
