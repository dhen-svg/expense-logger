# Jago statement check (v2.11.0)

## What to upload
- `jago-import.html` (replaces the old page)
- `jago-events.js` (better matching, ledger-only list)
- `index.html` and `functions/api/_utils.js` (sidebar entry, version)
Unchanged and still needed next to it: `jago.js`, `suggest.js`, the `vendor/pdfjs` folder.
No SQL. No new settings.

## Use
1. Desktop: sidebar, Import statement (or G then I). Phone: Ledger, Load a Jago statement.
2. Choose the Jago PDFs (one per pocket; several at once is best) or the reader's CSV.
3. Every line is marked. To add: pick the category, comment if you like, Add. In ledger: check the matching entry is the right one, otherwise press Not the same.
4. Read the list at the bottom: Jago entries with no statement line.

## Not tested on a real statement
Tests used made-up CSV lines and a stubbed ledger. Real PDF reading is unchanged from v2.7.0 but was not run here, so try your October statement first.
