# Mini App checks with a fake Telegram and fake API. Run: python3 test/ui.test.py
import json, sys
from playwright.sync_api import sync_playwright
URL = "http://app.test/index.html"
HTML = open("/home/claude/out/index.html").read()
OPTIONS = {"categories":[{"id":1,"name":"Active Income","type":"income"},{"id":15,"name":"Financial Obligations","type":"expense"}],
 "subcategories":[{"id":17,"category_id":1,"name":"Routine Base Pay"},{"id":36,"category_id":15,"name":"Taxes & Fees"}],
 "accounts":[{"id":1,"name":"Jago","currency":"IDR","account_type":"spending","show_in_expense_form":True},
             {"id":2,"name":"Stockbit","currency":"IDR","account_type":"investment","show_in_expense_form":False},
             {"id":3,"name":"IBKR","currency":"USD","account_type":"investment","show_in_expense_form":False}],
 "transfers_enabled":True,"spenders":[{"id":1,"name":"Dheny"}],"tags":[]}
res=[]; 
def check(n,c,x=""): res.append(c); print(("PASS " if c else "FAIL ")+n+("" if c else "  "+str(x)))
def stub(start): return "window.Telegram={WebApp:{initData:'x=1',initDataUnsafe:{start_param:%s},ready(){},expand(){},HapticFeedback:{notificationOccurred(){}}}};try{localStorage.setItem('lgr:u:ui','{\"collapsed\":{\"sec-flow\":false,\"sec-acc\":false,\"sec-months\":false}}')}catch(e){}" % json.dumps(start)
def page(b, w=375, start="", opts=OPTIONS):
    ctx=b.new_context(viewport={"width":w,"height":800}); ctx.add_init_script(stub(start)); p=ctx.new_page()
    p.errs=[]; p.on("pageerror",lambda e:p.errs.append(str(e))); p.on("console",lambda m:p.errs.append(m.text) if (m.type=="error" and "404" not in m.text) else None)
    p.posts=[]; p.deletes=[]
    def route(r):
        u=r.request.url
        if u.endswith("/index.html"): r.fulfill(body=HTML,content_type="text/html")
        elif u.endswith("/api/options"): r.fulfill(json=opts)
        elif "/api/events" in u: r.fulfill(json={"events":[]})
        elif "/api/expenses?id=" in u and r.request.method=="DELETE": p.deletes.append(u.split("?")[1]); r.fulfill(json={"ok":True})
        elif "/api/transfers?id=" in u and r.request.method=="DELETE": p.deletes.append(u.split("?")[1]); r.fulfill(json={"ok":True})
        elif u.endswith("/api/transfers"): p.posts.append(("transfers",r.request.post_data_json)); r.fulfill(json={"ok":True,"transfer":{"id":55,"txn_no":"T2610001"}})
        elif u.endswith("/api/expenses"): p.posts.append(("expenses",r.request.post_data_json)); r.fulfill(json={"ok":True,"expense":{"id":77}})
        elif "/logos/" in u: r.fulfill(status=404,body="")
        elif "telegram.org" in u or "googleapis" in u or "gstatic" in u: r.fulfill(body="",content_type="text/css" if "googleapis" in u else "text/javascript")
        else: r.continue_()
    p.route("**/*",route); p.goto(URL); p.wait_for_selector("#account option", state="attached"); return p
with sync_playwright() as pw:
    b=pw.chromium.launch(); p=page(b)
    check("no toast before saving", p.evaluate("document.getElementById('toast').hidden"))
    p.select_option("#category","15"); p.select_option("#subcategory","36"); p.fill("#amount","45000"); p.fill("#description","parking")
    p.click("#save"); p.wait_for_selector("#toast:not([hidden])")
    check("toast appears after a save with the amount", "45.000" in p.inner_text("#toast-msg"), p.inner_text("#toast-msg"))
    check("form amount is cleared after saving", p.input_value("#amount")=="")
    p.click("#toast-undo"); p.wait_for_function("document.getElementById('toast-msg').textContent.startsWith('Undone')")
    check("Undo sent a DELETE for the saved entry", p.deletes==["id=77"], p.deletes)
    check("Undo puts amount and remark back in the form", p.input_value("#amount")=="45000" and p.input_value("#description")=="parking", (p.input_value("#amount"),p.input_value("#description")))
    p.wait_for_function("document.getElementById('toast').hidden", timeout=6000)
    check("toast goes away by itself", True)
    # toast without undo -> auto-dismiss; and not shown on other tabs
    p.fill("#amount","1000"); p.click("#save"); p.wait_for_selector("#toast:not([hidden])")
    p.click("#mode-ledger"); p.wait_for_timeout(200)
    check("toast is hidden when you leave the Log form", p.evaluate("document.getElementById('toast').hidden"))
    # transfers
    p.click("#mode-transfer"); p.select_option("#from_account","1"); p.select_option("#to_account","2"); p.fill("#amount_out","500000"); p.click("#save")
    p.wait_for_selector("#toast:not([hidden])")
    check("transfer save shows a toast too", "Transfer" in p.inner_text("#toast-msg"))
    p.click("#toast-undo"); p.wait_for_function("document.getElementById('toast-msg').textContent.startsWith('Undone')")
    check("transfer Undo deletes the transfer", p.deletes[-1]=="id=55", p.deletes)
    check("transfer Undo restores the amount", p.input_value("#amount_out")=="500000", p.input_value("#amount_out"))
    # toast sits above the bottom bar
    p.click("#mode-txn"); p.fill("#amount","2000"); p.click("#save"); p.wait_for_selector("#toast:not([hidden])")
    tb=p.evaluate("document.getElementById('toast').getBoundingClientRect().bottom"); nb=p.evaluate("document.getElementById('mode-switch').getBoundingClientRect().top")
    check("toast does not cover the bottom bar", tb<=nb+1, (tb,nb))
    w=p.evaluate("({m:document.getElementById('toast-msg').getBoundingClientRect().width,u:document.getElementById('toast-undo').getBoundingClientRect().width})")
    check("the toast shows its message next to a compact Undo button", w["m"]>100 and 60<=w["u"]<=140, w)
    check("Undo button is at least 44px tall", p.evaluate("document.getElementById('toast-undo').getBoundingClientRect().height")>=44)
    check("no sideways scrolling", not p.evaluate("document.documentElement.scrollWidth>innerWidth"))
    errs=[e for e in p.errs if "ERR_NAME_NOT_RESOLVED" not in e]  # the Ledger tab fetches /api/ledger, which this fixture does not stub
    check("no console errors", not errs, errs[:3])
    b.close()
print(f"\n{sum(bool(x) for x in res)} passed, {len(res)-sum(bool(x) for x in res)} failed")
sys.exit(0 if all(res) else 1)
