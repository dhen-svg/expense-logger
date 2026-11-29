# Jago statement reader

Reads a Jago "Pockets Transactions History" PDF on the device (nothing is uploaded), checks it, and lists every line.

## Files
- `jago.html`  the reader page (choose a PDF, see the checks, filter, search, optional CSV)
- `jago.js`    the loader: `loadJago(pdfjs, bytes, askPassword)` returns rows, issues and totals
- `vendor/pdfjs/`  pdf.js (the PDF text engine), version 4.10.38

## Use
Upload `jago.html`, `jago.js` and the `vendor` folder to the root of your repository (next to `index.html`). Open `/jago.html`.

## What it checks
- The running balance on every line (opening plus amounts equals each balance). A missing or misread line shows as an error.
- Rows cut by a page break are put back together.
- Header period against the lines, duplicate references, and the header balance date (the "Latest Balance" is the download date, not month-end; month-end is the last line).

## What each line carries
date, time, kind (GoPay payment, transfer in or out, transfer fee, QRIS, reversal, card, cash withdrawal, pocket move, wallet top-up), counterparty name, bank and account number (names that wrap over lines are joined), notes, signed amount, balance, reference, and for GoPay payments the GoPay id, code and note. Each line has a unique `row_key` (the bank reference), so a later import never duplicates.

## Tests
`test/jago/` has a package.json. Run `npm install` there, then `npm test`.
