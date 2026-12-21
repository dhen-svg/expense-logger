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
def stub(start): return "window.Telegram={WebApp:{initData:'x=1',initDataUnsafe:{start_param:%s},ready(){},expand(){},HapticFeedback:{notificationOccurred(){}}}};try{localStorage.setItem('lgr:u:full','1')}catch(e){}try{localStorage.setItem('lgr:u:ui','{\"collapsed\":{\"sec-flow\":false,\"sec-acc\":false,\"sec-months\":false}}')}catch(e){}" % json.dumps(start)
def page(b, w=375, start="", opts=OPTIONS):
    ctx=b.new_context(viewport={"width":w,"height":800}); ctx.add_init_script(stub(start)); p=ctx.new_page()
    p.errs=[]; p.on("pageerror",lambda e:p.errs.append(str(e))); p.on("console",lambda m:p.errs.append(m.text) if (m.type=="error" and "404" not in m.text) else None)
    p.posts=[]
    def route(r):
        u=r.request.url
        if u.endswith("/index.html"): r.fulfill(body=HTML,content_type="text/html")
        elif u.endswith("/api/options"): r.fulfill(json=opts)
        elif "/api/events" in u: r.fulfill(json={"events":[]})
        elif u.endswith("/api/transfers"): p.posts.append(("transfers",r.request.post_data_json)); r.fulfill(json={"ok":True,"transfer":{"txn_no":"T2610001"}})
        elif u.endswith("/api/expenses"): p.posts.append(("expenses",r.request.post_data_json)); r.fulfill(json={"ok":True,"expense":{}})
        elif "/api/dashboard" in u: r.fulfill(status=404, json={"error":"not stubbed"})
        elif "/api/registry" in u: r.fulfill(json={"rows":[],"today":"2026-12-16"})
        elif "/logos/" in u: r.fulfill(status=404,body="")
        elif "telegram.org" in u or "googleapis" in u or "gstatic" in u: r.fulfill(body="",content_type="text/css" if "googleapis" in u else "text/javascript")
        else: r.continue_()
    p.route("**/*",route); p.goto(URL); p.wait_for_selector("#account option", state="attached"); return p
with sync_playwright() as pw:
    b=pw.chromium.launch()
    o=dict(OPTIONS); o["last_account_id"]=4
    o["accounts"]=OPTIONS["accounts"]+[{"id":4,"name":"Gopay","currency":"IDR","account_type":"spending","show_in_expense_form":True},{"id":5,"name":"Livia_Duit_temporary","currency":"IDR","account_type":"liability","show_in_expense_form":True}]
    p=page(b,opts=o)
    names=p.evaluate("[...document.querySelectorAll('#account-chips .chip')].map(c=>c.textContent)")
    opts=p.evaluate("[...document.querySelectorAll('#account option')].filter(o=>o.value).map(o=>o.textContent)")
    check("payment account is a row of chips, one per account", names==opts and len(names)>=3, (names,opts))
    check("the old dropdown is not on screen", p.evaluate("(()=>{const r=document.getElementById('account').getBoundingClientRect();return r.width<=1&&r.height<=1})()"))
    check("the last used account is preselected", p.evaluate("document.querySelector('#account-chips .chip.on')?.dataset.v")=="4", p.input_value("#account"))
    check("exactly one chip is selected (aria-checked)", p.evaluate("[...document.querySelectorAll('#account-chips .chip')].filter(c=>c.getAttribute('aria-checked')==='true').length")==1)
    check("chips are at least 44px tall", p.evaluate("[...document.querySelectorAll('#account-chips .chip')].every(c=>c.getBoundingClientRect().height>=44)"))
    p.click("#account-chips .chip >> text=Jago")
    check("tapping a chip selects that account", p.input_value("#account")=="1" and p.evaluate("document.querySelector('#account-chips .chip.on').textContent")=="Jago")
    check("the claimable switch is hidden for a normal account", p.evaluate("document.getElementById('claimable-wrap').hidden"))
    p.click("#account-chips .chip >> text=Livia_Duit_temporary")
    check("choosing Livia's account shows the claimable switch", p.evaluate("!document.getElementById('claimable-wrap').hidden"))
    p.click("#account-chips .chip >> text=Gopay")
    # sticky save label
    check("Save says just Save while the amount is empty", p.inner_text("#save")=="Save", p.inner_text("#save"))
    p.select_option("#category","15"); p.select_option("#subcategory","36"); p.fill("#amount","45000")
    check("Save shows the amount and subcategory", p.inner_text("#save")=="Save Rp 45.000 · Taxes & Fees", p.inner_text("#save"))
    p.fill("#amount","45000+5000")
    check("a sum in the amount field shows its result on Save", p.inner_text("#save").startswith("Save Rp 50.000"), p.inner_text("#save"))
    # stays visible above the bottom bar
    p.set_viewport_size({"width":375,"height":560}); p.evaluate("window.scrollTo(0,0)"); p.wait_for_timeout(100)
    r=p.evaluate("(()=>{const s=document.getElementById('save').getBoundingClientRect(), n=document.getElementById('mode-switch').getBoundingClientRect(); return {sb:s.bottom, nt:n.top, h:innerHeight, st:s.top}})()")
    check("Save stays on screen, above the bottom bar, even when the form is taller than the screen", r["st"]>=0 and r["sb"]<=r["nt"], r)
    p.set_viewport_size({"width":375,"height":800})
    # keypad stays up after saving
    p.fill("#amount","12000"); p.focus("#amount"); p.click("#save"); p.wait_for_selector("#status.success")
    check("the entry was saved on the chosen account", str(p.posts[-1][1]["account_id"])=="4" and float(p.posts[-1][1]["amount"])==12000, p.posts[-1])
    check("after saving the amount is empty and focused again (keypad stays up)", p.input_value("#amount")=="" and p.evaluate("document.activeElement.id")=="amount", p.evaluate("document.activeElement.id"))
    check("Save is back to plain Save", p.inner_text("#save")=="Save", p.inner_text("#save"))
    check("the account stays selected for the next entry", p.input_value("#account")=="4")
    p.fill("#amount","9000"); p.click("#save"); p.wait_for_selector("#status.success"); p.wait_for_timeout(100)
    check("two entries in a row work without touching anything else", len([x for x in p.posts if x[0]=="expenses"])>=2 and p.evaluate("document.activeElement.id")=="amount")
    # transfers
    p.click("#mode-transfer"); p.select_option("#from_account","1"); p.select_option("#to_account","2"); p.fill("#amount_out","500000")
    check("transfer Save shows the amount", p.inner_text("#save")=="Save transfer Rp 500.000", p.inner_text("#save"))
    p.click("#mode-txn")
    check("switching back restores the expense label", p.inner_text("#save").startswith("Save"), p.inner_text("#save"))
    # nothing leaks onto other screens
    p.click("#mode-dash"); p.wait_for_timeout(200)
    check("Save is hidden on the dashboard", p.evaluate("document.getElementById('save').hidden"))
    # narrow phone, many chips
    p2=page(b,w=320,opts=o)
    check("no sideways scrolling at 320px with all the chips", not p2.evaluate("document.documentElement.scrollWidth>innerWidth"))
    check("no console errors", not p.errs and not p2.errs, (p.errs[:2],p2.errs[:2]))
    b.close()
print(f"\n{sum(res)} passed, {len(res)-sum(res)} failed")
sys.exit(0 if all(res) else 1)
