# Opens the files written by report.test.mjs with real tools. Run by that test.
import sys, warnings, glob, subprocess
warnings.simplefilter("ignore")
from openpyxl import load_workbook
from pypdf import PdfReader
res=[]
def check(n,c,x=""): res.append(bool(c)); print(("PASS " if c else "FAIL ")+n+("" if c else "  "+str(x)))
x=glob.glob("/tmp/report-test/closed/*.xlsx")[0]; wb=load_workbook(x)
check("xlsx opens with the eight sheets", wb.sheetnames==["Summary","Spending","Income","Accounts","Net worth","Valuations","Transactions","Checks"], wb.sheetnames)
ws=wb["Summary"]; rows={r[0].value:r[1].value for r in ws.iter_rows(min_row=1) if r[0].value}
check("xlsx summary: came in, spent, kept and rate", rows.get("Came in")==50000000 and rows.get("Spent")==8167182 and rows.get("Kept")==41832818 and abs(rows.get("Savings rate")-0.836656)<1e-4, rows)
check("xlsx summary: states it is closed", any("Closed by Dheny" in str(c.value) for r in ws.iter_rows() for c in r if c.value))
sp=wb["Spending"]; sr=[[c.value for c in r] for r in sp.iter_rows(min_row=2)]
check("xlsx spending: category, subcategory rows and total", sr[0][0]=="Financial Obligations" and sr[0][3]==8022182 and any(r[1]=="Dining & Meals" and r[3]==145000 and r[2]==200000 and r[5]==-55000 for r in sr) and sr[-1][0]=="Total" and sr[-1][3]==8167182, sr[:3])
hd=[c.value for c in sp[1]]
check("xlsx spending: columns are plan, spent, share, over or under, last month, change", hd[2:]==["Plan","Spent","Share","Over (+) or under (-) plan","Last month","Change"], hd)
check("xlsx spending: header frozen, filter on, money format", sp.freeze_panes=="A2" and sp.auto_filter.ref is not None and sp["C2"].number_format=="#,##0")
inc=[[c.value for c in r] for r in wb["Income"].iter_rows(min_row=2)]
check("xlsx income against plan", inc[0][:4]==["Active Income",50000000,55000000,-5000000], inc[0])
nw=[[c.value for c in r] for r in wb["Net worth"].iter_rows(min_row=1)]
tot=[r for r in nw if r[0]=="Net worth"][0]; inv=[r for r in nw if r[0]=="Investment"][0]
check("xlsx net worth: total now, last month, year end and the changes", tot[1]==251877818 and tot[2]==210000000 and tot[3]==41877818 and abs(tot[4]-0.199418)<1e-4 and tot[5]==142000000 and tot[6]==109877818 and abs(tot[7]-0.773789)<1e-4, tot)
check("xlsx net worth: by class", inv[1]==108000000 and inv[2]==95000000 and inv[3]==13000000 and inv[5]==70000000 and inv[6]==38000000, inv)
check("xlsx net worth: headers carry the comparison dates", "30 Sep 2026" in str(nw[0][2]) and "31 Dec 2025" in str(nw[0][5]), nw[0])
ac=[[c.value for c in r] for r in wb["Accounts"].iter_rows(min_row=2)]
j=[r for r in ac if r[0]=="Jago"][0]
check("xlsx accounts: Jago reconciles", j[9]=="Matches" and j[8]==0, j)
va=wb["Valuations"]; vr=[[c.value for c in r] for r in va.iter_rows(min_row=2)]
check("xlsx valuations: rows and net worth", len([r for r in vr if r[1] in ("Jago","Fund","USD")])==3 and any(r[0]=="Net worth" and r[9]==53097818+108000000+90780000 for r in vr), vr[-6:])
tr=[[c.value for c in r] for r in wb["Transactions"].iter_rows(min_row=2)]
check("xlsx transactions: five entries and two transfers in date order", len(tr)==7 and [r[0] for r in tr]==sorted(r[0] for r in tr) and any(r[2]=="Transfer" and r[7]=="Jago" and r[8]=="Stockbit" and r[9]==7000000 for r in tr), tr[:2])
ck=[[c.value for c in r] for r in wb["Checks"].iter_rows(min_row=2)]
check("xlsx checks: results and manual list", any(r[0]=="Salary is logged" and r[1]=="Pass" for r in ck) and any(r[1]=="Done" for r in ck))
for kind,label in (("closed","CLOSED"),("draft","DRAFT")):
    f=glob.glob(f"/tmp/report-test/{kind}/*.pdf")[0]; r=PdfReader(f); t="\n".join(p.extract_text() for p in r.pages)
    check(f"pdf ({kind}) has several pages, the title and the status", len(r.pages)>=3 and "Month report" in t and "Oct 2026" in t and label in t, [len(r.pages), t[:80]])
    check(f"pdf ({kind}) shows the key sections", all(s in t for s in ("Where the money went","Income against plan","Account reconciliation","Checklist","Net worth at 31 Oct 2026","Valuation rows","Dec 2025")), [s for s in ("Where the money went","Account reconciliation","Net worth at 31 Oct 2026") if s not in t])
    check(f"pdf ({kind}) shows the net worth drift in words", "On last month (30 Sep 2026): up Rp 41.877.818 (+19,9%)" in t and "Since the end of last year (31 Dec 2025): up Rp 109.877.818 (+77,4%)" in t, [l for l in t.splitlines() if "last" in l][:4])
    hl=next((l for l in t.splitlines() if "Over / under" in l and "Last month" in l), "")
    check(f"pdf ({kind}) money table columns: plan, spent, share, over or under, last month, change", hl!="" and hl.index("Plan")<hl.index("Spent")<hl.index("Share")<hl.index("Over / under")<hl.index("Last month")<hl.index("Change"), hl)
    check(f"pdf ({kind}) shows the figures", "Rp 50.000.000" in t and "Rp 8.167.182" in t and "Rp 8.022.182" in t and "Page 1 of" in t)
    check(f"pdf ({kind}) has no replaced characters", "?" not in t.replace("(?)",""), [l for l in t.splitlines() if "?" in l][:3])
c=glob.glob("/tmp/report-test/closed/transactions-*.csv")[0]; txt=open(c,encoding="utf-8-sig").read().splitlines()
check("transactions csv: header and rows", txt[0].startswith("date,") and len(txt)==8, len(txt))
v=glob.glob("/tmp/report-test/closed/valuations-*.csv")[0]; vt=open(v,encoding="utf-8-sig").read().splitlines()
check("valuations csv: header and three rows", vt[0].startswith("snapshot_date,") and len(vt)==4 and "2026-10-31" in vt[1], vt[:2])
print(f"\n{sum(res)} passed, {len(res)-sum(res)} failed"); sys.exit(0 if all(res) else 1)
