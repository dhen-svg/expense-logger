# New look, icons, account badges, Calendar, Ledger: deploy and check

No database change is needed.

## 1. Code
Upload to GitHub (drag the whole `functions` folder and the `logos` folder so paths are kept):
- `index.html` (changed: new look, bottom bar, icons, account badges, Calendar, Ledger)
- `functions/` (whole folder: `calendar.js` and `_entry.js` are new, `ledger.js`, `expenses.js`, `transfers.js`, `dashboard.js`, `telegram-webhook.js` are changed)
- `logos/` (a folder with only a README for now; add your logo files here)
Check the Cloudflare deployment is built from your newest commit and says Success.

## 2. What changed
- **Bottom bar** with Log, Transfer, Ledger, Calendar, Dashboard.
- **Icons**: every category, subcategory, asset class, investment bucket and emergency fund has a line icon in a tinted badge (ledger rows, donut legends, budget categories, assets).
- **Account badges**: a small round badge on every entry, account row and transfer. It shows your logo if the file exists in `logos/`, otherwise a coloured monogram (Ja, Bs, St, Ib). Cash, Voucher and Livia_Duit_temporary show an icon.
- **Colours**: indigo for the main colour, teal for money in, orange for spending, with a dark mode that follows Telegram.
- **Calendar**: a month grid with each day's total shaded by amount, a Spent | Income | Net switch, and the tapped day's entries below with Edit and Delete.
- **Ledger**: month, type, account and search filters, day groups, expandable rows with Edit and Delete.

## 3. Logos
See the document "Account logos: file names and how to supply them". Twelve file names, SVG preferred. Missing files are harmless.
The app asks for each logo once per visit. A missing file shows as a quiet 404 in a browser console, nothing else.

## 4. Phase 2: denser Cashflow and a faster Log form
- **Cashflow hero card** ("Kept in October 2026"): the kept amount, the savings rate and its move in points on last month, a bar for every day of spending, and the average a day so far. It follows the month arrows.
- **Change on last month** in the spending list: +18%, -6%, new. Shown in the Month view (not January, not Year to date). The Other row adds up last month's smaller categories.
- **Log form:** your recent categories as icon chips above the Category field (a tap fills category and subcategory and moves to Amount), the last account you used is preselected, and the amount shows thousand separators as you type (45.000). The saved amount is plain digits.
- The chips use your last 80 entries and leave out transfer fees and income.

New API fields: `daily` and `composition.expense[].prev` in /api/dashboard, `recent` and `last_account_id` in /api/options. Upload `index.html` and the whole `functions` folder again.

## Tests (fake database and fake Telegram)
node test/ledger.test.mjs   node test/dashboard.test.mjs   node test/backend.test.mjs
python3 test/ui.test.py   python3 test/dashboard.ui.test.py   python3 test/ledger.ui.test.py   python3 test/calendar.ui.test.py
