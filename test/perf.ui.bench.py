# Browser speed check with a simulated network: every API call takes LAT ms. Run: HTMLFILE=/path/index.html python3 test/perf.ui.bench.py
import asyncio, json, os, sys, time, urllib.parse
from playwright.async_api import async_playwright
src = open(os.path.join(os.path.dirname(__file__), "drill.ui.test.py"), encoding="utf-8").read()
exec(src[:src.index("with sync_playwright() as pw:")])
HTMLFILE = os.environ.get("HTMLFILE", "/home/claude/out/index.html"); HTML = open(HTMLFILE, encoding="utf-8").read()
LAT = float(os.environ.get("LAT", "0.3"))
async def make(b, start, seed=False):
    ctx = await b.new_context(viewport={"width": 375, "height": 800}, bypass_csp=True)
    seedjs = ""
    if seed:
        seedjs = """(() => { const d = new Date(); localStorage.setItem('lgr:u:options', JSON.stringify({t: Date.now(), d: %s}));
          localStorage.setItem('lgr:u:dash:' + d.getFullYear() + ':' + (d.getMonth()+1) + ':month:9', JSON.stringify({t: Date.now(), d: %s})); })();""" % (json.dumps(OPTIONS), json.dumps(dash(2026, 10)))
    await ctx.add_init_script("window.Telegram={WebApp:{initData:'x=1',initDataUnsafe:{start_param:'%s'},ready(){},expand(){},HapticFeedback:{notificationOccurred(){}}}};try{localStorage.setItem('lgr:u:full','1')}catch(e){}" % start + seedjs)
    p = await ctx.new_page(); p.n = {"ledger": 0, "dashboard": 0, "options": 0}
    async def route(r):
        u = r.request.url
        if u.endswith("/index.html"): await r.fulfill(body=HTML, content_type="text/html"); return
        if "fonts.g" in u: await r.fulfill(body="", content_type="text/css"); return
        if "telegram.org" in u: await r.fulfill(body="", content_type="text/javascript"); return
        if "/logos/" in u: await r.fulfill(status=404, body=""); return
        if "/api/" in u:
            await asyncio.sleep(LAT)
            if u.endswith("/api/options"): p.n["options"] += 1; await r.fulfill(json=OPTIONS)
            elif "/api/events" in u: await r.fulfill(json={"events": []})
            elif "/api/dashboard" in u:
                p.n["dashboard"] += 1; q = dict(urllib.parse.parse_qsl(urllib.parse.urlparse(u).query))
                await r.fulfill(json=dash(int(q.get("year", 2026)), int(q.get("month", 10)), q.get("period", "month")))
            elif "/api/ledger" in u: p.n["ledger"] += 1; await r.fulfill(json={"entries": OCT, "total": len(OCT), "has_more": False, "summary": {}})
            else: await r.fulfill(json={})
            return
        await r.continue_()
    await p.route("**/*", route); return p
async def ms(p, fn):
    t = time.time(); await fn(); return round((time.time() - t) * 1000)
async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(); out = {}
        p = await make(b, ""); out["Open app on the Log form: form ready"] = await ms(p, lambda: (p.goto(URL), p.wait_for_selector("#category option:nth-child(2)", state="attached")) and asyncio.sleep(0) if False else _go(p, "#category option:nth-child(2)", "attached"))
        await p.wait_for_timeout(1500); out["  then (1.5 s later) tap Dashboard: data visible"] = await ms(p, lambda: _tap(p))
        p = await make(b, "", seed=True); out["Open app on the Log form (opened before): form ready"] = await ms(p, lambda: _go(p, "#category option:nth-child(2)", "attached"))
        p = await make(b, "dashboard"); out["Open app on the Dashboard (first ever open): data visible"] = await ms(p, lambda: _go(p, "#dash-now .card", "visible"))
        p = await make(b, "dashboard", seed=True); out["Open app on the Dashboard (opened before): data visible"] = await ms(p, lambda: _go(p, "#dash-now .card", "visible"))
        p = await make(b, "dashboard"); await _go(p, "#dash-now .card", "visible")
        await p.wait_for_timeout(1500); await p.evaluate("yearCache.clear()"); p.n["ledger"] = 0
        await _explore(p); out["Explore, year not loaded yet: /api/ledger requests used"] = p.n["ledger"]
        await b.close()
    for k, v in out.items(): print(k.ljust(66), v if "requests" in k else str(v) + " ms")
async def _go(p, sel, state): await p.goto(URL); await p.wait_for_selector(sel, state=state)
async def _tap(p): await p.click("#mode-dash"); await p.wait_for_selector("#dash-now .card")
async def _explore(p): await p.click("#dash-donut-exp .lrow >> text=Obligations"); await p.wait_for_selector("#drill-list .lrow")
asyncio.run(main())
