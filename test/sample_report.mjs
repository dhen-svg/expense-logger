// Builds a full sample report from invented but realistic data. Run: node test/sample_report.mjs
import fs from "node:fs";
import { env, reset, db } from "./_fake.mjs";
import { loadReportData, buildReportPdf, buildReportXlsx, valuationsCsv, shortReport } from "../functions/api/_report.js";
import { buildCsv, parsePeriod } from "../functions/api/_export.js";

reset();
const cats = [[1,"Active Income","income"],[2,"Debt Repayment","income"],[3,"Yield Income","income"],[4,"Other Income","income"],[10,"Meals","expense"],[11,"Mobility","expense"],[12,"Household","expense"],[13,"Entertainment & Lifestyle","expense"],[14,"Family & Social","expense"],[15,"Financial Obligations","expense"],[16,"Gadget & Connectivity","expense"],[17,"Giving","expense"],[18,"Health & Wellness","expense"],[19,"Personal Care","expense"],[20,"Others","expense"]];
const subs = [[101,1,"Routine Base Pay"],[102,1,"Variable Pay"],[103,2,"Debt Repayment"],[104,3,"Dividend"],[105,4,"Asset Rental"],[110,10,"Dining & Meals"],[111,10,"Groceries"],[120,11,"Daily Transportation"],[121,11,"Vehicle"],[130,12,"Housing"],[131,12,"Utilities & Bills"],[132,12,"Household Consumption"],[133,12,"Household Goods"],[140,13,"Entertainment"],[141,13,"Hobbies & Recreation"],[150,14,"Social & Gifts"],[160,15,"Debt & Financing"],[161,15,"Taxes & Fees"],[162,15,"Insurance"],[163,15,"Other Deductions"],[170,16,"Connectivity"],[171,16,"Digital Services"],[180,17,"Giving & Social"],[181,17,"Religious Giving"],[190,18,"Medical & Healthcare"],[191,18,"Fitness & Wellness"],[200,19,"Personal Services"],[201,19,"Personal Goods"],[210,20,"Others"]];
db.expense_categories = cats.map(([id, name, type]) => ({ id, name, type }));
db.expense_subcategories = subs.map(([id, category_id, name]) => ({ id, category_id, name }));
const subCat = new Map(subs.map(([id, c]) => [id, c]));
const accts = [[1,"Jago","IDR","spending"],[2,"Bank BSI Mudharabah","IDR","spending"],[3,"Gopay","IDR","spending"],[4,"Cash","IDR","spending"],[5,"Stockbit","IDR","investment"],[6,"KBVS-ARA","IDR","investment"],[7,"Bibit","IDR","investment"],[8,"IBKR","USD","investment"],[9,"DBS USD Account","USD","savings"]];
db.payment_accounts = accts.map(([id, name, currency, account_type]) => ({ id, name, currency, account_type }));
db.spenders = [{ id: 1, name: "Dheny" }, { id: 2, name: "Livia" }];

// October entries: [day, time, subcategory, account, amount, description, tags]
const oct = [
  [25,"09:00",101,1,52000000,"Payslip October, gross pay"],[25,"09:00",161,1,4100000,"Pph21 withheld on the payslip",["non-cash"]],[25,"09:00",163,1,1350000,"BPJS and DPLK deductions",["non-cash"]],
  [5,"08:00",105,2,3000000,"Rent received, second house"],[10,"09:30",103,1,2000000,"Paid back by Satriya"],[20,"10:00",104,1,185000,"Dividend"],
  [25,"08:00",160,2,8015682,"Mortgage installment"],[1,"09:00",130,2,3000000,"Rent, Kontrakan"],[1,"10:00",162,1,1100000,"Insurance premium"],
  [12,"19:00",131,1,685000,"Electricity"],[13,"08:30",131,3,215000,"Water"],[15,"11:00",131,1,120000,"Gas"],[8,"10:00",170,1,449000,"Home internet"],[8,"10:05",170,3,150000,"Phone credit"],[3,"21:00",171,3,189000,"Streaming and cloud storage"],
  [2,"17:30",111,1,612000,"Groceries"],[9,"17:45",111,1,548000,"Groceries"],[16,"18:00",111,1,701000,"Groceries"],[23,"17:15",111,3,455000,"Groceries"],[30,"16:50",111,1,590000,"Groceries"],
  [3,"12:30",110,3,82000,"Lunch"],[6,"19:10",110,3,145000,"Dinner"],[11,"20:00",110,1,310000,"Dinner with friends"],[14,"12:15",110,3,68000,"Lunch"],[18,"19:30",110,3,265000,"Dinner"],[21,"13:00",110,4,54000,"Lunch"],[27,"19:45",110,1,890000,"Family dinner"],[29,"12:40",110,3,91000,"Lunch"],
  [4,"07:45",120,3,120000,"Ride hailing"],[10,"08:10",120,3,85000,"Ride hailing"],[17,"08:00",120,1,210000,"Fuel"],[24,"07:50",120,3,140000,"Ride hailing"],[19,"15:00",121,1,640000,"Motorbike service"],
  [7,"14:00",140,1,1350000,"Weekend trip, hotel"],[8,"13:00",140,3,480000,"Weekend trip, meals and fun"],[22,"20:00",140,1,650000,"Concert tickets"],[15,"16:00",141,1,420000,"Hobby supplies"],
  [13,"11:30",150,1,750000,"Birthday gift"],[17,"10:30",190,1,560000,"Clinic visit"],[2,"06:30",191,3,300000,"Gym membership"],
  [19,"11:00",200,4,150000,"Haircut"],[28,"15:30",201,1,520000,"Shirts"],[25,"07:00",180,4,100000,"Tips"],[26,"06:30",181,1,500000,"Religious giving"],
  [14,"14:30",133,1,780000,"Household goods"],[20,"12:00",132,3,360000,"Household consumption"],[30,"09:00",210,4,75000,"Unsorted cash"],
];
// September: the same pattern with small, repeatable differences, so last month can be compared
const fixed = new Set([101,105,160,130,162,161,163,103]);
const sep = oct.filter((r) => r[0] <= 30).map(([d, t, sub, acc, amt, desc, tags]) => [d, t, sub, acc, fixed.has(sub) ? amt : Math.round((amt * (0.85 + ((sub * 37) % 30) / 100)) / 1000) * 1000, desc, tags]);
let id = 1; const ledger = [];
const push = (y, m, [d, t, sub, acc, amt, desc, tags]) => ledger.push({ id: id++, expense_date: `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`, expense_time: t, category_id: subCat.get(sub), subcategory_id: sub, account_id: acc, amount: amt, description: desc, tags: tags || [], used_by_ids: [1], txn_no: `${String(y).slice(2)}${String(m).padStart(2, "0")}${String(id).padStart(4, "0")}` });
sep.forEach((r) => push(2026, 9, r)); oct.forEach((r) => push(2026, 10, r));
// Transfers in October: contributions at the stage 1 split, plus a top-up of Gopay
const transfers = []; let tid = 1;
const addTransfer = (d, from, to, out, inn, fee, desc) => { let feeId = null; if (fee) { feeId = id++; ledger.push({ id: feeId, expense_date: `2026-10-${d}`, expense_time: "10:00", category_id: 15, subcategory_id: 161, account_id: from, amount: fee, description: `Transfer fee T26100${tid}`, tags: ["transfer-fee"], used_by_ids: [], txn_no: `2610${String(feeId).padStart(4, "0")}` }); } transfers.push({ id: tid, txn_no: `T26100${tid}`, transfer_date: `2026-10-${d}`, transfer_time: "10:00", from_account_id: from, to_account_id: to, amount_out: out, amount_in: inn, fee_amount: fee, fee_ledger_id: feeId, description: desc }); tid++; };
addTransfer("26", 1, 7, 3500000, 3500000, 6500, "IDR emergency fund"); addTransfer("26", 1, 9, 2100000, 118, 6500, "USD emergency fund"); addTransfer("26", 1, 8, 1400000, 79, 6500, "Global ETF"); addTransfer("04", 1, 3, 500000, 500000, 0, "Gopay top-up");
db.expense_ledger = ledger; db.transfers = transfers;
// Snapshots: spending accounts close exactly at opening plus the movement of October
const flow = (a) => { let n = 0; for (const r of ledger) if (r.account_id === a && r.expense_date >= "2026-10-01") n += (r.category_id <= 4 ? 1 : -1) * r.amount; for (const t of transfers) { if (t.from_account_id === a) n -= t.amount_out; if (t.to_account_id === a) n += t.amount_in; } return n; };
const O = "2026-09-30", C = "2026-10-31", FX0 = 17650, FX1 = 17905.2;
const row = (d, platform, name, cls, acc, native, cur = "IDR", fx = 1, qty = 1) => ({ snapshot_date: d, platform, name, class: cls, subtype: cur === "IDR" ? "" : "Foreign currency", currency: cur, qty, price: native / qty, value_native: native, fx_rate: fx, idr_value: Math.round(native * fx * 100) / 100, valuation_date: d, logger_account: acc });
const sp = { Jago: 18400000, "Bank BSI Mudharabah": 9500000, Gopay: 4200000, Cash: 850000 };
db.asset_snapshots = [];
for (const [d, k] of [[O, 0], [C, 1]]) {
  for (const a of accts.filter((x) => x[3] === "spending")) db.asset_snapshots.push(row(d, a[1] === "Jago" ? "Bank Jago" : a[1] === "Gopay" ? "GoPay" : a[1] === "Cash" ? "Physical" : "Bank BSI", a[1], "Cash", a[1], sp[a[1]] + (k ? flow(a[0]) : 0)));
  db.asset_snapshots.push(row(d, "Bibit", "Money market fund", "Investment", "Bibit", k ? 17961000 : 14400000), row(d, "KBVS", "IDX Core portfolio", "Investment", "KBVS-ARA", k ? 534300000 : 520000000), row(d, "Stockbit", "IDX Satellite portfolio", "Investment", "Stockbit", k ? 207500000 : 210000000), row(d, "Stockbit", "Stockbit cash", "Cash", "Stockbit", 4000000),
    row(d, "Interactive Brokers", "Global ETF", "Investment", "IBKR", k ? 5439 : 5300, "USD", k ? FX1 : FX0), row(d, "Bank DBS", "DBS USD Account", "Cash", "DBS USD Account", k ? 5118 : 5000, "USD", k ? FX1 : FX0),
    row(d, "Property", "House", "Property", null, 1250000000), row(d, "Vehicle", "Motorbike", "Vehicle", null, 23500000), row(d, "Dana pensiun", "Retirement plan", "Retirement Plan", null, k ? 59640000 : 58931139), row(d, "Bank BSI", "Mortgage", "Liability", null, k ? -769505434 : -777521116));
}
// End of last year, to show the drift of the year
{ const D = "2025-12-31", fx = 16500; db.asset_snapshots.push(
  row(D, "Bank Jago", "Jago", "Cash", "Jago", 12000000), row(D, "Bank BSI", "Bank BSI Mudharabah", "Cash", "Bank BSI Mudharabah", 6000000), row(D, "GoPay", "Gopay", "Cash", "Gopay", 800000), row(D, "Physical", "Cash", "Cash", "Cash", 600000),
  row(D, "Bibit", "Money market fund", "Investment", "Bibit", 6000000), row(D, "KBVS", "IDX Core portfolio", "Investment", "KBVS-ARA", 430000000), row(D, "Stockbit", "IDX Satellite portfolio", "Investment", "Stockbit", 150000000), row(D, "Stockbit", "Stockbit cash", "Cash", "Stockbit", 2000000),
  row(D, "Interactive Brokers", "Global ETF", "Investment", "IBKR", 3900, "USD", fx), row(D, "Bank DBS", "DBS USD Account", "Cash", "DBS USD Account", 3200, "USD", fx),
  row(D, "Property", "House", "Property", null, 1200000000), row(D, "Vehicle", "Motorbike", "Vehicle", null, 30000000), row(D, "Dana pensiun", "Retirement plan", "Retirement Plan", null, 52000000), row(D, "Bank BSI", "Mortgage", "Liability", null, -860000000)); }
const plan = { 110: 2400000, 111: 3000000, 120: 900000, 121: 500000, 130: 3000000, 131: 1500000, 132: 700000, 133: 600000, 140: 2000000, 141: 500000, 150: 600000, 160: 8015682, 161: 4200000, 162: 1100000, 163: 1350000, 170: 650000, 171: 300000, 180: 100000, 181: 500000, 190: 800000, 191: 300000, 200: 450000, 201: 500000 };
db.budgets = Object.entries(plan).map(([s, v]) => ({ year: 2026, month: 10, category_id: subCat.get(Number(s)), subcategory_id: Number(s), planned_amount: v }));
db.income_plan = [{ year: 2026, month: 10, category_id: 1, planned_amount: 52000000 }, { year: 2026, month: 10, category_id: 4, planned_amount: 3000000 }];
db.month_close = [{ id: 1, year: 2026, month: 10, status: "closed", ticks: Object.fromEntries(["m1", "m2", "m3", "m4", "m5", "m6", "m7"].map((k) => [k, true])), notes: "SAMPLE DATA for illustration only. These are invented figures, not real accounts.\nEntertainment is over plan because of the weekend trip and the concert, both one-offs.\nObligations include Pph21 and deductions withheld on the payslip.", closed_at: "2026-11-02T03:00:00Z", closed_by: "Dheny" }];

const d = await loadReportData(env, 2026, 10, "2026-11-02");
const out = "/mnt/user-data/outputs/sample-report"; fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(`${out}/sample-report-2026-10.pdf`, buildReportPdf(d)); fs.writeFileSync(`${out}/sample-report-2026-10.xlsx`, buildReportXlsx(d));
const built = await buildCsv(env, parsePeriod("2026-10")); fs.writeFileSync(`${out}/sample-transactions-2026-10.csv`, built.csv); fs.writeFileSync(`${out}/sample-valuations-2026-10.csv`, valuationsCsv(d));
fs.writeFileSync(`${out}/sample-short-report-for-the-group.txt`, shortReport(d).replace(/<\/?b>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">"));
console.log(shortReport(d).replace(/<\/?b>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")); console.log("\nchecks:", d.checks.map((c) => c.id + ":" + c.state).join(" ")); console.log("recon:", d.accounts.map((a) => a.account + ":" + a.state).join(" "));
