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
with sync_playwright() as pw:
    b=pw.chromium.launch(); p=page(b)
    # 1. donut row -> category drill -> subcategory -> transactions
    p.wait_for_selector("#dash-donut-exp .lrow")
    p.click("#dash-donut-exp .lrow >> text=Obligations")
    p.wait_for_selector("#view-drill:not([hidden])")
    check("tapping a spending category opens Explore with that category as the title", p.inner_text("#drill-title")=="Obligations" and "Spending" in p.inner_text("#drill-sub"))
    check("the whole year comes in one /api/ledger request, not twelve", len(p.ledger_calls)==1 and p.ledger_calls[0].get("scope")=="year", p.ledger_calls)
    check("a monthly bar chart is drawn", p.evaluate("document.querySelectorAll('#drill-chart svg rect').length")>0)
    rows=p.evaluate("[...document.querySelectorAll('#drill-list .lrow')].map(r=>r.textContent)")
    check("the category breaks down into its two subcategories, biggest first, summed across the whole year", len(rows)==2 and rows[0].startswith("Debt & Financing") and rows[1].startswith("Taxes & Fees") and "Rp 8,0 jt" in rows[0] and "Rp 506.500" in rows[1], rows)
    p.click("#drill-list .lrow >> text=Taxes & Fees")
    p.wait_for_function("document.querySelectorAll('#drill-list .entry').length===2")
    check("opening a subcategory shows both its transactions across the year, newest first, named by their remark", p.inner_text("#drill-list").index("fee") < p.inner_text("#drill-list").index("a September fee"), p.inner_text("#drill-list")[:260])
    check("no extra /api/ledger calls were needed (the year is cached)", len(p.ledger_calls)==1)
    p.click("#drill-back"); p.wait_for_function("document.getElementById('drill-title').textContent==='Obligations'")  # v2.2.4: one level at a time
    p.click("#drill-back")
    p.wait_for_selector("#dash-now .card")
    check("Back returns to the Dashboard", p.evaluate("document.getElementById('view-drill').hidden===true && !document.getElementById('view-dash').hidden"))
    # 2. Budget: category row and subcategory row
    p.click("#dt-budget"); p.wait_for_selector("#dash-cats details")
    p.click("#dash-cats details >> nth=1 >> summary b")  # Entertainment category name (second details block)
    p.wait_for_selector("#view-drill:not([hidden])")
    check("tapping a Budget category name opens its Explore page", p.inner_text("#drill-title")=="Entertainment")
    p.click("#drill-back"); p.wait_for_selector("#dash-cats details")
    p.click("#dt-budget")
    p.click("#dash-cats details >> nth=0 >> summary")
    p.click("#dash-cats details >> nth=0 >> .sub b >> text=Taxes & Fees")
    p.wait_for_function("document.querySelectorAll('#drill-list .entry').length===2")
    check("tapping a Budget subcategory name jumps straight to its transactions, across the whole year", p.inner_text("#drill-title")=="Taxes & Fees" and "fee" in p.inner_text("#drill-list"))
    p.click("#drill-back"); p.wait_for_selector("#dash-cats details")
    # 3. account row (on the Cashflow tab)
    p.click("#dt-cash"); p.wait_for_selector(".acc")
    p.click(".acc")
    p.wait_for_selector("#view-drill:not([hidden])")
    n=p.evaluate("document.querySelectorAll('#drill-list .entry').length")
    check("tapping the account row opens every entry on that account, including the transfer", n==6, n)
    check("the account view title names the account", p.inner_text("#drill-title")=="Jago")
    p.click("#drill-back"); p.wait_for_selector("#dp-cash:not([hidden])")
    check("Back returns to whichever tab was open before Explore (Cashflow, here)", p.evaluate("document.getElementById('dp-cash').hidden===false && document.getElementById('dp-budget').hidden===true"))
    # layout, at phone width, while Explore is open on a category (chart + list together)
    p.set_viewport_size({"width": 320, "height": 900})
    p.wait_for_selector("#dash-donut-exp .lrow"); p.click("#dash-donut-exp .lrow >> text=Obligations"); p.wait_for_selector("#view-drill:not([hidden])")
    check("no sideways scrolling at 320px", not p.evaluate("document.documentElement.scrollWidth>innerWidth"))
    small=p.evaluate("[...document.querySelectorAll('#view-drill button, #view-drill [role=button]')].filter(e=>e.offsetParent).map(e=>Math.round(e.getBoundingClientRect().height)).filter(h=>h<44)")
    check("every tappable row and button is at least 44px tall", not small, small)
    check("no console errors anywhere in this run", not p.errs, p.errs[:3])
    b.close()
print(f"\n{sum(res)} passed, {len(res)-sum(res)} failed")
sys.exit(0 if all(res) else 1)
