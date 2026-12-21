// Mortgage schedule: principal outstanding and committed payments by date. Run: node test/mortgage.test.mjs
import { mortgageAt, mortgageSchedule } from "../functions/api/_mortgage.js";
let pass = 0, fail = 0; const check = (n, c, x = "") => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + n + (c ? "" : "  " + JSON.stringify(x))); };
const a = mortgageAt("2024-10-24"), b = mortgageAt("2024-10-25"), c = mortgageAt("2026-12-31"), d = mortgageAt("2034-09-25"), e = mortgageAt("2040-01-01");
check("before the first payment nothing is paid", a.paid === 0 && a.remaining === 120 && a.principal_outstanding === 600000000, a);
check("the first payment date counts that payment", b.paid === 1 && b.principal_outstanding === 595000000, b);
check("27 payments by 31 Dec 2026, 93 to come", c.paid === 27 && c.remaining === 93 && c.principal_outstanding === 465000000, c);
check("committed payments are the remaining payments times the instalment", c.committed === Math.round(93 * 8015681.61), c);
check("the last payment clears the principal", d.paid === 120 && d.principal_outstanding === 0 && d.committed === 0, d);
check("after payoff it stays at zero", e.paid === 120 && e.principal_outstanding === 0);
check("principal outstanding never goes up as dates advance", ["2025-01-31", "2025-06-30", "2026-02-28", "2027-02-28", "2030-12-31"].map((x) => mortgageAt(x).principal_outstanding).every((v, i, arr) => i === 0 || v <= arr[i - 1]));
check("a payment on the 31st does not skip a short month", mortgageAt("2024-02-29", { MORT_FIRST_PAYMENT: "2024-01-31" }).paid === 2);
const o = mortgageAt("2025-03-10", { MORT_PRINCIPAL: "1200", MORT_MONTHS: "12", MORT_MONTHLY: "110", MORT_FIRST_PAYMENT: "2025-01-10" });
check("the environment can override the schedule", o.paid === 3 && o.principal_outstanding === 900 && o.committed === 990 && mortgageSchedule({ MORT_MONTHS: "12" }).months === 12, o);
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
