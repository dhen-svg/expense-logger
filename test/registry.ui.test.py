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
import datetime, urllib.parse, copy
TODAY=datetime.date.today(); ago=lambda n: (TODAY-datetime.timedelta(days=n)).isoformat()
def R(id_, plat, name, cls, mode, days, last, active=True):
    return {"id":id_,"platform":plat,"name":name,"asset_class":cls,"subtype":None,"currency":"IDR","logger_account":None,"update_mode":mode,"stale_after_days":days,"last_updated":last,"is_active":active,"notes":None,"as_of":last,"as_of_source":"manual" if last else None}
def rows0(): return [
  R(1,"Bank Jago","Jago","Cash","ledger",31,ago(40)),
  R(2,"Stockbit","ANTM","Investment","priced",31,ago(40)),
  R(3,"Stockbit","BBCA","Investment","priced",31,ago(40)),
  R(4,"Certificate","Rumah","Property","annual",365,ago(100)),
  R(5,"BPJS","JHT","Retirement Plan","monthly",31,ago(27)),
  R(6,"Bank BSI","KPR","Liability","calculated",None,ago(40)),
  R(7,"Dealer","Fazzio","Vehicle","annual",365,None),
  R(8,"Old","Closed account","Cash","ledger",31,ago(200),False),
]
def build(rows, w=375, not_ready=False, fail_post=None):
    ctx=b.new_context(viewport={"width":w,"height":740}); ctx.add_init_script(stub()); p=ctx.new_page()
    p.errs=[]; p.reqs=[]; p.rows=rows
    p.on("pageerror",lambda e:p.errs.append(str(e))); p.on("console",lambda m:p.errs.append(m.text) if (m.type=="error" and "404" not in m.text and "409" not in m.text) else None)
    def route(r):
        u=r.request.url; m=r.request.method
        if u.endswith("/index.html"): r.fulfill(body=HTML,content_type="text/html")
        elif u.endswith("/api/options"): r.fulfill(json=OPTIONS)
        elif "/api/events" in u: r.fulfill(json={"events":[]})
        elif "/api/dashboard" in u:
            q=dict(urllib.parse.parse_qsl(urllib.parse.urlparse(u).query)); r.fulfill(json=dash(int(q.get("year",2026)),int(q.get("month",10)),q.get("period","month")))
        elif "/api/registry" in u:
            if m=="GET": r.fulfill(json={"rows":[] if not_ready else p.rows,"today":TODAY.isoformat(),**({"not_ready":True} if not_ready else {})})
            else:
                body=json.loads(r.request.post_data or "{}"); p.reqs.append((m,u.split("?")[1] if "?" in u else "",body))
                if m=="POST":
                    if fail_post: r.fulfill(status=fail_post[0], json={"error":fail_post[1]}); return
                    row=R(50,body["platform"],body["name"],body["asset_class"],body["update_mode"],{"ledger":31,"priced":31,"monthly":31,"annual":365,"calculated":None}[body["update_mode"]],None); p.rows.append(row); r.fulfill(json={"ok":True,"row":row},status=201)
                else:
                    ids=[int(x) for x in u.split("?")[1].split("=")[1].split(",")]; hit=[x for x in p.rows if x["id"] in ids]
                    for x in hit:
                        x.update(body); 
                        if "last_updated" in body: x["as_of"]=body["last_updated"]
                    r.fulfill(json={"ok":True,"rows":[{k:v for k,v in x.items() if k not in ("as_of","as_of_source")} for x in hit]})
        elif "/api/ledger" in u or "/api/calendar" in u: r.fulfill(status=404,json={"error":"x"})
        elif "fonts.g" in u: r.fulfill(body="",content_type="text/css")
        elif "/logos/" in u: r.fulfill(status=404,body="")
        elif "telegram.org" in u: r.fulfill(body="",content_type="text/javascript")
        else: r.continue_()
    p.route("**/*",route); p.goto(URL); p.wait_for_selector("#dash-now .card"); p.wait_for_timeout(500); return p
needs=lambda p: p.evaluate("[...document.querySelectorAll('#as-needs .needrow .t')].map(e=>e.textContent)")
with sync_playwright() as pw:
    b=pw.chromium.launch(); p=build(rows0())
    check("the Assets tab shows a dot before you even open it when something needs updating", p.evaluate("!document.getElementById('assets-dot').hidden"))
    p.click("#dt-assets"); p.wait_for_selector("#as-needs .needrow")
    n=needs(p)
    check("Needs update lists what is overdue or due soon, never-updated first", n==["Fazzio · Dealer","Jago · Bank Jago","Stockbit · 2 lines","JHT · BPJS"], n)
    check("a line that is current, one that is calculated, and an archived one are left out", not any(x in " ".join(n) for x in ("Rumah","KPR","Closed")), n)
    meta=p.evaluate("[...document.querySelectorAll('#as-needs .needrow .m')].map(e=>e.textContent)")
    check("each says what to do and how long ago", "Never updated".lower() in meta[0].lower() or "never updated" in meta[0], meta[0])
    check("overdue shows the days: Jago was 40 days ago", "(40 days ago)" in meta[1] and "From the ledger" in meta[1] and "Verify the balance" in meta[1], meta[1])
    check("lines due soon say when", "due in 4 days" in meta[3], meta[3])
    check("overdue ones have a red dot, due-soon an amber one", p.evaluate("[...document.querySelectorAll('#as-needs .needrow .regdot')].map(d=>d.className)")==["regdot stale","regdot stale","regdot stale","regdot soon"])
    check("the registry list is folded to begin with", p.evaluate("document.getElementById('as-reg-body').hidden") and p.evaluate("document.getElementById('sec-registry').getAttribute('aria-expanded')")=="false")
    # mark a group updated
    p.click("#as-needs .needrow >> text=Stockbit >> xpath=.. >> button") if False else p.click("#as-needs .needrow:has-text('Stockbit') button")
    p.wait_for_function("document.querySelectorAll('#as-needs .needrow').length===3")
    check("Mark updated on a group stamps all its lines with today in one request", p.reqs[-1][0]=="PATCH" and p.reqs[-1][1]=="ids=2,3" and p.reqs[-1][2]=={"last_updated":TODAY.isoformat()}, p.reqs[-1])
    check("and the group leaves the list", needs(p)==["Fazzio · Dealer","Jago · Bank Jago","JHT · BPJS"], needs(p))
    # the registry
    p.click("#sec-registry"); p.wait_for_selector("#as-reg-list .regrow")
    heads=p.evaluate("[...document.querySelectorAll('#as-reg-list .reghead')].map(h=>h.innerText.replace(/\\s+/g,' '))")
    check("the registry is grouped by kind, with archived last", [h.lower() for h in heads]==["cash 1","investment 2","property 1","vehicle 1","retirement plan 1","liability 1","archived 1"], heads)
    p.click("#as-reg-list .regrow:has-text('Jago')"); p.wait_for_selector(".regpanel")
    check("tapping a line opens its settings", p.input_value("#rp-mode")=="ledger" and p.input_value("#rp-days")=="31" and p.input_value("#rp-date")==ago(40))
    p.select_option("#rp-mode","calculated")
    check("choosing Calculated switches the number of days off", p.evaluate("document.getElementById('rp-days').disabled") and p.input_value("#rp-days")=="")
    p.select_option("#rp-mode","annual")
    check("choosing Yearly suggests 365 days", p.input_value("#rp-days")=="365" and not p.evaluate("document.getElementById('rp-days').disabled"))
    p.click(".regpanel >> text=Save"); p.wait_for_function("document.querySelectorAll('.regpanel').length===0 || !document.querySelector('#rp-mode') || document.getElementById('rp-mode').value!=='x'")
    p.wait_for_timeout(300)
    check("Save sends the rhythm, the days and the date", p.reqs[-1][2]=={"update_mode":"annual","stale_after_days":365,"last_updated":ago(40)}, p.reqs[-1])
    check("Jago is yearly now, so it is no longer overdue", "Jago · Bank Jago" not in needs(p), needs(p))
    p.click("#as-reg-list .regrow:has-text('Fazzio')"); p.click(".regpanel >> text=Updated today"); p.wait_for_timeout(400)
    check("Updated today sends today's date", p.reqs[-1][2]=={"last_updated":TODAY.isoformat()}, p.reqs[-1])
    check("and the never-updated Fazzio leaves Needs update", needs(p)==["JHT · BPJS"], needs(p))
    p.click("#as-reg-list .regrow:has-text('Rumah')"); p.click(".regpanel >> text=Archive"); p.wait_for_timeout(400)
    check("Archive moves a line to Archived", p.evaluate("[...document.querySelectorAll('#as-reg-list .reghead')].map(h=>h.innerText.replace(/\\s+/g,' ')).map(x=>x.toLowerCase()).includes('archived 2')"))
    p.click("#as-reg-list .regrow:has-text('Closed account')"); p.click(".regpanel >> text=Restore"); p.wait_for_timeout(400)
    check("Restore brings one back (and it is overdue again)", "Closed account · Old" in needs(p), needs(p))
    # adding
    p.click("#as-add"); p.wait_for_selector("#as-form:not([hidden])")
    check("the add form is open and the button hides", p.evaluate("document.getElementById('as-add').hidden"))
    check("the platform box suggests existing platforms", p.evaluate("[...document.querySelectorAll('#af-platforms option')].map(o=>o.value).includes('Stockbit')"))
    p.select_option("#af-class","Property"); check("the rhythm follows the kind (Property: yearly)", p.input_value("#af-mode")=="annual")
    p.select_option("#af-class","Retirement Plan"); check("(Retirement plan: monthly)", p.input_value("#af-mode")=="monthly")
    p.fill("#af-platform","DPLK"); p.fill("#af-name","DPLK Pertamina"); p.click("#af-save"); p.wait_for_function("document.getElementById('as-form').hidden")
    check("adding sends the new line", p.reqs[-1][0]=="POST" and p.reqs[-1][2]["platform"]=="DPLK" and p.reqs[-1][2]["asset_class"]=="Retirement Plan" and p.reqs[-1][2]["update_mode"]=="monthly", p.reqs[-1])
    check("the new line appears, and as it was never updated it needs an update", "DPLK Pertamina · DPLK" in needs(p), needs(p))
    check("no sideways scrolling and every button is 44px tall", not p.evaluate("document.documentElement.scrollWidth>innerWidth") and p.evaluate("[...document.querySelectorAll('#dp-assets button')].filter(b=>b.offsetParent).every(b=>b.getBoundingClientRect().height>=44)"))
    check("buttons are compact, not full width", p.evaluate("[...document.querySelectorAll('.needrow button')].every(b=>b.getBoundingClientRect().width<170)"))
    check("no console errors", not p.errs, p.errs[:3])
    # all current
    ok=[R(1,"Bank Jago","Jago","Cash","ledger",31,ago(3)),R(6,"Bank BSI","KPR","Liability","calculated",None,ago(3))]
    p=build(ok); p.click("#dt-assets"); p.wait_for_function("document.getElementById('as-reg-msg').textContent.length>0")
    check("when nothing is due it says so, and no dot", "up to date" in p.inner_text("#as-reg-msg") and p.evaluate("document.getElementById('assets-dot').hidden"), p.inner_text("#as-reg-msg"))
    # not migrated
    p=build([],not_ready=True); p.click("#dt-assets"); p.wait_for_function("document.getElementById('as-reg-msg').textContent.length>0")
    check("before the migration it says what to run", "migration_v11_asset_registry.sql" in p.inner_text("#as-reg-msg"), p.inner_text("#as-reg-msg"))
    # error from the server
    p=build(rows0(),fail_post=(409,"That platform and name is already in the registry.")); p.click("#dt-assets"); p.wait_for_selector("#as-needs .needrow"); p.click("#sec-registry"); p.wait_for_selector("#as-add"); p.click("#as-add")
    p.fill("#af-platform","Stockbit"); p.fill("#af-name","ANTM"); p.click("#af-save"); p.wait_for_function("document.getElementById('af-msg').textContent.length>0")
    check("a refusal from the server is shown and the form stays open", "already in the registry" in p.inner_text("#af-msg") and not p.evaluate("document.getElementById('as-form').hidden"), p.inner_text("#af-msg"))
    p=build(rows0(),w=320); p.click("#dt-assets"); p.wait_for_selector("#as-needs .needrow"); p.click("#sec-registry"); p.click("#as-reg-list .regrow >> nth=0")
    check("no sideways scrolling at 320px (list and settings open)", not p.evaluate("document.documentElement.scrollWidth>innerWidth"))
    b.close()
print(f"\n{sum(res)} passed, {len(res)-sum(res)} failed")
sys.exit(0 if all(res) else 1)
