# Asset values panel on the desktop Assets page (Phase B). Run: python3 test/assetvalues.ui.test.py
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
import _deskkit as K
res = []
def check(n, c, x=""): res.append(bool(c)); print(("PASS " if c else "FAIL ") + n + ("" if c else "  " + str(x)))
def hscroll(p): return p.evaluate("document.documentElement.scrollWidth-document.documentElement.clientWidth")
def open_assets(b, **kw):
    p = K.open_app(b, init="Date.now=(()=>{const o=Date.now;return()=>o()})();", **kw)
    p.click('#dk-side [data-page="assets"]'); p.wait_for_selector("#dk-values input.dk-val", timeout=4000); p.wait_for_timeout(200); return p
with sync_playwright() as pw:
    b = pw.chromium.launch(); p = open_assets(b)
    month = p.evaluate("(()=>{const n=new Date(),d=n.getDate()<=10?new Date(n.getFullYear(),n.getMonth()-1,1):n;return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')})()")
    check("Asset values panel sits at the top of the Assets page", p.evaluate("document.querySelector('#dp-assets').firstElementChild.id")=="dk-values")
    check("It asked for the default month (previous month in the first 10 days, else this month)", any(c[1].endswith("/api/assetvalues") and c[2].get("month")==month for c in p.calls), [c for c in p.calls if "assetvalues" in c[1]])
    check("One row per line; three editable, the calculated line has no input", p.locator("#dk-values tbody tr").count()==4 and p.locator("#dk-values input.dk-val").count()==3)
    check("Needs-update lines are marked, the calculated line says so", p.locator(".dk-chip.stale").count()==3 and "Calculated" in p.inner_text("#dk-values .dk-chip.auto"))
    check("A USD rate field is shown, carried from the last snapshot", p.input_value("#dk-fx-USD")=="15500" and "carried" in p.inner_text("#dk-values .dk-fx"))
    check("Next month is disabled at the current month", p.evaluate("document.getElementById('dk-vnext').disabled") == (month == p.evaluate("(()=>{const n=new Date();return n.getFullYear()+'-'+String(n.getMonth()+1).padStart(2,'0')})()")))
    check("Save and Discard start disabled", p.evaluate("document.getElementById('dk-vsave').disabled && document.getElementById('dk-vdiscard').disabled"))
    jago = p.locator('#dk-values input.dk-val[aria-label*="Jago"]'); wise = p.locator('#dk-values input.dk-val[aria-label*="Wise"]'); stock = p.locator('#dk-values input.dk-val[aria-label*="Stockbit"]')
    jago.click(); jago.fill("6.000.000"); p.wait_for_timeout(50)
    check("Typing marks the field and turns Save on, with a count", jago.get_attribute("class").find("dirty")>=0 and p.inner_text("#dk-vsave")=="Save 1 value" and len(p.av_puts)==0, p.inner_text("#dk-vsave"))
    p.keyboard.press("Enter"); check("Enter moves to the next value and saves nothing", p.evaluate("document.activeElement.getAttribute('aria-label').includes('Wise')") and len(p.av_puts)==0)
    p.keyboard.type("999"); p.keyboard.press("Escape"); p.wait_for_timeout(50)
    check("Esc puts the old value back for that field only", wise.input_value()=="" and jago.input_value()=="6.000.000" and p.inner_text("#dk-vsave")=="Save 1 value")
    stock.fill("abc"); p.click("#dk-vsave"); p.wait_for_timeout(200)
    check("A bad number is flagged, focus goes to it, and nothing is sent", stock.get_attribute("aria-invalid")=="true" and len(p.av_puts)==0 and "Stockbit" in p.inner_text("#dk-vmsg") and p.evaluate("document.activeElement.getAttribute('aria-label').includes('Stockbit')"), p.inner_text("#dk-vmsg"))
    p.click("#dk-vnext") if not p.evaluate("document.getElementById('dk-vnext').disabled") else None
    p.click("#dk-vprev"); p.wait_for_timeout(200)
    check("The month cannot change while there are unsaved values", "Save or discard" in p.inner_text("#dk-vmsg") and jago.input_value()=="6.000.000")
    p.fill("#dk-fx-USD", "16400"); wise.fill("56.25"); stock.fill("160.000.000")
    check("Three changes: the button says so", p.inner_text("#dk-vsave")=="Save 3 values", p.inner_text("#dk-vsave"))
    p.click("#dk-vsave"); p.wait_for_timeout(500)
    got = p.av_puts[0] if p.av_puts else {}
    check("One Save sends the whole month in a single request with the rate", len(p.av_puts)==1 and got["month"]==month and sorted(v["name"] for v in got["values"])==["ANTM","Jago","USD wallet"] and got["fx"]=={"USD":16400}, p.av_puts)
    vals = {v["name"]: v["value_native"] for v in got.get("values", [])}
    check("IDR text with dots and a USD decimal are read correctly", vals.get("Jago")==6000000 and vals.get("ANTM")==160000000 and vals.get("USD wallet")==56.25, vals)
    check("Afterwards every line is Up to date, Save is off and the message says how many", p.locator(".dk-chip.ok").count()==3 and p.evaluate("document.getElementById('dk-vsave').disabled") and "Saved 3 values" in p.inner_text("#dk-vmsg"), p.inner_text("#dk-vmsg"))
    check("Saved values stay in the fields and the IDR column follows", jago.input_value()=="6000000" and "6.000.000" in p.locator(".dk-vrow", has_text="Jago").inner_text())
    check("The mortgage row is read-only and comes from the schedule", p.locator('.dk-vrow:has-text("KPR") input').count()==0 and "From the schedule" in p.inner_text("#dk-values") and "93 instalments left" in p.inner_text("#dk-values"))
    check("Net worth counts the principal; the instalments are shown as committed payments", "committed payments" in p.inner_text("#dk-values") and "745.458.390" in p.inner_text("#dk-values"))
    jago.fill("7000000"); jago.press("Control+Enter"); p.wait_for_timeout(400)
    check("Ctrl+Enter saves from inside a field", len(p.av_puts)==2 and p.av_puts[1]["values"][0]["value_native"]==7000000, p.av_puts[-1:])
    stock.fill("1"); p.click("#dk-vdiscard"); p.wait_for_timeout(100)
    check("Discard restores every field", stock.input_value()=="160000000" and p.evaluate("document.getElementById('dk-vsave').disabled") and len(p.av_puts)==2)
    n0 = len([c for c in p.calls if "assetvalues" in c[1] and c[0]=="GET"]); p.click("#dk-vprev"); p.wait_for_timeout(400)
    got = [c[2].get("month") for c in p.calls if "assetvalues" in c[1] and c[0]=="GET"][-1]
    check("Previous month reloads that month once nothing is unsaved", got != month and len([c for c in p.calls if "assetvalues" in c[1] and c[0]=="GET"]) > n0, got)
    w = p.evaluate("[...document.querySelectorAll('#dk-values input.dk-val, #dk-values .dk-vnav button, #dk-values .dk-vbar button')].map(e=>[e.id||e.className,e.getBoundingClientRect().width,e.closest('td,div').getBoundingClientRect().width])")
    check("Inputs and buttons are not stretched past their cells", all(a <= c+1 for _,a,c in w) and all(a <= 160 for n,a,_ in w if n in ('dk-vsave','dk-vdiscard','dk-vprev','dk-vnext')), w)
    check("No horizontal scroll, no console errors", hscroll(p) <= 0 and p.errs == [], (hscroll(p), p.errs))
    am = K.open_app(b); am.click('#dk-side [data-page="assets"]'); am.wait_for_timeout(500)
    check("The Assets page says how many instalments are still to pay", "committed payments" in am.inner_text("#as-debt") and "93 instalments" in am.inner_text("#as-debt"), am.inner_text("#as-debt"))
    # closed month, narrow window, phone and Telegram
    q = K.launch(b); q.av_closed = True; q.goto(K.URL); q.wait_for_selector("#amount", state="attached"); q.click('#dk-side [data-page="assets"]'); q.wait_for_selector("#dk-values input.dk-val"); q.wait_for_timeout(200)
    check("A closed month shows why and locks every input", "closed" in q.inner_text("#dk-values").lower() and q.evaluate("[...document.querySelectorAll('#dk-values input')].every(i=>i.disabled)"))
    r = open_assets(b); r.set_viewport_size({"width":1024,"height":900}); r.wait_for_timeout(300)
    check("1024 px: panel fits without horizontal scroll", hscroll(r) <= 0, hscroll(r))
    m = K.open_app(b, w=390, h=800)
    check("Phone: the panel does not exist and no value request is made", m.evaluate("!document.getElementById('dk-values')") and not [c for c in m.calls if "assetvalues" in c[1]])
    t = K.open_app(b, tg=True, signed=False)
    check("Telegram: same, nothing built", t.evaluate("!document.getElementById('dk-values')"))
    for scheme in ("light", "dark"):
        s = open_assets(b, scheme=scheme); s.fill("#dk-values input.dk-val >> nth=0", "6000000"); s.click("#dk-vsave"); s.wait_for_timeout(500)
        s.locator("#dk-values").screenshot(path="/home/claude/shots/values_%s.png" % scheme)
        bad = s.evaluate("""() => { const p=c=>{const m=c.match(/rgba?\\(([^)]+)\\)/);const v=m[1].split(',').map(Number);return {r:v[0],g:v[1],b:v[2],a:v.length>3?v[3]:1}}; const lin=x=>{x/=255;return x<=0.03928?x/12.92:Math.pow((x+0.055)/1.055,2.4)}; const L=c=>0.2126*lin(c.r)+0.7152*lin(c.g)+0.0722*lin(c.b);
          const bg=e=>{while(e){const c=p(getComputedStyle(e).backgroundColor);if(c.a>0.9)return c;e=e.parentElement}return {r:255,g:255,b:255}}; const out=[];
          for(const e of document.querySelectorAll('#dk-values *')){ if(![...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim().length>1)) continue; const cs=getComputedStyle(e); const a=L(p(cs.color)),b=L(bg(e)); const r=(Math.max(a,b)+0.05)/(Math.min(a,b)+0.05); if(r<4.5) out.push([e.textContent.trim().slice(0,20),Math.round(r*100)/100]); } return out; }""")
        check("%s: asset values panel text contrast >= 4.5:1" % scheme, not bad, bad)
    b.close()
print("\n%d passed, %d failed" % (sum(res), len(res)-sum(res))); sys.exit(0 if all(res) else 1)
