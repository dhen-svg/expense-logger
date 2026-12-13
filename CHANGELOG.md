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

## v2.2.3 — 2026-12-10

### Improvements
1. **Dashboard keeps its place after a drill-down** — tapping Back (in the app or Telegram's own back button) returns to the same scroll position, the same dashboard tab and the same expanded spending groups, instead of jumping to the top.
2. **Telegram back button** — shows while in Explore and closes the drill-down instead of leaving the app.
3. **Version badge** updated to v2.2.3 (it still read v2.2.0).

### No migration needed.

## v2.2.4 — 2026-12-10

### Improvements
1. **Back goes one level at a time in Explore** — Dashboard → Category → Transactions now steps back Transactions → Category → Dashboard, each level at the scroll position you left it. Telegram's back button follows the same path.
2. **Edit and delete from Explore** — tap a transaction in an Explore list, then Edit, and after saving (or cancelling) you land back on the same Explore page at the same scroll position, with the list refreshed. Deleting from Explore refreshes the list in place.

### Bug fix
3. **Explore showed stale data after a change** — the 12-month Explore cache was never cleared when you saved, edited or deleted an entry. It is now cleared after any edit or delete, and the Dashboard, Ledger and Calendar caches are cleared with it.

### No migration needed.

## v2.2.5 — 2026-12-10

### Improvements
1. **Sticky month bar on the Dashboard** — once the Month/Year control scrolls off screen, a slim bar stays at the top with ‹ month › and a Month / Year to date button, so you can change month from anywhere on the page. It hides while the real control is on screen, on the Assets tab and outside the Dashboard, and the period button is hidden on the Close tab.
2. **Changing month or period keeps your place** — the page no longer jumps to the top when you step to another month or switch Month / Year to date; scroll position and expanded groups are kept (Cashflow and Budget).

### No migration needed.

## v2.2.6 — 2026-12-10

### New features
1. **Undo after saving** — a toast appears for 8 seconds after you save a transaction or a transfer, with an Undo button. Undo deletes the entry (it can still be restored from Ledger, Recently deleted, for 30 days) and puts your amount and remarks back in the form so you can fix and save again. The toast hides when you leave the Log form. Note: the shared group chat gets the usual "TRANSACTION DELETED" notice when you undo.
2. **Search and sort in Explore** — on any Explore transaction list, a search box (remarks, tags, account, category, amount, who used it, transaction number, date; several words must all match) and a sort menu (Newest, Oldest, Largest, Smallest). The count line shows "3 of 12 entries" while searching. Search and sort stay when you edit an entry and come back, and reset when you open a different Explore page.

### No migration needed.

## v2.2.7 — 2026-12-10

### New features
1. **Swipe to change month** — on the Dashboard (Cashflow, Budget and Close), swipe left for the next month and right for the previous one. Short, mostly-vertical swipes, swipes that start on a button, input or the Sankey chart, and the Assets tab are ignored, so scrolling and taps are unaffected. Your scroll position is kept, as with the month buttons.
2. **Plan vs actual on Cashflow** — in the month view, each "Spending by category" row that has a plan shows a progress bar and a line such as "62% of plan · Rp 1.200.000 left" or "over by Rp 100.000". Year to date has no plan lines because plans are monthly. (The Budget tab already had these bars.)

### No migration needed.

## v2.2.8 — 2026-12-10

### New features
1. **Livia claimable view** — a "Livia claimable" card in Cashflow (above By person) shows what you owe her: claimable entries on her account minus transfers into it, counted from the start of records (Jan 2026 onward). Tap it for a page with the headline, a month table (added, paid back, running balance), and every entry on her account with search, sort and a filter: Everything / Claimable / Her own / Paid back. "Her own" spending is shown but never counted as owed. Transfers out of her account are listed but not counted, with a note.
2. **Events in Explore** — an event's page now opens with spent against its budget (progress bar, % used, amount left or over) and its biggest categories. Entries that belong to an event show "Event: name" in the row and details, and the Explore search matches event names.

### Fix
3. The Log form toggle on Livia's account said "Livia owes you this back". It now says "you owe Livia this back", matching how the account works (she pays, you repay).

### No migration needed.

## v2.3.0 — 2026-12-10 (speed)

Measured with a simulated 300 ms network (browser) and 80 ms per database call (server); see `test/perf.ui.bench.py` and `test/perf.bench.mjs`.

### Faster
1. **Dashboard server time 335 ms → 88 ms** — the dashboard asked the database for its tables one after another (five rounds). It now asks for all of them at once (one round). Long tables are also read three pages at a time instead of one by one.
2. **Log form options 210 ms → ~130 ms** — the "recent categories" query now runs together with the others.
3. **Explore: one request instead of twelve** — opening a category used to fetch the year month by month (12 requests, 60 database queries). It is now one request (5 queries): `/api/ledger?year=…&scope=year`.
4. **Opening the app again is instant** — the form options and the last dashboards are saved on the phone (per Telegram user, 3 days, at most 4 dashboards) and shown immediately, then refreshed. Dashboard on open: 900 ms → ~130 ms. They are cleared when you save, edit or delete.
5. **First tap on Dashboard is instant** — while you are on the Log form, this month's dashboard loads quietly in the background. First tap: 830 ms → ~110 ms.
6. **Dashboard-first start** — when the app opens on the Dashboard, the dashboard request no longer waits for the form options (900 ms → ~490 ms on a first-ever open).
7. **Web font no longer blocks the first paint**, and a loading skeleton replaces the bare "Loading…" text. `touch-action: manipulation` removes the tap delay on buttons and rows.

### Fixes
8. **Events in Explore were empty** — the year data mapped an event's name from the wrong field, so an event's page showed no entries and "Event: …" never appeared on rows. Now fixed.

### Deploy
Upload `index.html` and the whole `functions` folder (changed: `_utils.js`, `dashboard.js`, `ledger.js`, `options.js`). No migration. No new settings.

## v2.3.1 — 2026-12-10 (Log form)

### Improvements
1. **Payment account is a row of chips** — one tap instead of opening a dropdown. The last used account is still preselected, and choosing Livia's account still shows the claimable switch.
2. **Sticky Save that says what it will save** — "Save Rp 45.000 · Dining" (a sum like 45000+5000 shows its result). It stays above the bottom bar, so you never scroll to find it. For transfers it reads "Save transfer Rp 500.000", and while editing "Save changes Rp …", sitting at the bottom of the screen because the bottom bar is hidden then.
3. **Keypad stays up after saving** — tapping Save while typing the amount no longer closes the keypad. After saving, the amount field is empty and focused, so several entries can be logged in a row. The same applies to transfers.

### No migration needed. Only `index.html` changed.

## v2.3.2 — 2026-12-10 (Calendar)

### Improvements
1. **Tapping a day is instant and visible** — the day's entries now come from the year already loaded for Explore, so there is no wait and no request per tap (the whole year is fetched once). The list also scrolls into view when it would otherwise sit below the fold. The Spent and Income views filter the same data.
2. **Same month controls as the Dashboard** — a month bar (‹ month › and Today) stays at the top once the real one has scrolled away; swipe left or right to change month (swiping into the future is ignored; swipes that start on a day cell work, on buttons they do not); and a **Today** button jumps to this month and opens today. It hides when today is already open.
3. **You keep your place** — after cancelling or saving an edit, or deleting an entry, the calendar returns to the same day and the same scroll position (as far down as the shorter page now reaches).

### Fix
4. **Deleting an entry from the Calendar** refreshed the hidden Ledger instead of the Calendar, so the entry stayed on screen until you reloaded. It now refreshes the Calendar and shows "Entry deleted."

### Notes
- The swipe code is now shared by the Dashboard and the Calendar.
- `test/calnew.ui.test.py` covers the calendar. The older `test/calendar.ui.test.py` still fails as it did on v2.2.2 (its fixtures assume a fixed month and the old per-day request); `calnew` replaces it.

### No migration needed. Only `index.html` changed.

## v2.3.3 — 2026-12-10 (Dashboard)

### New
1. **A line that says how fresh the numbers are** — under the tabs: "Updating…" while saved numbers are on screen, then "Updated just now · tap to refresh" (it counts "2 min ago", "3 h ago"). If the refresh fails it says "Could not refresh · showing numbers from 3 h ago · tap to retry". Tap it to refresh. Hidden on the Close tab, while the first-ever load shows its skeleton, and outside the Dashboard.
2. **Jump chips on Cashflow** — Spending, Events, Livia, People, Flow, Accounts, Months. A chip only appears when its section has something to show, and it opens the section first if you had folded it.
3. **Fold away blocks you do not use** — tap the heading of Money flow, By account or Months to fold it (arrow on the right). The choice is remembered on this phone. All blocks start open.

### Fixes
4. **Buttons that were stretched to full width** — the app's default button rule made some newer buttons as wide as the screen. Fixed for the Dashboard's month bar (its Month button squeezed the month name down to a sliver and made the page scroll sideways), the Undo button on the saved toast (it hid the message), and the new jump chips. Layout checks for all three are now in the tests.
5. The empty message line under the tabs no longer leaves a 40 px gap.

### No migration needed. Only `index.html` changed.

## v2.3.4 — 2026-12-12 (fixes from first real use)

1. **"Used by" showed the same amount for everyone** — an entry with nobody ticked under "Used by" was being split equally between all people, so every name showed the same figure (e.g. 566) with nothing behind it, and tapping a name opened an empty list. Untagged entries are no longer split. By person now shows the people who are actually tagged, plus one **Not tagged** row (with a count; tap it to see those entries) so the total still adds up. Percentages are of tagged spending.
2. **Back button** — it was squeezed into a 44 px square (the word "Back" spilled underneath) and was white on light grey. It is now a solid accent button, one line, with a contrast above 4.5 in light and dark mode.
3. **Payment account chips** — the four most used accounts (from your recent entries) are shown, the rest sit behind **+N more**; **Show less** folds them again. The chosen account is always visible. With four accounts or fewer there is no button.
4. **Foldable blocks start folded** — Money flow, Money in and out by account, and Months. Tap a heading or a jump chip to open one; what you open is remembered.
5. **"Plan from Sep 2026"** now means what it says: with it on, plan for months before September 2026 counts as zero **everywhere on the Dashboard** (spending against plan, categories, income plan, biggest deviations, the year-to-date chart and its "to date" line), not just the chart. The switch moved to the top of Budget (it used to be at the bottom and only changed the chart), and a note under it says what is counted. "Full-year plan" counts all twelve months. Other years are unaffected. The server takes a new `plan_from` setting (default 1).

### Deploy
Upload `index.html` and the `functions` folder (changed: `dashboard.js`). No migration.

## v2.3.5 — 2026-12-12

1. **Year-to-date chart starts from zero before September** — with "Plan from Sep 2026" on, the chart now starts both lines (plan and actual) at 0 at the end of August and then climbs through Sep, Oct, Nov, Dec, so it is visible that nothing before September counts. Before, the plan line began at September's full monthly plan, which looked like pre-September plan was included.
2. **The app now notices an out-of-date server.** The plan switch only works when the new `functions/api/dashboard.js` is uploaded (the server reports `meta.plan_from`). If it is not, the note under the switch says so in red ("Not applied: the server is still the old version…") instead of silently showing the full-year plan in the cards, categories and "To date" line.
3. The "Year to date" heading follows your saved choice as soon as the page opens (it only changed when you tapped the switch).

### Deploy
`index.html` and `functions/api/dashboard.js`. No migration.
