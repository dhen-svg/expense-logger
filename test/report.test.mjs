// Report data, short message, Excel, PDF, CSV and the endpoint. Run: node test/report.test.mjs
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import { env, hdr, reset, call, post, check, tickAll, db, sent, docs, setFailDocs, done, S } from "./_fake.mjs";
import { loadReportData, shortReport, buildReportXlsx, buildReportPdf, valuationsCsv, sendReportFiles } from "../functions/api/_report.js";
import { onRequestPost as reportPost } from "../functions/api/report.js";
import { onRequestPost as exportPost } from "../functions/api/export.js";

const seed = () => {
  reset();
  db.budgets.splice(0, db.budgets.length, { year: 2026, month: 10, category_id: 13, subcategory_id: 50, planned_amount: 200000 }, { year: 2026, month: 10, category_id: 15, subcategory_id: 33, planned_amount: 8015682 });
  db.income_plan = [{ year: 2026, month: 10, category_id: 1, planned_amount: 55000000 }];
  db.asset_snapshots.push(S("2026-09-30", "Jago", "Cash", "Jago", 30000000), S("2026-09-30", "Fund", "Investment", "Stockbit", 95000000), S("2026-09-30", "USD", "Cash", "DBS USD Account", 85000000, 4800, "USD", 17700),
    S("2025-12-31", "Jago", "Cash", "Jago", 12000000), S("2025-12-31", "Fund", "Investment", "Stockbit", 70000000), S("2025-12-31", "USD", "Cash", "DBS USD Account", 60000000, 3500, "USD", 17142.857));
};
const rep = (body, h = hdr) => reportPost({ request: new Request("http://x/api/report", { method: "POST", headers: { ...h, "Content-Type": "application/json" }, body: JSON.stringify(body) }), env });

seed();
let d = await loadReportData(env, 2026, 10, "2026-11-02");
check("data: month figures", d.summary.income === 50000000 && d.summary.expense === 8167182 && d.summary.kept === 41832818 && Math.abs(d.summary.rate - 0.836656) < 1e-4, d.summary);
check("data: no earlier month this year gives no comparison", d.summary.prev === null && d.categories.every((c) => c.prev === null));
check("data: categories by size, with the plan and the variance", d.categories[0].name === "Financial Obligations" && d.categories[0].amount === 8022182 && d.categories[0].plan === 8015682 && d.categories[0].variance === 6500 && d.categories.find((c) => c.name === "Meals").variance === -55000, d.categories.map((c) => [c.name, c.amount, c.plan]));
check("data: subcategories carry their plan", d.categories.find((c) => c.name === "Meals").subs[0].name === "Dining & Meals" && d.categories.find((c) => c.name === "Meals").subs[0].plan === 200000);
check("data: income against its plan, plan for the month and to date", d.income[0].amount === 50000000 && d.income[0].plan === 55000000 && d.summary.plan === 8215682 && d.summary.ytd.plan === 8215682, [d.income, d.summary.plan]);
check("data: contributions are transfers from spending to investment or savings", d.summary.contributions === 7000000 + 1780000 && d.contributions.length === 2, d.contributions);
check("data: transactions are the five entries and two transfers, in date order", d.transactions.length === 7 && d.transactions.map((t) => t.date + t.time).join() === [...d.transactions.map((t) => t.date + t.time)].sort().join(), d.transactions.length);
check("data: valuations are the month-end rows, net worth from the snapshot", d.valuations.length === 3 && d.assets.latest_date === "2026-10-31" && d.assets.previous_date === "2026-10-07", d.assets && d.assets.latest_date);
check("data: an open month is a draft with the open items counted", d.meta.closed === false && d.meta.open_items === 7, d.meta);
check("data: accounts carry the reconciliation", d.accounts.find((a) => a.account === "Jago").state === "pass");

check("data: net worth is compared with the last month-end and the end of last year, by class", d.assets.compare.month.net_worth === 210000000 && d.assets.compare.year.net_worth === 142000000 && d.assets.compare.now_by_class.Cash === 143877818 && d.assets.compare.month.by_class.Investment === 95000000 && d.assets.compare.year.by_class.Cash === 72000000, d.assets.compare);
let t = shortReport(d);
check("short report: header says draft, with the headline figures", /MONTH REPORT · Oct 2026<\/b> \(DRAFT/.test(t) && t.includes("Came in Rp 50,0 jt") && t.includes("Spent Rp 8,2 jt") && t.includes("Kept Rp 41,8 jt (84%)"), t);
check("short report: biggest categories, plan, contributions, net worth and funds", t.includes("Biggest: Financial Obligations Rp 8,0 jt (98%)") && t.includes("Against plan: spent Rp 8,2 jt of Rp 8,2 jt (99%)") && t.includes("Contributions: Rp 8,8 jt") && t.includes("Net worth Rp 251,9 jt: up Rp 41,9 jt (+19,9%) on last month, up Rp 109,9 jt (+77,4%) since Dec 2025") && t.includes("Emergency funds"), t);
check("short report: says how many items are open", t.includes("Draft: 7 checklist item(s) still open."), t);
check("short report: HTML in names is escaped", !shortReport({ ...d, categories: [{ ...d.categories[0], name: "A<b>&" }] }).includes("<b>&"));
check("valuations csv: BOM, header and rows", valuationsCsv(d).startsWith("\uFEFFsnapshot_date,") && valuationsCsv(d).split("\r\n").length === 5);

// the closed version
await tickAll(); let p = await post({ action: "close" });
check("setup: month closes", p.status === 200 && p.data.status === "closed", p.data.blocking_open);
const dc = await loadReportData(env, 2026, 10, "2026-11-02"); t = shortReport(dc);
check("short report: a closed month says who closed it", dc.meta.closed && !t.includes("DRAFT") && /Checked and closed by Dheny on \d+ \w+ 202\d\./.test(t), t.split("\n").pop());

fs.rmSync("/tmp/report-test", { recursive: true, force: true }); fs.mkdirSync("/tmp/report-test/closed", { recursive: true }); fs.mkdirSync("/tmp/report-test/draft", { recursive: true });
fs.writeFileSync("/tmp/report-test/closed/report-2026-10.xlsx", buildReportXlsx(dc)); fs.writeFileSync("/tmp/report-test/closed/report-2026-10.pdf", buildReportPdf(dc));
fs.writeFileSync("/tmp/report-test/draft/report-2026-10.pdf", buildReportPdf(d));
const sentDocs = []; docs.length = 0;
let r = await sendReportFiles(env, 7, dc, ["pdf", "xlsx", "csv"]);
for (const x of docs) { const name = x.file.name; sentDocs.push(name); fs.writeFileSync("/tmp/report-test/closed/" + name, Buffer.from(await x.file.arrayBuffer())); }
check("send: pdf, xlsx and both csv files reach the chat", r.sent.length === 4 && r.failed.length === 0 && sentDocs.includes("report-2026-10.pdf") && sentDocs.includes("report-2026-10.xlsx") && sentDocs.includes("transactions-2026-10.csv") && sentDocs.includes("valuations-2026-10.csv") && docs.every((x) => x.chat === "7"), sentDocs);
fs.writeFileSync("/tmp/report-test/closed/report-2026-10.pdf", Buffer.from(await docs.find((x) => x.file.name.endsWith(".pdf")).file.arrayBuffer()));
docs.length = 0; r = await sendReportFiles(env, 7, d, ["pdf"]); check("send: a draft is named as a draft", r.sent[0] === "report-2026-10-DRAFT.pdf");
docs.length = 0; setFailDocs(true); r = await sendReportFiles(env, 7, dc, ["pdf"]); check("send: a refused file is reported as failed", r.failed.length === 1 && r.sent.length === 0); setFailDocs(false);

// the endpoint
let res = await rep({ year: 2026, month: 10 }, {}); check("endpoint: auth required", res.status === 401);
res = await rep({ year: 2026, month: 13 }); check("endpoint: bad month rejected", res.status === 400);
res = await rep({ year: 2026, month: 10, action: "preview" }); let j = await res.json(); check("endpoint: preview returns the short text", res.status === 200 && j.closed === true && j.text.includes("MONTH REPORT"), j);
docs.length = 0; sent.length = 0; res = await rep({ year: 2026, month: 10, formats: ["pdf"] }); j = await res.json(); check("endpoint: sends only the chosen format to the user's chat", res.status === 200 && j.sent.length === 1 && docs.length === 1 && docs[0].chat === "7" && j.posted === false, j);
sent.length = 0; res = await rep({ year: 2026, month: 10, formats: [], group: true }); j = await res.json(); check("endpoint: posts the short report to the group for a closed month", res.status === 200 && j.posted === true && sent.some((m) => m.chat_id === "-100" && m.text.includes("MONTH REPORT")), j);
await post({ action: "reopen" }); sent.length = 0; res = await rep({ year: 2026, month: 10, group: true }); check("endpoint: refuses to post a draft to the group", res.status === 409 && !sent.some((m) => m.text && m.text.includes("MONTH REPORT")));
docs.length = 0; res = await rep({ year: 2026, month: 10, formats: ["pdf"] }); j = await res.json(); check("endpoint: a draft's files are still sent, marked as drafts", res.status === 200 && j.draft === true && docs[0].file.name.includes("DRAFT"), j);
setFailDocs(true); res = await rep({ year: 2026, month: 10, formats: ["pdf"] }); check("endpoint: explains when the bot cannot message you", res.status === 502 && /\/start/.test((await res.json()).error)); setFailDocs(false);

const py = spawnSync("python3", ["test/report_files.py"], { encoding: "utf8" }).stdout.split("\n");
for (const line of py) { if (line.startsWith("PASS ")) check("files: " + line.slice(5), true); else if (line.startsWith("FAIL ")) check("files: " + line.slice(5), false); }
done();
