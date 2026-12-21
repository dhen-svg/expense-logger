// Jago statement lines against the ledger: matching, nearest day, ledger-only entries. Run: node test/jagomatch.test.mjs
import { buildEvents, matchLedger, parseCsv } from "../jago-events.js";
let pass = 0, fail = 0; const check = (n, c, x = "") => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + n + (c ? "" : "  " + JSON.stringify(x))); };
const head = "row_key,date,time,direction,amount,kind,type,counterparty,notes,balance,bank,account_no,pocket,gopay_id,gopay_note";
const csv = (rows) => head + "\n" + rows.join("\n");
const L = (key, date, dir, amt, kind, name, notes = "") => `${key},${date},10:00,${dir},${amt},${kind},t,${name},${notes},0,,,Main,,`;
const ev = (rows) => buildEvents(parseCsv(csv(rows)));
const E = (kind, date, amount, extra = {}) => ({ kind, date, amount, account: "Jago", ...extra });

let events = ev([L("a", "2026-10-02", "out", 25000, "qris", "Kopi A"), L("b", "2026-10-05", "out", 25000, "qris", "Kopi B"), L("c", "2026-10-07", "in", 1000000, "transfer_in", "Someone")]);
let r = matchLedger(events, [E("expense", "2026-10-05", 25000, { description: "kopi b" }), E("expense", "2026-10-02", 25000, { description: "kopi a" })]);
check("two equal amounts on different days pair with the right day", events[0].match.description === "kopi a" && events[1].match.description === "kopi b", events.map((e) => e.match));
check("an unmatched line goes to toAdd and has no match", r.toAdd.length === 1 && r.toAdd[0].key === "c" && r.toAdd[0].match === null);
check("each ledger entry is used once", r.inLedger.length === 2 && new Set(r.inLedger.map((x) => x.entry)).size === 2);

events = ev([L("a", "2026-10-02", "out", 50000, "qris", "Toko")]);
check("a date within 2 days still matches", matchLedger(events, [E("expense", "2026-10-04", 50000)]).inLedger.length === 1);
events = ev([L("a", "2026-10-02", "out", 50000, "qris", "Toko")]);
check("3 days apart does not match", matchLedger(events, [E("expense", "2026-10-05", 50000)]).toAdd.length === 1);
events = ev([L("a", "2026-10-02", "out", 50000, "qris", "Toko")]);
check("a different amount or account does not match", matchLedger(events, [E("expense", "2026-10-02", 50001), E("expense", "2026-10-02", 50000, { account: "GoPay" }), E("income", "2026-10-02", 50000)]).toAdd.length === 1);

events = ev([L("a", "2026-10-02", "out", 50000, "qris", "Toko"), L("p", "2026-10-03", "out", 100000, "pocket", "Meals pocket")]);
r = matchLedger(events, [E("expense", "2026-10-02", 50000)]);
check("pocket moves are set aside, not compared", r.skipped.length === 1 && r.skipped[0].key === "p" && r.inLedger.length === 1);

events = ev([L("a", "2026-10-02", "out", 50000, "qris", "Toko"), L("z", "2026-10-20", "out", 9000, "qris", "Warung")]);
const stray = E("expense", "2026-10-10", 77000, { description: "typo?" });
r = matchLedger(events, [E("expense", "2026-10-02", 50000), stray, E("expense", "2026-09-01", 1, { description: "before" }), E("expense", "2026-10-25", 1, { description: "after" }), E("expense", "2026-10-10", 5, { account: "GoPay", description: "other account" }), E("transfer", "2026-10-11", 300, { from: "Jago", to: "Cash", account: undefined, description: "cash" }), E("transfer", "2026-10-11", 400, { from: "Cash", to: "GoPay", account: undefined })]);
check("ledger entries with no statement line are listed, only Jago ones inside the period", r.ledgerOnly.length === 2 && r.ledgerOnly.includes(stray) && r.ledgerOnly.some((x) => x.description === "cash"), r.ledgerOnly.map((x) => x.description));
check("a statement with nothing missing leaves toAdd empty", matchLedger(ev([L("a", "2026-10-02", "out", 50000, "qris", "Toko")]), [E("expense", "2026-10-02", 50000)]).toAdd.length === 0);

events = ev([L("a", "2026-10-02", "out", 300, "cash", "ATM")]);
check("a cash withdrawal matches a Jago to Cash transfer", matchLedger(events, [E("transfer", "2026-10-02", 300, { from: "Jago", to: "Cash", account: undefined })]).inLedger.length === 1);
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
