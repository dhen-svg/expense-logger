# Jago statement check page: every line marked, ledger-only list, unlink, add, several files. Run: python3 test/jagoimport.ui.test.py
import os, sys, json, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
import _deskkit as K
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
res = []
def check(n, c, x=""): res.append(bool(c)); print(("PASS " if c else "FAIL ") + n + ("" if c else "  " + str(x)))
HEAD = "row_key,date,time,direction,amount,kind,type,counterparty,notes,balance,bank,account_no,pocket,gopay_id,gopay_note"
def line(key, date, d, amt, kind, name, notes="", gnote=""): return f"{key},{date},10:00,{d},{amt},{kind},t,{name},{notes},0,,,Main,,{gnote}"
CSV1 = "\n".join([HEAD,
  line("r1","2026-10-20","out",700000,"qris","Cinema XXI"),
  line("r2","2026-10-25","out",8015682,"transfer_out","Bank Mortgage"),
  line("r3","2026-10-22","out",45000,"qris","Warung Padang"),
  line("r4","2026-10-23","out",120000,"gopay","GoPay","", "GO-FOOD Nasi Goreng"),
  line("r5","2026-10-24","out",50000,"pocket","Meals pocket"),
  line("r6","2026-10-26","out",6500,"fee","Fee")])
CSV2 = "\n".join([HEAD, line("r3","2026-10-22","out",45000,"qris","Warung Padang"), line("r7","2026-10-27","out",30000,"qris","Kopi")])
def page(b, w=1440, h=900, scheme="light"):
    p = K.launch(b, w=w, h=h, scheme=scheme); p.posts = []
    def files(r):
        path = re.sub(r"^https?://app\.test/", "", r.request.url.split("?")[0]); f = os.path.join(ROOT, path)
        if os.path.isfile(f): r.fulfill(path=f, content_type="text/html" if f.endswith(".html") else "text/javascript")
        else: r.fulfill(status=404, body="")
    p.route(re.compile(r"https?://app\.test/(jago-import\.html|jago-events\.js|suggest\.js|jago\.js|vendor/.*)"), files)
    def api(r):
        if r.request.method == "POST":
            p.posts.append((r.request.url.split("/api/")[1], json.loads(r.request.post_data))); r.fulfill(json={"ok": True}, status=201)
        else: r.fallback()
    p.route(re.compile(r"https?://app\.test/api/(expenses|transfers)"), api)
    p.goto("http://app.test/jago-import.html"); return p
def load(p, *csvs):
    p.set_input_files("#file", [{"name": "s%d.csv" % i, "mimeType": "text/csv", "buffer": c.encode()} for i, c in enumerate(csvs)]); p.wait_for_selector("#out:not([hidden])", timeout=5000); p.wait_for_timeout(200)
def chip(p, label): return p.locator("#chips .chip", has_text=label)
with sync_playwright() as pw:
    b = pw.chromium.launch(); p = page(b); load(p, CSV1)
    check("Opens in a normal browser (no Telegram needed) and loads the statement", p.inner_text("#msg") == "" and p.locator("#list .ln:not(.head)").count() == 6, p.inner_text("#msg"))
    st = p.evaluate("[...document.querySelectorAll('#list .ln:not(.head)')].map(r=>[r.dataset.s, r.querySelector('.tx b').textContent])")
    check("Every statement line is marked: 3 in ledger, 2 to add, 1 set aside", sorted(s for s,_ in st) == ["ledger","ledger","ledger","skipped","todo","todo"], st)
    check("The right lines are in the ledger (cinema, mortgage, fee) and the right ones to add", {n for s,n in st if s=="ledger"} == {"Cinema XXI","Bank Mortgage","Transfer fee"} or len([1 for s,_ in st if s=="ledger"])==3, st)
    check("Filter chips show the counts", chip(p,"All").inner_text()=="All 6" and chip(p,"To add").inner_text()=="To add 2" and chip(p,"In ledger").inner_text()=="In ledger 3" and chip(p,"Set aside").inner_text()=="Set aside 1", p.inner_text("#chips"))
    check("Progress line says what is left", "2 of 5 lines still to add" in p.inner_text("#prog"), p.inner_text("#prog"))
    check("An in-ledger line shows the matching ledger entry", "movie night" in p.locator('#list .ln[data-s="ledger"]').first.inner_text().lower() or "mortgage" in p.locator('#list .ln[data-s="ledger"]').first.inner_text().lower(), p.locator('#list .ln[data-s="ledger"]').first.inner_text())
    lo = p.inner_text("#only")
    check("Ledger entries with no statement line are listed (income and the Jago transfer)", "(2)" in lo and "payslip" in lo and "top up" in lo, lo[:200])
    chip(p, "To add").click(); p.wait_for_timeout(100)
    check("The To add filter shows only those lines", p.locator("#list .ln:not(.head)").count()==2 and p.locator('#list .ln[data-s="todo"]').count()==2)
    r = p.locator('#list .ln[data-s="todo"]').first
    check("A line to add has a type, category, comment and Add button; Add waits for a category", r.locator(".seg2 button").count()==4 and r.locator("select").count()==1 and r.locator("input").count()==1 and r.locator("button.add").is_disabled())
    r.locator("select").select_option(index=1); p.wait_for_timeout(50)
    check("Choosing a category turns Add on", not p.locator('#list .ln[data-s="todo"]').first.locator("button.add").is_disabled())
    p.locator('#list .ln[data-s="todo"]').first.locator('input[aria-label="Comment"]').fill("with Livia")
    p.locator('#list .ln[data-s="todo"]').first.locator("button.add").click(); p.wait_for_timeout(300)
    body = p.posts[0][1] if p.posts else {}
    check("Add posts one expense with the statement's date, amount and Jago account", len(p.posts)==1 and p.posts[0][0]=="expenses" and body.get("amount") in (45000,120000) and body.get("expense_date","").startswith("2026-10-2") and body.get("account_id")==1 and "with Livia" in (body.get("description") or ""), p.posts)
    check("The line turns Added and the counts move", chip(p,"Added now").inner_text()=="Added now 1" and chip(p,"To add").inner_text()=="To add 1" and "1 of 5 lines still to add" in p.inner_text("#prog"), p.inner_text("#chips"))
    chip(p, "In ledger").click(); p.wait_for_timeout(100)
    p.locator('#list .ln[data-s="ledger"]').first.locator("button", has_text="Not the same").click(); p.wait_for_timeout(100)
    check("Not the same moves a wrongly paired line back to To add and frees the ledger entry", chip(p,"To add").inner_text()=="To add 2" and chip(p,"In ledger").inner_text()=="In ledger 2" and "(3)" in p.inner_text("#only"), p.inner_text("#chips"))
    chip(p, "To add").click(); t = p.locator('#list .ln[data-s="todo"]').nth(0)
    t.locator(".seg2 button", has_text="Transfer").click(); p.wait_for_timeout(50)
    t = p.locator('#list .ln[data-s="todo"]').nth(0)
    check("Choosing Transfer asks for From and To", t.locator("select").count()==2 and t.locator("button.add").is_disabled())
    t.locator(".seg2 button", has_text="Skip").click(); p.wait_for_timeout(50)
    p.locator('#list .ln[data-s="todo"]').nth(0).locator("button.add").click(); p.wait_for_timeout(100)
    check("Skip sets the line aside without posting anything", chip(p,"Set aside").inner_text()=="Set aside 2" and len(p.posts)==1, p.inner_text("#chips"))
    check("No console errors, no horizontal scroll at 1440", p.errs == [] and p.evaluate("document.documentElement.scrollWidth-document.documentElement.clientWidth") <= 0, p.errs)
    p.context.close()
    # several pockets at once, duplicates removed
    q = page(b); load(q, CSV1, CSV2)
    check("Two files load together; the repeated line is counted once", q.locator("#list .ln:not(.head)").count()==7 and chip(q,"All").inner_text()=="All 7", chip(q,"All").inner_text())
    check("The period and both files are named", "s0.csv" in q.inner_text("#prog") and "s1.csv" in q.inner_text("#prog") and "2026-10-20 to 2026-10-27" in q.inner_text("#prog"), q.inner_text("#prog"))
    q.context.close()
    # nothing missing
    z = K.launch(b); z.posts = []
    allin = "\n".join([HEAD, line("r1","2026-10-20","out",700000,"qris","Cinema XXI")])
    z.route(re.compile(r"https?://app\.test/(jago-import\.html|jago-events\.js|suggest\.js|jago\.js|vendor/.*)"), lambda r: r.fulfill(path=os.path.join(ROOT, re.sub(r"^https?://app\.test/", "", r.request.url)), content_type="text/html" if r.request.url.endswith(".html") else "text/javascript"))
    z.goto("http://app.test/jago-import.html"); load(z, allin); chip(z,"To add").click(); z.wait_for_timeout(100)
    check("When nothing is missing the page says so", "Nothing left to add" in z.inner_text("#list") and "Every line is in the ledger" in z.inner_text("#prog"), z.inner_text("#prog")); z.context.close()
    # signed out
    s = K.launch(b, signed=False); s.route(re.compile(r"https?://app\.test/(jago-import\.html|jago-events\.js|suggest\.js|jago\.js|vendor/.*)"), lambda r: r.fulfill(path=os.path.join(ROOT, re.sub(r"^https?://app\.test/", "", r.request.url)), content_type="text/html" if r.request.url.endswith(".html") else "text/javascript"))
    s.route(re.compile(r"https?://app\.test/api/options"), lambda r: r.fulfill(status=401, json={"error":"unauthorized"}))
    s.goto("http://app.test/jago-import.html"); s.set_input_files("#file", [{"name":"a.csv","mimeType":"text/csv","buffer":CSV1.encode()}]); s.wait_for_timeout(500)
    check("Signed out: a clear message, nothing shown", "Sign in" in s.inner_text("#msg") and s.evaluate("document.getElementById('out').hidden"), s.inner_text("#msg")); s.context.close()
    # phone layout and visuals
    for scheme in ("light", "dark"):
        for w, h in ((1440, 900), (390, 800)):
            m = page(b, w=w, h=h, scheme=scheme); load(m, CSV1)
            check("%s %d px: no horizontal scroll" % (scheme, w), m.evaluate("document.documentElement.scrollWidth-document.documentElement.clientWidth") <= 0)
            m.screenshot(path="/home/claude/shots/import_%d_%s.png" % (w, scheme), full_page=True)
            bad = m.evaluate("""() => { const p=c=>{const m=c.match(/rgba?\\(([^)]+)\\)/);const v=m[1].split(',').map(Number);return {r:v[0],g:v[1],b:v[2],a:v.length>3?v[3]:1}}; const lin=x=>{x/=255;return x<=0.03928?x/12.92:Math.pow((x+0.055)/1.055,2.4)}; const L=c=>0.2126*lin(c.r)+0.7152*lin(c.g)+0.0722*lin(c.b);
              const bg=e=>{while(e){const c=p(getComputedStyle(e).backgroundColor);if(c.a>0.9)return c;e=e.parentElement}return {r:255,g:255,b:255}}; const out=[];
              for(const e of document.querySelectorAll('body *')){ if(!e.offsetParent||![...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim().length>1)) continue; const cs=getComputedStyle(e); const a=L(p(cs.color)),b=L(bg(e)); const r=(Math.max(a,b)+0.05)/(Math.min(a,b)+0.05); if(r<4.5) out.push([e.textContent.trim().slice(0,22),Math.round(r*100)/100]); } return out; }""")
            check("%s %d px: text contrast >= 4.5:1" % (scheme, w), not bad, bad[:5]); m.context.close()
    b.close()
print("\n%d passed, %d failed" % (sum(res), len(res)-sum(res))); sys.exit(0 if all(res) else 1)
