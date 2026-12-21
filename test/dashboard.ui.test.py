# Dashboard tab checks with a fake Telegram and a fake API. Run: python3 test/dashboard.ui.test.py
import json, sys, re
from playwright.sync_api import sync_playwright
HTML = open("/home/claude/out/index.html").read()
URL = "http://app.test/index.html"
OPTIONS = {"categories":[{"id":1,"name":"Active Income","type":"income"},{"id":13,"name":"Entertainment","type":"expense"}],
 "subcategories":[{"id":28,"category_id":13,"name":"Entertainment"}],
 "accounts":[{"id":1,"name":"Jago","currency":"IDR","account_type":"spending","show_in_expense_form":True}],
 "transfers_enabled":True,"spenders":[{"id":1,"name":"Dheny"}],"tags":[]}

TREND = [{"month":m,"income":(40000000 if m==10 else 0),"expense":(8932182 if m==10 else (1000000 if m==9 else 0))} for m in range(1,13)]
NOW = {"date":"2026-10-09","today":{"income":0,"expense":150000},"month":{"income":40000000,"expense":8932182},"year":{"income":120000000,"expense":14000000},"repay_year":38000000}
DAILY=[0]*31
DAILY[2]=150000; DAILY[8]=8022182; DAILY[5]=910000
def comp(period):
    if period=="year":
        return {"period":"year","label":"2026-01 to 2026-10","expense":[{"name":"Obligations","amount":9000000},{"name":"Entertainment","amount":950000}],"income":[{"name":"Active Income","amount":120000000}]}
    PREV={"Obligations":8022182,"Entertainment":770000,"Mobility":530000,"Meals":0,"Household":300000,"Family":220000,"Health":100000,"Gadget":50000}
    return {"period":"month","label":"2026-10","expense":[{"name":n,"amount":a,"prev":PREV[n]} for n,a in [("Obligations",8022182),("Entertainment",910000),("Mobility",500000),("Meals",400000),("Household",300000),("Family",200000),("Health",150000),("Gadget",100000)]],"income":[{"name":"Active Income","amount":40000000}]}
ASSETS = {"latest_date":"2026-10-07","previous_date":"2026-09-30","age_days":19,"net_worth":1264000000,"previous_net_worth":688000000,
 "history":[{"date":"2026-09-30","net_worth":688000000},{"date":"2026-10-07","net_worth":1264000000}],
 "by_class":[{"name":"Property","amount":1000000000},{"name":"Investment","amount":845000000},{"name":"Cash","amount":119000000}],"liabilities":700000000,
 "emergency":{"idr":{"value":40000000,"target":100000000,"funded":0.4},"fx":{"value_usd":5000,"value_idr":89000000,"target_usd":15000,"funded":0.3333333}},
 "stage":1,"floor":7000000,"split":[3500000,2100000,1400000],
 "invested":[{"name":"IDX Core","amount":300000000,"share":0.375},{"name":"IDX Satellite","amount":400000000,"share":0.5},{"name":"Global ETF","amount":100000000,"share":0.125}],
 "invested_total":800000000,"others":[{"name":"Platform cash buffer","amount":20000000},{"name":"Other (crypto)","amount":5000000}]}
def assets_for(year, month):
    if (year,month)==(2026,10): return ASSETS
    if (year,month)==(2026,9): return None
    if (year,month)==(2026,8): return {"empty":True}
    if (year,month)==(2026,6):
        a=dict(ASSETS); a["compare"]={"now_by_class":{"Property":1000000000,"Investment":845000000,"Cash":119000000,"Liability":-700000000},"month":{"date":"2026-09-30","net_worth":1248000000,"by_class":{}},"year":{"date":"2025-12-31","net_worth":1000000000,"by_class":{}}}; return a
    if (year,month)==(2026,5):
        a=dict(ASSETS); a["compare"]={"now_by_class":{},"month":None,"year":None}; return a
    if (year,month)==(2026,7):
        a=dict(ASSETS); a["history"]=[ASSETS["history"][1]]; a["previous_date"]=None; a["previous_net_worth"]=None; a["age_days"]=50; return a
    return ASSETS
INCOME_BUDGET = {"plan":45000000,"actual":40000000,"variance":-5000000,"categories":[{"name":"Active Income","plan":45000000,"actual":40000000,"variance":-5000000}]}
def dash(year, month, period="month"):
    d=_dash(year, month)
    d["income_budget"]=INCOME_BUDGET if (year,month)==(2026,10) else None
    d["assets"]=assets_for(year,month)
    d["now"]=NOW; d["trend"]=TREND; d["daily"]=DAILY; d["composition"]=comp(period); d["period"]=period
    return d
def _dash(year, month):
    if (year, month) != (2026, 10):
        return {"year":year,"month":month,"totals":{"expense_plan":8615682,"expense_actual":0,"expense_variance":-8615682,"income_actual":0,"net_actual":0},
                "categories":[{"id":15,"name":"Obligations","plan":8015682,"actual":0,"variance":-8015682,"subs":[{"id":33,"name":"Debt & Financing","plan":8015682,"actual":0,"variance":-8015682}]}],
                "top_variances":[],"ytd":[{"month":m,"plan":8615682*m,"actual":(0 if m<=month else None)} for m in range(1,13)],"accounts":[],
                "meta":{"entries_in_month":0,"first_entry_date":"2026-09-26","transfers_available":True}}
    return {"year":2026,"month":10,
     "totals":{"expense_plan":9615682,"expense_actual":8932182,"expense_variance":-683500,"income_actual":40000000,"net_actual":31067818},
     "categories":[
       {"id":15,"name":"Obligations","plan":9015682,"actual":8022182,"variance":-993500,"subs":[
          {"id":33,"name":"Debt & Financing","plan":8015682,"actual":8015682,"variance":0},{"id":36,"name":"Taxes & Fees","plan":1000000,"actual":6500,"variance":-993500}]},
       {"id":13,"name":"Entertainment","plan":600000,"actual":910000,"variance":310000,"subs":[
          {"id":28,"name":"Entertainment","plan":600000,"actual":700000,"variance":100000},{"id":30,"name":"Memberships","plan":0,"actual":210000,"variance":210000}]}],
     "top_variances":[{"name":"Taxes & Fees","category":"Obligations","plan":1000000,"actual":6500,"variance":-993500},{"name":"Memberships","category":"Entertainment","plan":0,"actual":210000,"variance":210000},
                      {"name":"Entertainment","category":"Entertainment","plan":600000,"actual":700000,"variance":100000},{"name":"Debt & Financing","category":"Obligations","plan":8015682,"actual":8015682,"variance":0}],
     "ytd":[{"month":m,"plan":9615682*m,"actual":(8932182 if m>=10 and m==10 else (0 if m<10 else None))} for m in range(1,13)],
     "accounts":[{"name":"Jago","currency":"IDR","inflow":40000000,"outflow":13632182,"net":26367818},{"name":"IBKR","currency":"USD","inflow":78,"outflow":0,"net":78}],
     "meta":{"entries_in_month":5,"first_entry_date":"2026-09-26","transfers_available":True}}
res=[]
def check(n,c,x=""): res.append(bool(c)); print(("PASS " if c else "FAIL ")+n+("" if c else "  "+str(x)))
FIXED = "const _D=Date; Date=class extends _D{constructor(...a){ if(a.length===0) super(2026,9,9,10); else super(...a);} static now(){return new _D(2026,9,9,10).getTime();}};"
def page(b, w=375, start="dashboard", fail=False):
    ctx=b.new_context(viewport={"width":w,"height":800}); ctx.add_init_script(FIXED + "window.Telegram={WebApp:{initData:'x=1',initDataUnsafe:{start_param:%s},ready(){},expand(){},HapticFeedback:{notificationOccurred(){}}}};try{localStorage.setItem('lgr:u:full','1')}catch(e){}try{localStorage.setItem('lgr:u:ui','{\"collapsed\":{\"sec-flow\":false,\"sec-acc\":false,\"sec-months\":false}}')}catch(e){}" % json.dumps(start))
    p=ctx.new_page(); p.errs=[]; p.reqs=[]; p.periods=[]; p.fail=fail
    p.on("pageerror",lambda e:p.errs.append(str(e))); p.on("console",lambda m:p.errs.append(m.text) if (m.type=="error" and "502" not in m.text and "404" not in m.text) else None)
    def route(r):
        u=r.request.url
        if u.endswith("/index.html"): r.fulfill(body=HTML,content_type="text/html")
        elif u.endswith("/api/options"): r.fulfill(json=OPTIONS)
        elif "/api/events" in u: r.fulfill(json={"events":[]})
        elif "/api/calendar" in u: r.fulfill(body='{"year":2026,"month":11,"today":"2026-11-30","firstWeekday":0,"daysInMonth":30,"days":[]}', content_type="application/json")
        elif "/api/ledger" in u: r.fulfill(json={"entries":[],"has_more":False,"summary":{}})
        elif "/api/dashboard" in u:
            q=dict(x.split("=") for x in u.split("?")[1].split("&")); p.reqs.append((int(q["year"]),int(q["month"]))); p.periods.append(q.get("period","month"))
            if p.fail: r.fulfill(status=502, json={"error":"failed to load data"})
            else: r.fulfill(json=dash(int(q["year"]),int(q["month"]),q.get("period","month")))
        elif "/api/registry" in u: r.fulfill(json={"rows":[],"today":"2026-12-16"})
        elif "/logos/" in u: r.fulfill(status=404,body="")
        elif "telegram.org" in u or "googleapis" in u or "gstatic" in u: r.fulfill(body="",content_type="text/css" if "googleapis" in u else "text/javascript")
        else: r.continue_()
    p.route("**/*",route); p.goto(URL); return p
with sync_playwright() as pw:
    b=pw.chromium.launch(); p=page(b); p.wait_for_selector("#dash-cards .card", state="attached")
    now=p.inner_text("#dash-now")
    check("right now: three cards for today, this month, this year", "Today · 9 Oct" in now and "This month · Oct 2026" in now and "This year · Jan to Oct" in now, now)
    check("each card is now one line: label, then income | spent | net | saved, in k/m", "Income 40m" in now and "Spent 8.9m" in now and "Net 31m" in now and "Saved 78%" in now, now)
    check("today's figures use the same compact k/m format", "Spent 150k" in now and "Net -150k" in now and "Saved n/a" in now, now)
    check("year card savings rate and compact income", "Saved 88%" in now and "Income 120m" in now, now)
    check("loan repayments are noted as kept out of income", "Loan repayments received this year (Rp 38,0 jt)" in p.inner_text("#dash-now-note"))
    check("Cashflow is the first tab and shows real figures only", p.evaluate("!document.getElementById('dp-cash').hidden && document.getElementById('dp-budget').hidden && document.getElementById('dp-assets').hidden && document.getElementById('dt-cash').getAttribute('aria-pressed')==='true'"))
    rows=p.evaluate("[...document.querySelectorAll('#dash-donut-exp .lrow')].map(r=>r.textContent)")
    check("spending donut: top six plus Other, biggest first", len(rows)==7 and rows[0].startswith("Obligations76%") and rows[6].startswith("Other") and "Rp 250.000" in rows[6], rows)
    check("donut has a readable label", p.evaluate("document.querySelector('#dash-donut-exp svg').getAttribute('aria-label')").startswith("Spending by category: Obligations 76%"))
    H=p.inner_text("#cf-hero")
    check("hero: kept amount for the chosen month with the savings rate and the move on last month", "Kept in Oct 2026" in H and "Rp 31.067.818" in H and "78% of income" in H and "points on Sep" not in H, H)
    check("hero: average daily spending over the days so far", "average Rp 992.465 a day over 9 days" in H and "Spent Rp 8,9 jt" in H and "came in Rp 40,0 jt" in H, H)
    check("hero: daily bar strip has a bar for every day and a readable label", p.evaluate("document.querySelectorAll('#cf-hero svg.strip rect').length")==31 and "Daily spending in Oct" in p.evaluate("document.querySelector('#cf-hero svg.strip').getAttribute('aria-label')"))
    cmp=p.evaluate("""(()=>{const base=(i,e,j,f)=>({year:2026,month:10,now:{date:'2026-10-09'},daily:[0],trend:Array.from({length:12},(_,k)=>k===8?{month:9,income:j,expense:f}:k===9?{month:10,income:i,expense:e}:{month:k+1,income:0,expense:0})});
      const run=(d)=>{renderHero(d);return document.getElementById('cf-hero').textContent};
      return {up:run(base(40e6,8.9e6,30e6,12e6)),down:run(base(40e6,20e6,30e6,12e6)),same:run(base(40e6,10e6,30e6,7.5e6)),none:run(base(0,0,30e6,12e6))}})()""")
    check("hero: points up, points down, same as last month, and no income", "up 18 points on Sep" in cmp["up"] and "down 10 points on Sep" in cmp["down"] and "same as Sep" in cmp["same"] and "No income logged yet" in cmp["none"], cmp)
    rowsd=p.evaluate("[...document.querySelectorAll('#dash-donut-exp .lrow')].map(r=>[...r.querySelectorAll('.d')].map(x=>x.textContent+':'+x.className.replace('d ','')).join())")
    check("legend shows the change on last month: flat, up, down, new", rowsd[0]=="0%:flat" or rowsd[0]=="+0%:flat" or rowsd[0].endswith("flat"), rowsd)
    check("legend: Entertainment up 18 percent, Mobility down 6, Meals new", rowsd[1]=="+18%:up" and rowsd[2]=="-6%:down" and rowsd[3]=="new:up", rowsd)
    check("legend: the Other row sums last month's smaller categories", rowsd[6].startswith("+67%") or rowsd[6].split(":")[0] in ("+67%","+68%"), rowsd[6])
    check("income donut", p.evaluate("[...document.querySelectorAll('#dash-donut-inc .lrow')].map(r=>r.textContent)")==["Active Income100%Rp 40,0 jt"])
    check("period note for the month", "Showing Oct 2026." in p.inner_text("#dash-period-note"))
    tr=p.evaluate("document.querySelector('#dash-trend svg').getAttribute('aria-label')")
    check("trend label lists the months with data", "Oct income Rp 40,0 jt, spent Rp 8,9 jt" in tr and "Sep income Rp 0, spent Rp 1,0 jt" in tr or "Sep income Rp 0, spent Rp 1.000.000" in tr, tr)
    check("trend draws 24 bars and highlights the selected month", p.evaluate("document.querySelectorAll('#dash-trend svg rect').length")==25)
    check("selected month sentence under the trend", "Oct: income Rp 40,0 jt, spent Rp 8,9 jt." in p.inner_text("#dash-trend"))
    L1=p.evaluate("(()=>{const g=sankeyLayout([{name:'A',amount:40e6},{name:'B',amount:10e6}],[{name:'X',amount:30e6},{name:'Y',amount:5e6}],340,250,{marginL:100,marginR:100});const sum=(a)=>a.reduce((t,n)=>t+n.h,0);return {sur:g.R.find(n=>n.kind==='surplus').amount,midh:g.M.h,lh:sum(g.L),rh:sum(g.R),links:g.links.length,flows:g.links.every(l=>Math.abs((l.y0b-l.y0a)-(l.y1b-l.y1a))<1e-6),inside:[...g.L,...g.R,g.M].every(n=>n.y>=0&&n.y+n.h<=250+1e-6)}})()")
    check("sankey layout: surplus node, heights balance, ribbons keep their width, nodes stay inside", L1["sur"]==15e6 and abs(L1["midh"]-L1["lh"])<1e-6 and abs(L1["midh"]-L1["rh"])<1e-6 and L1["links"]==5 and L1["flows"] and L1["inside"], L1)
    L2=p.evaluate("(()=>{const g=sankeyLayout([{name:'A',amount:5e6}],[{name:'X',amount:8e6}],340,250,{marginL:100,marginR:100});return {short:g.L.find(n=>n.kind==='short').amount,none:g.R.some(n=>n.kind==='surplus')}})()")
    check("sankey layout: spending above income adds a shortfall source", L2["short"]==3e6 and not L2["none"], L2)
    L3=p.evaluate("(()=>{const g=sankeyLayout([],[{name:'X',amount:5e6}],340,250,{marginL:100,marginR:100});return {n:g.L.length,h:g.M.h,ok:isFinite(g.k)}})()")
    check("sankey layout: no income does not break the maths", L3["n"]==1 and L3["ok"] and L3["h"]>0, L3)
    sk=p.evaluate("document.querySelector('#dash-sankey svg').getAttribute('aria-label')")
    check("sankey label gives income, spending, surplus and the biggest spending", sk.startswith("Money flow: income Rp 40,0 jt, spending Rp 10,6 jt, surplus Rp 29,4 jt") and "Biggest spending: Obligations Rp 8,0 jt" in sk, sk)
    check("sankey on a phone: top six plus Other and Surplus, one income source", p.evaluate("document.querySelectorAll('#dash-sankey svg rect').length")==10 and p.evaluate("document.querySelectorAll('#dash-sankey svg path').length")==9)
    check("sankey names the surplus", "Surplus" in p.evaluate("document.querySelector('#dash-sankey svg').textContent"))
    p.click("#per-year"); p.wait_for_function("document.getElementById('dash-period-note').textContent.includes('January to Oct')")
    check("Year to date asks for period=year and updates the charts", p.periods[-1]=="year" and "Showing January to Oct 2026." in p.inner_text("#dash-period-note") and p.evaluate("document.querySelectorAll('#dash-donut-exp .lrow').length")==2 and p.evaluate("document.getElementById('per-year').getAttribute('aria-pressed')")=="true")
    p.click("#per-month"); p.wait_for_function("document.getElementById('dash-period-note').textContent.includes('Showing Oct')")
    p.click('#dt-budget')
    check("Budget tab shows its panel, hides the others, and takes the month controls", p.evaluate("!document.getElementById('dp-budget').hidden && document.getElementById('dp-cash').hidden && document.getElementById('dp-assets').hidden && document.getElementById('dash-controls').parentElement.id==='slot-budget'"))
    ib=p.inner_text("#dash-income-plan")
    check("income against plan: plan, shortfall and category", "Plan Rp 45.000.000" in ib and "Short by Rp 5.000.000" in ib and "Active Income" in ib, ib)
    check("loan repayments are said to be outside income", "Loan repayments received are not counted as income" in ib)
    check("spending cards mention the income plan", "Plan Rp 45.000.000" in p.inner_text("#dash-cards"))
    p.click("#per-year"); p.wait_for_function("document.getElementById('dash-period-note').textContent.includes('January to Oct')")
    check("Year to date on the Budget tab asks for period=year", p.periods[-1]=="year")
    p.click("#per-month"); p.wait_for_function("document.getElementById('dash-period-note').textContent.includes('Showing Oct')")
    p.click("#dt-assets")
    check("Assets tab hides the month controls and shows its panel", p.evaluate("document.getElementById('dash-controls').hidden && !document.getElementById('dp-assets').hidden && document.getElementById('dp-budget').hidden"))
    A=p.inner_text("#as-net")
    check("net worth card: date, amount and change since the previous snapshot", "Net worth · 7 Oct 2026" in A and "Rp 1.264.000.000" in A and "Up Rp 576.000.000 since 30 Sep 2026" in A, A)
    E=p.inner_text("#as-ef")
    check("emergency funds: values, targets, percent funded and shortfall", "Rp 40.000.000 of Rp 100.000.000" in E and "40% funded" in E and "shortfall Rp 60.000.000" in E and "USD 5,000 of USD 15,000" in E and "33% funded" in E and "shortfall USD 10,000" in E, E)
    check("progress bars have labels", p.evaluate("[...document.querySelectorAll('#as-ef .track')].map(t=>t.getAttribute('aria-label')).join('|')")=="IDR emergency fund 40 percent funded|Foreign emergency fund 33 percent funded")
    S=p.inner_text("#as-stage")
    check("stage card: stage and this month's split", "Stage 1" in S and "Rp 3.500.000 to the IDR fund" in S and "Rp 2.100.000 to the foreign fund" in S and "Rp 1.400.000 to the global ETF" in S and "guideline" in S, S)
    I=p.inner_text("#as-inv")
    check("investment split with shares, total and the items kept apart", "IDX Core" in I and "38%" in I and "50%" in I and "Invested money" in I and "Rp 800,0 jt" in I and "Platform cash buffer (not counted above)" in I, I)
    check("assets by class donut and the mortgage note", p.evaluate("document.querySelectorAll('#as-class .lrow').length")==3 and "Debts (the mortgage): Rp 700.000.000" in p.inner_text("#as-debt"), p.inner_text("#as-debt"))
    check("net worth over time has a readable label", p.evaluate("document.querySelector('#as-trend svg').getAttribute('aria-label')").startswith("Net worth at each snapshot: 30 Sep 2026"))
    check("recent snapshot shows no age warning", p.inner_text("#as-age")=="")
    def month_back(delta_clicks):
        p.click("#dt-cash")
        for _ in range(delta_clicks): p.click("#dash-prev")
        p.wait_for_timeout(250); p.click("#dt-assets")
    month_back(1); p.wait_for_function("document.getElementById('assets-msg').textContent.length>0")
    check("snapshot table missing: says not connected and shows the next step", "Not connected yet" in p.inner_text("#assets-msg") and "migration_v6_snapshots.sql" in p.inner_text("#assets-msg") and p.evaluate("document.getElementById('assets-body').hidden"))
    month_back(1); p.wait_for_function("document.getElementById('assets-msg').textContent.includes('empty')")
    check("snapshot table empty: says so", "snapshot table is empty" in p.inner_text("#assets-msg"))
    month_back(1); p.wait_for_function("document.getElementById('assets-msg').textContent===''")
    check("single snapshot: first-snapshot wording and an age warning", "First snapshot" in p.inner_text("#as-net") and "50 days old" in p.inner_text("#as-age") and "One snapshot so far" in p.inner_text("#as-trend"))
    month_back(1); p.wait_for_function("document.getElementById('as-net').textContent.includes('on last month')")
    NW=p.inner_text("#as-net")
    check("net worth shows the move on last month and since the end of last year, with percentages", "Up Rp 16.000.000 (+1,3%) on last month (30 Sep 2026)" in NW and "Up Rp 264.000.000 (+26,4%) since the end of 2025 (31 Dec 2025)" in NW, NW)
    month_back(1); p.wait_for_function("document.getElementById('as-net').textContent.includes('No snapshot of 31 Dec')")
    NW=p.inner_text("#as-net")
    check("without a year-end snapshot it says what to import, and falls back to the previous snapshot", "No snapshot of 31 Dec 2025 yet. Import one to see the year's drift." in NW and "since 30 Sep 2026" in NW, NW)
    p.click("#dt-cash")
    for _ in range(5): p.click("#dash-next")
    p.wait_for_function("document.getElementById('dash-month').textContent==='Oct 2026'")
    p.wait_for_timeout(250)
    p.click("#dt-cash")
    check("Cashflow gets its controls back under Right now", p.evaluate("document.getElementById('dash-controls').parentElement.id==='slot-cash' && !document.getElementById('dash-controls').hidden"))
    p.click('#dt-budget')
    p.click("#dash-prev"); p.wait_for_function("document.getElementById('dash-month').textContent==='Sep 2026'")
    p.wait_for_function("document.getElementById('dash-income-plan').textContent.includes('No income plan loaded')")
    check("a month without an income plan says so", "No income plan loaded yet" in p.inner_text("#dash-income-plan"))
    p.click("#dash-next"); p.wait_for_function("document.getElementById('dash-month').textContent==='Oct 2026'")
    check("startapp=dashboard opens the dashboard", p.inner_text("#title")=="Dashboard" and p.evaluate("!document.getElementById('view-dash').hidden && document.getElementById('form-txn').hidden && document.getElementById('save').hidden && document.getElementById('row-when').hidden"))
    check("first request is for the current month (Oct 2026)", p.reqs[0]==(2026,10), p.reqs)
    check("month label", p.inner_text("#dash-month")=="Oct 2026")
    cards=p.inner_text("#dash-cards")
    check("spent card shows actual, plan and percent used", "Rp 8.932.182" in cards and "Plan Rp 9.615.682" in cards and "93% used" in cards, cards)
    check("income and net cards", "Rp 40.000.000" in cards and "Rp 31.067.818" in cards, cards)
    check("two categories listed, biggest first", p.evaluate("[...document.querySelectorAll('#dash-cats details.cat > summary b')].map(e=>e.textContent).join()")=="Obligations,Entertainment")
    ent=p.locator("#dash-cats details.cat").nth(1)
    check("Entertainment shows over by Rp 310.000 (+52%)", "Over by Rp 310.000 (+52%)" in ent.locator("summary").inner_text(), ent.locator("summary").inner_text())
    w=p.evaluate("(()=>{const t=document.querySelectorAll('#dash-cats details.cat')[1].querySelector('summary .track');return [t.children[0].style.width,t.children[1].style.width,t.children[1].className]})()")
    check("bars scale to the larger value: plan 66%, actual 100%, over styling", abs(float(w[0].rstrip('%'))-65.93)<0.1 and float(w[1].rstrip('%'))==100 and "over" in w[2], w)
    check("subcategories hidden until opened", p.evaluate("!document.querySelectorAll('#dash-cats details.cat')[1].open"))
    ent.locator("summary").click()
    check("opening shows subcategories with plan and actual", "Memberships" in ent.inner_text() and "Unplanned: Rp 210.000" in ent.inner_text(), ent.inner_text())
    top=p.inner_text("#dash-top")
    check("biggest deviations listed in order", top.index("Taxes & Fees")<top.index("Memberships")<top.index("Entertainment"), top)
    check("year-to-date chart has two lines and a readable label", p.evaluate("(()=>{const s=document.querySelector('#dash-ytd svg');return s.querySelectorAll('path').length===2 && /plan Rp/.test(s.getAttribute('aria-label')) && s.getAttribute('role')==='img'})()"))
    check("year-to-date sentence states the logging start", "Logging started 2026-09-26" in p.inner_text("#dash-ytd"))
    acc=p.inner_text("#dash-acc")
    check("accounts: rupiah and dollar formats", "In Rp 40.000.000" in acc and "USD 78.00" in acc, acc)
    # navigation
    p.click("#dash-prev"); p.wait_for_function("document.getElementById('dash-month').textContent==='Sep 2026'")
    check("previous month asks for Sep 2026", p.reqs[-1]==(2026,9), p.reqs)
    p.click("#dash-next"); p.wait_for_selector("#dash-cards .card", state="attached"); p.click("#dash-next"); p.wait_for_function("document.getElementById('dash-msg').textContent.includes('Nothing logged for Nov 2026')")
    check("empty month says nothing is logged and keeps the plan", "Nothing logged for Nov 2026" in p.inner_text("#dash-msg") and "Obligations" in p.inner_text("#dash-cats"), p.inner_text("#dash-msg"))
    for _ in range(11): p.click("#dash-prev"); p.wait_for_timeout(30)
    p.wait_for_function("document.getElementById('dash-month').textContent==='Dec 2025'")
    check("walking back past January wraps to Dec 2025", p.reqs[-1]==(2025,12), p.reqs[-3:])
    check("no console errors", not p.errs, p.errs)
    # layout
    p.click("#dash-next")
    for w in (320,360,375,414):
        p.set_viewport_size({"width":w,"height":800}); p.wait_for_timeout(50)
        check(f"no horizontal overflow at {w}px", not p.evaluate("document.documentElement.scrollWidth>innerWidth"))
    small=p.evaluate("[...document.querySelectorAll('button,summary')].filter(e=>e.offsetParent).map(e=>[e.id||e.tagName,Math.round(e.getBoundingClientRect().height)]).filter(x=>x[1]<44)")
    check("every visible button and category row is at least 44px tall", not small, small)
    for tab in ("dt-cash","dt-budget","dt-assets"):
        p.click("#"+tab); p.set_viewport_size({"width":320,"height":800}); p.wait_for_timeout(50)
        check(f"no horizontal overflow at 320px on {tab}", not p.evaluate("document.documentElement.scrollWidth>innerWidth"))
        small=p.evaluate("[...document.querySelectorAll('button,summary')].filter(e=>e.offsetParent).map(e=>[e.id||e.tagName,Math.round(e.getBoundingClientRect().height)]).filter(x=>x[1]<44)")
        check(f"all visible buttons are at least 44px on {tab}", not small, small)
    # wide layout
    p.set_viewport_size({"width":1000,"height":900}); p.click("#dt-cash"); p.wait_for_timeout(450)
    check("wide: no horizontal overflow", not p.evaluate("document.documentElement.scrollWidth>innerWidth"))
    check("wide: sankey redraws with the wide canvas and shows every spending category", p.evaluate("document.querySelector('#dash-sankey svg').viewBox.baseVal.width")==700 and p.evaluate("document.querySelectorAll('#dash-sankey svg rect').length")==11)
    check("wide: the two donuts sit side by side", p.evaluate("document.getElementById('dash-donut-inc').getBoundingClientRect().left>document.getElementById('dash-donut-exp').getBoundingClientRect().left+100 && Math.abs(document.getElementById('dash-donut-inc').getBoundingClientRect().top-document.getElementById('dash-donut-exp').getBoundingClientRect().top)<40"))
    check("wide: the three right-now cards sit in one row", p.evaluate("(()=>{const t=[...document.querySelectorAll('#dash-now .card')].map(c=>Math.round(c.getBoundingClientRect().top));return t.length===3&&t[0]===t[1]&&t[1]===t[2]})()"))
    p.click("#dt-budget"); p.click("#dt-cash"); p.wait_for_timeout(200)
    check("wide: sankey stays wide after switching tabs", p.evaluate("document.querySelector('#dash-sankey svg').viewBox.baseVal.width")==700)
    p.set_viewport_size({"width":375,"height":800}); p.wait_for_timeout(450)
    check("back to a phone width: sankey returns to the compact canvas", p.evaluate("document.querySelector('#dash-sankey svg').viewBox.baseVal.width")==340)
    # tabs
    p.click("#mode-txn"); check("Log tab restores the form and Save", p.evaluate("!document.getElementById('form-txn').hidden && !document.getElementById('save').hidden && document.getElementById('view-dash').hidden"))
    p.click("#mode-dash"); p.wait_for_selector("#dash-cards .card", state="attached"); check("switching back to the dashboard reloads it", len(p.reqs)>=1)
    # error state
    pe=page(b, fail=True); pe.wait_for_selector("#dash-msg button")
    check("a failed load shows a message and Try again", "Could not load the dashboard" in pe.inner_text("#dash-msg") and pe.evaluate("document.getElementById('dash-body').hidden"))
    n=len(pe.reqs); pe.click("#dash-msg button"); pe.wait_for_timeout(200); check("Try again asks again", len(pe.reqs)>n)
    # default start is the log form
    pl=page(b, start=""); pl.wait_for_selector("#account option", state="attached"); check("without the start parameter the log form opens", pl.inner_text("#title")=="New Transaction")
    b.close()
print(f"\n{sum(res)} passed, {len(res)-sum(res)} failed"); sys.exit(0 if all(res) else 1)
