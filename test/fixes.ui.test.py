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
def ent(id_, day, amount, desc, used, **kw):
    e=dict(E_FUN); e.update({"key":"p%d"%id_,"id":id_,"txn_no":"P%04d"%id_,"date":"%s-%02d"%(MON,day),"amount":amount,"description":desc,"used_by_ids":used}); e.update(kw); return e
TAGGED=[ent(31,3,100000,"solo Dheny",[1]), ent(32,4,200000,"shared both",[1,2])]
UNTAG=[ent(33,5,300000,"nobody ticked",[])]
def build(entries, opts=None, scheme="light", w=375):
    ctx=b.new_context(viewport={"width":w,"height":700}, color_scheme=scheme); ctx.add_init_script(stub()); p=ctx.new_page()
    p.errs=[]; p.dash_urls=[]
    p.on("pageerror",lambda e:p.errs.append(str(e))); p.on("console",lambda m:p.errs.append(m.text) if (m.type=="error" and "404" not in m.text) else None)
    def route(r):
        u=r.request.url
        if u.endswith("/index.html"): r.fulfill(body=HTML,content_type="text/html")
        elif u.endswith("/api/options"): r.fulfill(json=opts or OPTIONS)
        elif "/api/events" in u: r.fulfill(json={"events":[]})
        elif "/api/dashboard" in u:
            p.dash_urls.append(u); q=dict(urllib.parse.parse_qsl(urllib.parse.urlparse(u).query)); dd=dash(int(q.get("year",2026)),int(q.get("month",10)),q.get("period","month")); dd["meta"]=dict(dd["meta"]); dd["meta"]["plan_from"]=int(q.get("plan_from",1)) if not getattr(p,"old_server",False) else None; r.fulfill(json=dd)
        elif "/api/ledger" in u: r.fulfill(json={"entries":entries,"total":len(entries),"has_more":False,"summary":{}})
        elif "/api/calendar" in u: r.fulfill(body='{"year":2026,"month":12,"today":"2026-12-12","firstWeekday":2,"daysInMonth":31,"days":[],"totals":{"income":0,"expense":0,"entries":0}}', content_type="application/json")
        elif "/api/registry" in u: r.fulfill(json={"rows":[],"today":"2026-12-16"})
        elif "fonts.g" in u: r.fulfill(body="",content_type="text/css")
        elif "/logos/" in u: r.fulfill(status=404,body="")
        elif "telegram.org" in u: r.fulfill(body="",content_type="text/javascript")
        else: r.continue_()
    p.route("**/*",route); p.goto(URL); p.wait_for_selector("#dash-now .card"); p.wait_for_timeout(500); return p
def lum(c):
    r,g,b_=[int(x)/255 for x in c.replace("rgb(","").replace(")","").split(",")[:3]]
    f=lambda v: v/12.92 if v<=0.03928 else ((v+0.055)/1.055)**2.4
    return 0.2126*f(r)+0.7152*f(g)+0.0722*f(b_)
def ratio(a,c):
    la,lc=lum(a),lum(c); hi,lo=max(la,lc),min(la,lc); return (hi+0.05)/(lo+0.05)
with sync_playwright() as pw:
    b=pw.chromium.launch()
    # ---- 1. By person
    p=build(TAGGED+UNTAG)
    rows=p.evaluate("[...document.querySelectorAll('#dash-person-rows .prow')].map(r=>[r.querySelector('.pname').textContent, r.querySelector('.pamount').textContent, r.querySelector('.pmeta').textContent])")
    names=[r[0] for r in rows]
    check("By person lists the tagged people and one Not tagged row", names==["Dheny","Livia","Not tagged"], rows)
    amt=lambda n: [r[1] for r in rows if r[0]==n][0]
    check("Dheny = 100k alone + half of the shared 200k = 200k", "200" in amt("Dheny") and "000" in amt("Dheny"), amt("Dheny"))
    check("Livia = half of the shared entry only = 100k", "100" in amt("Livia"), amt("Livia"))
    check("the untagged 300k is NOT split between people", "300" in amt("Not tagged"), amt("Not tagged"))
    check("Not tagged says how many entries", "1 entry has no" in [r[2] for r in rows if r[0]=="Not tagged"][0], rows[-1])
    check("the percentages are of tagged spending", "of tagged spending" in rows[0][2], rows[0])
    p.click("#dash-person-rows .prow >> text=Not tagged"); p.wait_for_selector("#view-drill:not([hidden])"); p.wait_for_function("document.querySelectorAll('#drill-list .entry').length===1")
    check("Not tagged opens exactly the untagged entry", p.evaluate("document.querySelector('#drill-list .entry .ehead .t').textContent")=="nobody ticked")
    p=build(UNTAG)
    rows=p.evaluate("[...document.querySelectorAll('#dash-person-rows .prow .pname')].map(r=>r.textContent)")
    check("when nothing is tagged, no person gets a made-up share", rows==["Not tagged"], rows)
    p=build([])
    check("no entries at all: no By person section", p.evaluate("document.getElementById('dash-person-section').hidden"))
    # ---- 2. Back button
    for scheme in ("light","dark"):
        p=build(TAGGED, scheme=scheme); p.click("#dash-donut-exp .lrow >> text=Obligations"); p.wait_for_selector("#view-drill:not([hidden])")
        st=p.evaluate("(()=>{const b=document.getElementById('drill-back'), s=getComputedStyle(b), r=b.getBoundingClientRect(); return {bg:s.backgroundColor, fg:s.color, w:r.width, h:r.height, fits:b.scrollWidth<=b.clientWidth+1}})()")
        check("Back is readable in %s mode (contrast >= 4.5)"%scheme, ratio(st["bg"],st["fg"])>=4.5, (st, round(ratio(st["bg"],st["fg"]),1)))
        check("Back stands out from the page in %s mode (contrast >= 3 with the background)"%scheme, ratio(st["bg"], p.evaluate("getComputedStyle(document.body).backgroundColor"))>=3, st)
        check("Back is one line, wide enough for its label (%s)"%scheme, st["w"]>=80 and st["h"]<=56 and st["fits"], st)
    # ---- 3. Account chips: four most used, the rest behind a button
    o=dict(OPTIONS); o["accounts"]=[{"id":i,"name":n,"currency":"IDR","account_type":"spending","show_in_expense_form":True} for i,n in [(1,"Jago"),(2,"Cash"),(3,"Gopay"),(4,"Bank BSI"),(5,"Bank DBS"),(6,"Shopeepay"),(7,"Livia_Duit_temporary")]]
    o["recent"]=[{"id":i,"category_id":13,"subcategory_id":50,"account_id":a,"tags":[]} for i,a in enumerate([5,5,5,6,6,3,3,1,2],1)]
    o["last_account_id"]=5
    p=build([],opts=o)
    p.click("#mode-txn"); p.wait_for_selector("#account-chips .chip")
    chips=lambda: p.evaluate("[...document.querySelectorAll('#account-chips .chip')].map(c=>c.textContent)")
    check("the form shows the four most used accounts and a +3 more button", chips()==["Jago","Gopay","Bank DBS","Shopeepay","+3 more"], chips())
    check("the last used account is selected", p.evaluate("document.querySelector('#account-chips .chip.on').textContent")=="Bank DBS")
    p.click("#account-chips .chip.more"); 
    check("+3 more reveals every account and offers Show less", len(chips())==8 and chips()[-1]=="Show less", chips())
    p.click("#account-chips .chip.more")
    check("Show less folds the list again", chips()==["Jago","Gopay","Bank DBS","Shopeepay","+3 more"], chips())
    p.click("#account-chips .chip.more")
    p.click("#account-chips .chip >> text=Cash")
    check("choosing a tucked-away account selects it and tucks the rest away again", p.input_value("#account")=="2" and "Cash" in chips() and "+3 more" in chips() or "+2 more" in chips(), chips())
    check("and the selection is visible", p.evaluate("document.querySelector('#account-chips .chip.on').textContent")=="Cash")
    check("chips are at least 44px tall", p.evaluate("[...document.querySelectorAll('#account-chips .chip')].every(c=>c.getBoundingClientRect().height>=44)"))
    check("no sideways scrolling with the extra chips", not p.evaluate("document.documentElement.scrollWidth>innerWidth"))
    p2=build([])  # default fixture has only two accounts
    p2.click("#mode-txn"); p2.wait_for_selector("#account-chips .chip")
    check("with four accounts or fewer there is no +more button", p2.evaluate("document.querySelector('#account-chips .chip.more')")is None)
    # ---- 5. "Plan from Sep 2026"
    p=build(TAGGED)
    first=p.dash_urls[0]
    check("2026 requests ask for the plan from September", "plan_from=9" in first, first)
    p.click("#dt-budget"); p.wait_for_selector("#records-toggle")
    pos=p.evaluate("(()=>{const t=document.getElementById('records-toggle'), h=[...document.querySelectorAll('#dp-budget h2')].find(x=>x.textContent==='Spending against plan'); return !!(t.compareDocumentPosition(h) & Node.DOCUMENT_POSITION_FOLLOWING)})()")
    check("the plan switch is at the top of Budget, above the numbers it changes", pos)
    check("it says what it does", "Plan from Sep 2026" in p.inner_text("#records-toggle") and "Full-year plan" in p.inner_text("#records-toggle") and "counts as zero" in p.inner_text("#plan-from-note"), p.inner_text("#plan-from-note"))
    n=len(p.dash_urls); p.click("#records-toggle button[data-v=full]"); p.wait_for_function("window.__x=1") ; p.wait_for_timeout(600)
    check("switching to the full-year plan loads the dashboard again with plan_from=1", len(p.dash_urls)>n and "plan_from=1" in p.dash_urls[-1], p.dash_urls[-1])
    check("the note changes", "whole 2026 plan" in p.inner_text("#plan-from-note"), p.inner_text("#plan-from-note"))
    n=len(p.dash_urls); p.click("#records-toggle button[data-v=clip]"); p.wait_for_timeout(600)
    check("and back to Sep 2026", "plan_from=9" in p.dash_urls[-1] and "counts as zero" in p.inner_text("#plan-from-note"), p.dash_urls[-1])
    check("the Year to date heading matches the saved choice as soon as the page opens", p.inner_text("#ytd-heading")=="Year to date · since Sep 2026", p.inner_text("#ytd-heading"))
    # the year-to-date chart starts from zero at the end of August
    p.click("#records-toggle button[data-v=clip]"); p.wait_for_timeout(500)
    info=p.evaluate("(()=>{const svg=document.querySelector('#dash-ytd svg'); const paths=[...svg.querySelectorAll('path')]; const labels=[...svg.querySelectorAll('text')].map(t=>t.textContent); return {labels, plan:paths[0].getAttribute('d').slice(0,16), act:paths[1]?paths[1].getAttribute('d').slice(0,16):''}})()")
    check("the chart's first label is Aug, then the months since", info["labels"][0]=="Aug" and info["labels"][-1]=="Dec", info)
    check("plan and actual both start on the zero line", info["plan"].startswith("M8.0 146.0") and info["act"].startswith("M8.0 146.0"), info)
    check("a server that echoes plan_from shows no warning", "Not applied" not in p.inner_text("#plan-from-note"), p.inner_text("#plan-from-note"))
    p.click("#records-toggle button[data-v=full]"); p.wait_for_timeout(500)
    info=p.evaluate("[...document.querySelectorAll('#dash-ytd svg text')].map(t=>t.textContent)")
    check("the full-year chart still starts in January", info[0]=="Jan", info)
    # an old server (no plan_from in the answer): say so instead of silently showing the wrong plan
    p.old_server=True; p.click("#records-toggle button[data-v=clip]"); p.wait_for_timeout(600)
    check("an out-of-date server is called out in the note", "Not applied" in p.inner_text("#plan-from-note") and "dashboard.js" in p.inner_text("#plan-from-note"), p.inner_text("#plan-from-note"))
    check("no console errors", not p.errs, p.errs[:3])
    b.close()
print(f"\n{sum(res)} passed, {len(res)-sum(res)} failed")
sys.exit(0 if all(res) else 1)
