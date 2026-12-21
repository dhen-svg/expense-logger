import { allowedIds, json } from "../_utils.js";

// GET /api/auth/config   public: what the sign-in screen needs (the bot's name for the button, and whether web sign-in is switched on).
let cached = null;
async function botUsername(env) {
  if (env.BOT_USERNAME) return String(env.BOT_USERNAME).replace(/^@/, "");
  if (cached && Date.now() - cached.t < 3600000) return cached.name;
  try {
    const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/getMe`);
    const d = await res.json();
    if (d && d.ok && d.result && d.result.username) { cached = { t: Date.now(), name: d.result.username }; return cached.name; }
  } catch { /* the sign-in screen then says it could not find the bot */ }
  return null;
}
export async function onRequestGet(context) {
  const { env } = context;
  return new Response(JSON.stringify({ web_login: allowedIds(env).size > 0, bot_username: await botUsername(env) }), { status: 200, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
