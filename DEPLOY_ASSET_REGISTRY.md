# Asset registry (v2.5.0)

The registry is the list of everything you own or owe, and how often each line needs updating.
It holds **no amounts**: values stay in your month-end snapshots for now.

## Deploy
1. In Supabase, open the SQL editor and run **migration_v11_asset_registry.sql** (safe to run twice).
   It creates the `asset_registry` table and loads the 47 lines from your asset_registry_clean_v2.xlsx
   (cash, investments, property, vehicles, retirement plans, liabilities). Their "last updated" date starts at 7 Oct 2026.
2. Upload `index.html` and the whole `functions` folder (new: `functions/api/registry.js`).
3. Open Dashboard, then the **Assets** tab.

## How the rhythms work
| Rhythm | Meaning | Goes stale after |
|---|---|---|
| From the ledger | Cash, bank, e-wallet: follows logged transactions; check against the real balance | 31 days |
| Priced | Investments: units x price | 31 days |
| Monthly | Retirement plans: update after each salary | 31 days |
| Yearly | Property and vehicles: revalue once a year | 365 days |
| Calculated | Mortgage, amount owed to the partner: worked out by the app | never |

The 31 and 365 are defaults. Tap a line in the registry to change its rhythm or its number of days.
Investments were not in your list of rhythms, so they start as monthly (31 days). Change them when you decide.

## What you see
- **Needs update**: lines that are overdue or due within 7 days. Lines of one platform that are due for the same reason
  (for example 10 KBVS holdings) are shown together, with one **Mark updated** button.
- A small amber dot on the **Assets** tab shows when something needs updating.
- **Asset registry** (folded): every line by kind. Tap one to change how it is updated, set the last-updated date,
  stamp it as updated today, or archive it. **+ Add asset** adds a new line.
- A line's date counts as "updated" on the later of its own date and the newest month-end snapshot that contains it,
  so importing a snapshot refreshes the lines in it without double entry.

## Not in this step
Entering values, automatic month-end snapshots, balances from the ledger, and price feeds come next.
