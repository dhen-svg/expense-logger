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
def stub(): return "window.Telegram={WebApp:{initData:'x=1',initDataUnsafe:{start_param:'dashboard'},ready(){},expand(){},HapticFeedback:{notificationOccurred(){}}}};try{localStorage.setItem('lgr:u:full','1')}catch(e){}"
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
        elif "/api/registry" in u: r.fulfill(json={"rows":[],"today":"2026-12-16"})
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
async def make(b, seed=False, delay=0, fail=False, age_h=0, ctx=None):
    ctx = ctx or await b.new_context(viewport={"width":375,"height":700})
    seedjs = ""
    if seed:
        seedjs = """if (!localStorage.getItem('lgr:u:seeded')) { const d = new Date(); localStorage.setItem('lgr:u:seeded','1'); localStorage.setItem('lgr:u:options', JSON.stringify({t: Date.now(), d: %s}));
          localStorage.setItem('lgr:u:dash:' + d.getFullYear() + ':' + (d.getMonth()+1) + ':month:9', JSON.stringify({t: Date.now() - %d*3600000, d: %s})); }""" % (json.dumps(OPTIONS), age_h, json.dumps(dash(2026,10)))
    await ctx.add_init_script("window.Telegram={WebApp:{initData:'x=1',initDataUnsafe:{start_param:'dashboard'},ready(){},expand(){},HapticFeedback:{notificationOccurred(){}}}};try{localStorage.setItem('lgr:u:full','1')}catch(e){}" + seedjs)
    p = await ctx.new_page(); p.errs=[]; p.dashreq=0; p.state={"delay":delay,"fail":fail}
    p.on("pageerror", lambda e: p.errs.append(str(e)))
    p.on("console", lambda m: p.errs.append(m.text) if (m.type=="error" and "404" not in m.text and "500" not in m.text and "Failed to load resource" not in m.text) else None)
    async def route(r):
        u = r.request.url
        if u.endswith("/index.html"): await r.fulfill(body=HTML, content_type="text/html")
        elif u.endswith("/api/options"): await r.fulfill(json=OPTIONS)
        elif "/api/events" in u: await r.fulfill(json={"events":[]})
        elif "/api/dashboard" in u:
            p.dashreq += 1; await asyncio.sleep(p.state["delay"])
            if p.state["fail"]: await r.fulfill(status=500, json={"error":"down"})
            else:
                q=dict(urllib.parse.parse_qsl(urllib.parse.urlparse(u).query)); await r.fulfill(json=dash(int(q.get("year",2026)),int(q.get("month",10)),q.get("period","month")))
        elif "/api/ledger" in u: await r.fulfill(json={"entries":OCT+[E_SEP],"total":0,"has_more":False,"summary":{}})
        elif "/api/calendar" in u: await r.fulfill(body='{"year":2026,"month":12,"today":"2026-12-11","firstWeekday":2,"daysInMonth":31,"days":[],"totals":{"income":0,"expense":0,"entries":0}}', content_type="application/json")
        elif "/api/registry" in u: await r.fulfill(json={"rows":[],"today":"2026-12-16"})
        elif "fonts.g" in u: await r.fulfill(body="", content_type="text/css")
        elif "/logos/" in u: await r.fulfill(status=404, body="")
        elif "telegram.org" in u: await r.fulfill(body="", content_type="text/javascript")
        else: await r.continue_()
    await p.route("**/*", route); return p
async def txt(p): return await p.inner_text("#dash-fresh-text")
async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch()
        # ---- freshness
        p = await make(b, seed=True, delay=1.2); await p.goto(URL); await p.wait_for_selector("#dash-now .card")
        chk("saved numbers on screen: the line says Updating…", (await txt(p))=="Updating…" and await p.evaluate("!document.getElementById('dash-fresh').hidden"), (await txt(p)))
        await p.wait_for_function("document.getElementById('dash-fresh-text').textContent.startsWith('Updated')", timeout=4000)
        chk("after the refresh it says Updated just now", "just now" in (await txt(p)), (await txt(p)))
        chk("and invites a tap to refresh", "tap to refresh" in (await txt(p)))
        n0=p.dashreq; p.state["delay"]=0.5
        await p.click("#dash-fresh"); await p.wait_for_function("document.getElementById('dash-fresh-text').textContent==='Updating…'", timeout=2000)
        chk("tapping the line refreshes (and shows Updating…)", p.dashreq>n0)
        await p.wait_for_function("document.getElementById('dash-fresh-text').textContent.startsWith('Updated')", timeout=4000)
        chk("the line is at least 44px tall", await p.evaluate("document.getElementById('dash-fresh').getBoundingClientRect().height>=44"))
        a = await p.evaluate("[agoText(Date.now()-5*60000), agoText(Date.now()-3*3600000), agoText(Date.now()-20000), agoText(0)]")
        chk("ages read naturally", a==["5 min ago","3 h ago","just now","a while ago"], a)
        await p.click("#dt-close"); await p.wait_for_timeout(200)
        chk("the line is hidden on the Close tab", await p.evaluate("document.getElementById('dash-fresh').hidden"))
        await p.click("#dt-cash"); await p.wait_for_timeout(300)
        await p.click("#mode-txn"); await p.wait_for_timeout(200)
        chk("and when you leave the Dashboard", await p.evaluate("document.getElementById('dash-fresh').hidden"))
        # cold start: nothing to say while the skeleton shows
        p = await make(b, seed=False, delay=0.8); await p.goto(URL); await p.wait_for_selector("#dash-skel:not([hidden])")
        chk("first ever open: no freshness line while the skeleton shows", await p.evaluate("document.getElementById('dash-fresh').hidden"))
        await p.wait_for_selector("#dash-now .card"); await p.wait_for_function("document.getElementById('dash-fresh-text').textContent.startsWith('Updated')")
        chk("then it says Updated just now", "just now" in (await txt(p)), (await txt(p)))
        # server down but saved numbers exist
        p = await make(b, seed=True, delay=0.1, fail=True, age_h=3); await p.goto(URL); await p.wait_for_selector("#dash-now .card")
        await p.wait_for_function("document.getElementById('dash-fresh-text').textContent.startsWith('Could not')", timeout=4000)
        chk("when the refresh fails it says how old the numbers on screen are", "3 h ago" in (await txt(p)) and "tap to retry" in (await txt(p)), (await txt(p)))
        chk("the failed state has a red dot", await p.evaluate("document.getElementById('dash-fresh').classList.contains('err')"))
        p.state["fail"]=False; await p.click("#dash-fresh"); await p.wait_for_function("document.getElementById('dash-fresh-text').textContent.startsWith('Updated')", timeout=4000)
        chk("tapping to retry recovers", True)
        chk("no console errors (freshness)", not p.errs, p.errs[:3])
        # ---- jump chips and collapsible blocks (they start folded)
        ctx = await b.new_context(viewport={"width":375,"height":700}); p = await make(b, seed=True, ctx=ctx); await p.goto(URL); await p.wait_for_selector("#dash-now .card"); await p.wait_for_timeout(500)
        st = await p.evaluate("['sec-flow','sec-acc','sec-months'].map(id=>document.getElementById(id).getAttribute('aria-expanded'))")
        chk("Money flow, By account and Months start folded", st==["false","false","false"], st)
        chk("their contents are hidden", await p.evaluate("['dash-sankey','dash-acc','months-table'].every(id=>document.getElementById(id).hidden)"))
        labels = await p.evaluate("[...document.querySelectorAll('#dash-jump button')].map(b=>b.textContent)")
        chk("jump chips for the sections that exist", "Spending" in labels and "Flow" in labels and "Accounts" in labels and "Months" in labels, labels)
        chk("no chip for a section that is empty (Events)", "Events" not in labels, labels)
        wd = await p.evaluate("[...document.querySelectorAll('#dash-jump button')].map(b=>Math.round(b.getBoundingClientRect().width))")
        chk("chips are compact (not full-width buttons)", max(wd) < 140 and min(wd) >= 44, wd)
        chk("chips are at least 44px tall", await p.evaluate("[...document.querySelectorAll('#dash-jump button')].every(b=>b.getBoundingClientRect().height>=44)"))
        await p.click("#dash-jump button >> text=Months"); await p.wait_for_timeout(1000)
        top = await p.evaluate("document.getElementById('sec-months').getBoundingClientRect().top")
        chk("a chip opens its folded section", not await p.evaluate("document.getElementById('months-table').hidden"))
        chk("and scrolls to it", -5 <= top <= 300, top)
        await p.evaluate("window.scrollTo(0,0)"); await p.wait_for_timeout(200)
        await p.click("#sec-flow"); await p.wait_for_timeout(300)
        w = await p.evaluate("(document.querySelector('#dash-sankey svg')||{getBoundingClientRect:()=>({width:0})}).getBoundingClientRect().width")
        chk("tapping a heading opens it and the chart is drawn at full width", not await p.evaluate("document.getElementById('dash-sankey').hidden") and w > 250, w)
        await p.reload(); await p.wait_for_selector("#dash-now .card"); await p.wait_for_timeout(400)
        chk("an opened block stays open the next time the app opens", not await p.evaluate("document.getElementById('dash-sankey').hidden") and await p.evaluate("document.getElementById('dash-acc').hidden"))
        await p.click("#sec-flow"); await p.reload(); await p.wait_for_selector("#dash-now .card"); await p.wait_for_timeout(400)
        chk("and a folded one stays folded", await p.evaluate("document.getElementById('dash-sankey').hidden"))
        await p.focus("#sec-acc"); await p.keyboard.press("Enter")
        chk("the keyboard can open a block", not await p.evaluate("document.getElementById('dash-acc').hidden"))
        await p.keyboard.press("Enter")
        chk("and fold it", await p.evaluate("document.getElementById('dash-acc').hidden"))
        await p.evaluate("window.scrollTo(0,1500)"); await p.wait_for_timeout(300)
        r = await p.evaluate("(()=>{const bar=document.getElementById('dash-sticky'); const kids=[...bar.children].map(k=>k.getBoundingClientRect()); return {hidden:bar.hidden, maxRight:Math.max(...kids.map(k=>k.right)), label:kids[1].width, per:kids[3].width}})()")
        chk("the sticky month bar fits the screen when it shows", (not r["hidden"]) and r["maxRight"] <= 376 and r["label"] > 100 and r["per"] < 140, r)
        chk("no sideways scrolling", not await p.evaluate("document.documentElement.scrollWidth>innerWidth"))
        chk("no console errors (jump and fold)", not p.errs, p.errs[:3])
        await b.close()
asyncio.run(main())
print(f"\n{sum(res2)} passed, {len(res2)-sum(res2)} failed")
import sys; sys.exit(0 if all(res2) else 1)
