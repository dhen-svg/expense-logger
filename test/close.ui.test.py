# Close tab: checklist, ticks, closing gate, reopening and report buttons. Run: python3 test/close.ui.test.py
import json, sys, urllib.parse, copy
from playwright.sync_api import sync_playwright
HTML = open("/home/claude/out/index.html").read()
OPTIONS = {"categories":[{"id":1,"name":"Active Income","type":"income"},{"id":13,"name":"Meals","type":"expense"}],"subcategories":[{"id":17,"category_id":1,"name":"Routine Base Pay"},{"id":50,"category_id":13,"name":"Dining & Meals"}],
 "accounts":[{"id":1,"name":"Jago","currency":"IDR","account_type":"spending","show_in_expense_form":True}],"transfers_enabled":True,"spenders":[{"id":1,"name":"Dheny"}],"tags":[]}
MANUAL=[{"id":f"m{i}","title":t,"done":False} for i,t in enumerate(["I logged every cash and e-wallet payment of the month","The payslip entries match the real payslip","My partner's entries are reviewed","Refunds and loans paid back are recorded","The balances in the snapshot match my apps","The USD rate used is the JISDOR rate","I wrote a reason for the biggest plan deviations"],1)]
def base():
    checks=[{"id":"entries","title":"Entries are logged","state":"pass","detail":"7 entries on 5 days","blocking":True,"fix":""},
     {"id":"gaps","title":"Days with no entries","state":"warn","detail":"No entries on 1, 2, 4","blocking":False,"fix":"Check whether those days really had no spending."},
     {"id":"recon","title":"Spending accounts reconcile","state":"fail","detail":"Jago differs by Rp 25.000","blocking":True,"fix":"A difference means a missing or wrong entry. Fix it in the logger, not in the snapshot."},
     {"id":"valued","title":"Every row is valued on the snapshot date","state":"skip","detail":"Needs the month-end snapshot","blocking":True,"fix":""}]
    recon={"opening_date":"2026-10-07","closing_date":"2026-10-31","from":"2026-10-08","to":"2026-10-31","rows":[
      {"account":"Jago","currency":"IDR","type":"spending","strict":True,"opening":20000000,"inflow":50000000,"outflow":16902182,"expected":53097818,"closing":53122818,"diff":25000,"state":"fail"},
      {"account":"DBS USD Account","currency":"USD","type":"savings","strict":False,"opening":5000,"inflow":100,"outflow":0,"expected":5100,"closing":5100,"diff":0,"state":"info"}]}
    return {"year":2026,"month":10,"label":"Oct 2026","available":True,"status":"open","closed_at":None,"closed_by":None,"notes":"","checks":checks,"recon":recon,"manual":copy.deepcopy(MANUAL),"ready":False,"blocking_open":["recon","valued"],"progress":{"done":1,"total":11}}
def good():
    d=base(); d["checks"]=[dict(c,state="pass",fix="") for c in d["checks"]]; d["recon"]["rows"][0].update(diff=0,closing=53097818,state="pass"); d["blocking_open"]=[]; d["progress"]["done"]=4; return d
res=[]
def check(n,c,x=""): res.append(bool(c)); print(("PASS " if c else "FAIL ")+n+("" if c else "  "+str(x)))
def stub(): return "window.Telegram={WebApp:{initData:'x=1',initDataUnsafe:{start_param:'dashboard'},ready(){},expand(){},HapticFeedback:{notificationOccurred(){}}}};try{localStorage.setItem('lgr:u:full','1')}catch(e){}window.__confirm=true;window.confirm=()=>window.__confirm;"
def page(b, w=375, start_state=None, available=True):
    ctx=b.new_context(viewport={"width":w,"height":900}); ctx.clock.set_fixed_time("2026-10-09T10:00:00"); ctx.add_init_script(stub()); p=ctx.new_page()
    p.errs=[]; p.on("pageerror",lambda e:p.errs.append(str(e))); p.on("console",lambda m:p.errs.append(m.text) if (m.type=="error" and "404" not in m.text and "502" not in m.text) else None)
    p.state=start_state or base(); p.state["available"]=available; p.calls=[]; p.report_fail=False
    def apply(body):
        a=body["action"]; s=p.state
        if a=="tick":
            for m in s["manual"]:
                if m["id"]==body["id"]: m["done"]=body["value"]
        if a=="notes": s["notes"]=body["notes"]
        if a=="close":
            if not s["ready"]: return 409,{"error":"The checklist is not complete yet."}
            s["status"]="closed"; s["closed_by"]="Dheny"; s["closed_at"]="2026-11-02T03:00:00Z"
        if a=="reopen": s["status"]="open"
        s["progress"]["done"]=sum(1 for m in s["manual"] if m["done"])+sum(1 for c in s["checks"] if c["state"]=="pass")
        s["ready"]=all(m["done"] for m in s["manual"]) and not s["blocking_open"]
        return 200,s
    def route(r):
        u=r.request.url; m=r.request.method
        if u.endswith("/index.html"): r.fulfill(body=HTML,content_type="text/html")
        elif u.endswith("/api/options"): r.fulfill(json=OPTIONS)
        elif "/api/dashboard" in u: r.fulfill(json={"year":2026,"month":10,"period":"month","now":{"date":"2026-10-09","today":{"income":0,"expense":0},"month":{"income":0,"expense":0},"year":{"income":0,"expense":0},"repay_year":0},"composition":{"period":"month","label":"x","expense":[],"income":[]},"trend":[{"month":i,"income":0,"expense":0} for i in range(1,13)],"daily":[0]*31,"totals":{"expense_plan":0,"expense_actual":0,"expense_variance":0,"income_actual":0,"net_actual":0},"categories":[],"top_variances":[],"income_budget":None,"assets":None,"ytd":[],"accounts":[],"meta":{}})
        elif "/api/close" in u:
            if m=="GET": p.calls.append(("GET",urllib.parse.urlparse(u).query,None)); r.fulfill(json=p.state)
            else:
                body=r.request.post_data_json; p.calls.append(("POST","close",body)); code,data=apply(body); r.fulfill(status=code,json=data)
        elif "/api/report" in u:
            body=r.request.post_data_json; p.calls.append(("POST","report",body))
            if p.report_fail: r.fulfill(status=502,json={"error":"Could not send the files. Open a chat with the bot and send it /start first."}); return
            if body.get("action")=="preview": r.fulfill(json={"text":"<b>MONTH REPORT · Oct 2026</b> (DRAFT)\nCame in Rp 50,0 jt","closed":False,"open_items":3}); return
            r.fulfill(json={"ok":True,"sent":["report-2026-10.pdf","report-2026-10.xlsx"],"failed":[],"posted":bool(body.get("group")),"draft":p.state["status"]!="closed"})
        elif "/api/registry" in u: r.fulfill(json={"rows":[],"today":"2026-12-16"})
        elif "fonts.g" in u: r.fulfill(body="",content_type="text/css")
        elif "/logos/" in u: r.fulfill(status=404,body="")
        elif "telegram.org" in u: r.fulfill(body="",content_type="text/javascript")
        else: r.continue_()
    p.route("**/*",route); p.goto("http://app.test/index.html"); p.wait_for_selector("#dash-tabs"); return p
with sync_playwright() as pw:
    b=pw.chromium.launch(); p=page(b)
    check("the Dashboard has four views, Close is the fourth", p.evaluate("[...document.querySelectorAll('#dash-tabs button')].map(x=>x.textContent).join()")=="Cashflow,Budget,Assets,Close")
    p.click("#dt-close"); p.wait_for_selector("#cl-body:not([hidden])")
    check("Close asks for the chosen month and takes the month arrows, without the Month or Year switch", p.calls[-1][1]=="year=2026&month=10" and p.evaluate("document.getElementById('dash-controls').parentElement.id==='slot-close' && document.getElementById('dash-period').hidden"))
    st=p.inner_text("#cl-status")
    check("status card: month, not ready, progress", "Oct 2026" in st and "Not ready" in st and "1 of 11 done" in st and "2 check(s) must pass first" in st, st)
    ck=p.evaluate("[...document.querySelectorAll('#cl-checks .chk')].map(c=>[c.querySelector('.t').textContent,c.querySelector('.st').className.replace('st ',''),c.textContent])")
    check("automatic checks show a state each, with the fix only where it helps", [c[1] for c in ck]==["pass","warn","fail","skip"] and "Fix it in the logger" in ck[2][2] and "Check whether those days" in ck[1][2] and "Fix" not in ck[0][2] and "Passed. 7 entries on 5 days" in ck[0][2], ck)
    check("state badges are decorative and each has an icon", p.evaluate("[...document.querySelectorAll('#cl-checks .st')].every(s=>s.getAttribute('aria-hidden')==='true'&&s.querySelector('svg'))"))
    rc=p.inner_text("#cl-recon")
    check("reconciliation shows the movement and the difference for each account", "Opening 20000000" not in rc and "Rp 20.000.000" in rc and "Rp 53.097.818" in rc and "difference Rp 25.000" in rc and "Differs" in rc and "USD 5,100.00" in rc.replace(",","," ) or "USD 5.100" in rc, rc)
    check("each reconciliation row has an account badge", p.evaluate("document.querySelectorAll('#cl-recon .rrow .abdg').length")==2)
    check("seven manual items, none ticked, each at least 44px tall", p.evaluate("document.querySelectorAll('#cl-manual .tick').length")==7 and p.evaluate("[...document.querySelectorAll('#cl-manual .tick')].every(t=>t.getBoundingClientRect().height>=44)"))
    check("Close is disabled while not ready and says what is left", p.evaluate("document.getElementById('cl-close').disabled") and "item(s) still open" in p.inner_text("#cl-actions") and "Fix the failed checks first" in p.inner_text("#cl-actions"))
    check("the group button is disabled until the month is closed", p.evaluate("document.getElementById('cl-group').disabled") and "needs a closed month" in p.inner_text("#cl-reports"))
    p.check("#tick-m1"); p.wait_for_function("document.getElementById('cl-status').textContent.includes('2 of 11')")
    check("ticking posts the item and updates the progress", p.calls[-1][2]=={"year":2026,"month":10,"action":"tick","id":"m1","value":True} and p.evaluate("document.getElementById('tick-m1').checked"), p.calls[-1])
    p.uncheck("#tick-m1"); p.wait_for_function("document.getElementById('cl-status').textContent.includes('1 of 11')"); check("unticking works", p.calls[-1][2]["value"] is False)
    p.fill("#cl-notes","Entertainment up after the trip"); p.press("#cl-notes","Tab"); p.wait_for_timeout(200)
    check("notes are saved when you leave the field", p.calls[-1][2]["action"]=="notes" and p.calls[-1][2]["notes"]=="Entertainment up after the trip", p.calls[-1])
    # draft report files and preview
    p.click("#cl-send"); p.wait_for_function("document.getElementById('cl-report-msg').textContent.includes('Sent')")
    check("sending the files names them and says they are drafts", p.calls[-1][2]["formats"]==["pdf","xlsx","csv"] and "Sent as drafts: report-2026-10.pdf, report-2026-10.xlsx" in p.inner_text("#cl-report-msg"), p.inner_text("#cl-report-msg"))
    p.click("#cl-preview-btn"); p.wait_for_selector("#cl-preview:not([hidden])")
    check("the preview shows the short report as plain text", "MONTH REPORT · Oct 2026 (DRAFT)" in p.inner_text("#cl-preview") and "<b>" not in p.inner_text("#cl-preview"), p.inner_text("#cl-preview"))
    p.report_fail=True; p.click("#cl-send"); p.wait_for_function("document.getElementById('cl-report-msg').textContent.includes('/start')"); check("a refused send explains what to do", "send it /start first" in p.inner_text("#cl-report-msg")); p.report_fail=False
    check("no console errors", not p.errs, p.errs)
    # ready month: tick everything, close, lock, report to group, reopen
    pr=page(b,start_state=good()); pr.click("#dt-close"); pr.wait_for_selector("#cl-body:not([hidden])")
    for i in range(1,8): pr.check(f"#tick-m{i}"); pr.wait_for_function(f"document.getElementById('tick-m{i}').checked")
    pr.wait_for_function("!document.getElementById('cl-close').disabled")
    check("when every check passes and every line is ticked, Close is enabled and the status says ready", "Ready to close" in pr.inner_text("#cl-status") and not pr.evaluate("document.getElementById('cl-close').disabled"))
    pr.evaluate("window.__confirm=false"); n=len(pr.calls); pr.click("#cl-close"); pr.wait_for_timeout(200)
    check("declining the confirmation closes nothing", len(pr.calls)==n)
    pr.evaluate("window.__confirm=true"); pr.click("#cl-close"); pr.wait_for_function("document.getElementById('cl-status').textContent.includes('Closed')")
    check("closing posts the action and shows who closed it", pr.calls[-1][2]["action"]=="close" and "Checked and closed by Dheny on 2 Nov 2026" in pr.inner_text("#cl-status") and "locked" in pr.inner_text("#cl-status"), pr.inner_text("#cl-status"))
    check("a closed month cannot be ticked or noted, and offers Reopen", pr.evaluate("[...document.querySelectorAll('#cl-manual input')].every(i=>i.disabled) && document.getElementById('cl-notes').disabled && !!document.getElementById('cl-reopen') && !document.getElementById('cl-close')"))
    check("the group button is now enabled", not pr.evaluate("document.getElementById('cl-group').disabled"))
    pr.click("#cl-group"); pr.wait_for_function("document.getElementById('cl-report-msg').textContent.includes('Posted')")
    check("posting to the group sends group true and no files", pr.calls[-1][2]["group"] is True and pr.calls[-1][2]["formats"]==[], pr.calls[-1])
    pr.click("#cl-send"); pr.wait_for_function("document.getElementById('cl-report-msg').textContent.includes('Sent')"); check("a closed month's files are not called drafts", "Sent: report-2026-10.pdf" in pr.inner_text("#cl-report-msg"), pr.inner_text("#cl-report-msg"))
    pr.click("#cl-reopen"); pr.wait_for_function("document.getElementById('cl-status').textContent.includes('Ready to close')")
    check("reopening posts the action and unlocks the checklist", pr.calls[-1][2]["action"]=="reopen" and not pr.evaluate("[...document.querySelectorAll('#cl-manual input')].some(i=>i.disabled)"))
    # month arrows and leaving the tab
    pr.click("#dash-prev"); pr.wait_for_function("document.getElementById('dash-month').textContent==='Sep 2026'")
    check("the month arrows reload the checklist for that month", pr.calls[-1][0]=="GET" and pr.calls[-1][1]=="year=2026&month=9", pr.calls[-1])
    pr.click("#dt-cash"); pr.wait_for_selector("#cf-hero .card", state="attached")
    check("leaving Close brings the dashboard back with its month controls", pr.evaluate("!document.getElementById('dp-cash').hidden && document.getElementById('dash-controls').parentElement.id==='slot-cash' && !document.getElementById('dash-period').hidden"))
    # migration missing
    pm=page(b,available=False); pm.click("#dt-close"); pm.wait_for_selector("#cl-body:not([hidden])")
    check("without the migration it explains, still shows the checks, and turns ticking and closing off", "migration_v8_close.sql" in pm.inner_text("#cl-msg") and pm.evaluate("document.querySelectorAll('#cl-checks .chk').length")==4 and pm.evaluate("[...document.querySelectorAll('#cl-manual input')].every(i=>i.disabled) && document.getElementById('cl-close').disabled"))
    # layout
    for w in (320,375,414,1000):
        pr.set_viewport_size({"width":w,"height":900}); pr.click("#dt-close"); pr.wait_for_selector("#cl-body:not([hidden])"); pr.wait_for_timeout(120)
        check(f"close tab: no horizontal overflow at {w}px", not pr.evaluate("document.documentElement.scrollWidth>innerWidth"))
    pr.set_viewport_size({"width":320,"height":900})
    small=pr.evaluate("[...document.querySelectorAll('#dp-close button,#dp-close textarea,#dash-tabs button,#dash-controls button')].filter(e=>e.offsetParent).map(e=>[e.id||e.textContent.trim().slice(0,18),Math.round(e.getBoundingClientRect().height)]).filter(x=>x[1]<44)")
    check("every visible control on the Close tab is at least 44px tall", not small, small)
    b.close()
print(f"\n{sum(res)} passed, {len(res)-sum(res)} failed"); sys.exit(0 if all(res) else 1)
