# Dashboard: three views (Cashflow, Budget, Assets)

Optional database steps: migration_v5_income_plan.sql (income against plan in Budget) and migration_v6_snapshots.sql plus a snapshot CSV (the Assets view).

## 1. Code
Upload to your GitHub repo (drag the whole `functions` folder so paths are kept):
- `index.html` (changed)
- `functions/api/dashboard.js` (changed)
Check the Cloudflare deployment is built from your newest commit and says Success.

## 2. The three views (inside the Dashboard tab)
**Cashflow: the real figures only.** Right now (today, this month, this year to date: income, spent, net, saved), then Explore (month arrows and a Month / Year to date switch), donuts of spending and income by category, the Money flow (Sankey) from income into spending and surplus, the month by month trend, and money in and out per account. If spending is higher than income, the gap shows as a shortfall source. On a phone the Sankey shows the top six spending categories plus Other; in a wide window it shows up to ten.

**Budget: real against plan.** Spending against plan (cards), by category with subcategories, income against plan, biggest deviations, and the whole-year cumulative line. The Month / Year to date switch applies here too, so you can read the plan against actual for the year so far.

**Assets: the helicopter view.** Net worth with the change since the previous snapshot, net worth over time, what you own by class (donut), the mortgage as a debt, the two emergency funds against their targets, the current contribution stage with this month's split of the floor, and the investment split. It reads the table asset_snapshots, so run `migration_v6_snapshots.sql` and import a month-end snapshot CSV first. Until then it says "Not connected yet". After the first import it shows one point, and each month-end snapshot adds another.

## Definitions
- Income excludes the category Debt Repayment (loans paid back to you). Income is gross, before Pph21 and payslip deductions.
- Spent includes everything logged as an expense, including Pph21 and payslip deductions.
- Transfers between your own accounts are never income or spending. A transfer fee counts as spending.
- "Right now" always means today in WITA (UTC+8), whatever month you explore. Change it with TZ_OFFSET_HOURS in Cloudflare.

## Settings (optional, in Cloudflare environment variables)
Defaults match your study and blueprint. Change them when you reassess each year.
- EF_IDR_TARGET (default 100000000) and EF_USD_TARGET (default 15000)
- CONTRIBUTION_FLOOR (default 7000000)
The stage splits (50/30/20, 0/50/50, 0/0/100) and the bucket mapping (KBVS-ARA = IDX Core, Stockbit = IDX Satellite, IBKR = Global ETF, Bibit = IDR emergency fund, DBS USD Account = foreign emergency fund) are in functions/api/dashboard.js.

## Each month-end
Export the registry's Registry sheet as CSV with a snapshot_date column and the same columns as asset_snapshot_2026-10-07.csv, then import it into asset_snapshots. The unique key is snapshot_date + platform + name, so importing the same month twice is refused.

## Wide layout
In a window at least 760 px wide (Telegram Desktop, a laptop) the page centres at 980 px, the three Right-now cards sit in one row, the two donuts sit side by side, and the Sankey uses the wide canvas.

## Not in this version

## Tests (fake database and fake Telegram)
node test/dashboard.test.mjs   node test/backend.test.mjs   python3 test/ui.test.py   python3 test/dashboard.ui.test.py
