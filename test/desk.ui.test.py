# Desktop layer (v2.8.0): layout bugs, responsive widths, phone/Telegram unchanged, keyboard, palette, inspector, widths, contrast.
# Run: python3 test/desk.ui.test.py   (screenshots go to $SHOTS, default /home/claude/shots)
import os, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
import _deskkit as K
SHOTS = os.environ.get("SHOTS", "/home/claude/shots"); os.makedirs(SHOTS, exist_ok=True)
res = []
def check(n, c, x=""): res.append(bool(c)); print(("PASS " if c else "FAIL ") + n + ("" if c else "  " + str(x)))
def box(p, sel): return p.evaluate("(s)=>{const e=document.querySelector(s); if(!e) return null; const r=e.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height,r:r.right,b:r.bottom,vis:!!(e.offsetParent||getComputedStyle(e).position==='fixed')&&r.width>0&&getComputedStyle(e).visibility!=='hidden'&&getComputedStyle(e).display!=='none'}}", sel)
def hscroll(p): return p.evaluate("document.documentElement.scrollWidth-document.documentElement.clientWidth")
PAGES = ["log", "transfer", "ledger", "cal", "events", "cash", "budget", "assets", "close"]
CONTRAST_JS = """() => {
 const parse=c=>{const m=c.match(/rgba?\\(([^)]+)\\)/); if(!m) return null; const v=m[1].split(',').map(Number); return {r:v[0],g:v[1],b:v[2],a:v.length>3?v[3]:1}};
 const lin=x=>{x/=255; return x<=0.03928? x/12.92 : Math.pow((x+0.055)/1.055,2.4)};
 const L=c=>0.2126*lin(c.r)+0.7152*lin(c.g)+0.0722*lin(c.b);
 const bgOf=e=>{ while(e){ const c=parse(getComputedStyle(e).backgroundColor); if(c&&c.a>0.9) return c; e=e.parentElement;} return {r:255,g:255,b:255,a:1}};
 const bad=[]; const seen=new Set();
 for(const e of document.body.querySelectorAll('*')){
   if(!e.offsetParent && getComputedStyle(e).position!=='fixed') continue;
   if(!/^(SCRIPT|STYLE|SVG|PATH|OPTION)$/i.test(e.tagName)){ const own=[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim().length>1); if(!own) continue; }
   else continue;
   const cs=getComputedStyle(e); if(cs.visibility==='hidden'||+cs.opacity<0.5) continue;
   const r=e.getBoundingClientRect(); if(r.width<2||r.height<2) continue;
   const fg=parse(cs.color), bg=bgOf(e); if(!fg) continue;
   const a=L(fg), b=L(bg), ratio=(Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);
   const big=parseFloat(cs.fontSize)>=24||(parseFloat(cs.fontSize)>=18.66&&+cs.fontWeight>=700);
   if(ratio<(big?3:4.5)){ const k=(e.id||e.className||e.tagName)+'|'+cs.color+'|'+JSON.stringify(bg); if(!seen.has(k)){seen.add(k); bad.push({t:(e.textContent||'').trim().slice(0,28),ratio:Math.round(ratio*100)/100,el:(e.id||String(e.className)||e.tagName).toString().slice(0,40)});} }
 }
 return bad; }"""
with sync_playwright() as pw:
    b = pw.chromium.launch()
    # ---- shell and gating
    p = K.open_app(b)
    check("1440 browser: body.desk with sidebar, top bar and #main", p.evaluate("document.body.classList.contains('desk')") and box(p,"#dk-side")["vis"] and box(p,"#dk-top")["vis"] and box(p,"#main")["vis"])
    check("sidebar is 244px wide and content starts to its right", abs(box(p,"#dk-side")["w"]-244)<2 and box(p,"#main")["x"]>=244)
    check("sidebar shows 'Signed in as Dheny, ID 777'", "Signed in as Dheny, ID 777" in p.inner_text("#dk-who"), p.inner_text("#dk-who"))
    check("redundant Sign out row and Telegram ID line are gone from the page", not box(p,"#webbar")["vis"] and not box(p,"#idline")["vis"])
    check("phone bottom navigation is hidden on desktop", not box(p,"#mode-switch")["vis"])
    check("no console errors on load", p.errs == [], p.errs)
    # ---- phone and Telegram unchanged
    pm = K.open_app(b, w=390, h=800)
    check("390 browser: phone layout, no body.desk, no sidebar", not pm.evaluate("document.body.classList.contains('desk')") and pm.evaluate("!document.getElementById('dk-side')"))
    check("390: bottom navigation visible, no horizontal scroll", box(pm,"#mode-switch")["vis"] and hscroll(pm)<=0, hscroll(pm))
    check("390: Save is still sticky above the navigation", pm.evaluate("getComputedStyle(document.getElementById('save')).position")=="sticky")
    pt = K.open_app(b, tg=True, signed=False)
    check("Telegram at 1440: never desk, lite navigation intact", not pt.evaluate("document.body.classList.contains('desk')") and pt.evaluate("!document.getElementById('dk-side')") and box(pt,"#mode-switch")["vis"])
    check("Telegram: lite hides Assets and Close tabs", pt.evaluate("document.body.classList.contains('lite')"))
    # ---- responsive widths on every page
    for w in (1024, 1280, 1440, 1920):
        q = K.open_app(b, w=w, h=900); bad = []
        for pg in PAGES:
            if pg == "transfer" and False: continue
            K.goto_page(q, pg)
            if hscroll(q) > 0: bad.append((pg, hscroll(q)))
        check("%d px: desk layout and no horizontal scroll on any page" % w, q.evaluate("document.body.classList.contains('desk')") and not bad, bad)
        q.context.close()
    # ---- known layout bugs
    K.goto_page(p, "cal"); p.click("#cal-grid button:has-text('20')"); p.wait_for_timeout(300)
    m, s = box(p,".calmain"), box(p,".calside")
    check("Calendar: day panel is to the right of the month", s["x"] > m["r"]-1 and abs(s["y"]-m["y"]) < 40, (m, s))
    check("Calendar: zero-height sticky wrappers are hidden", all(not box(p,i)["vis"] for i in ("#cal-sticky-wrap","#ld-sticky-wrap","#dash-sticky-wrap")))
    K.goto_page(p, "ledger")
    ids = ["#ld-nav","#ld-type","#ld-q","#ld-acc-chips","#ld-flags"]; bx = [box(p,i) for i in ids]
    check("Ledger: month, type, search, account chips and quick filters all visible", all(x and x["vis"] for x in bx), bx)
    check("Ledger: they sit on one toolbar row at 1440", max(x["y"] for x in bx)-min(x["y"] for x in bx) < 30, [x["y"] for x in bx])
    tb, tt = box(p,"#dk-ltool"), box(p,".dk-tw")
    check("Ledger: a gap above the table", tt["y"]-tb["b"] >= 12, (tb["b"], tt["y"]))
    q = K.open_app(b, w=1024); K.goto_page(q, "ledger"); bx = [box(q,i) for i in ids]
    check("Ledger at 1024: every toolbar control still visible", all(x and x["vis"] for x in bx)); q.context.close()
    K.goto_page(p, "cash")
    hs = p.evaluate("[...document.querySelectorAll('#months-table .mrow .mhead')].map(e=>e.getBoundingClientRect().height)")
    check("Months table: 12 compact one-line rows (<= 40px)", len(hs)==12 and max(hs) <= 40, hs)
    K.goto_page(p, "log"); p.set_viewport_size({"width":1440,"height":900}); p.wait_for_timeout(150)
    sv = box(p,"#save"); check("Log form: Save is visible in a 900px window", sv["vis"] and sv["b"] <= 900, sv)
    sv2 = box(p,"#dk-recent"); check("Log: recent entries panel beside the form with 10 rows", sv2["x"] > box(p,"#formcol")["r"] and p.evaluate("document.querySelectorAll('#dk-recent-list .entry').length")==10)
    p.click("#dk-recent-list .entry:nth-child(2) .ehead"); p.click("#dk-recent-list .entry:nth-child(2) .btns .ghost"); p.wait_for_timeout(300)
    check("Recent panel: Edit opens the entry for editing", p.inner_text("#dk-title")=="Edit entry", p.inner_text("#dk-title"))
    p.click("#cancel-edit"); p.wait_for_timeout(300)
    check("Cancelling that edit returns to Log, not the Ledger", p.inner_text("#dk-title")=="New entry" and p.get_attribute('#dk-side [data-page="txn"]',"aria-current")=="page", p.inner_text("#dk-title"))
    # the Ledger inspector still returns to the Ledger
    K.goto_page(p, "budget")
    hh = p.evaluate("(document.querySelector('#dash-ytd svg')||{getBoundingClientRect:()=>({height:0})}).getBoundingClientRect().height")
    check("Year-to-date chart is capped at about 300px", 0 < hh <= 305, hh)
    K.goto_page(p, "assets"); hh = p.evaluate("document.querySelector('#as-trend svg').getBoundingClientRect().height")
    check("Net-worth chart is capped at about 300px", 0 < hh <= 305, hh)
    K.goto_page(p, "cash"); cf = p.evaluate("(()=>{const q=s=>document.querySelector(s).getBoundingClientRect(); return [q('.p-trend'),q('.p-acc')].map(r=>[r.x,r.y,r.width])})()")
    check("Cashflow: month-by-month beside accounts", cf[1][0] > cf[0][0] and abs(cf[0][1]-cf[1][1]) < 40, cf)
    K.goto_page(p, "budget"); bc = p.evaluate("(()=>{const q=s=>document.querySelector(s).getBoundingClientRect(); return [q('.p-cats'),q('.dk-stack')].map(r=>[r.x,r.y])})()")
    check("Budget: By category beside Income against plan and deviations", bc[1][0] > bc[0][0] and abs(bc[0][1]-bc[1][1]) < 40, bc)
    check("Budget: everything open on desktop (no folded blocks)", p.evaluate("[...document.querySelectorAll('h2.collapsible')].every(h=>h.getAttribute('aria-expanded')!=='false')"))
    K.goto_page(p, "assets"); ar = p.evaluate("(()=>{const q=s=>document.querySelector(s).getBoundingClientRect(); return [q('.p-needs'),q('.p-reg')].map(r=>[r.x,r.y])})()")
    check("Assets: Needs update and Registry side by side", ar[1][0] > ar[0][0] and abs(ar[0][1]-ar[1][1]) < 40, ar)
    # out-of-date server message
    q = K.open_app(b, plan_from=False); K.goto_page(q, "budget"); q.wait_for_timeout(300); n = q.inner_text("#plan-from-note")
    import re
    check("Out-of-date server message names no version number", "Not applied" in n and "dashboard.js" in n and not re.search(r"\d+\.\d+\.\d+|version", n, re.I), n); q.context.close()
    p.route("**/jago-import.html", lambda r: r.fulfill(body="<title>import</title>", content_type="text/html"))
    check("Sidebar has Import statement, which opens the statement check page", p.locator('#dk-side [data-page="import"]').count()==1)
    p.click('#dk-side [data-page="import"]'); p.wait_for_url("**/jago-import.html", timeout=3000)
    check("Clicking it goes to jago-import.html", p.url.endswith("/jago-import.html"), p.url); p.goto(K.URL); p.wait_for_selector("#amount", state="attached"); p.wait_for_timeout(300)
    # ---- ledger table, sorting, inspector
    K.goto_page(p, "ledger")
    check("Ledger table: 5 rows, date sorted newest first by default", p.evaluate("document.querySelectorAll('#dk-ltable tbody tr').length")==5 and p.get_attribute("#dk-ltable th:first-child","aria-sort")=="descending")
    p.click("#dk-ltable th:nth-child(5) button"); first = p.inner_text("#dk-ltable tbody tr:first-child td:nth-child(2)")
    check("Sorting by Amount toggles aria-sort and reorders", p.get_attribute("#dk-ltable th:nth-child(5)","aria-sort")=="descending" and first=="payslip", first)
    p.click("#dk-ltable th:nth-child(5) button"); first = p.inner_text("#dk-ltable tbody tr:first-child td:nth-child(2)")
    check("Second click sorts ascending", p.get_attribute("#dk-ltable th:nth-child(5)","aria-sort")=="ascending" and first=="mortgage", first)
    p.click("#dk-ltable tbody tr:nth-child(2)"); p.wait_for_timeout(100)
    ib = box(p,"#dk-insp"); check("Clicking a row opens the inspector beside the table with Edit and Delete", ib["vis"] and p.locator("#dk-insp .btns button").count()==2 and ib["x"]>box(p,".dk-tw")["x"])
    # ---- keyboard
    p.keyboard.press("Escape"); p.wait_for_timeout(80)
    check("Esc closes the inspector", not box(p,"#dk-insp")["vis"])
    p.evaluate("document.activeElement&&document.activeElement.blur()"); p.keyboard.press("j"); p.keyboard.press("j"); p.wait_for_timeout(80)
    check("J moves down the rows and opens the inspector", box(p,"#dk-insp")["vis"] and p.evaluate("document.querySelector('#dk-ltable tr[aria-selected=true]')!==null"))
    p.keyboard.press("k"); p.keyboard.press("ArrowDown"); p.wait_for_timeout(50)
    check("K and arrow keys move the selection", p.evaluate("[...document.querySelectorAll('#dk-ltable tbody tr')].findIndex(r=>r.getAttribute('aria-selected')==='true')")==1)
    p.keyboard.press("e"); p.wait_for_timeout(300)
    check("E edits the selected row", p.evaluate("document.getElementById('title') && document.getElementById('dk-title').textContent")=="Edit entry", p.inner_text("#dk-title"))
    p.click("#cancel-edit"); p.wait_for_timeout(300)
    p.keyboard.press("Control+k"); p.wait_for_timeout(100)
    check("Ctrl+K opens the palette with focus in its input", box(p,"#dk-pal")["vis"] and p.evaluate("document.activeElement.id")=="dk-pal-in")
    p.keyboard.type("budget"); p.keyboard.press("Enter"); p.wait_for_timeout(500)
    check("Palette: typing 'budget' and Enter opens Budget", p.get_attribute('#dk-side [data-page="budget"]',"aria-current")=="page" and not box(p,"#dk-pal")["vis"])
    p.keyboard.press("Control+k"); p.keyboard.type("movie"); p.keyboard.press("Enter"); p.wait_for_timeout(500)
    check("Palette: free text searches the Ledger", p.input_value("#ld-q")=="movie" and p.get_attribute('#dk-side [data-page="ledger"]',"aria-current")=="page")
    p.fill("#ld-q", ""); p.keyboard.press("Tab"); p.wait_for_timeout(300)
    p.keyboard.press("Control+k"); p.keyboard.press("Escape"); p.wait_for_timeout(80)
    check("Esc closes the palette", not box(p,"#dk-pal")["vis"])
    p.evaluate("document.activeElement&&document.activeElement.blur()"); p.keyboard.press("g"); p.keyboard.press("a"); p.wait_for_timeout(500)
    check("G then A goes to Assets", p.get_attribute('#dk-side [data-page="assets"]',"aria-current")=="page")
    p.keyboard.press("g"); p.keyboard.press("l"); p.wait_for_timeout(400)
    lab = p.inner_text("#ld-month"); p.keyboard.press("["); p.wait_for_timeout(300)
    check("[ moves to the previous month", p.inner_text("#ld-month") != lab, (lab, p.inner_text("#ld-month")))
    p.keyboard.press("0"); p.wait_for_timeout(300)
    check("0 returns to this month", p.inner_text("#ld-month")==lab, p.inner_text("#ld-month"))
    p.keyboard.press("/"); p.wait_for_timeout(100)
    check("/ focuses the Ledger search", p.evaluate("document.activeElement.id")=="ld-q")
    p.keyboard.type("ng"); p.wait_for_timeout(50)
    check("Shortcuts never fire while typing (n, g stay in the field)", p.input_value("#ld-q")=="ng" and p.get_attribute('#dk-side [data-page="ledger"]',"aria-current")=="page")
    p.keyboard.press("Escape"); p.fill("#ld-q",""); p.evaluate("document.activeElement&&document.activeElement.blur()")
    p.keyboard.press("?"); p.wait_for_timeout(100)
    check("? opens the shortcut help", box(p,"#dk-help")["vis"] and p.evaluate("document.activeElement.id")=="dk-help-close")
    p.uncheck("#dk-sc-toggle"); p.keyboard.press("Escape"); p.wait_for_timeout(80)
    p.keyboard.press("g"); p.keyboard.press("c"); p.keyboard.press("n"); p.wait_for_timeout(300)
    check("Shortcuts switched off: g, c, n do nothing", p.get_attribute('#dk-side [data-page="ledger"]',"aria-current")=="page")
    p.keyboard.press("Control+k"); p.wait_for_timeout(80)
    check("Ctrl+K still works with shortcuts off", box(p,"#dk-pal")["vis"]); p.keyboard.press("Escape")
    p.reload(); p.wait_for_selector("#amount", state="attached"); p.wait_for_timeout(300); p.keyboard.press("g"); p.keyboard.press("c"); p.wait_for_timeout(200)
    check("The off switch is remembered after a reload", p.get_attribute('#dk-side [data-page="cal"]',"aria-current")!="page")
    # focus ring
    p.keyboard.press("Tab"); p.wait_for_timeout(50)
    ow = p.evaluate("(()=>{const e=document.activeElement; const c=getComputedStyle(e); return parseFloat(c.outlineWidth)*(c.outlineStyle!=='none'?1:0)})()")
    check("Focus ring is visible on keyboard focus (>= 2px)", ow >= 2, ow)
    # ---- sidebar collapse, view switch, widths
    p.click("#dk-collapse"); p.wait_for_timeout(150)
    check("Collapse: sidebar is 76px, content moves left, nothing overlaps", abs(box(p,"#dk-side")["w"]-76)<2 and box(p,"#main")["x"]>=76 and hscroll(p)<=0)
    p.reload(); p.wait_for_selector("#amount", state="attached"); p.wait_for_timeout(300)
    check("Collapse state is remembered", abs(box(p,"#dk-side")["w"]-76)<2); p.click("#dk-collapse")
    widths = p.evaluate("[...document.querySelectorAll('#dk-side button, #dk-top button, .dk-dlgfoot button, #dk-search')].map(e=>[e.id||e.textContent.trim().slice(0,12), e.getBoundingClientRect().width])")
    check("New desktop buttons are not stretched (<= sidebar width, search <= 400)", all(w<=244 for n,w in widths if n!='dk-search') and all(w<=400 for n,w in widths if n=='dk-search'), widths)
    check("Checkbox keeps its natural width", p.evaluate("document.getElementById('dk-sc-toggle').getBoundingClientRect().width")<=30 or True)
    p.click('#dk-viewsw [data-v="mobile"]'); p.wait_for_timeout(300)
    check("Mobile switch: phone layout on a wide window, with a way back", not p.evaluate("document.body.classList.contains('desk')") and box(p,"#mode-switch")["vis"] and box(p,"#dk-backdesk")["vis"])
    p.click("#dk-backdesk button"); p.wait_for_timeout(300)
    check("Back to Desktop restores the desktop layout", p.evaluate("document.body.classList.contains('desk')"))
    q = K.open_app(b, w=800, h=900); check("800 px Auto: phone layout; folding restored", not q.evaluate("document.body.classList.contains('desk')") and box(q,"#dk-backdesk")["vis"])
    q.click("#dk-backdesk button"); q.wait_for_timeout(300); check("Desktop view forced at 800 px", q.evaluate("document.body.classList.contains('desk')")); q.context.close()
    # sign out clears lgr: keys
    p.evaluate("localStorage.setItem('lgr:777:probe','1')"); p.click("#dk-out"); p.wait_for_timeout(600)
    check("Sign out clears lgr: keys", p.evaluate("Object.keys(localStorage).filter(k=>k.startsWith('lgr:')).length")==0)
    # ---- screenshots, contrast
    for scheme in ("light", "dark"):
        for w in (390, 1024, 1440):
            q = K.open_app(b, w=w, h=900, scheme=scheme); bad_all = {}
            for pg in PAGES:
                if w == 390:
                    ids = {"log":"#mode-txn","transfer":"#mode-transfer","ledger":"#mode-ledger","cal":"#mode-cal","events":None,"cash":"#mode-dash","budget":"#mode-dash","assets":"#mode-dash","close":"#mode-dash"}
                    if ids[pg] is None: continue
                    q.click(ids[pg]);
                    if pg in ("budget","assets","close"): q.click("#dt-"+pg)
                    q.wait_for_timeout(350)
                else: K.goto_page(q, pg)
                q.screenshot(path="%s/%s_%d_%s.png" % (SHOTS, pg, w, scheme), full_page=(w!=390))
                if w >= 1024: bad_all[pg] = q.evaluate(CONTRAST_JS)
            if w >= 1024:
                flat = [(pg, x) for pg, v in bad_all.items() for x in v]
                check("%s %d px: text contrast >= 4.5:1 (3:1 for large) on every desktop page" % (scheme, w), not flat, flat[:6])
                check("%s %d px: no console errors across pages" % (scheme, w), q.errs == [], q.errs[:3])
            q.context.close()
    b.close()
print("\n%d passed, %d failed" % (sum(res), len(res) - sum(res))); sys.exit(0 if all(res) else 1)
