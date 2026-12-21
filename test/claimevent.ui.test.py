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
    ctx=b.new_context(viewport={"width":w,"height":800}); ctx.add_init_script(stub()); p=ctx.new_page()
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
            rows = ((OCT + SEPR) if q.get("year")=="2026" else []) if q.get("scope")=="year" else OCT if (q.get("year"),q.get("month"))==("2026","10") else [E_SEP] if (q.get("year"),q.get("month"))==("2026","9") else []
            r.fulfill(json={"entries":rows,"total":len(rows),"has_more":False,"summary":{}})
        elif "/api/registry" in u: r.fulfill(json={"rows":[],"today":"2026-12-16"})
        elif "fonts.g" in u: r.fulfill(body="",content_type="text/css")
        elif "/logos/" in u: r.fulfill(status=404,body="")
        elif "telegram.org" in u: r.fulfill(body="",content_type="text/javascript")
        else: r.continue_()
    p.route("**/*",route); p.goto(URL); p.wait_for_selector("#dash-now .card"); return p

# ---- fixtures: a liability account for Livia, claimable / own / paid-back entries, one event
OPTIONS["accounts"].append({"id":4,"name":"Livia_Duit_temporary","currency":"IDR","account_type":"liability","show_in_expense_form":True})
def mkx(id_, date, amount, desc, acc="Livia_Duit_temporary", claim=None, event=None, aid=4):
    e=dict(E_FUN); e.update({"key":"x%d"%id_,"id":id_,"txn_no":"2610%04d"%id_,"date":date,"amount":amount,"description":desc,"account":acc,"account_id":aid,"is_claimable":claim,"event":event})
    return e
L1=mkx(11,"2026-10-05",300000,"groceries by Livia",claim=True)
L2=mkx(12,"2026-10-12",100000,"her own lunch",claim=False)
L3=mkx(13,"2026-10-20",200000,"Bali hotel",claim=True,event="Bali trip")
L0=mkx(10,"2026-09-20",250000,"september claim",claim=True)
TP=dict(T1); TP.update({"key":"t9","id":9,"txn_no":"T2610009","date":"2026-10-25","to":"Livia_Duit_temporary","to_account_id":4,"amount":150000,"amount_in":150000})
E_BALI=mkx(14,"2026-10-22",500000,"Bali dinner",acc="Jago",claim=None,event="Bali trip",aid=1); E_BALI.update({"category":"Obligations","category_id":15,"subcategory":"Taxes & Fees","subcategory_id":36})
OCT[:] = [E_FEE,E_MORT,E_FUN,E_PAY,L1,L2,L3,TP,E_BALI]
E_SEP.update({}); SEPR=[E_SEP,L0]
_comp=comp
def comp(period):
    d=_comp(period); d["events"]=[{"name":"Bali trip","amount":700000}]; return d
import urllib.parse
def page2(b,w=375):
    ctx=b.new_context(viewport={"width":w,"height":800}); ctx.add_init_script(stub()); p=ctx.new_page()
    p.errs=[]; p.on("pageerror",lambda e:p.errs.append(str(e))); p.on("console",lambda m:p.errs.append(m.text) if (m.type=="error" and "404" not in m.text) else None)
    def route(r):
        u=r.request.url
        if u.endswith("/index.html"): r.fulfill(body=HTML,content_type="text/html")
        elif u.endswith("/api/options"): r.fulfill(json=OPTIONS)
        elif "/api/events" in u: r.fulfill(json={"events":[{"id":1,"name":"Bali trip","slug":"bali","budget":2000000}]})
        elif "/api/calendar" in u: r.fulfill(body='{"year":2026,"month":11,"today":"2026-11-30","firstWeekday":0,"daysInMonth":30,"days":[]}', content_type="application/json")
        elif "/api/dashboard" in u:
            q=dict(urllib.parse.parse_qsl(urllib.parse.urlparse(u).query)); r.fulfill(json=dash(int(q.get("year",2026)),int(q.get("month",10)),q.get("period","month")))
        elif "/api/ledger" in u:
            q=dict(urllib.parse.parse_qsl(urllib.parse.urlparse(u).query))
            rows = ((OCT + SEPR) if q.get("year")=="2026" else []) if q.get("scope")=="year" else OCT if (q.get("year"),q.get("month"))==("2026","10") else SEPR if (q.get("year"),q.get("month"))==("2026","9") else []
            r.fulfill(json={"entries":rows,"total":len(rows),"has_more":False,"summary":{}})
        elif "/api/registry" in u: r.fulfill(json={"rows":[],"today":"2026-12-16"})
        elif "fonts.g" in u: r.fulfill(body="",content_type="text/css")
        elif "/logos/" in u: r.fulfill(status=404,body="")
        elif "telegram.org" in u: r.fulfill(body="",content_type="text/javascript")
        else: r.continue_()
    p.route("**/*",route); p.goto(URL); p.wait_for_selector("#dash-now .card"); return p
with sync_playwright() as pw:
    b=pw.chromium.launch(); p=page2(b)
    p.wait_for_selector("#dash-livia-card .linkcard")
    t=p.inner_text("#dash-livia-card")
    check("Cashflow shows a Livia card with what you owe (500.000 claimable - 150.000 paid + 250.000 Sep = 600.000)", "You owe Livia" in t and "600" in t, t)
    p.click("#dash-livia-card .linkcard"); p.wait_for_selector("#view-drill:not([hidden])")
    check("the card opens the Livia claimable page", p.inner_text("#drill-title")=="Livia claimable")
    s=p.inner_text("#drill-chart")
    check("summary headline says what you owe", "You owe Livia" in s and "600" in s, s[:120])
    check("summary splits claimable, paid back and her own", "Claimable" in s and "paid back" in s and "her own" in s and "100" in s, s[:200])
    check("month table has Oct and Sep rows with a running balance", "Oct 2026" in s and "Sep 2026" in s, s)
    n=p.evaluate("document.querySelectorAll('#drill-list .entry').length")
    check("list shows every entry on her account (4 expenses + 1 transfer in + Sep claim)", n==5, n)
    p.select_option("#drill-kind","claim"); n=p.evaluate("document.querySelectorAll('#drill-list .entry').length")
    check("Claimable filter shows only claimable expenses", n==3, n)
    p.select_option("#drill-kind","own"); titles=p.evaluate("[...document.querySelectorAll('#drill-list .entry .ehead .t')].map(e=>e.textContent)")
    check("Her own filter shows only her own spending", titles==["her own lunch"], titles)
    p.select_option("#drill-kind","paid"); n=p.evaluate("document.querySelectorAll('#drill-list .entry').length")
    check("Paid back filter shows the transfer", n==1, n)
    p.select_option("#drill-kind","all"); p.fill("#drill-q","bali")
    check("search works inside the claimable page", p.evaluate("document.querySelectorAll('#drill-list .entry').length")==1)
    p.fill("#drill-q","")
    check("claimable rows are tagged", "Claimable" in p.inner_text("#drill-list") and "Her own" in p.inner_text("#drill-list"))
    check("controls fit at 375px", not p.evaluate("document.documentElement.scrollWidth>innerWidth"))
    p.click("#drill-back"); p.wait_for_selector("#dash-now .card")
    check("Back returns to the dashboard", p.evaluate("!document.getElementById('view-dash').hidden"))
    # Log form label
    p.click("#mode-txn"); p.select_option("#account","4")
    check("Log form says you owe Livia, not the other way round", "you owe Livia" in p.inner_text("#claimable-wrap").lower() or "you owe livia" in p.inner_text("#claimable-wrap").lower(), p.inner_text("#claimable-wrap"))
    # event page
    p.click("#mode-dash"); p.wait_for_selector("#dash-donut-events .lrow"); p.click("#dash-donut-events .lrow >> text=Bali trip"); p.wait_for_selector("#view-drill:not([hidden])")
    ev=p.inner_text("#drill-chart")
    check("event page shows spent against budget", "Spent" in ev and "Budget" in ev and "2.000.000" in ev.replace(",",".") , ev[:200])
    check("event page shows how much of the budget is used", "% used" in ev and ("left" in ev), ev[:200])
    check("event page lists the biggest categories", "Biggest categories" in ev, ev)
    check("event entries show the event name", "Event: Bali trip" in p.inner_text("#drill-list"))
    check("event page has no Livia filter", p.evaluate("document.getElementById('drill-kind').hidden"))
    check("no console errors", not p.errs, p.errs[:3])
    b.close()
print(f"\n{sum(res)} passed, {len(res)-sum(res)} failed")
sys.exit(0 if all(res) else 1)
