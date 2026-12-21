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
import urllib.parse, json as _json, datetime
def new_page(b, events, w=375):
    ctx=b.new_context(viewport={"width":w,"height":800}); ctx.add_init_script(stub().replace("start_param:'dashboard'","start_param:''")); p=ctx.new_page()
    p.errs=[]; p.calls=[]; p.ev=[dict(e) for e in events]
    p.on("pageerror",lambda e:p.errs.append(str(e))); p.on("console",lambda m:p.errs.append(m.text) if (m.type=="error" and "404" not in m.text and "409" not in m.text) else None)
    p.on("dialog",lambda d:d.accept())
    ent=dict(E_FUN); ent.update({"key":"b1","id":501,"date":"%04d-06-10"%datetime.date.today().year,"amount":1750000,"description":"hotel","event":"Bali holiday","event_id":1,"used_by_ids":[1]})
    def route(r):
        u=r.request.url; m=r.request.method
        if u.endswith("/index.html"): r.fulfill(body=HTML,content_type="text/html")
        elif u.endswith("/api/options"): r.fulfill(json=OPTIONS)
        elif "/api/events" in u:
            q=dict(urllib.parse.parse_qsl(urllib.parse.urlparse(u).query))
            if m=="GET":
                rows=p.ev if q.get("all")=="1" else [e for e in p.ev if e["is_active"]]
                r.fulfill(json={"events":[{k:v for k,v in e.items() if q.get("totals")=="1" or k not in ("spent","entries")} for e in rows]})
            elif m=="POST":
                body=r.request.post_data_json; p.calls.append(("POST",body))
                if any(e["name"].lower()==body["name"].lower() for e in p.ev): r.fulfill(status=409,json={"error":"An event with this name already exists."}); return
                ev={"id":max([e["id"] for e in p.ev]+[0])+1,"name":body["name"],"slug":body["name"].lower().replace(" ","-"),"budget":body.get("budget"),"is_active":True,"spent":0,"entries":0}; p.ev.append(ev); r.fulfill(status=201,json={"ok":True,"event":ev})
            elif m=="PATCH":
                body=r.request.post_data_json; p.calls.append(("PATCH",q["id"],body))
                for e in p.ev:
                    if str(e["id"])==q["id"]: e.update(body)
                r.fulfill(json={"ok":True})
        elif "/api/ledger" in u: r.fulfill(json={"entries":[ent],"total":1,"has_more":False,"summary":{}})
        elif "/api/dashboard" in u or "/api/calendar" in u: r.fulfill(status=404,json={"error":"x"})
        elif "/api/registry" in u: r.fulfill(json={"rows":[],"today":"2026-12-16"})
        elif "fonts.g" in u: r.fulfill(body="",content_type="text/css")
        elif "/logos/" in u: r.fulfill(status=404,body="")
        elif "telegram.org" in u: r.fulfill(body="",content_type="text/javascript")
        else: r.continue_()
    p.route("**/*",route); p.goto(URL); p.wait_for_selector("#category option:nth-child(2)",state="attached"); p.wait_for_timeout(400); return p
EV0=[{"id":1,"name":"Bali trip","slug":"bali-trip","budget":2000000,"is_active":True,"spent":1750000,"entries":3},
     {"id":2,"name":"Office party","slug":"office-party","budget":None,"is_active":True,"spent":300000,"entries":1},
     {"id":3,"name":"Old wedding","slug":"old-wedding","budget":5000000,"is_active":False,"spent":5400000,"entries":9}]
cards=lambda p: p.evaluate("[...document.querySelectorAll('#ev-list .evcard .evtitle')].map(e=>e.textContent)")
with sync_playwright() as pw:
    b=pw.chromium.launch()
    p=new_page(b,[])
    check("the Log form always offers the event field with a Manage events button", p.evaluate("!document.getElementById('event-wrap').hidden") and "Manage events" in p.inner_text("#event-wrap"))
    p.click("#ev-manage"); p.wait_for_selector("#view-events:not([hidden])")
    check("Manage events opens the Events page", p.inner_text("#title")=="Events")
    check("the Log tab stays highlighted while you are there", p.evaluate("document.getElementById('mode-txn').getAttribute('aria-pressed')")=="true")
    check("with no events it says so", "No events yet" in p.inner_text("#ev-list"), p.inner_text("#ev-list"))
    # create
    p.click("#ev-new"); p.wait_for_selector("#ev-form:not([hidden])")
    p.click("#ev-save"); check("a name is required", "name" in p.inner_text("#ev-msg").lower(), p.inner_text("#ev-msg"))
    p.fill("#ev-name","Bali trip"); p.fill("#ev-budget","1500000+500000")
    check("the budget accepts a sum and shows the result", "= Rp 2.000.000" in p.inner_text("#ev-budget-calc"), p.inner_text("#ev-budget-calc"))
    p.click("#ev-save"); p.wait_for_function("document.querySelectorAll('#ev-list .evcard').length===1")
    check("Save creates the event with the evaluated budget", p.calls[-1]==("POST",{"name":"Bali trip","budget":2000000}), p.calls[-1])
    check("the form closes and the card shows the budget", p.evaluate("document.getElementById('ev-form').hidden") and "2.000.000" in p.inner_text("#ev-list"), p.inner_text("#ev-list"))
    p.click("#ev-new"); p.fill("#ev-name","bali TRIP"); p.click("#ev-save"); p.wait_for_function("document.getElementById('ev-msg').textContent.includes('already exists')")
    check("a duplicate name is refused with the server's message and the form stays open", not p.evaluate("document.getElementById('ev-form').hidden"))
    p.fill("#ev-name","Office party"); p.fill("#ev-budget",""); p.click("#ev-save"); p.wait_for_function("document.querySelectorAll('#ev-list .evcard').length===2")
    check("an event without a budget is allowed", p.calls[-1]==("POST",{"name":"Office party","budget":None}), p.calls[-1])
    check("its card says no budget", "no budget set" in p.inner_text("#ev-list"))
    # back to the Log form: the newest event is picked
    p.click("#ev-back"); p.wait_for_selector("#form-txn:not([hidden])")
    sel=p.evaluate("(()=>{const s=document.getElementById('event-id'); return [[...s.options].map(o=>o.textContent), s.selectedOptions[0].textContent]})()")
    check("back on the Log form the event list includes the new events", sel[0]==["No event","Bali trip","Office party"], sel)
    check("and the event you just created is already selected", sel[1]=="Office party", sel)
    # a populated list
    p=new_page(b,EV0); p.click("#ev-manage"); p.wait_for_selector("#view-events:not([hidden])"); p.wait_for_selector("#ev-list .evcard")
    check("active events are listed, archived ones are not", cards(p)==["Bali trip","Office party"], cards(p))
    t=p.inner_text("#ev-list .evcard")
    check("a card shows budget, spent, percent used and what is left", "Budget Rp 2.000.000" in t and "spent Rp 1.750.000" in t and "88% used" in t and "left" in t, t)
    check("a progress bar is drawn", p.evaluate("document.querySelectorAll('#ev-list .evcard .track').length")==1)
    check("the Log form event list offers active events only", p.evaluate("[...document.querySelectorAll('#event-id option')].map(o=>o.textContent)")==["No event","Bali trip","Office party"])
    check("archived events sit behind a toggle", p.inner_text("#ev-arch-toggle")=="Show archived (1)")
    p.click("#ev-arch-toggle")
    ta=p.inner_text("#ev-archived")
    check("an archived card shows when asked and says Over by when it is", "Old wedding" in ta and "Over by Rp 400.000" in ta and "Restore" in ta, ta)
    # edit
    p.click("#ev-list .evcard >> nth=0 >> text=Edit"); p.wait_for_selector("#ev-form:not([hidden])")
    check("Edit fills the form", p.input_value("#ev-name")=="Bali trip" and p.input_value("#ev-budget")=="2000000")
    p.fill("#ev-name","Bali holiday"); p.fill("#ev-budget","2500000"); p.click("#ev-save"); p.wait_for_function("document.querySelector('#ev-list .evcard .evtitle').textContent==='Bali holiday'")
    check("saving sends a PATCH with the new name and budget", p.calls[-1]==("PATCH","1",{"name":"Bali holiday","budget":2500000}), p.calls[-1])
    p.click("#ev-list .evcard >> nth=0 >> text=Edit"); p.fill("#ev-budget",""); p.click("#ev-save"); p.wait_for_function("document.querySelector('#ev-list .evcard').textContent.includes('no budget set')")
    check("an emptied budget is cleared (null)", p.calls[-1]==("PATCH","1",{"name":"Bali holiday","budget":None}), p.calls[-1])
    # archive and restore
    p.click("#ev-list .evcard >> nth=1 >> text=Archive"); p.wait_for_function("document.querySelectorAll('#ev-list .evcard').length===1")
    check("Archive (after confirming) removes it from the active list", p.calls[-1]==("PATCH","2",{"is_active":False}) and cards(p)==["Bali holiday"], p.calls[-1])
    check("and from the Log form's event list", "Office party" not in p.evaluate("[...document.querySelectorAll('#event-id option')].map(o=>o.textContent)"))
    check("the archived count goes up", p.inner_text("#ev-arch-toggle").startswith("Show archived (2)") or p.inner_text("#ev-arch-toggle").startswith("Hide archived (2)"), p.inner_text("#ev-arch-toggle"))
    if p.inner_text("#ev-arch-toggle").startswith("Show"): p.click("#ev-arch-toggle")
    p.click("#ev-archived .evcard >> text=Old wedding >> xpath=.. >> text=Restore") if False else p.click("#ev-archived .evcard >> nth=0 >> text=Restore")
    p.wait_for_function("document.querySelectorAll('#ev-list .evcard').length===2")
    check("Restore brings an archived event back", p.calls[-1][2]=={"is_active":True}, p.calls[-1])
    # see spending -> Explore -> back
    p.click("#ev-list .evcard >> nth=0 >> text=See spending"); p.wait_for_selector("#view-drill:not([hidden])"); p.wait_for_function("document.querySelectorAll('#drill-list .entry').length===1")
    check("See spending opens the event's Explore page", p.inner_text("#drill-title") in ("Bali holiday","Office party","Old wedding") and "Spent" in p.inner_text("#drill-chart"), p.inner_text("#drill-title"))
    p.click("#drill-back"); p.wait_for_selector("#view-events:not([hidden])")
    check("Back from Explore returns to the Events page", True)
    # layout
    check("buttons on the Events page are at least 44px tall", p.evaluate("[...document.querySelectorAll('#view-events button')].filter(b=>b.offsetParent).every(b=>b.getBoundingClientRect().height>=44)"))
    check("no sideways scrolling", not p.evaluate("document.documentElement.scrollWidth>innerWidth"))
    p2=new_page(b,EV0,w=320); p2.click("#ev-manage"); p2.wait_for_selector("#ev-list .evcard")
    check("no sideways scrolling at 320px", not p2.evaluate("document.documentElement.scrollWidth>innerWidth"))
    check("no console errors", not (p.errs+p2.errs), (p.errs+p2.errs)[:3])
    b.close()
print(f"\n{sum(bool(x) for x in res)} passed, {len(res)-sum(bool(x) for x in res)} failed")
sys.exit(0 if all(res) else 1)
