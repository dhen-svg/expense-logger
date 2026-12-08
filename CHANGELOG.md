# Changelog

## v2.0.0 — 2026-11-29

### New features
- **Round 1 — Log form polish:** amount field first with decimal support and an in-field calculator (expressions, ÷2 ÷3 ÷4 split chips); Used By shows Dheny and Livia first with a "More" button, nobody preselected; description before tags; Cashflow boxes in one line with k/m notation; Ledger rows remark-first two-line layout; Calendar Net tab first and default, day view filtered by active tab.
- **Round 2 — Explore drill-down:** tap a spending/income category, a Budget row, or an account to open a 12-month bar chart and a breakdown list that drills to transactions; months table in Cashflow (12 months, expand into Sun–Sat weeks, tap to open entries in Explore); "Since Sep 2026 / Full year" toggle on Budget YTD chart, stored locally.
- **Round 3 — Events and negative amounts:** `events` table with optional budget, Event dropdown on the Log form; negative amounts accepted as refunds (save button labels "Save refund", bot labels "Refund Rp X").
- **Round 4 — Livia claimable and balance override:** Claimable toggle on Log form when Livia_Duit_temporary is selected (defaults on, non-claimable entries excluded from the running balance); Balance adjustments section in Close tab (capped Rp 500.000, stored in `balance_overrides`).

### Migrations required
- `migration_v9_events_refunds.sql` — drop positive-amount constraint, add `events` table, link `event_id` to `expense_ledger`
- `migration_v10_claimable_override.sql` — add `is_claimable` to `expense_ledger`, add `balance_overrides` table

### Assets
- `asset_snapshot_template.csv` — fill and import to Supabase to activate the Assets tab and net-worth drift

---

## v1.x — 2026-07 to 2026-10

Original Telegram Mini App: Log, Transfer, Ledger, Calendar, Dashboard (Cashflow / Budget / Assets / Close), month-end close checklist, PDF + Excel + CSV report pack, bot commands /close /report /export /health.

## v2.0.1 — 2026-11-30

### Bug fixes
1. Split-bill chips (÷2 ÷3 ÷4) removed from the Log form — they were making the layout chaotic. The calculator still evaluates expressions like `250000/3` typed directly into the amount field.
2. Months table now renders correctly in Cashflow (the render call was missing from the dashboard load).
3. Records-start toggle now rerenders the full Budget (all category rows, totals and the YTD chart), not just the YTD chart.
4. Negative amounts like `-5000` in the amount field no longer show "finish the sum" — they are parsed correctly as refunds.
5. Event dropdown now appears on the Log form once events exist in the database (the fetch was missing from the options load).
6. Migration v9 and v10 SQL fixed: `CREATE POLICY IF NOT EXISTS` → `CREATE POLICY` (Postgres syntax error).
7. Explore transaction list now shows the date and time above each row.

## v2.0.2 — 2026-12-01

### Bug fixes
1. **Months table** — tapping the month name or the chevron now expands/collapses the week rows inline. Drill-down to transactions is now only triggered by tapping a week row, not the month header.
2. **Math operators on the phone keyboard** — a strip of `+`, `−`, `×`, `÷`, `⌫` buttons appears below the amount field when focused. Tap any to append it to the expression. The existing calculator (e.g. `250000/4`) still evaluates on save.
3. **Records-start toggle** — a "Cumulative spending" card now appears in the Budget tab showing the year-to-date total from September (or January for Full year). The card updates immediately when the toggle is switched, making the effect visible.
4. **Claimable toggle** — Livia_Duit_temporary (account_type = liability) now appears in the expense account dropdown, and the claimable checkbox appears when that account is selected.

### No migration needed.

## v2.1.0 — 2026-12-02

### New feature: By event breakdown in Cashflow
- When entries tagged to an event exist in the selected month, a "By event" donut appears in Cashflow below the category donuts.
- Each event row in the legend is tappable — opens the Explore drill-down filtered to that event's transactions.
- The section is hidden when no event-tagged entries exist for the month.

### Backend change (no migration)
- `/api/ledger` now joins the `events` table and returns `event` (the event name) and `event_id` on every expense entry. No schema change — requires migration v9 to have been run.

### No migration needed.

## v2.1.1 — 2026-12-02

### New feature: By person view in Cashflow
- A "By person" section appears in Cashflow when entries with Used By are present for the month.
- Each spender gets a row showing their share of that month's spending (split equally across all people on each entry), a percentage bar, and their total in compact format.
- Livia's row also shows how much of her entries this month are claimable vs her own (non-claimable).
- Tapping any person's row opens Explore filtered to that person's entries.

### No migration needed.

## v2.1.2 — 2026-12-03

### New feature: Mortgage payoff card in Assets tab
- Shows payments made (26 of 120, 21.7% complete), payoff date (Sep 2034), remaining balance, remaining total outlay, monthly breakdown (Rp 5.000.000 principal + Rp 3.015.682 profit), and profit paid to date.
- A progress bar fills as payments are made.
- A bar chart shows how much principal is paid down each remaining year (2026–2034), so you can see the payoff curve at a glance.
- Computed from fixed contract values (BSI Murabaha, flat rate, started Oct 2024). No data entry needed. Updates automatically month by month.

### No migration needed.

## v2.2.0 — 2026-12-05

### Performance: stale-while-revalidate + cold-start prefetch
- **Stale-while-revalidate (SWR):** returning to any tab you have already visited shows the last cached data instantly (~15ms), then refreshes silently in the background. No spinner on tab revisits.
- **Cold-start prefetch:** 300ms after the first dashboard render, the app quietly fetches the current month's Ledger, Calendar and adjacent Dashboard months into the cache. By the time you first tap those tabs, the data is usually already there.
- **Measured gain:** ~2 seconds saved per typical session (dashboard returns: −514ms each; ledger returns: −410ms each). API calls per session drop from ~7 foreground fetches to ~3.
- **Cache invalidation:** the cache is cleared automatically after any successful save (expense or transfer), so you always see fresh data after logging.
- **Sessions only:** the cache lives in memory. Closing and reopening the app starts fresh — no stale data across sessions.

### Also in this release
- **Mortgage card** now renders when you open the Assets tab directly, independent of whether a snapshot exists.
- **Events API** (`/api/events`) included in the deploy — fixes the "Unexpected token" JSON error on save when events are configured.

### No migration needed.

## v2.2.1 — 2026-12-07

### Bug fixes
1. **Save failed on edit** — the PATCH handler in `expenses.js` was missing the `event_id` and `is_claimable` field destructuring, causing a ReferenceError and an HTML 500 response. Fixed.
2. **Event analysis not showing** — the dashboard API's ledger query didn't fetch `event_id` or `events(name)`, so no event data reached the composition. Both the select and the composition block are now updated. The "By event" donut will appear in Cashflow when entries in the current month have an event tagged.
3. **Mortgage card not showing** — the mortgage section was inside `assets-body` which is hidden when no snapshot exists. Moved it outside so it always shows when you open the Assets tab.
4. **Month-to-YTD switch still slow** — `prefetchAll` now fetches both the `month` and `year` periods for each month, so switching between them hits the cache.
5. **Version badge** — `v2.2.0` label now appears above the navigation bar.

### No migration needed.

## v2.2.2 — 2026-12-08

### Bug fixes
1. **Edit save failed** — the PATCH handler was sending `event_id: null` and `is_claimable: null` unconditionally. If migrations v9/v10 haven't been run, those columns don't exist and Supabase rejects the entire update. Now both fields are only included in the PATCH body when non-null, so editing works with or without the migrations.
2. **Event donut not showing** — the donut was computed from `fetchYearEntries` which requires the year-level ledger cache to have the events join. Switched to use `c.events` from the dashboard API composition instead — simpler, faster, and no cache dependency. The donut will appear as soon as you tag entries with events and the dashboard refreshes.

### No migration needed.
