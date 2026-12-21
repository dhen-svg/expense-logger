# Ledger, edit and delete screens with a fake Telegram and a fake API. Run: python3 test/ledger.ui.test.py
import json, sys, urllib.parse
from playwright.sync_api import sync_playwright
HTML = open("/home/claude/out/index.html").read()
OPTIONS = {"categories":[{"id":1,"name":"Active Income","type":"income"},{"id":13,"name":"Meals","type":"expense"}],
 "subcategories":[{"id":17,"category_id":1,"name":"Routine Base Pay"},{"id":50,"category_id":13,"name":"Dining & Meals"},{"id":51,"category_id":13,"name":"Groceries"}],
 "accounts":[{"id":1,"name":"Jago","currency":"IDR","account_type":"spending","show_in_expense_form":True},{"id":2,"name":"Stockbit","currency":"IDR","account_type":"investment","show_in_expense_form":False},{"id":3,"name":"IBKR","currency":"USD","account_type":"investment","show_in_expense_form":False}],
 "transfers_enabled":True,"spenders":[{"id":1,"name":"Dheny"},{"id":2,"name":"Livia"}],"tags":["weekday"]}
E1={"key":"e1","kind":"expense","id":1,"txn_no":"26100001","date":"2026-10-03","time":"12:30","category_id":13,"category":"Meals","subcategory_id":50,"subcategory":"Dining & Meals","account_id":1,"account":"Jago","currency":"IDR","amount":45000,"description":"lunch","tags":["weekday"],"used_by_ids":[1],"repayment":False,"locked":False}
E2={"key":"e2","kind":"income","id":2,"txn_no":"26100002","date":"2026-10-25","time":"09:00","category_id":1,"category":"Active Income","subcategory_id":17,"subcategory":"Routine Base Pay","account_id":1,"account":"Jago","currency":"IDR","amount":50000000,"description":"payslip","tags":[],"used_by_ids":[],"repayment":False,"locked":False}
E3={"key":"e3","kind":"expense","id":3,"txn_no":"26100003","date":"2026-10-26","time":"10:00","category_id":13,"category":"Meals","subcategory_id":51,"subcategory":"Groceries","account_id":1,"account":"Jago","currency":"IDR","amount":6500,"description":"Transfer fee T2610001","tags":["transfer-fee"],"used_by_ids":[],"repayment":False,"locked":True}
T1={"key":"t1","kind":"transfer","id":1,"txn_no":"T2610001","date":"2026-10-26","time":"10:00","from_account_id":1,"from":"Jago","to_account_id":2,"to":"Stockbit","currency":"IDR","to_currency":"IDR","amount":1400000,"amount_in":1400000,"fee_amount":6500,"description":"top up","locked":False}
T2={"key":"t2","kind":"transfer","id":2,"txn_no":"T2610002","date":"2026-10-27","time":"09:00","from_account_id":1,"from":"Jago","to_account_id":3,"to":"IBKR","currency":"IDR","to_currency":"USD","amount":1780000,"amount_in":100,"fee_amount":0,"description":"","locked":False}
ALL=[T2,T1,E3,E2,E1]
res=[]
def check(n,c,x=""): res.append(bool(c)); print(("PASS " if c else "FAIL ")+n+("" if c else "  "+str(x)))
def stub(): return "window.Telegram={WebApp:{initData:'x=1',initDataUnsafe:{start_param:'ledger'},ready(){},expand(){},HapticFeedback:{notificationOccurred(){}}}};try{localStorage.setItem('lgr:u:full','1')}catch(e){}window.__confirm=true;window.confirm=()=>window.__confirm;"
def page(b, w=375, fail_ledger=False, patch_status=200, many=False):
    ctx=b.new_context(viewport={"width":w,"height":800}); ctx.clock.set_fixed_time("2026-10-09T10:00:00"); ctx.add_init_script(stub()); p=ctx.new_page()
    p.errs=[]; p.on("pageerror",lambda e:p.errs.append(str(e))); p.on("console",lambda m:p.errs.append(m.text) if (m.type=="error" and "404" not in m.text) else None)
    p.ledger_q=[]; p.calls=[]; p.state={"fail":fail_ledger}
    def route(r):
        u=r.request.url; m=r.request.method
        if u.endswith("/index.html"): r.fulfill(body=HTML,content_type="text/html")
        elif u.endswith("/api/options"): r.fulfill(json=OPTIONS)
        elif "/api/ledger" in u:
            q=dict(urllib.parse.parse_qsl(urllib.parse.urlparse(u).query)); p.ledger_q.append(q)
            if p.state["fail"]: r.fulfill(status=500,json={"error":"x"}); return
            rows=ALL if not many else [dict(E1,key="x%d"%i,id=100+i,date="2026-10-%02d"%(1+i%28)) for i in range(150)]
            if q.get("type","all")!="all": rows=[e for e in rows if e["kind"]==q["type"]]
            if q.get("account_id"): rows=[e for e in rows if str(e.get("account_id",e.get("from_account_id")))==q["account_id"] or str(e.get("to_account_id"))==q["account_id"]]
            if q.get("q"): rows=[e for e in rows if q["q"].lower() in json.dumps(e).lower()]
            off=int(q.get("offset",0)); lim=int(q.get("limit",100)); page_rows=rows[off:off+lim]
            summ={"count":len(rows),"income":sum(e["amount"] for e in rows if e["kind"]=="income"),"expense":sum(e["amount"] for e in rows if e["kind"]=="expense"),"repayments":0,"transfers":sum(1 for e in rows if e["kind"]=="transfer")}
            r.fulfill(json={"entries":page_rows,"total":len(rows),"has_more":off+lim<len(rows),"summary":summ})
        elif "/api/expenses" in u or "/api/transfers" in u:
            p.calls.append((m,u.split("/api/")[1],r.request.post_data_json if r.request.post_data else None))
            if patch_status!=200: r.fulfill(status=patch_status,json={"error":"This entry is a transfer fee. Edit the transfer instead."})
            else: r.fulfill(json={"ok":True})
        elif "/logos/jago.svg" in u: r.fulfill(body='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#f90"/></svg>',content_type="image/svg+xml")
        elif "/logos/" in u: r.fulfill(status=404,body="")
        elif "telegram.org" in u or "googleapis" in u or "gstatic" in u: r.fulfill(body="",content_type="text/css" if "googleapis" in u else "text/javascript")
        else: r.continue_()
    p.route("**/*",route); p.goto("http://app.test/index.html"); p.wait_for_selector("#view-ledger:not([hidden])"); return p
with sync_playwright() as pw:
    b=pw.chromium.launch(); p=page(b); p.wait_for_selector(".entry")
    check("startapp=ledger opens the Ledger tab; the bottom bar has five tabs", p.inner_text("#title")=="Ledger" and p.evaluate("document.querySelectorAll('#mode-switch button:not([hidden])').length")==5)
    check("first request is the current month, all types", p.ledger_q[0]["type"]=="all" and p.ledger_q[0]["limit"]=="100" and p.ledger_q[0]["offset"]=="0", p.ledger_q[0])
    check("summary line counts entries, income, spent and transfers", p.inner_text("#ld-summary")=="5 entries · Income Rp 50,0 jt · Spent Rp 51.500 · 2 transfers", p.inner_text("#ld-summary"))
    heads=p.evaluate("[...document.querySelectorAll('.dayhdr')].map(h=>h.textContent)")
    check("entries are grouped by day, newest day first, with the day's spending", len(heads)==4 and heads[0].startswith("Tue 27 Oct") and heads[1].startswith("Mon 26 Oct") and "Spent Rp 6.500" in heads[1], heads)
    rows=p.evaluate("[...document.querySelectorAll('.ehead')].map(h=>h.textContent)")
    check("the remark is the bold title; category, subcategory and account are the small line underneath", "lunchMeals \u00b7 Dining & Meals \u00b7 Jago" in rows[4].replace("Rp 45.000","") and "payslipActive Income \u00b7 Routine Base Pay \u00b7 Jago" in rows[3] and rows[3].endswith("+Rp 50.000.000"), rows)
    check("a transfer with no remark falls back to 'Transfer', and shows the two accounts with an arrow", rows[0].startswith("TransferJago \u2192 IBKR") and rows[0].endswith("Rp 1.780.000"), rows[0])
    check("a transfer with a remark uses it as the title", rows[1].startswith("top upJago \u2192 Stockbit") and rows[1].endswith("Rp 1.400.000"), rows[1])
    p.wait_for_function("document.querySelector('.entry .abdg.logo img')")
    vis=p.evaluate("(()=>{const rows=[...document.querySelectorAll('.entry')];return {badges:rows.filter(r=>r.querySelector('.ehead .bdg svg')).length,rows:rows.length,jago:rows.filter(r=>r.querySelector('.abdg.logo img')).length,stock:[...document.querySelectorAll('.abdg:not(.logo)')].map(b=>b.dataset.i).filter(Boolean)}})()")
    check("every row has a category icon badge", vis["badges"]==vis["rows"]==5, vis)
    check("an account that has a logo file shows it", vis["jago"]==5, vis)
    MON=p.evaluate("(()=>({st:acctBadge('Stockbit').dataset.i,ib:acctBadge('IBKR').dataset.i,bs:acctBadge('Bank BSI Mudharabah').dataset.i,cash:acctBadge('Cash').classList.contains('icon'),vch:acctBadge('Voucher').classList.contains('icon'),liv:acctBadge('Livia_Duit_temporary').classList.contains('icon'),slug:slugOf('Bank DBS - Digibank'),alias:LOGO_ALIASES[slugOf('DBS USD Account')]}))()")
    check("monograms, icons for cash-like accounts, and the file-name rule", MON=={"st":"St","ib":"Ib","bs":"Bs","cash":True,"vch":True,"liv":True,"slug":"bank-dbs-digibank","alias":"dbs"}, MON)
    check("badges add no text, so row text is unchanged", "Dining & MealsMeals · Jago" in p.evaluate("[...document.querySelectorAll('.ehead')][4].textContent"))
    check("rows start collapsed", p.evaluate("[...document.querySelectorAll('.edetail')].every(d=>d.hidden)"))
    p.click(".ehead >> nth=4")
    d=p.evaluate("(()=>{const e=[...document.querySelectorAll('.entry')][4];return {open:!e.querySelector('.edetail').hidden,txt:e.querySelector('.edetail').textContent,btns:[...e.querySelectorAll('.btns button')].map(x=>x.textContent+':'+Math.round(x.getBoundingClientRect().height))}})()")
    check("tapping a row opens details with Edit and Delete at least 44px tall", d["open"] and "#26100001" in d["txt"] and "Used by Dheny" in d["txt"] and "#weekday" in d["txt"] and d["btns"][0].startswith("Edit") and all(int(x.split(":")[1])>=44 for x in d["btns"]), d)
    p.click(".ehead >> nth=2")
    d3=p.evaluate("(()=>{const e=[...document.querySelectorAll('.entry')][2];return {txt:e.querySelector('.edetail').textContent,btns:e.querySelectorAll('.btns button').length}})()")
    check("a transfer fee row is locked: no buttons, says why", d3["btns"]==0 and "transfer fee" in d3["txt"], d3)
    p.click(".ehead >> nth=0")
    d0=p.evaluate("[...document.querySelectorAll('.entry')][0].querySelector('.edetail').textContent")
    check("transfer details show the received amount in its own currency", "Received USD 100.00" in d0, d0)
    # filters
    p.click("#ld-type button[data-type=expense]"); p.wait_for_function("document.querySelectorAll('.entry').length===2")
    check("Spent filter asks for type=expense", p.ledger_q[-1]["type"]=="expense" and p.evaluate("document.querySelector('#ld-type button[data-type=expense]').getAttribute('aria-pressed')")=="true")
    p.click("#ld-type button[data-type=all]"); p.wait_for_function("document.querySelectorAll('.entry').length===5")
    p.select_option("#ld-account","3"); p.wait_for_function("document.querySelectorAll('.entry').length===1")
    check("account filter sends account_id", p.ledger_q[-1]["account_id"]=="3")
    p.select_option("#ld-account",""); p.wait_for_function("document.querySelectorAll('.entry').length===5")
    p.fill("#ld-q","payslip"); p.wait_for_function("document.querySelectorAll('.entry').length===1")
    check("search is sent after a short pause", p.ledger_q[-1]["q"]=="payslip")
    p.fill("#ld-q","zzz"); p.wait_for_function("document.querySelector('#ld-list').textContent.includes('No entries')")
    check("empty result says so", "No entries for this month and filter." in p.inner_text("#ld-list"))
    p.fill("#ld-q",""); p.wait_for_function("document.querySelectorAll('.entry').length===5")
    p.click("#ld-prev"); p.wait_for_function("document.getElementById('ld-month').textContent==='Sep 2026'")
    check("previous month asks for September", p.ledger_q[-1]["month"]=="9")
    p.click("#ld-next"); p.wait_for_function("document.getElementById('ld-month').textContent==='Oct 2026'")
    check("the next-month button is disabled in the current month", p.evaluate("document.getElementById('ld-next').disabled"))
    # edit an expense
    p.click(".ehead >> nth=4"); p.click(".entry >> nth=4 >> text=Edit")
    check("editing an expense opens the form with the entry's values", p.inner_text("#title")=="Edit entry" and p.input_value("#date")=="2026-10-03" and p.input_value("#amount")=="45.000" and p.input_value("#subcategory")=="50" and p.input_value("#description")=="lunch" and p.input_value("#tags")=="weekday" and p.evaluate("[...document.querySelectorAll('#used_by input')].map(c=>c.checked).join()")=="true,false", p.inner_text("#title"))
    check("edit mode hides the top buttons and shows Save changes, Cancel and Delete", p.evaluate("document.getElementById('mode-switch').hidden && !document.getElementById('cancel-edit').hidden && !document.getElementById('delete-entry').hidden") and p.inner_text("#save")=="Save changes")
    p.fill("#amount","60000"); p.check("#used_by input >> nth=1"); p.click("#save"); p.wait_for_selector("#view-ledger:not([hidden])")
    m,u,body=p.calls[-1]
    check("saving sends PATCH to the entry with the changed fields", m=="PATCH" and u=="expenses?id=1" and body["amount"]=="60000" and body["used_by_ids"]==[1,2] and body["category_id"]=="13" and body["subcategory_id"]=="50", p.calls[-1])
    check("back in the ledger with a confirmation and the top buttons restored", "Entry updated." in p.inner_text("#ld-msg") and p.evaluate("!document.getElementById('mode-switch').hidden"))
    p.click("#mode-txn")
    check("the Log form is clean after editing", p.input_value("#amount")=="" and p.inner_text("#title")=="New Transaction" and p.inner_text("#save")=="Save")
    # cancel
    p.click("#mode-ledger"); p.wait_for_selector(".entry"); n=len(p.calls)
    p.click(".ehead >> nth=4"); p.click(".entry >> nth=4 >> text=Edit"); p.click("#cancel-edit"); p.wait_for_selector("#view-ledger:not([hidden])")
    check("Cancel returns to the ledger without saving", len(p.calls)==n)
    # edit a transfer
    p.click(".ehead >> nth=1"); p.click(".entry >> nth=1 >> text=Edit")
    check("editing a transfer fills accounts, amount and fee", p.inner_text("#title")=="Edit transfer" and p.input_value("#from_account")=="1" and p.input_value("#to_account")=="2" and p.input_value("#amount_out")=="1400000" and p.input_value("#fee")=="6500" and p.input_value("#t_description")=="top up")
    p.fill("#fee","9000"); p.click("#save"); p.wait_for_selector("#view-ledger:not([hidden])")
    m,u,body=p.calls[-1]
    check("saving sends PATCH to the transfer", m=="PATCH" and u=="transfers?id=1" and body["fee_amount"]=="9000" and body["amount_out"]=="1400000", p.calls[-1])
    # delete from the row, confirm refused then accepted
    p.evaluate("window.__confirm=false"); n=len(p.calls)
    p.click(".ehead >> nth=4"); p.click(".entry >> nth=4 >> text=Delete"); p.wait_for_timeout(200)
    check("declining the confirmation deletes nothing", len(p.calls)==n)
    p.evaluate("window.__confirm=true"); p.click(".entry >> nth=4 >> text=Delete"); p.wait_for_timeout(300)
    m,u,_=p.calls[-1]
    check("confirming sends DELETE and refreshes the ledger", m=="DELETE" and u=="expenses?id=1" and "Entry deleted." in p.inner_text("#ld-msg"), p.calls[-1])
    # delete from edit mode
    p.click(".ehead >> nth=1"); p.click(".entry >> nth=1 >> text=Edit"); p.click("#delete-entry"); p.wait_for_selector("#view-ledger:not([hidden])"); p.wait_for_timeout(200)
    m,u,_=p.calls[-1]
    check("Delete inside the edit screen deletes the transfer and returns", m=="DELETE" and u=="transfers?id=1" and p.evaluate("!document.getElementById('mode-switch').hidden"), p.calls[-1])
    check("no console errors", not p.errs, p.errs)
    # layout
    for w in (320,375,414,1000):
        p.set_viewport_size({"width":w,"height":800}); p.click("#mode-ledger"); p.wait_for_timeout(150)
        check(f"ledger: no horizontal overflow at {w}px", not p.evaluate("document.documentElement.scrollWidth>innerWidth"))
    p.set_viewport_size({"width":320,"height":800})
    small=p.evaluate("[...document.querySelectorAll('#view-ledger button,#view-ledger select,#view-ledger input,#mode-switch button')].filter(e=>e.offsetParent&&!e.classList.contains('sr')).map(e=>[e.id||e.textContent.trim(),Math.round(e.getBoundingClientRect().height)]).filter(x=>x[1]<44)")
    check("ledger: every visible control is at least 44px tall", not small, small)
    # error + paging
    pe=page(b,fail_ledger=True); pe.wait_for_selector("#ld-msg button")
    check("ledger error state offers Try again", "Could not load the ledger" in pe.inner_text("#ld-msg"))
    pe.evaluate("1"); pe.state["fail"]=False; pe.click("#ld-msg button"); pe.wait_for_selector(".entry")
    check("Try again recovers", pe.evaluate("document.querySelectorAll('.entry').length")==5)
    pm=page(b,many=True); pm.wait_for_selector(".entry")
    check("long month: first page of 100 and a Show more button", pm.evaluate("document.querySelectorAll('.entry').length")==100 and pm.evaluate("!document.getElementById('ld-more').hidden"))
    pm.click("#ld-more"); pm.wait_for_function("document.querySelectorAll('.entry').length===150")
    check("Show more adds the rest and hides itself", pm.ledger_q[-1]["offset"]=="100" and pm.evaluate("document.getElementById('ld-more').hidden"))
    # failed save keeps you in edit mode
    pf=page(b,patch_status=409); pf.click(".ehead >> nth=4"); pf.click(".entry >> nth=4 >> text=Edit"); pf.click("#save"); pf.wait_for_function("document.getElementById('status').textContent.includes('failed')")
    check("a refused save stays in edit mode and shows the reason", "transfer fee" in pf.inner_text("#status") and pf.inner_text("#title")=="Edit entry")
    b.close()
print(f"\n{sum(res)} passed, {len(res)-sum(res)} failed"); sys.exit(0 if all(res) else 1)
