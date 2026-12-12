# Explore (drill-down) checks: category -> subcategory -> transactions, from the donut, Budget and account rows.
import json, sys
from playwright.sync_api import sync_playwright
HTML = open("/home/claude/out/index.html").read()
URL = "http://app.test/index.html"
OPTIONS = {"categories":[{"id":1,"name":"Active Income","type":"income"},{"id":13,"name":"Entertainment","type":"expense"},{"id":15,"name":"Obligations","type":"expense"}],
 "subcategories":[{"id":28,"category_id":13,"name":"Entertainment"},{"id":33,"category_id":15,"name":"Debt & Financing"},{"id":36,"category_id":15,"name":"Taxes & Fees"}],
 "accounts":[{"id":1,"name":"Jago","currency":"IDR","account_type":"spending","show_in_expense_form":True},{"id":2,"name":"Stockbit","currency":"IDR","account_type":"investment","show_in_expense_form":False}],
 "transfers_enabled":True,"spenders":[{"id":1,"name":"Dheny"},{"id":2,"name":"Livia"}],"tags":[]}
TREND=[{"month":m,"income":(40000000 if m==10 else 0),"expense":(8722182 if m==10 else (500000 if m==9 else 0))} for m in range(1,13)]
NOW={"date":"2026-10-09","today":{"income":0,"expense":0},"month":{"income":40000000,"expense":8722182},"year":{"income":40000000,"expense":9222182},"repay_year":0}
DAILY=[0]*31
def comp(period):
    if period=="year": return {"period":"year","label":"2026-01 to 2026-10","expense":[{"name":"Obligations","amount":8522182},{"name":"Entertainment","amount":700000}],"income":[{"name":"Active Income","amount":40000000}]}
    return {"period":"month","label":"2026-10","expense":[{"name":"Obligations","amount":8022182,"prev":0},{"name":"Entertainment","amount":700000,"prev":0}],"income":[{"name":"Active Income","amount":40000000}]}
def dash(year,month,period="month"):
    # This test only needs stable data to exercise the drill-down UI, not real month-by-month filtering,
    # so the same fixture is returned whatever month the page happens to ask for (the device clock varies).
    cats=[{"id":15,"name":"Obligations","plan":9000000,"actual":8022182,"variance":-977818,"subs":[{"id":33,"name":"Debt & Financing","plan":8015682,"actual":8015682,"variance":0},{"id":36,"name":"Taxes & Fees","plan":1000000,"actual":6500,"variance":-993500}]},
          {"id":13,"name":"Entertainment","plan":600000,"actual":700000,"variance":100000,"subs":[{"id":28,"name":"Entertainment","plan":600000,"actual":700000,"variance":100000}]}]
    return {"year":year,"month":month,"period":period,"now":NOW,"trend":TREND,"daily":DAILY,"composition":comp(period),
     "totals":{"expense_plan":9600000,"expense_actual":8722182,"expense_variance":-877818,"income_actual":40000000,"net_actual":31277818},
     "categories":cats,"top_variances":[],"income_budget":None,"assets":None,
     "ytd":[{"month":m,"plan":9600000*m,"actual":(8722182 if m==10 else (0 if m<10 else None))} for m in range(1,13)],
     "accounts":[{"name":"Jago","currency":"IDR","inflow":40000000,"outflow":9422182,"net":30577818}],
     "meta":{"entries_in_month":5,"first_entry_date":"2026-09-01","transfers_available":True}}
E_FEE={"key":"e1","kind":"expense","id":1,"txn_no":"26100001","date":"2026-10-26","time":"10:00","category_id":15,"category":"Obligations","subcategory_id":36,"subcategory":"Taxes & Fees","account_id":1,"account":"Jago","currency":"IDR","amount":6500,"description":"fee","tags":[],"used_by_ids":[],"repayment":False,"locked":True}
E_MORT={"key":"e2","kind":"expense","id":2,"txn_no":"26100002","date":"2026-10-25","time":"08:00","category_id":15,"category":"Obligations","subcategory_id":33,"subcategory":"Debt & Financing","account_id":1,"account":"Jago","currency":"IDR","amount":8015682,"description":"mortgage","tags":[],"used_by_ids":[],"repayment":False,"locked":False}
E_FUN={"key":"e3","kind":"expense","id":3,"txn_no":"26100003","date":"2026-10-20","time":"19:00","category_id":13,"category":"Entertainment","subcategory_id":28,"subcategory":"Entertainment","account_id":1,"account":"Jago","currency":"IDR","amount":700000,"description":"movie night","tags":[],"used_by_ids":[],"repayment":False,"locked":False}
E_PAY={"key":"e4","kind":"income","id":4,"txn_no":"26100004","date":"2026-10-25","time":"09:00","category_id":1,"category":"Active Income","subcategory_id":17,"subcategory":"Routine Base Pay","account_id":1,"account":"Jago","currency":"IDR","amount":40000000,"description":"payslip","tags":[],"used_by_ids":[],"repayment":False,"locked":False}
T1={"key":"t1","kind":"transfer","id":1,"txn_no":"T2610001","date":"2026-10-26","time":"10:00","from_account_id":1,"from":"Jago","to_account_id":2,"to":"Stockbit","currency":"IDR","to_currency":"IDR","amount":1400000,"amount_in":1400000,"fee_amount":0,"description":"top up","locked":False}
E_SEP={"key":"e5","kind":"expense","id":5,"txn_no":"26090001","date":"2026-09-15","time":"10:00","category_id":15,"category":"Obligations","subcategory_id":36,"subcategory":"Taxes & Fees","account_id":1,"account":"Jago","currency":"IDR","amount":500000,"description":"a September fee","tags":[],"used_by_ids":[],"repayment":False,"locked":False}
OCT=[E_FEE,E_MORT,E_FUN,E_PAY,T1]
res=[]
def check(n,c,x=""): res.append(bool(c)); print(("PASS " if c else "FAIL ")+n+("" if c else "  "+str(x)))
def stub(): return "window.Telegram={WebApp:{initData:'x=1',initDataUnsafe:{start_param:'dashboard'},ready(){},expand(){},HapticFeedback:{notificationOccurred(){}}}};"
def page(b,w=375):
    ctx=b.new_context(viewport={"width":w,"height":900}); ctx.add_init_script(stub()); p=ctx.new_page()
    p.errs=[]; p.on("pageerror",lambda e:p.errs.append(str(e))); p.on("console",lambda m:p.errs.append(m.text) if (m.type=="error" and "404" not in m.text) else None)
    p.ledger_calls=[]
    def route(r):
        u=r.request.url
        if u.endswith("/index.html"): r.fulfill(body=HTML,content_type="text/html")
        elif u.endswith("/api/options"): r.fulfill(json=OPTIONS)
        elif "/api/events" in u: r.fulfill(json={"events":[]})
        elif "/api/calendar" in u: r.fulfill(body='{"year":2026,"month":11,"today":"2026-11-30","firstWeekday":0,"daysInMonth":30,"days":[]}', content_type="application/json")
        elif "/api/dashboard" in u:
            import urllib.parse; q=dict(urllib.parse.parse_qsl(urllib.parse.urlparse(u).query))
            r.fulfill(json=dash(int(q.get("year",2026)),int(q.get("month",10)),q.get("period","month")))
        elif "/api/ledger" in u:
            import urllib.parse; q=dict(urllib.parse.parse_qsl(urllib.parse.urlparse(u).query)); p.ledger_calls.append(q)
            rows = ((OCT + [E_SEP]) if q.get("year")=="2026" else []) if q.get("scope")=="year" else OCT if (q.get("year"),q.get("month"))==("2026","10") else [E_SEP] if (q.get("year"),q.get("month"))==("2026","9") else []
            r.fulfill(json={"entries":rows,"total":len(rows),"has_more":False,"summary":{}})
        elif "fonts.g" in u: r.fulfill(body="",content_type="text/css")
        elif "/logos/" in u: r.fulfill(status=404,body="")
        elif "telegram.org" in u: r.fulfill(body="",content_type="text/javascript")
        else: r.continue_()
    p.route("**/*",route); p.goto(URL); p.wait_for_selector("#dash-now .card"); return p

import asyncio, json, time, urllib.parse
from playwright.async_api import async_playwright
res2=[]
def chk(name, cond, extra=""):
    res2.append(bool(cond)); print(("PASS " if cond else "FAIL ")+name+("" if cond else "  "+str(extra)))

async def make(b, start="dashboard", seed=False, delays=None, today_key=True):
    delays = delays or {}
    ctx = await b.new_context(viewport={"width":375,"height":800})
    seedjs = ""
    if seed:
        seedjs = """(() => { const d = new Date(); const k = 'lgr:u:dash:' + d.getFullYear() + ':' + (d.getMonth()+1) + ':month:9';
          localStorage.setItem('lgr:u:options', JSON.stringify({t: Date.now(), d: %s}));
          localStorage.setItem(k, JSON.stringify({t: Date.now(), d: %s})); })();""" % (json.dumps(OPTIONS), json.dumps(dash(2026,10)))
    await ctx.add_init_script("window.Telegram={WebApp:{initData:'x=1',initDataUnsafe:{start_param:'%s'},ready(){},expand(){},HapticFeedback:{notificationOccurred(){}}}};" % start + seedjs)
    p = await ctx.new_page(); p.errs=[]; p.reqs=[]
    p.on("pageerror", lambda e: p.errs.append(str(e)))
    p.on("console", lambda m: p.errs.append(m.text) if (m.type=="error" and "404" not in m.text) else None)
    async def route(r):
        u = r.request.url
        for key, d in delays.items():
            if key in u: await asyncio.sleep(d)
        if u.endswith("/index.html"): await r.fulfill(body=HTML, content_type="text/html")
        elif u.endswith("/api/options"): p.reqs.append("options"); await r.fulfill(json=OPTIONS)
        elif "/api/events" in u: await r.fulfill(json={"events":[]})
        elif "/api/dashboard" in u:
            p.reqs.append("dashboard"); q=dict(urllib.parse.parse_qsl(urllib.parse.urlparse(u).query))
            await r.fulfill(json=dash(int(q.get("year",2026)),int(q.get("month",10)),q.get("period","month")))
        elif "/api/ledger" in u: p.reqs.append("ledger"); await r.fulfill(json={"entries":OCT,"total":len(OCT),"has_more":False,"summary":{}})
        elif "/api/calendar" in u: await r.fulfill(body='{"year":2026,"month":12,"today":"2026-12-10","firstWeekday":0,"daysInMonth":31,"days":[]}', content_type="application/json")
        elif "fonts.g" in u: await r.fulfill(body="", content_type="text/css")
        elif "/logos/" in u: await r.fulfill(status=404, body="")
        elif "telegram.org" in u: await r.fulfill(body="", content_type="text/javascript")
        else: await r.continue_()
    await p.route("**/*", route)
    return p

async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch()
        # 1. warm start: the network is slow (1.5 s) but the app paints from what it saved last time
        p = await make(b, seed=True, delays={"/api/options":1.5, "/api/dashboard":1.5}); t=time.time()
        await p.goto(URL); await p.wait_for_selector("#dash-now .card", timeout=1200)
        chk("warm start: the dashboard paints from saved data while the network is still 1.5 s away", time.time()-t < 1.2, time.time()-t)
        n = await p.evaluate("document.querySelectorAll('#category option').length")
        chk("warm start: the Log form categories are filled before /api/options answers", n > 1, n)
        await p.wait_for_timeout(2200)
        chk("warm start: the app still refreshed from the network afterwards", "options" in p.reqs and "dashboard" in p.reqs, p.reqs)
        chk("warm start: no console errors", not p.errs, p.errs[:3])
        # 2. cold start: a skeleton shows instead of a bare 'Loading'
        p = await make(b, seed=False, delays={"/api/dashboard":1.0})
        await p.goto(URL); await p.wait_for_selector("#view-dash:not([hidden])")
        await p.wait_for_function("!document.getElementById('dash-skel').hidden", timeout=1500)
        chk("cold start: a loading skeleton shows while the dashboard loads", True)
        chk("cold start: the skeleton is not announced to screen readers", await p.evaluate("document.getElementById('dash-skel').getAttribute('aria-hidden')")=="true")
        await p.wait_for_selector("#dash-now .card", timeout=4000)
        chk("cold start: the skeleton disappears once data arrives", await p.evaluate("document.getElementById('dash-skel').hidden"))
        # 3. Log form first: the dashboard is fetched quietly in the background, so the first tap is instant
        p = await make(b, start="", seed=False)
        await p.goto(URL); await p.wait_for_selector("#account option", state="attached")
        await p.wait_for_timeout(1500)
        n0 = p.reqs.count("dashboard")
        chk("Log form first: this month's dashboard is warmed up in the background (once)", n0 == 1, p.reqs)
        await p.unroute("**/*")
        async def slow(r):
            u = r.request.url
            if "/api/dashboard" in u: await asyncio.sleep(3)
            if u.endswith("/index.html"): await r.fulfill(body=HTML, content_type="text/html")
            elif "/api/dashboard" in u: await r.fulfill(json=dash(2026,10))
            elif "/api/calendar" in u or "/api/ledger" in u: await r.fulfill(json={"entries":[],"total":0,"has_more":False,"summary":{}})
            else: await r.fulfill(body="{}", content_type="application/json")
        await p.route("**/*", slow)
        t = time.time(); await p.click("#mode-dash"); await p.wait_for_selector("#dash-now .card", timeout=1500)
        chk("Log form first: tapping Dashboard shows data at once even though the network is now slow", time.time()-t < 1.0, time.time()-t)
        # 4. persisted copies are limited and are dropped when something is saved
        await p.evaluate("for (let i=1;i<=7;i++) swrSet('dash:2026:'+i+':month', {n:i})")
        cnt = await p.evaluate("Object.keys(localStorage).filter(k=>k.startsWith('lgr:u:dash:')).length")
        chk("at most 4 dashboards are kept on the phone", cnt <= 4, cnt)
        await p.evaluate("swrInvalidatePrefix('dash:')")
        cnt = await p.evaluate("Object.keys(localStorage).filter(k=>k.startsWith('lgr:u:dash:')).length")
        chk("saved dashboards are dropped when entries change", cnt == 0, cnt)
        chk("options stay saved for the next start", await p.evaluate("!!localStorage.getItem('lgr:u:options')"))
        # 5. a broken or full storage never breaks the app
        p2 = await make(b, start="", seed=False)
        await p2.add_init_script("Storage.prototype.setItem = function(){ throw new Error('QuotaExceededError'); };")
        await p2.goto(URL); await p2.wait_for_selector("#account option", state="attached"); await p2.wait_for_timeout(800)
        chk("a full or blocked storage does not cause errors", not [e for e in p2.errs if "Quota" in e or "Uncaught" in e], p2.errs[:2])
        await b.close()
asyncio.run(main())
print(f"\n{sum(res2)} passed, {len(res2)-sum(res2)} failed")
import sys; sys.exit(0 if all(res2) else 1)
