# Jago statement to ledger: deploy and use

## Upload to GitHub (drag in, keep the paths, commit)
New files, in the repository root next to `index.html`:
- `jago-import.html`  the import page
- `jago-events.js`, `suggest.js`, `jago.js`  reading, classifying and suggesting
- `vendor/pdfjs/`  the PDF engine (two files, about 1.7 MB)
Changed: `index.html` (a "Load a Jago statement" button in the Ledger tab).
Optional, standalone tools: `jago.html`, `gopay.html`, `pair.html` (+ `gopay.js`, `pair.js`).
No database change. No new server code.

## Use
1. Download the Jago "Pockets Transactions History" PDF for a pocket and period.
2. In the app: Ledger, then "Load a Jago statement". Choose the PDF (or the CSV made by the reader).
3. The page reads it on your phone, checks the running balance, and compares each line with your ledger for the same account (Jago, same amount, date within 2 days).
4. Lines already in the ledger are set aside. For the rest, a small form appears: what it was, type (Expense, Income, Transfer, Skip), category, comment. It is prefilled where it can be.
5. Tap "Add to the ledger" on a card, or "Add every line that is ready" for all cards that have a category (or both accounts for a transfer). Skipped lines are never added.

## What it fills in by itself
- Pocket moves and reversals: set aside. All pockets count as the one account Jago.
- Cash withdrawal: transfer Jago to Cash. Transfer fee: expense, Taxes & Fees.
- Moves with your own accounts: transfers, never income. The list is at the top of `jago-events.js`: Bank BSI Mudharabah (your name at BSI) and Livia_Duit_temporary (Livia). Add your own accounts there.
- Incoming money with a note like "hadiah": income, Gift/Hibah.
- Category guesses from keywords (SPBU, Bluebird, Alfamidi, coffee, PLN, IM3 and more) are in `suggest.js`.
- Everything else (people, Shopee, unknown shops) is left for you to choose.

## Limits
- GoPay payments appear in Jago without the merchant name, only a note such as "GO-FOOD Nasi Padang" or "Gopay - Generic". You type or confirm the name. The GoPay reader (`gopay.html`) and pairing (`pair.html`) are not yet part of this flow.
- Matching to the ledger is by account, amount and date, so two identical amounts on the same day count as two lines but cannot be told apart.
- A closed month is locked: adding to it shows the server's message on the card.
- Adding twice: lines already in the ledger are set aside on the next load, so a second import will not duplicate them.
