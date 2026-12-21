// Who may use the app: the allowed list, web sessions, and the "Log in with Telegram" check. Run: node test/auth.test.mjs
import crypto from "node:crypto";
import { requireAuth, allowedIds, isAllowed, signSession, verifySession, verifyLoginWidget, sameOrigin } from "../functions/api/_utils.js";
import { onRequestPost as loginPost } from "../functions/api/auth/telegram.js";
import { onRequestGet as mePost } from "../functions/api/auth/me.js";
import { onRequestPost as logoutPost } from "../functions/api/auth/logout.js";
import { onRequestGet as configGet } from "../functions/api/auth/config.js";
const BOT = "123456:TESTTOKEN";
let pass = 0, fail = 0; const check = (n, c, x = "") => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + n + (c ? "" : "  " + JSON.stringify(x))); };
const mini = (id, name = "D", ageSec = 0) => {   // what the Mini App sends
  const p = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000) - ageSec), user: JSON.stringify({ id, first_name: name }) });
  const dcs = [...p.entries()].map(([k, v]) => `${k}=${v}`).sort().join("\n");
  p.set("hash", crypto.createHmac("sha256", crypto.createHmac("sha256", "WebAppData").update(BOT).digest()).update(dcs).digest("hex")); return p.toString();
};
const widget = (id, extra = {}, ageSec = 0, token = BOT) => {   // what the Login button hands the page
  const d = { id, first_name: "Dheny", username: "dheny", auth_date: String(Math.floor(Date.now() / 1000) - ageSec), ...extra };
  const dcs = Object.keys(d).sort().map((k) => `${k}=${d[k]}`).join("\n");
  d.hash = crypto.createHmac("sha256", crypto.createHash("sha256").update(token).digest()).update(dcs).digest("hex"); return d;
};
const base = { TELEGRAM_BOT_TOKEN: BOT };
const req = (path, { method = "GET", headers = {}, body } = {}) => new Request("https://app.example" + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
const cookieOf = (res) => (res.headers.get("Set-Cookie") || "").split(";")[0];

// ---- the allowed list
check("no list: nobody is restricted (old behaviour)", allowedIds(base).size === 0 && isAllowed(base, 999));
const env = { ...base, ALLOWED_USER_IDS: " 111 , 222;333  abc " };
check("the list reads commas, semicolons and spaces and ignores junk", [...allowedIds(env)].join() === "111,222,333", [...allowedIds(env)]);
check("an id on the list is allowed, another is not", isAllowed(env, 222) && !isAllowed(env, 444));
let a = await requireAuth(req("/x", { headers: { "X-Telegram-Init-Data": mini(111) } }), env);
check("Mini App: an allowed person gets in", a && a.user.id === 111 && a.via === "telegram");
a = await requireAuth(req("/x", { headers: { "X-Telegram-Init-Data": mini(444) } }), env);
check("Mini App: a valid Telegram user who is NOT on the list is refused", a === null);
a = await requireAuth(req("/x", { headers: { "X-Telegram-Init-Data": mini(444) } }), base);
check("Mini App: with no list set, behaviour is unchanged (anyone with a valid signature)", a && a.user.id === 444);
a = await requireAuth(req("/x", { headers: { "X-Telegram-Init-Data": mini(111).replace("hash=", "hash=0") } }), env);
check("Mini App: a forged signature is refused", a === null);
a = await requireAuth(req("/x"), env);
check("no credentials at all: refused", a === null);

// ---- sessions
const tok = await signSession(env, { id: 111, first_name: "Dheny", username: "d" });
let s = await verifySession(env, tok);
check("a session round-trips", s && s.user.id === 111 && s.user.first_name === "Dheny");
check("a tampered session is refused", (await verifySession(env, tok.slice(0, -3) + "AAA")) === null && (await verifySession(env, "x." + tok.split(".")[1])) === null);
check("a session signed for another bot is refused", (await verifySession({ TELEGRAM_BOT_TOKEN: "9:OTHER" }, tok)) === null);
check("a session signed with another SESSION_SECRET is refused", (await verifySession({ ...env, SESSION_SECRET: "other" }, tok)) === null);
const old = await signSession(env, { id: 111 }, Date.now() - 31 * 86400000);
check("a session older than 30 days has expired", (await verifySession(env, old)) === null);
check("garbage is not a session", (await verifySession(env, "")) === null && (await verifySession(env, "abc")) === null && (await verifySession(env, "a.b")) === null);
a = await requireAuth(req("/api/ledger", { headers: { Cookie: "lgr_session=" + tok } }), env);
check("web: the cookie signs you in for reading", a && a.user.id === 111 && a.via === "web", a);
a = await requireAuth(req("/api/expenses", { method: "POST", headers: { Cookie: "lgr_session=" + tok } }), env);
check("web: a write without an Origin header is refused (cross-site protection)", a === null);
a = await requireAuth(req("/api/expenses", { method: "POST", headers: { Cookie: "lgr_session=" + tok, Origin: "https://evil.example" } }), env);
check("web: a write from another site is refused", a === null);
a = await requireAuth(req("/api/expenses", { method: "POST", headers: { Cookie: "lgr_session=" + tok, Origin: "https://app.example" } }), env);
check("web: a write from this site is accepted", a && a.user.id === 111);
a = await requireAuth(req("/api/expenses", { method: "DELETE", headers: { Cookie: "lgr_session=" + tok, Origin: "https://evil.example" } }), env);
check("web: deleting from another site is refused", a === null);
a = await requireAuth(req("/x", { headers: { Cookie: "other=1; lgr_session=" + tok + "; a=b" } }), env);
check("the cookie is found among others", a && a.user.id === 111);
const env2 = { ...env, ALLOWED_USER_IDS: "222" };
a = await requireAuth(req("/x", { headers: { Cookie: "lgr_session=" + tok } }), env2);
check("removing someone from the list also ends their web session", a === null);
check("sameOrigin compares hosts", sameOrigin(req("/x", { headers: { Origin: "https://app.example" } })) && !sameOrigin(req("/x")) && !sameOrigin(req("/x", { headers: { Origin: "https://app.example.evil.com" } })));

// ---- the Telegram login button
let u = await verifyLoginWidget(widget(111), BOT);
check("a genuine login is accepted", u && u.id === 111 && u.first_name === "Dheny" && u.username === "dheny", u);
check("a login signed with another token is refused", (await verifyLoginWidget(widget(111, {}, 0, "9:OTHER"), BOT)) === null);
check("a changed id is refused", (await verifyLoginWidget({ ...widget(111), id: "222" }, BOT)) === null);
check("an extra field breaks the signature", (await verifyLoginWidget({ ...widget(111), is_admin: "1" }, BOT)) === null);
check("a login older than five minutes is refused", (await verifyLoginWidget(widget(111, {}, 400), BOT)) === null);
check("a login from the future is refused", (await verifyLoginWidget(widget(111, {}, -4000), BOT)) === null);
check("a login with no hash is refused", (await verifyLoginWidget({ id: 1, auth_date: String(Math.floor(Date.now() / 1000)) }, BOT)) === null);
check("a missing body is refused", (await verifyLoginWidget(null, BOT)) === null && (await verifyLoginWidget("x", BOT)) === null);
check("the Mini App signature is NOT a valid login-button signature", (await verifyLoginWidget(Object.fromEntries(new URLSearchParams(mini(111))), BOT)) === null);

const post = (e, body, hdr = { Origin: "https://app.example" }) => loginPost({ request: req("/api/auth/telegram", { method: "POST", headers: hdr, body }), env: e });
let r = await post(base, widget(111));
check("login is switched off while no list is set", r.status === 403 && (await r.json()).error === "web_login_off");
r = await post(env, widget(111));
let j = await r.json();
check("login: an allowed person gets a session cookie", r.status === 200 && j.ok && j.name === "Dheny");
const sc = r.headers.get("Set-Cookie");
check("the cookie is HttpOnly, Secure, SameSite=Lax, 30 days, whole site", /HttpOnly/.test(sc) && /Secure/.test(sc) && /SameSite=Lax/.test(sc) && /Max-Age=2592000/.test(sc) && /Path=\//.test(sc), sc);
check("the cookie value is a working session", (await verifySession(env, cookieOf(r).split("=")[1]))?.user.id === 111);
check("the answer is not cached", r.headers.get("Cache-Control") === "no-store");
r = await post(env, widget(444)); j = await r.json();
check("login: a real Telegram user who is not on the list is refused, and told their id", r.status === 403 && j.error === "not_allowed" && j.id === 444 && !r.headers.get("Set-Cookie"), j);
r = await post(env, { ...widget(111), hash: "0".repeat(64) });
check("login: a forged answer is refused", r.status === 401 && !r.headers.get("Set-Cookie"));
r = await post(env, widget(111), { Origin: "https://evil.example" });
check("login: from another site is refused", r.status === 403);
r = await post(env, widget(111), {});
check("login: with no Origin is refused", r.status === 403);

// ---- me, logout, config
r = await mePost({ request: req("/api/auth/me"), env });
check("me: signed out is a 401", r.status === 401 && (await r.json()).ok === false);
r = await mePost({ request: req("/api/auth/me", { headers: { Cookie: "lgr_session=" + tok } }), env }); j = await r.json();
check("me: with the cookie says who you are", r.status === 200 && j.ok && j.user.id === 111 && j.via === "web", j);
r = await mePost({ request: req("/api/auth/me", { headers: { "X-Telegram-Init-Data": mini(111) } }), env }); j = await r.json();
check("me: inside Telegram says via telegram", j.via === "telegram");
r = await logoutPost({ request: req("/api/auth/logout", { method: "POST", headers: { Origin: "https://app.example" } }) });
check("logout clears the cookie", r.status === 200 && /Max-Age=0/.test(r.headers.get("Set-Cookie")) && cookieOf(r) === "lgr_session=");
r = await logoutPost({ request: req("/api/auth/logout", { method: "POST", headers: { Origin: "https://evil.example" } }) });
check("logout from another site is refused", r.status === 403);
globalThis.fetch = async (url) => { calls++; return new Response(JSON.stringify({ ok: true, result: { username: "Dhen_expense_bot" } }), { status: 200 }); };
let calls = 0;
r = await configGet({ request: req("/api/auth/config"), env: { ...env, TELEGRAM_BOT_TOKEN: BOT + "x" } }); j = await r.json();
check("config: tells the sign-in screen the bot's name and that web login is on", j.bot_username === "Dhen_expense_bot" && j.web_login === true, j);
await configGet({ request: req("/api/auth/config"), env: { ...env, TELEGRAM_BOT_TOKEN: BOT + "x" } });
check("config: the bot's name is looked up once, not every time", calls === 1, calls);
r = await configGet({ request: req("/api/auth/config"), env: { ...base, BOT_USERNAME: "@MyBot" } }); j = await r.json();
check("config: BOT_USERNAME overrides, and web login shows as off with no list", j.bot_username === "MyBot" && j.web_login === false, j);
check("config needs no sign-in and tells nothing secret", !JSON.stringify(j).includes(BOT));
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
