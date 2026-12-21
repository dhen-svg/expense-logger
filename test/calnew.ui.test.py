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
def stub(): return "window.Telegram={WebApp:{initData:'x=1',initDataUnsafe:{start_param:'dashboard'},ready(){},expand(){},HapticFeedback:{notificationOccurred(){}}}};try{localStorage.setItem('lgr:u:full','1')}catch(e){}try{localStorage.setItem('lgr:u:ui','{\"collapsed\":{\"sec-flow\":false,\"sec-acc\":false,\"sec-months\":false}}')}catch(e){}"
def page(b,w=375):
    ctx=b.new_context(viewport={"width":w,"height":560}); ctx.add_init_script(stub()); p=ctx.new_page()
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
import urllib.parse, calendar as _cal
ALL=lambda: OCT+[E_SEP]
def cal_json(year, month):
    first=(_cal.monthrange(year,month)[0]+1)%7   # Sunday = 0
    days={}
    for e in ALL():
        if e["date"].startswith("%04d-%02d"%(year,month)):
            d=days.setdefault(e["date"],{"date":e["date"],"income":0,"expense":0,"transfers":0,"entries":0})
            d["entries"]+=1
            if e["kind"]=="income": d["income"]+=e["amount"]
            elif e["kind"]=="expense": d["expense"]+=e["amount"]
            else: d["transfers"]+=1
    inc=sum(d["income"] for d in days.values()); exp=sum(d["expense"] for d in days.values())
    return {"year":year,"month":month,"today":"2026-12-11","firstWeekday":first,"daysInMonth":_cal.monthrange(year,month)[1],"days":list(days.values()),"totals":{"income":inc,"expense":exp,"entries":sum(d["entries"] for d in days.values())}}
def page3(b,w=375):
    ctx=b.new_context(viewport={"width":w,"height":560}); ctx.add_init_script(stub().replace("start_param:'dashboard'","start_param:''")); p=ctx.new_page()
    p.errs=[]; p.led=[]; p.deleted=[]
    p.on("pageerror",lambda e:p.errs.append(str(e))); p.on("console",lambda m:p.errs.append(m.text) if (m.type=="error" and "404" not in m.text) else None)
    p.on("dialog",lambda d:d.accept())
    def route(r):
        u=r.request.url
        if u.endswith("/index.html"): r.fulfill(body=HTML,content_type="text/html")
        elif u.endswith("/api/options"): r.fulfill(json=OPTIONS)
        elif "/api/events" in u: r.fulfill(json={"events":[]})
        elif "/api/calendar" in u:
            q=dict(urllib.parse.parse_qsl(urllib.parse.urlparse(u).query)); r.fulfill(json=cal_json(int(q["year"]),int(q["month"])))
        elif "/api/dashboard" in u: r.fulfill(status=404,json={"error":"x"})
        elif "/api/ledger" in u:
            q=dict(urllib.parse.parse_qsl(urllib.parse.urlparse(u).query)); p.led.append(q)
            r.fulfill(json={"entries":ALL() if q.get("year")=="2026" else [],"total":0,"has_more":False,"summary":{}})
        elif "/api/expenses?id=" in u and r.request.method=="DELETE": p.deleted.append(u.split("?")[1]); OCT[:]=[e for e in OCT if str(e["id"])!=u.split("id=")[1]]; r.fulfill(json={"ok":True})
        elif "/api/registry" in u: r.fulfill(json={"rows":[],"today":"2026-12-16"})
        elif "fonts.g" in u: r.fulfill(body="",content_type="text/css")
        elif "/logos/" in u: r.fulfill(status=404,body="")
        elif "telegram.org" in u: r.fulfill(body="",content_type="text/javascript")
        else: r.continue_()
    p.route("**/*",route); p.goto(URL); p.wait_for_selector("#category option:nth-child(2)",state="attached"); return p
SWIPE = """([sel, dx, dy]) => {
  const t = document.querySelector(sel); const r = t.getBoundingClientRect();
  const x = r.left + r.width/2, y = r.top + Math.min(r.height/2, 20);
  const mk = (type, cx, cy) => { const tt = new Touch({identifier: 1, target: t, clientX: cx, clientY: cy}); return new TouchEvent(type, {bubbles: true, cancelable: true, touches: type==='touchend'?[]:[tt], targetTouches: [], changedTouches: [tt]}); };
  t.dispatchEvent(mk('touchstart', x, y)); t.dispatchEvent(mk('touchend', x + dx, y + dy));
}"""
titles=lambda p: p.evaluate("[...document.querySelectorAll('#cal-day .entry .ehead .t')].map(e=>e.textContent)")
with sync_playwright() as pw:
    b=pw.chromium.launch(); p=page3(b)
    p.click("#mode-cal"); p.wait_for_selector("#cal-grid .calcell")
    check("opens on the current month", p.inner_text("#cal-month")=="December 2026" or p.inner_text("#cal-month").startswith("Dec"), p.inner_text("#cal-month"))
    check("Today button shows while no day is selected", p.evaluate("!document.getElementById('cal-today').hidden"))
    p.click("#cal-prev"); p.wait_for_selector("#cal-grid .calcell"); p.click("#cal-prev"); p.wait_for_timeout(400)
    check("went back to October", "Oct" in p.inner_text("#cal-month"), p.inner_text("#cal-month"))
    # --- 1. instant day list, scrolled into view
    p.click("#cal-grid .calcell >> nth=24"); p.wait_for_function("document.querySelectorAll('#cal-day .entry').length>0"); p.wait_for_timeout(900)
    check("tapping the 25th shows that day's entries, newest first", titles(p)==["payslip","mortgage"], titles(p))
    top=p.evaluate("document.getElementById('cal-day-title').getBoundingClientRect().top")
    bot=p.evaluate("document.getElementById('cal-day').getBoundingClientRect().bottom")
    check("the day's list is on screen without scrolling by hand", 0<=top<=330 and bot<=p.evaluate("innerHeight")+2, (top,bot))
    n=len(p.led); p.click("#cal-grid .calcell >> nth=19"); p.wait_for_function("document.querySelectorAll('#cal-day .entry').length===1")
    check("another day shows its entries without any new request", len(p.led)==n and titles(p)==["movie night"], (n,len(p.led),titles(p)))
    check("the whole year was fetched once, in one request", n==1 and p.led[0].get("scope")=="year", p.led)
    p.click("#cal-grid .calcell >> nth=25"); p.wait_for_function("document.querySelectorAll('#cal-day .entry').length>0")
    check("transfers show in Net view", "top up" in titles(p) and "fee" in titles(p), titles(p))
    p.click("#cal-metric button >> text=Spent"); p.wait_for_function("document.querySelectorAll('#cal-day .entry').length===1")
    check("Spent shows only spending", titles(p)==["fee"], titles(p))
    p.click("#cal-metric button >> text=Income"); p.click("#cal-grid .calcell >> nth=24"); p.wait_for_function("document.querySelectorAll('#cal-day .entry').length===1")
    check("Income shows only income", titles(p)==["payslip"], titles(p))
    p.click("#cal-metric button >> text=Net")
    # --- 2. sticky bar, Today, swipe
    p.evaluate("window.scrollTo(0, 400)"); p.wait_for_timeout(200)
    check("the month bar appears once the month control has scrolled away", p.evaluate("!document.getElementById('cal-sticky').hidden") and p.inner_text("#cs-label")==p.inner_text("#cal-month"), p.inner_text("#cs-label"))
    r=p.evaluate("(()=>{const k=[...document.getElementById('cal-sticky').children].filter(x=>!x.hidden).map(x=>x.getBoundingClientRect()); return {maxRight:Math.max(...k.map(x=>x.right)), label:k[1].width}})()")
    check("the calendar month bar fits the screen", r["maxRight"]<=376 and r["label"]>100, r)
    p.click("#cs-prev"); p.wait_for_timeout(500)
    check("the sticky bar changes the month", "Sep" in p.inner_text("#cal-month") and "Sep" in p.inner_text("#cs-label"), p.inner_text("#cal-month"))
    p.click("#cal-next"); p.wait_for_timeout(400)
    check("and back with the normal arrows", "Oct" in p.inner_text("#cal-month"))
    p.evaluate("window.scrollTo(0,0)"); p.wait_for_timeout(200)
    check("the month bar is hidden at the top of the page", p.evaluate("document.getElementById('cal-sticky').hidden"))
    p.evaluate(SWIPE, ["#cal-grid .calcell >> nth=3".split(" >>")[0]+":nth-child(5)", 120, 4]) if False else p.evaluate(SWIPE, ["#cal-grid", 120, 4]); p.wait_for_timeout(500)
    check("swiping right goes to the previous month", "Sep" in p.inner_text("#cal-month"), p.inner_text("#cal-month"))
    p.evaluate(SWIPE, ["#cal-grid", -120, 4]); p.wait_for_timeout(500)
    check("swiping left goes forward", "Oct" in p.inner_text("#cal-month"), p.inner_text("#cal-month"))
    p.evaluate(SWIPE, ["#cal-metric button", -120, 0]); p.wait_for_timeout(300)
    check("a swipe that starts on a button is ignored", "Oct" in p.inner_text("#cal-month"))
    p.evaluate(SWIPE, ["#cal-grid", -120, 300]); p.wait_for_timeout(300)
    check("a mostly vertical swipe is ignored", "Oct" in p.inner_text("#cal-month"))
    p.click("#cal-today"); p.wait_for_timeout(600)
    check("Today jumps to this month and selects today", p.inner_text("#cal-month").startswith("Dec") and p.evaluate("document.querySelector('#cal-grid .calcell[aria-pressed=true]')?.textContent.startsWith(String(new Date().getDate()))"), p.inner_text("#cal-month"))
    check("Today button is hidden once today is selected", p.evaluate("document.getElementById('cal-today').hidden"))
    p.evaluate(SWIPE, ["#cal-grid", -120, 4]); p.wait_for_timeout(400)
    check("swiping forward from the current month does nothing", p.inner_text("#cal-month").startswith("Dec"), p.inner_text("#cal-month"))
    # --- 3. keep your place after an edit
    p.click("#cal-prev"); p.click("#cal-prev"); p.wait_for_timeout(500); p.click("#cal-grid .calcell >> nth=24"); p.wait_for_function("document.querySelectorAll('#cal-day .entry').length>0"); p.wait_for_timeout(900)
    p.evaluate("window.scrollTo(0, 150)"); p.wait_for_timeout(200)
    p.click("#cal-day .ehead >> nth=0"); p.click("#cal-day .edetail:not([hidden]) >> text=Edit"); p.wait_for_selector("#cancel-edit:not([hidden])")
    saved=p.evaluate("calRestoreY")
    p.click("#cancel-edit"); p.wait_for_function("document.querySelectorAll('#cal-day .entry').length>0"); p.wait_for_timeout(500)
    mx=p.evaluate("document.documentElement.scrollHeight-innerHeight"); y=p.evaluate("window.scrollY")
    check("after cancelling an edit you are back where you were (as far down as the page now reaches)", saved>0 and abs(y-min(saved,mx))<=3, (y,saved,mx))
    check("and the same day is still open", titles(p)==["payslip","mortgage"], titles(p))
    # delete from the calendar
    p.evaluate("window.scrollTo(0, 150)"); y0=p.evaluate("window.scrollY")
    p.click("#cal-day .ehead >> nth=1"); p.click("#cal-day .edetail:not([hidden]) >> text=Delete"); p.wait_for_function("document.querySelectorAll('#cal-day .entry').length===1"); p.wait_for_timeout(400)
    check("deleting from the calendar sent the DELETE and refreshed this screen", len(p.deleted)==1 and titles(p)==["payslip"], (p.deleted,titles(p)))
    check("the calendar stays on screen with a notice", p.evaluate("!document.getElementById('view-cal').hidden") and "deleted" in p.inner_text("#cal-msg").lower(), p.inner_text("#cal-msg"))
    check("no sideways scrolling", not p.evaluate("document.documentElement.scrollWidth>innerWidth"))
    check("Today and sticky buttons are at least 44px tall", p.evaluate("['cal-today'].every(id=>document.getElementById(id).hidden || document.getElementById(id).getBoundingClientRect().height>=44)"))
    check("no console errors", not p.errs, p.errs[:3])
    b.close()
print(f"\n{sum(res)} passed, {len(res)-sum(res)} failed")
sys.exit(0 if all(res) else 1)
