# Month-end close and report pack: what to upload and run

## 1. Upload to GitHub (drag in, keep the paths, commit)
- `index.html`
- the whole `functions` folder (new files: `close.js`, `report.js`, `_close.js`, `_report.js`, `_xlsx.js`, `_pdf.js`; changed: `expenses.js`, `transfers.js`, `restore.js`, `dashboard.js`, `telegram-webhook.js`, `_export.js`, `_utils.js`, `options.js`)
Nothing else changes. No packages are added: the Excel and PDF files are written by the app's own code, so Cloudflare needs no build step.
After the commit, check that the Cloudflare deployment is built from your newest commit and says Success. Send `/health` to the bot: it should report version 2026-10-15.1.

## 2. Run in the Supabase SQL Editor (once each, safe to run again)
1. `migration_v8_close.sql` (required for ticking, closing and the lock)
2. `migration_v7_deleted.sql` (only if you have not run it: the 30-day safety copy of deleted entries)
3. `migration_v6_snapshots.sql` and the snapshot CSV (the checks and the reconciliation need your month-end snapshot)

## 3. Bot commands (BotFather, /setcommands, optional)
close - Month-end checklist
report - Full report files for a month
export - CSV of the ledger
health - Check that everything is set up

## 4. How a month closes
1. Open Dashboard, Close (or send /close). Pick the month.
2. Fix what the app flags: the failed checks must pass. Notes and warnings do not block.
3. Tick your own checklist (seven lines) and write notes for the plan deviations.
4. Close the month. Entries, transfers, restores and bot undo for that month are locked. Reopen if you must change something, and the group is told.
5. Reports: send the full report to your chat (PDF, Excel with every detail, a transactions CSV and a valuations CSV), preview the short report, post it to the group. The group post needs a closed month. Files sent earlier are marked DRAFT.
You can also send `/report` or `/report 2026-10` to get the files without opening the app.

## 5. What the app checks by itself
Entries exist; days with no entries; salary logged; mortgage installment logged; contribution against the floor (a note, not a block); transfer fees booked as expenses; entries left in Others; possible double entries; a budget exists; a snapshot dated the last day of the month; every snapshot row valued on that day with a rate where needed; every spending account: opening snapshot plus the movement in the logger equals the closing snapshot, within Rp 1.000 (USD within 1). Investment accounts are shown for information, since market values move.
Settings in Cloudflare, optional: CONTRIBUTION_FLOOR (default 7000000), RECON_TOLERANCE (default 1000).

## 5b. Net worth drift
The report, the group message and the Assets tab compare net worth with the previous month-end (a snapshot dated the last day of last month) and with the end of last year (a snapshot dated 31 December). The PDF and the Excel sheet "Net worth" show it by class: cash, investments, property, vehicle, retirement and the mortgage. Without those snapshots they say so. To see the year's drift, import one snapshot dated 31 December of last year.

## 6. Tests (fake database and fake Telegram)
node test/close.test.mjs   node test/report.test.mjs   python3 test/close.ui.test.py   plus the earlier suites.
The report test writes real PDF and Excel files and opens them with independent tools.

## 7. Not in this package yet
The Ledger screen buttons for Export and Recently deleted, and the version notice in the app. Their server side is there (/export, /health, restore) and works through the bot.
