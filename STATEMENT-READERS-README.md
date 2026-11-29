# Statement readers: Jago and GoPay

Two pages that read a bank PDF on the device (nothing is uploaded), check it, and list every line.

| Page | Reads | Module |
|---|---|---|
| `jago.html` | Jago "Pockets Transactions History" | `jago.js` |
| `pair.html` | one or more Jago PDFs plus the GoPay PDF, paired by transaction id | `pair.js` |
| `gopay.html` | GoPay "E-statement" | `gopay.js` (uses `readPdf` from `jago.js`) |

`vendor/pdfjs/` holds pdf.js 4.10.38, the PDF text engine.

## Install
Upload `jago.html`, `jago.js`, `gopay.html`, `gopay.js` and the `vendor` folder to the root of the repository, next to `index.html`. Open `/jago.html` or `/gopay.html`.

## Jago checks
Running balance on every line, rows cut by page breaks put back together, duplicate references, header period, and the header balance date (the "Latest Balance" is the download date; month-end is the last line).

## GoPay checks
Coins earned against the header, money in against the header, money out against the header. A difference is shown as a note with its size and is never hidden. In the October file money out is Rp 193.248 lower than the header and the cause is not in the file.

## What each GoPay line carries
date, time, kind (merchant, transfer to a person, bill, subscription, top-up of the GoPay balance, cashback), counterparty, paid with (Jago or GoPay Saldo), amount, unit (rupiah, or coins for cashback), the full transaction id (it wraps over two lines in the PDF and is joined), and a unique `row_key`.

## Pairing key (for the next step)
A GoPay payment paid with Jago also appears in the Jago statement. The Jago reference is the GoPay transaction id plus "-1" or "-2".
