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
import urllib.parse, datetime
N=250
def make_entries(year, month):
    out=[]
    for i in range(1,N+1):
        e=dict(E_FUN); acc={1:(1,"Jago"),2:(2,"Cash"),3:(3,"Gopay"),0:(4,"Bank BSI")}[i%4]
        e.update({"key":"e%d-%d-%d"%(year,month,i),"id":i+1000*month,"txn_no":"%02d%02d%04d"%(year%100,month,i),"date":"%04d-%02d-%02d"%(year,month,1+(i%27)),"time":"%02d:%02d"%(8+(i%12),i%60),
                  "account_id":acc[0],"account":acc[1],"amount":1000*i,"description":("item %d"%i) if i%7 else "","used_by_ids":[] if i%5==0 else [1],"kind":"expense","tags":[]})
        out.append(e)
    return out
def page4(b,w=375,h=700):
    ctx=b.new_context(viewport={"width":w,"height":h}); ctx.add_init_script(stub().replace("start_param:'dashboard'","start_param:''")); p=ctx.new_page()
    p.errs=[]; p.led=[]; p.deleted=[]
    p.on("pageerror",lambda e:p.errs.append(str(e))); p.on("console",lambda m:p.errs.append(m.text) if (m.type=="error" and "404" not in m.text) else None)
    p.on("dialog",lambda d:d.accept())
    o=dict(OPTIONS); o["accounts"]=[{"id":i,"name":n,"currency":"IDR","account_type":"spending","show_in_expense_form":True} for i,n in [(1,"Jago"),(2,"Cash"),(3,"Gopay"),(4,"Bank BSI"),(5,"Bank DBS"),(6,"Shopeepay"),(7,"Livia_Duit_temporary")]]
    o["recent"]=[{"id":i,"category_id":13,"subcategory_id":50,"account_id":a,"tags":[]} for i,a in enumerate([3,3,3,1,1,2,2,4,5],1)]
    def route(r):
        u=r.request.url
        if u.endswith("/index.html"): r.fulfill(body=HTML,content_type="text/html")
        elif u.endswith("/api/options"): r.fulfill(json=o)
        elif "/api/events" in u: r.fulfill(json={"events":[]})
        elif "/api/dashboard" in u or "/api/calendar" in u: r.fulfill(status=404,json={"error":"x"})
        elif "/api/expenses?id=" in u and r.request.method=="DELETE": p.deleted.append(u.split("id=")[1]); p.gone=getattr(p,"gone",set())|{int(u.split("id=")[1])}; r.fulfill(json={"ok":True})
        elif "/api/ledger" in u:
            q=dict(urllib.parse.parse_qsl(urllib.parse.urlparse(u).query)); p.led.append(q)
            y,m=int(q["year"]),int(q["month"]); rows=[e for e in make_entries(y,m) if e["id"] not in getattr(p,"gone",set())]
            if q.get("account_id"): rows=[e for e in rows if e["account_id"]==int(q["account_id"])]
            if q.get("flag")=="untagged": rows=[e for e in rows if not e["used_by_ids"]]
            if q.get("flag")=="noremarks": rows=[e for e in rows if not e["description"].strip()]
            if q.get("q"): rows=[e for e in rows if q["q"].lower() in e["description"].lower()]
            rows.sort(key=lambda e:(e["date"],e["time"]),reverse=True)
            off,lim=int(q.get("offset",0)),int(q.get("limit",100))
            r.fulfill(json={"entries":rows[off:off+lim],"total":len(rows),"has_more":off+lim<len(rows),"summary":{"count":len(rows),"income":0,"expense":sum(e["amount"] for e in rows),"repayments":0,"transfers":0}})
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
def opens(p): p.click("#mode-ledger"); p.wait_for_selector("#ld-list .entry")
cnt=lambda p: p.evaluate("document.querySelectorAll('#ld-list .entry').length")
with sync_playwright() as pw:
    b=pw.chromium.launch(); p=page4(b); opens(p)
    # ---- 2. the top of the screen
    top=p.evaluate("document.querySelector('#ld-list .entry').getBoundingClientRect().top")
    check("the first entry starts higher up the screen (was about 420px down)", top<340, top)
    row=p.evaluate("(()=>{const a=document.getElementById('ld-q').getBoundingClientRect(), b=document.getElementById('ld-filter-btn').getBoundingClientRect(); return [Math.round(a.top),Math.round(b.top),Math.round(b.left-a.right)]})()")
    check("search and Filters sit on one row", abs(row[0]-row[1])<=6, row)
    check("the filter panel is closed to begin with", p.evaluate("document.getElementById('ld-panel').hidden"))
    check("the Jago statement link moved below the list", p.evaluate("document.getElementById('ld-stmt').getBoundingClientRect().top > document.getElementById('ld-more').getBoundingClientRect().top - 5 && document.getElementById('ld-stmt').compareDocumentPosition(document.getElementById('ld-list')) & Node.DOCUMENT_POSITION_PRECEDING"))
    # ---- account chips
    p.click("#ld-filter-btn"); p.wait_for_selector("#ld-panel:not([hidden])")
    chips=lambda: p.evaluate("[...document.querySelectorAll('#ld-acc-chips .chip')].map(c=>c.textContent)")
    check("the panel shows All, the four most used accounts and +3 more", chips()==["All","Jago","Cash","Gopay","Bank BSI","+3 more"], chips())
    check("All is selected to begin with", p.evaluate("document.querySelector('#ld-acc-chips .chip[aria-pressed=true]').textContent")=="All")
    p.click("#ld-acc-chips .chip >> text=Gopay"); p.wait_for_function("document.getElementById('ld-summary').textContent.includes('Gopay')")
    check("choosing an account asks the server for it", p.led[-1].get("account_id")=="3", p.led[-1])
    check("every entry shown is on that account", p.evaluate("[...document.querySelectorAll('#ld-list .entry .m')].every(m=>m.textContent.includes('Gopay'))"))
    check("the Filters button shows how many filters are on", p.inner_text("#ld-filter-btn")=="Filters · 1", p.inner_text("#ld-filter-btn"))
    p.click("#ld-acc-chips .chip.more"); p.click("#ld-acc-chips .chip >> text=Shopeepay"); p.wait_for_function("document.getElementById('ld-summary').textContent.includes('Shopeepay')")
    check("an account from behind +more can be chosen and stays visible", "Shopeepay" in chips() and p.led[-1].get("account_id")=="6", chips())
    p.click("#ld-acc-chips .chip >> text=All"); p.wait_for_function("!document.getElementById('ld-summary').textContent.includes('Shopeepay')")
    check("All clears the account filter", "account_id" not in p.led[-1] and p.inner_text("#ld-filter-btn")=="Filters")
    # ---- 5. quick filters
    p.click("#ld-flags .chip >> text=Not tagged"); p.wait_for_function("document.getElementById('ld-summary').textContent.includes('not tagged')")
    check("Not tagged asks the server for untagged spending", p.led[-1].get("flag")=="untagged", p.led[-1])
    check("the summary counts them (50 of 250)", p.inner_text("#ld-summary").startswith("50 entries"), p.inner_text("#ld-summary"))
    check("none of the entries shown has a Used by line", p.evaluate("(()=>{document.querySelectorAll('#ld-list .ehead').forEach(h=>h.click()); return ![...document.querySelectorAll('#ld-list .edetail')].some(d=>d.textContent.includes('Used by'))})()"))
    p.click("#ld-flags .chip >> text=No remarks"); p.wait_for_function("document.getElementById('ld-summary').textContent.includes('no remarks')")
    check("No remarks replaces it (one at a time)", p.led[-1].get("flag")=="noremarks" and p.inner_text("#ld-summary").startswith("35 entries"), (p.led[-1], p.inner_text("#ld-summary")))
    p.click("#ld-flags .chip >> text=No remarks"); p.wait_for_function("!document.getElementById('ld-summary').textContent.includes('no remarks')")
    check("tapping it again clears it", "flag" not in p.led[-1])
    check("chips and buttons are at least 44px tall", p.evaluate("[...document.querySelectorAll('#ld-panel .chip, #ld-filter-btn')].every(c=>c.getBoundingClientRect().height>=44)"))
    p.click("#ld-filter-btn")
    # ---- 4. endless list
    check("100 entries to begin with", cnt(p)==100, cnt(p))
    p.evaluate("window.scrollTo(0, document.documentElement.scrollHeight)"); p.wait_for_function("document.querySelectorAll('#ld-list .entry').length>=200", timeout=6000)
    check("scrolling to the end loads the next 100 by itself", cnt(p)>=200, cnt(p))
    p.evaluate("window.scrollTo(0, document.documentElement.scrollHeight)"); p.wait_for_function("document.querySelectorAll('#ld-list .entry').length===250", timeout=6000)
    check("and the rest", cnt(p)==250 and p.evaluate("document.getElementById('ld-more').hidden"), cnt(p))
    offs=[q.get("offset") for q in p.led if q.get("offset") is not None]
    check("each page was asked for once (no double loading)", len(offs)==len(set((q.get("offset"),q.get("month"),q.get("flag"),q.get("account_id")) for q in p.led if q.get("offset") not in (None,"0"))) + p.led.count(None) + sum(1 for q in p.led if q.get("offset")=="0") , offs)
    # ---- 1. stay in place
    p.click("#ld-list .ehead >> nth=225"); p.click("#ld-list .edetail:not([hidden]) >> text=Edit"); p.wait_for_selector("#cancel-edit:not([hidden])")
    saved=p.evaluate("ldRestoreY")
    p.click("#cancel-edit"); p.wait_for_selector("#ld-list .entry"); p.wait_for_timeout(1500)
    mx=p.evaluate("document.documentElement.scrollHeight-innerHeight"); y=p.evaluate("window.scrollY")
    check("after cancelling an edit you are back where you were (deep in the list)", saved>8000 and abs(y-min(saved,mx))<=4, (y,saved,mx))
    check("even though the list had to load more pages to get there", cnt(p)>100, cnt(p))
    p.evaluate("window.scrollTo(0, 1500)"); p.wait_for_timeout(300)
    n0=cnt(p); p.click("#ld-list .ehead >> nth=12"); y1=p.evaluate("window.scrollY"); p.click("#ld-list .edetail:not([hidden]) >> text=Delete")
    p.wait_for_function("document.querySelectorAll('#ld-list .entry').length<%d"%(n0+1)); p.wait_for_timeout(1200)
    check("deleting sent the DELETE and the entry is gone", len(p.deleted)==1)
    check("and you stay in the same place in the list", abs(p.evaluate("window.scrollY")-y1)<=40, (p.evaluate("window.scrollY"),y1))
    # ---- 3. month controls
    p.evaluate("window.scrollTo(0, 800)"); p.wait_for_timeout(300)
    r=p.evaluate("(()=>{const bar=document.getElementById('ld-sticky'); const k=[...bar.children].filter(x=>!x.hidden).map(x=>x.getBoundingClientRect()); return {hidden:bar.hidden, maxRight:Math.max(...k.map(x=>x.right)), label:k[1].width}})()")
    check("a month bar shows once you have scrolled away from the month control, and fits the screen", not r["hidden"] and r["maxRight"]<=376 and r["label"]>100, r)
    check("this is the current month, so there is no This month button yet", p.evaluate("document.getElementById('ls-today').hidden"))
    m0=p.inner_text("#ld-month"); p.click("#ls-prev"); p.wait_for_timeout(700)
    check("the month bar changes month", p.inner_text("#ld-month")!=m0 and int(p.led[-1]["month"])!=0, (m0,p.inner_text("#ld-month")))
    check("This month appears when you are not in the current month", p.evaluate("!document.getElementById('ld-today').hidden"))
    p.click("#ld-today"); p.wait_for_timeout(700)
    check("This month jumps back", p.inner_text("#ld-month")==m0 and p.evaluate("document.getElementById('ld-today').hidden"))
    p.evaluate("window.scrollTo(0,0)"); p.wait_for_timeout(300)
    p.evaluate(SWIPE, ["#ld-list .ehead", 120, 4]); p.wait_for_timeout(700)
    check("swiping right (even starting on an entry) goes to the previous month", p.inner_text("#ld-month")!=m0, p.inner_text("#ld-month"))
    p.evaluate(SWIPE, ["#ld-list .ehead", -120, 4]); p.wait_for_timeout(700)
    check("swiping left goes forward", p.inner_text("#ld-month")==m0)
    p.evaluate(SWIPE, ["#ld-list .ehead", -120, 4]); p.wait_for_timeout(500)
    check("swiping forward from the current month does nothing", p.inner_text("#ld-month")==m0)
    p.evaluate(SWIPE, ["#ld-list .ehead", 120, 320]); p.wait_for_timeout(400)
    check("a mostly vertical swipe is ignored", p.inner_text("#ld-month")==m0)
    p.evaluate(SWIPE, ["#ld-type button", 120, 4]); p.wait_for_timeout(400)
    check("a swipe that starts on a button is ignored", p.inner_text("#ld-month")==m0)
    check("no sideways scrolling", not p.evaluate("document.documentElement.scrollWidth>innerWidth"))
    check("no console errors", not p.errs, p.errs[:3])
    b.close()
print(f"\n{sum(res)} passed, {len(res)-sum(res)} failed")
sys.exit(0 if all(res) else 1)
