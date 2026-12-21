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

## v2.3.6 — 2026-12-12 (Ledger)

1. **You keep your place after an edit or a delete.** Cancelling or saving an edit, or deleting an entry, returns to the same spot in the list, even deep in a long month (the list loads as many pages as it needs to get back there).
2. **A shorter top of the screen.** Search and a **Filters** button share one row. Under Filters: the account chips (**All** plus your four most used accounts, **+N more** for the rest, the chosen one always visible) and the quick filters. The button shows how many filters are on ("Filters · 2"), and the summary line names them. The "Load a Jago statement" link moved to the bottom of the list. The first entry now starts about 100 px higher.
3. **Same month controls as the Dashboard and Calendar.** A month bar stays at the top once you scroll away from the month control, **This month** brings you back to now, and you can swipe left or right to change month (also when the swipe starts on an entry; not on buttons; not into the future).
4. **The list loads by itself.** Scroll toward the end and the next 100 entries load automatically. The Show more button is still there as a fallback.
5. **Quick filters: Not tagged and No remarks.** Not tagged = spending nobody is ticked on under "Used by". No remarks = entries with an empty description. One at a time, and they combine with account, type and search. The server takes a new `flag` setting on `/api/ledger`.

### Deploy
`index.html` and `functions/api/ledger.js`. No migration.

## v2.4.0 — 2026-12-15 (Events and Transfer)

### Events
1. **An Events page** — reached from **Manage events** on the Log form and on the Dashboard's events block. Each event shows what has been spent against its budget (progress bar, % used, amount left or over) and how many entries it has. **See spending** opens the event's Explore page and Back returns to the Events page.
2. **Create, edit, archive and restore events in the app** — name (up to 60 characters) and an optional budget (a sum such as 3000000+2000000 works). Emptying the budget removes it. Duplicate names are refused. Archived events sit behind **Show archived**, keep their entries, and disappear from the Log form's event list until restored.
3. **Server:** `/api/events` now also creates (POST) and changes (PATCH) events, and `GET /api/events?all=1&totals=1` returns every event with what has been spent. The Log form still gets active events only.

### Fix
4. **An entry could not be taken out of an event.** Editing an entry and choosing "No event" kept the old event. The form now says explicitly which event the entry belongs to, including none. Editing an entry that belongs to an archived event shows it as "(archived)" so saving does not drop it.

### Transfer form
5. **Usual routes** — the routes you transfer along most (e.g. Jago → Gopay) are one-tap chips at the top and fill both accounts.
6. **From and To are chips** like the Log form: the four accounts you use most, **+N more** for the rest, foreign-currency accounts labelled "(USD)". **Swap** exchanges the two. The amount fields accept sums (500000+25000) with a live preview, in the currency of the account they belong to.
7. The server sends `routes` and `account_use` with the form options (`functions/api/options.js`).

### Layout
8. Text under a title inside the summary cards (events, Livia claimable) no longer sits indented, and the empty message area under the event form is gone.

### Deploy
Upload `index.html` and the whole `functions` folder (changed: `events.js`, `expenses.js`, `options.js`). No migration: the events table from `migration_v9` already has everything used.

## v2.5.0 — 2026-12-16 (Asset registry)

1. **Asset registry** — your 47 lines (cash, investments, property, vehicles, retirement plans, liabilities) from asset_registry_clean_v2.xlsx, each with a kind, a currency, an optional logger account and **how it is updated**: From the ledger, Priced, Monthly, Calculated or Yearly. No amounts are stored.
2. **Needs update** at the top of the Assets tab: lines that are overdue or due within 7 days, oldest first, with what to do and how long ago it was ("Cash · From the ledger · Verify the balance · last updated 6 Nov 2026 (40 days ago)"). Lines of one platform that are due for the same reason are grouped, and one **Mark updated** stamps them all. An amber dot on the Assets tab shows when something is due.
3. **Edit the rhythm** — tap a line in the (folded) Asset registry to change how it is updated, how many days between updates, or the last-updated date; stamp it **Updated today**; or archive and restore it. **+ Add asset** adds a new line; its rhythm follows its kind.
4. **As-of dates follow your snapshots** — a line counts as updated on the later of its own date and the newest month-end snapshot that contains it.
5. Defaults: cash and bank 31 days (verify against the real balance), investments 31 days (priced; you did not give a rhythm for them, so change it if you like), retirement plans 31 days, property and vehicles 365 days, mortgage and the partner payable calculated (never stale).
6. Server: `/api/registry` (list, add, change; changes can stamp several lines at once). The health check now lists the table and its migration.

### Deploy
Run `migration_v11_asset_registry.sql` in Supabase, then upload `index.html` and the `functions` folder. See DEPLOY_ASSET_REGISTRY.md.

## v2.6.0 — 2026-12-17 (Telegram lite view)

Inside Telegram the app now starts in a **lite view**, focused on logging and on this month. The analysis, assets and month-close screens are meant to move to a web version later.

**Left out of lite**
- The **Assets** and **Close** tabs, and everything in them (registry, mortgage, net worth, reports).
- On Cashflow: Money flow (Sankey), Month by month, Money in and out by account, the Months table, and the Month / Year-to-date switch. Lite is always *this month*.
- On Budget: the plan switch, Income against plan, and the Year-to-date chart. Lite always counts the plan **from September 2026**.
- On the Ledger: the "Load a Jago statement" link.
- The Close shortcut when the app is opened with it falls back to Cashflow. No asset registry request is made and the Assets dot is not shown.

**Kept in lite:** Log, Transfer, Ledger (search, filters, edit), Calendar, Events, and on the Dashboard: Right now, Kept, where the money goes and comes from, spending against plan, by category, biggest deviations, By event, Livia, By person.

**Show full view** — a small button at the very bottom of the Dashboard switches the full app back on (and **Back to lite view** returns). The choice is remembered on that phone. It is there because the web version does not exist yet, so Assets, Close and the statement import stay reachable meanwhile. The full view uses your saved plan choice again.

**Not changed:** the server and the database. No migration. Only `index.html` changed.
Tests: `test/lite.ui.test.py` (29 checks); the existing UI tests now start in the full view so they keep testing the full app.

## v2.7.0 — 2026-12-18 (Web version)

1. **The app opens in a normal browser.** Open the Cloudflare address in any browser: if you are not signed in you see a sign-in screen with Telegram's **Log in with Telegram** button. After you confirm in Telegram and your ID is on the allowed list, you are in for 30 days. In a browser it is always the **full** app (all Dashboard tabs, Assets, Close, statement import). Inside Telegram nothing changes.
2. **Sign-in messages that say what to do:** web sign-in switched off (add `ALLOWED_USER_IDS`), the bot's name not found, the button script blocked, an account that is not allowed (it shows that account's Telegram ID so it can be added), and an answer from Telegram that fails the check.
3. **Sign out** at the bottom of the Dashboard (web only). It also clears the data kept in that browser.
4. **Your Telegram ID** is shown at the bottom of the Dashboard, in Telegram and on the web, so you and Livia can read it off and add it to the allowed list. While no list is set, a short note says that anyone who finds the bot can open the app.
5. The old dead end ("Open this from the Telegram bot menu, not a browser") is gone.

The server side of this (the signed cookie, `functions/api/auth/*`, the allowed list in `ALLOWED_USER_IDS`, same-site checks on every change) was already in the project; this version adds the browser side. See DEPLOY_WEB.md for the set-up steps, in the right order so that nobody is locked out.

### Deploy
`index.html` and the `functions` folder. No migration. Then follow DEPLOY_WEB.md.

## v2.8.0 — 2026-12-20 (Web version: desktop layout)
A professional desktop layout for the browser version. Phones and Telegram keep exactly the layout they had (checked pixel by pixel against v2.7.0; only the version badge text differs).

### New features
- **Desktop shell** (browser only, signed in, window at least 1024 px wide): sidebar (Capture, Review, Analyze, Manage), top bar with the page title, and a content area up to 1400 px. The sidebar shows "Signed in as X, ID n", the Auto / Desktop / Mobile switch, Shortcuts, Collapse and Sign out. The redundant Sign out row and Telegram ID line are hidden on desktop.
- **Auto / Desktop / Mobile switch:** Mobile shows the phone layout on a wide window (a small "Desktop view" button brings it back); Desktop forces the desktop layout on a narrower window. Remembered in this browser.
- **Log:** a tighter form (Save visible in a 900 px window) with the 12 most recent entries beside it.
- **Ledger:** one toolbar (month, type, search, account chips, quick filters), a sortable table (Date, Remarks, Category, Account, Amount), and an inspector panel with Edit and Delete. More rows load by themselves near the end.
- **Calendar:** the month on the left, the day panel on the right.
- **Dashboard pages as panel grids:** Cashflow, Budget and Assets lay out in cards (for example By category beside Income against plan and Biggest deviations). Everything is open on desktop (folding stays a phone feature). Charts are capped at about 300 px. The Months table has compact one-line rows.
- **Command palette** (Ctrl or Cmd + K): jump to any page, run an action, or search the Ledger by typing.
- **Keyboard shortcuts:** N new entry, G then L/C/E/D/B/A/N/T/X to go to a page, [ and ] change month, 0 this month, / search, J/K or arrows move through Ledger rows, E edit, Esc close, ? help. They never fire while typing, and can be switched off in the help dialog (remembered).

### Fixes
- The out-of-date-server note under Budget no longer names a version number.
- Calendar tint text now meets 4.5:1 contrast on desktop (the dark-mode "-450 rb" labels were 1.4:1); the over-plan note is darker in light mode on desktop.
- Editing an entry from the Recent panel on the Log page now returns to the Log page (it used to jump to the Ledger).
- `swrInvalidatePrefix("ledger:")` now dispatches `lgr:changed`, so the desktop Recent panel refreshes after any change.

### Tests
- New: `test/desk.ui.test.py` (72 checks) with `test/_deskkit.py`. Three older UI tests now freeze the clock at their fixture date (calendar test fixed). Two older failures remain, unchanged from v2.7.0 (see deploy note).

### Migrations required
- None.

## v2.9.0 — 2026-12-21 (Asset values)
Phase B of the web version: type asset values straight into a table, and the month-end snapshot is made for you.

### New features
- **Asset values panel** (desktop Assets page, top): one row per registry line with its last value, a value box for the chosen month, the amount in IDR and a status (Needs update, Up to date, Calculated by the app). Type a value and press Enter: it is saved and the cursor moves to the next line. Esc puts the old value back. The month starts at last month during the first 10 days of a month, then this month; the arrows change it.
- **Automatic month-end snapshot:** saving a value writes it into the snapshot dated the last day of that month. Every other line is carried forward from its latest earlier snapshot with its old valuation date, so untouched lines stay marked as needing an update and the net-worth chart has no holes. Saving again the same month updates the same row.
- **USD and other currencies:** enter the rate once a month; it is carried from the last snapshot until you change it, and revalues carried USD lines at the new rate.
- **Liabilities** you type are stored as negatives. Lines the app calculates (such as the mortgage) are read-only and carried.
- **Close asks only about exceptions:** the "valued" check now judges each line by its own rhythm (a monthly line valued within 31 days of the snapshot, or a value typed afterwards, passes) and names the lines that are overdue. It no longer demands that every line carries the snapshot date. A line that is not in the registry must still be valued on the date.
- A closed month cannot be changed from the panel.

### Fixes
- The Assets "age" of the latest snapshot never goes below zero, so a snapshot dated at the end of the current month no longer shows a negative age.

### Tests
- New: `test/assetvalues.test.mjs` (30 server checks), `test/assetvalues.ui.test.py` (22 browser checks). Extended: `test/close.test.mjs` (4 new checks).

### Migrations required
- None. The save looks up the month's row and patches or inserts it, so it works whether or not `asset_snapshots` has a unique key.

## v2.10.0 — 2026-12-21 (One Save, mortgage from the schedule)
### Changes
- **Asset values: fill the whole month, then press one Save.** Enter moves to the next line, Ctrl or Cmd + Enter saves, Esc restores one field, Discard restores all. The button shows how many values it will save. One Save sends the whole month in one request, with the USD rate. The month cannot be changed while values are unsaved.
- **Mortgage from the schedule:** the mortgage line in each month-end snapshot is now the principal still outstanding on that date (flat principal each month from the first payment on 25 Oct 2024), written as a negative and valued on the snapshot date. Net worth counts the principal only. The instalments still to come are shown as committed payments (Assets page and the values panel) and are not subtracted a second time. The schedule can be overridden with `MORT_PRINCIPAL`, `MORT_MONTHLY`, `MORT_MONTHS` and `MORT_FIRST_PAYMENT` (all optional; the defaults are the current schedule).
### Tests
- New `test/mortgage.test.mjs` (9). Updated `test/assetvalues.test.mjs` (31) and `test/assetvalues.ui.test.py` (31).
### Migrations required
- None.

## v2.11.0 — 2026-12-22 (Jago statement check)
Loading a Jago statement now shows every line next to your ledger, so you can see what is already there and what still needs loading.
### Changes
- **Line-by-line check** (`jago-import.html`): every statement line is marked **In ledger** (with the matching entry shown beside it), **To add** (with type, category and comment ready to fill, and an Add button), **Added** or **Set aside**. Filter chips with counts, a progress bar ("2 of 5 lines still to add"), and "Add every line that is ready" remain.
- **Ledger-only list:** below the lines, the Jago entries in the same period that no statement line matched ("In your ledger but not on the statement"), for entries made twice, wrong amounts or dates, or paid from a pocket whose statement is not loaded.
- **Several pockets at once:** choose more than one PDF or CSV; repeated lines are counted once.
- **Not the same:** a wrongly paired line can be unlinked, which returns it to To add and the ledger entry to the ledger-only list.
- **Better pairing:** same-day matches are taken first, then the nearest day within 2 days, so two equal amounts on different days pair correctly.
- **Works in a normal browser** (it used to demand Telegram) and on the phone; the desktop sidebar has Import statement (shortcut G then I).
- Dark mode: button text on the purple controls is now readable.
### Tests
- New: `test/jagomatch.test.mjs` (10), `test/jagoimport.ui.test.py` (28). Desktop suite: two new checks.
### Migrations required
- None.
