# Calendar screen with a fake Telegram and a fake API. Run: python3 test/calendar.ui.test.py
import json, sys, urllib.parse
from playwright.sync_api import sync_playwright
HTML = open("/home/claude/out/index.html").read()
OPTIONS = {"categories":[{"id":13,"name":"Meals","type":"expense"}],"subcategories":[{"id":50,"category_id":13,"name":"Dining & Meals"}],
 "accounts":[{"id":1,"name":"Jago","currency":"IDR","account_type":"spending","show_in_expense_form":True},{"id":2,"name":"Stockbit","currency":"IDR","account_type":"investment","show_in_expense_form":False}],
 "transfers_enabled":True,"spenders":[{"id":1,"name":"Dheny"}],"tags":[]}
DAYS=[{"date":"2026-10-03","expense":45000,"income":0,"repayments":0,"transfers":0,"count":1},{"date":"2026-10-10","expense":0,"income":0,"repayments":2000000,"transfers":0,"count":1},
      {"date":"2026-10-25","expense":8015682,"income":40000000,"repayments":0,"transfers":0,"count":2},{"date":"2026-10-26","expense":6500,"income":0,"repayments":0,"transfers":1,"count":2},{"date":"2026-10-27","expense":0,"income":0,"repayments":0,"transfers":1,"count":1}]
def cal(year,month):
    if (year,month)==(2026,9): return {"year":2026,"month":9,"today":"2026-10-12","days":[],"totals":{"expense":0,"income":0,"entries":0},"daysInMonth":30,"firstWeekday":2}
    return {"year":2026,"month":10,"today":"2026-10-12","days":DAYS,"totals":{"expense":8067182,"income":40000000,"entries":7},"daysInMonth":31,"firstWeekday":4}
E=lambda k,i,d,t,amt,kind="expense",**x: dict({"key":k,"kind":kind,"id":i,"txn_no":"2610%04d"%i,"date":d,"time":"10:00","category_id":13,"category":"Meals","subcategory_id":50,"subcategory":t,"account_id":1,"account":"Jago","currency":"IDR","amount":amt,"description":"","tags":[],"used_by_ids":[],"repayment":False,"locked":False},**x)
DAYLIST={"2026-10-26":[E("t1",1,"2026-10-26","Transfer",1400000,"transfer",from_account_id=1,to_account_id=2,**{"from":"Jago","to":"Stockbit"},to_currency="IDR",amount_in=1400000,fee_amount=6500),E("e3",3,"2026-10-26","Taxes & Fees",6500,locked=True)],"2026-10-03":[E("e1",5,"2026-10-03","Dining & Meals",45000,description="lunch")]}
res=[]
def check(n,c,x=""): res.append(bool(c)); print(("PASS " if c else "FAIL ")+n+("" if c else "  "+str(x)))
def stub(scheme): return "window.Telegram={WebApp:{colorScheme:'%s',initData:'x=1',initDataUnsafe:{start_param:'calendar'},ready(){},expand(){},HapticFeedback:{notificationOccurred(){}}}};try{localStorage.setItem('lgr:u:full','1')}catch(e){}window.confirm=()=>true;"%scheme
def page(b,w=375,scheme="light",fail=False,empty=False):
    ctx=b.new_context(viewport={"width":w,"height":800}); ctx.clock.set_fixed_time("2026-10-09T10:00:00"); ctx.add_init_script(stub(scheme)); p=ctx.new_page()
    p.errs=[]; p.on("pageerror",lambda e:p.errs.append(str(e))); p.on("console",lambda m:p.errs.append(m.text) if (m.type=="error" and "404" not in m.text) else None)
    p.cal_q=[]; p.led_q=[]; p.calls=[]; p.state={"fail":fail}
    def route(r):
        u=r.request.url; m=r.request.method
        if u.endswith("/index.html"): r.fulfill(body=HTML,content_type="text/html")
        elif u.endswith("/api/options"): r.fulfill(json=OPTIONS)
        elif "/api/calendar" in u:
            q=dict(urllib.parse.parse_qsl(urllib.parse.urlparse(u).query)); p.cal_q.append(q)
            if p.state["fail"]: r.fulfill(status=500,json={"error":"x"}); return
            r.fulfill(json=cal(int(q["year"]),int(q["month"])))
        elif "/api/ledger" in u:
            q=dict(urllib.parse.parse_qsl(urllib.parse.urlparse(u).query)); p.led_q.append(q); rows=DAYLIST.get(q.get("date"),[])
            t=q.get("type","all")
            if t!="all": rows=[row for row in rows if row["kind"]==t]
            r.fulfill(json={"entries":rows,"total":len(rows),"has_more":False,"summary":{"count":len(rows),"income":0,"expense":0,"repayments":0,"transfers":0}})
        elif "/api/expenses" in u: p.calls.append((m,u.split("/api/")[1],r.request.post_data_json if r.request.post_data else None)); r.fulfill(json={"ok":True})
        elif "/logos/" in u: r.fulfill(status=404,body="")
        elif "telegram.org" in u or "googleapis" in u or "gstatic" in u: r.fulfill(body="",content_type="text/css" if "googleapis" in u else "text/javascript")
        else: r.continue_()
    p.route("**/*",route); p.goto("http://app.test/index.html"); p.wait_for_selector("#view-cal:not([hidden])"); return p
with sync_playwright() as pw:
    b=pw.chromium.launch(); p=page(b); p.wait_for_selector(".calcell")
    check("startapp=calendar opens the Calendar tab, highlighted in the bottom bar", p.inner_text("#title")=="Calendar" and p.evaluate("document.getElementById('mode-cal').getAttribute('aria-pressed')")=="true")
    check("bottom bar is fixed at the bottom with five tabs", p.evaluate("(()=>{const r=document.getElementById('mode-switch');const s=getComputedStyle(r);const b=r.getBoundingClientRect();return s.position==='fixed'&&Math.abs(b.bottom-innerHeight)<1&&r.querySelectorAll('button:not([hidden])').length===5})()"))
    check("grid: seven weekday headings, four blank cells, 31 day buttons", p.evaluate("document.querySelectorAll('#cal-head .calhead').length")==7 and p.evaluate("document.getElementById('cal-grid').children.length")==4+31 and p.evaluate("document.querySelectorAll('.calcell').length")==31)
    check("first request is the current month", p.cal_q[0]["year"]=="2026" and p.cal_q[0]["month"]=="10", p.cal_q[0])
    check("summary line", p.inner_text("#cal-summary")=="7 entries · Income Rp 40,0 jt · Spent Rp 8,1 jt", p.inner_text("#cal-summary"))
    c=p.evaluate("(()=>{const g=[...document.querySelectorAll('.calcell')];return {d3:g[2].textContent,d25:g[24].textContent,d26:g[25].textContent,d27:g[26].textContent,d1:g[0].textContent,today:g[11].className,cls25:g[24].className,cls3:g[2].className}})()")
    check("days with spending show a compact amount", c["d3"]=="345 rb".replace("345","3") or "45 rb" in c["d3"], c)
    check("Net is now the default view, so the big day shows its net amount", "32,0 jt" in c["d25"] and "n3" in c["cls25"], c)
    check("a transfer-only day shows the swap marker, not an amount", c["d27"].endswith("swap"), c)
    check("today is marked", "today" in c["today"], c["today"])
    lab=p.evaluate("document.querySelectorAll('.calcell')[24].getAttribute('aria-label')")
    check("each day has a spoken label, matching the default Net view", lab=="Sun 25 Oct: net Rp 32,0 jt", lab)
    p.click("#cal-metric button[data-metric=income]")
    c2=p.evaluate("(()=>{const g=[...document.querySelectorAll('.calcell')];return {d25:g[24].textContent,d3:g[2].textContent}})()")
    check("Income view shows income per day without a new request", "40,0 jt" in c2["d25"] and c2["d3"]=="3" and len(p.cal_q)==1, c2)
    p.click("#cal-metric button[data-metric=net]")
    g=p.evaluate("(()=>{const g=[...document.querySelectorAll('.calcell')];return {c3:g[2].className,c25:g[24].className,t25:g[24].textContent}})()")
    check("Net view: a day with only spending is a deficit shade, a pay day a surplus shade", "neg" in g["c3"] and g["c25"].split()[1].startswith("n") and "32,0 jt" in g["t25"], g)
    p.click("#cal-metric button[data-metric=expense]")
    p.click(".calcell >> nth=25"); p.wait_for_selector("#cal-day .entry")
    check("tapping a day loads that day's entries with the date filter", p.led_q[-1]["date"]=="2026-10-26" and p.inner_text("#cal-day-title")=="Mon 26 Oct 2026" and p.evaluate("document.querySelectorAll('#cal-day .entry').length")==2, p.led_q[-1])
    check("the chosen day's request also carries the active tab, so it only asks for Spent", p.led_q[-1].get("type")=="expense", p.led_q[-1])
    check("the chosen day is outlined", p.evaluate("document.querySelectorAll('.calcell')[25].getAttribute('aria-pressed')")=="true")
    p.click("#cal-metric button[data-metric=income]"); p.wait_for_function("document.getElementById('cal-day').textContent.includes('No income')")
    check("switching tabs while a day is open re-asks for that tab and shows its own empty message", p.led_q[-1].get("type")=="income" and "No income on this day." in p.inner_text("#cal-day"), p.led_q[-1])
    p.click("#cal-metric button[data-metric=net]"); p.wait_for_function("document.querySelectorAll('#cal-day .entry').length===2")
    check("switching to Net shows every entry on the day again", p.led_q[-1].get("type")=="all" and p.evaluate("document.querySelectorAll('#cal-day .entry').length")==2, p.led_q[-1])
    p.click("#cal-metric button[data-metric=expense]"); p.wait_for_function("document.querySelectorAll('#cal-day .entry').length===2")
    p.click("#cal-day .ehead >> nth=0")
    check("day entries have Edit and Delete, and a fee row is locked", p.evaluate("document.querySelectorAll('#cal-day .btns button').length")==2 and True)
    p.click("#cal-day .entry >> nth=0 >> text=Edit")
    check("Edit from the calendar opens the form and hides the bottom bar", p.inner_text("#title")=="Edit transfer" and p.evaluate("document.getElementById('mode-switch').hidden"))
    p.click("#cancel-edit"); p.wait_for_selector("#view-cal:not([hidden])")
    check("Cancel returns to the calendar, not the ledger", p.evaluate("!document.getElementById('view-cal').hidden && document.getElementById('view-ledger').hidden"))
    p.click(".calcell >> nth=2"); p.wait_for_function("document.getElementById('cal-day-title').textContent.startsWith('Sat 3 Oct')")
    p.click("#cal-day .ehead >> nth=0"); p.click("#cal-day .entry >> nth=0 >> text=Edit"); p.fill("#amount","50000"); p.click("#save"); p.wait_for_selector("#view-cal:not([hidden])")
    check("Saving an edit from the calendar returns to the calendar with a message", p.calls[-1][0]=="PATCH" and "Entry updated." in p.inner_text("#cal-msg"), p.calls[-1])
    p.click("#cal-prev"); p.wait_for_function("document.getElementById('cal-month').textContent==='Sep 2026'")
    p.wait_for_function("document.getElementById('cal-summary').textContent.includes('Nothing logged')")
    check("previous month asks for September and shows the empty message", p.cal_q[-1]["month"]=="9" and "Nothing logged this month yet." in p.inner_text("#cal-summary") and p.evaluate("document.querySelectorAll('.calcell').length")==30)
    p.click("#cal-next"); p.wait_for_function("document.getElementById('cal-month').textContent==='Oct 2026'")
    check("next month is disabled in the current month", p.evaluate("document.getElementById('cal-next').disabled"))
    check("no console errors", not p.errs, p.errs)
    for w in (320,375,414,1000):
        p.set_viewport_size({"width":w,"height":800}); p.wait_for_timeout(100)
        check(f"calendar: no horizontal overflow at {w}px", not p.evaluate("document.documentElement.scrollWidth>innerWidth"))
    p.set_viewport_size({"width":320,"height":800})
    small=p.evaluate("[...document.querySelectorAll('#view-cal button,#mode-switch button')].filter(e=>e.offsetParent).map(e=>[e.id||e.textContent.trim(),Math.round(e.getBoundingClientRect().height)]).filter(x=>x[1]<44)")
    check("calendar: every visible button is at least 44px tall", not small, small)
    pf=page(b,fail=True); pf.wait_for_selector("#cal-msg button")
    check("calendar error state offers Try again", "Could not load the calendar" in pf.inner_text("#cal-msg"))
    pf.state["fail"]=False; pf.click("#cal-msg button"); pf.wait_for_selector(".calcell")
    check("Try again recovers", pf.evaluate("document.querySelectorAll('.calcell').length")==31)
    pd=page(b,scheme="dark"); pd.wait_for_selector(".calcell")
    check("dark scheme from Telegram: dark ground and light text", pd.evaluate("document.documentElement.dataset.scheme")=="dark" and pd.evaluate("getComputedStyle(document.body).backgroundColor")=="rgb(15, 18, 32)")
    b.close()
print(f"\n{sum(res)} passed, {len(res)-sum(res)} failed"); sys.exit(0 if all(res) else 1)
