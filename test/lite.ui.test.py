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
import datetime, urllib.parse
TODAY=datetime.date.today(); MON="%04d-%02d"%(TODAY.year,TODAY.month)
def ent(id_, day, amount, desc, used):
    e=dict(E_FUN); e.update({"key":"p%d"%id_,"id":id_,"date":"%s-%02d"%(MON,day),"amount":amount,"description":desc,"used_by_ids":used}); return e
ENTRIES=[ent(31,3,100000,"solo",[1]), ent(32,4,200000,"shared",[1,2])]
def build(b, full=False, start="dashboard", clipped=None, w=375):
    ctx=b.new_context(viewport={"width":w,"height":740})
    init="window.Telegram={WebApp:{initData:'x=1',initDataUnsafe:{start_param:%s},ready(){},expand(){},HapticFeedback:{notificationOccurred(){}}}};" % json.dumps(start)
    init+="try{localStorage.setItem('lgr:u:ui','{\\\"collapsed\\\":{\\\"sec-flow\\\":false,\\\"sec-acc\\\":false,\\\"sec-months\\\":false}}')}catch(e){}"
    if full: init+="try{localStorage.setItem('lgr:u:full','1')}catch(e){}"
    if clipped is not None: init+="try{localStorage.setItem('recordsClipped','%s')}catch(e){}"%clipped
    ctx.add_init_script(init); p=ctx.new_page()
    p.errs=[]; p.dash=[]; p.registry=0
    p.on("pageerror",lambda e:p.errs.append(str(e)))
    p.on("console",lambda m:p.errs.append(m.text) if (m.type=="error" and "404" not in m.text) else None)
    def route(r):
        u=r.request.url
        if u.endswith("/index.html"): r.fulfill(body=HTML,content_type="text/html")
        elif u.endswith("/api/options"): r.fulfill(json=OPTIONS)
        elif "/api/events" in u: r.fulfill(json={"events":[]})
        elif "/api/registry" in u: p.registry+=1; r.fulfill(json={"rows":[],"today":TODAY.isoformat()})
        elif "/api/dashboard" in u:
            p.dash.append(dict(urllib.parse.parse_qsl(urllib.parse.urlparse(u).query)))
            q=p.dash[-1]; r.fulfill(json=dash(int(q.get("year",2026)),int(q.get("month",10)),q.get("period","month")))
        elif "/api/ledger" in u: r.fulfill(json={"entries":ENTRIES,"total":2,"has_more":False,"summary":{"count":2,"income":0,"expense":300000,"repayments":0,"transfers":0}})
        elif "/api/calendar" in u: r.fulfill(status=404,json={"error":"x"})
        elif "/api/close" in u: r.fulfill(status=404,json={"error":"x"})
        elif "fonts.g" in u: r.fulfill(body="",content_type="text/css")
        elif "/logos/" in u: r.fulfill(status=404,body="")
        elif "telegram.org" in u: r.fulfill(body="",content_type="text/javascript")
        else: r.continue_()
    p.route("**/*",route); p.goto(URL); p.wait_for_timeout(900); return p
shown=lambda p,sel: p.evaluate("(()=>{const e=document.querySelector(%s); return !!e && e.offsetParent!==null && getComputedStyle(e).display!=='none'})()"%json.dumps(sel))
with sync_playwright() as pw:
    b=pw.chromium.launch(); p=build(b, clipped="0")
    check("inside Telegram the app starts in the lite view", p.evaluate("document.body.classList.contains('lite')"))
    tabs=p.evaluate("[...document.querySelectorAll('#dash-tabs button')].filter(b=>b.offsetParent).map(b=>b.textContent.trim())")
    check("the Dashboard has two tabs: Cashflow and Budget", tabs==["Cashflow","Budget"], tabs)
    keep=["#dash-now","#sec-spend","#dash-donut-exp","#dash-donut-inc","#dash-controls","#dash-prev","#dash-next"]
    check("this month's essentials stay on Cashflow", all(shown(p,s) for s in keep), [s for s in keep if not shown(p,s)])
    gone=["#sec-flow","#dash-sankey","#dash-trend","#sec-acc","#dash-acc","#sec-months","#months-table","#months-hint","#dash-period","#per-year"]
    check("Money flow, Month by month, the accounts block, the Months table and the Month/Year switch are gone", not any(shown(p,s) for s in gone), [s for s in gone if shown(p,s)])
    labels=p.evaluate("[...document.querySelectorAll('#dash-jump button')].map(b=>b.textContent)")
    check("the jump chips only offer what is still there", not any(x in labels for x in ("Flow","Accounts","Months")) and "Spending" in labels, labels)
    p.click("#dt-budget"); p.wait_for_selector("#dash-cards .card"); p.wait_for_timeout(300)
    keepb=["#dash-cards","#dash-cats","#dash-top"]
    check("Budget keeps spending against plan, by category and biggest deviations", all(shown(p,s) for s in keepb), [s for s in keepb if not shown(p,s)])
    goneb=["#records-toggle","#plan-from-note","#dash-income-plan","#ytd-heading","#dash-ytd"]
    check("Budget drops the plan switch, Income against plan and the year-to-date chart", not any(shown(p,s) for s in goneb), [s for s in goneb if shown(p,s)])
    check("every dashboard request asks for this month only", p.dash and all(q.get("period")=="month" for q in p.dash), p.dash[:2])
    check("lite always counts the plan from September 2026, even if the full view was set to the full year", all(q.get("plan_from")=="9" for q in p.dash if q.get("year")=="2026") and any(q.get("year")=="2026" for q in p.dash), [q.get("plan_from") for q in p.dash][:4])
    check("no asset registry request is made in lite", p.registry==0, p.registry)
    check("no dot on a tab that is not there", p.evaluate("document.getElementById('assets-dot').hidden"))
    p.click("#mode-ledger"); p.wait_for_selector("#ld-list .entry")
    check("the Jago statement link is gone from the Ledger", not shown(p,"#ld-stmt"))
    check("lite still shows the Ledger search and filters", shown(p,"#ld-q") and shown(p,"#ld-filter-btn"))
    p.click("#mode-dash"); p.click("#dt-cash"); p.wait_for_selector("#dash-now .card")
    check("the Show full view button is at the bottom of the Dashboard", p.inner_text("#lite-toggle")=="Show full view" and shown(p,"#litebar"))
    check("it is a proper tap target and not a full-width button", p.evaluate("(()=>{const r=document.getElementById('lite-toggle').getBoundingClientRect(); return r.height>=44 && r.width<260})()"))
    check("no sideways scrolling in lite", not p.evaluate("document.documentElement.scrollWidth>innerWidth"))
    # ---- the full view
    p.click("#lite-toggle"); p.wait_for_timeout(900)
    check("Show full view turns lite off", not p.evaluate("document.body.classList.contains('lite')") and p.inner_text("#lite-toggle")=="Back to lite view")
    tabs=p.evaluate("[...document.querySelectorAll('#dash-tabs button')].filter(b=>b.offsetParent).map(b=>b.textContent.trim().replace(/\\s+/g,' '))")
    check("all four tabs are back", tabs==["Cashflow","Budget","Assets","Close"], tabs)
    check("and the Month/Year switch and the heavy blocks", shown(p,"#dash-period") and shown(p,"#sec-flow") and shown(p,"#months-table"))
    check("the jump chips include them again", all(x in p.evaluate("[...document.querySelectorAll('#dash-jump button')].map(b=>b.textContent)") for x in ("Flow","Accounts","Months")))
    check("the full view loads the registry", p.registry>=1, p.registry)
    check("the full view honours the saved plan choice (full-year here)", p.dash[-1].get("plan_from")=="1", p.dash[-1])
    p.reload(); p.wait_for_timeout(900)
    check("the choice is remembered after reopening", not p.evaluate("document.body.classList.contains('lite')"))
    # ---- back to lite while on the Assets tab
    p.click("#dt-assets"); p.wait_for_timeout(500)
    check("the Assets tab opens in the full view", shown(p,"#dp-assets"))
    p.evaluate("document.getElementById('litebar').scrollIntoView()"); p.click("#lite-toggle"); p.wait_for_timeout(900)
    check("going back to lite from the Assets tab lands on Cashflow", p.evaluate("document.getElementById('dt-cash').getAttribute('aria-pressed')")=="true" and not shown(p,"#dp-assets"))
    p.reload(); p.wait_for_timeout(900)
    check("and lite is remembered", p.evaluate("document.body.classList.contains('lite')"))
    # ---- start parameter
    p2=build(b, start="close")
    check("opening the app with the Close shortcut in lite shows Cashflow instead", p2.evaluate("document.getElementById('dt-cash').getAttribute('aria-pressed')")=="true" and not shown(p2,"#dp-close"))
    p3=build(b, start="close", full=True)
    check("in the full view the Close shortcut still works", shown(p3,"#dp-close") or p3.evaluate("document.getElementById('dt-close').getAttribute('aria-pressed')")=="true")
    check("no console errors", not p.errs and not p2.errs and not p3.errs, (p.errs[:2],p2.errs[:2],p3.errs[:2]))
    b.close()
print(f"\n{sum(res)} passed, {len(res)-sum(res)} failed")
sys.exit(0 if all(res) else 1)
