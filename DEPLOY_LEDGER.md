# Ledger, edit and delete: deploy and check

No database change is needed.

## 1. Code
Upload to GitHub (drag the whole `functions` folder so paths are kept):
- `index.html` (changed)
- `functions/api/ledger.js` (new)
- `functions/api/_entry.js` (new)
- `functions/api/expenses.js` (changed: edit and delete added)
- `functions/api/transfers.js` (changed: edit and delete added)
- `functions/api/telegram-webhook.js` (changed: /ledger added)
Check the Cloudflare deployment is built from your newest commit and says Success.
Optional in BotFather, /setcommands: `ledger - Every entry of the month, with edit and delete`

## 2. What you get
A new **Ledger** button next to Log, Transfer and Dashboard (or send /ledger).
- Month arrows, a type filter (All, Spent, Income, Transfers), an account filter and a search box (matches description, category, account, tags and the transaction number).
- Entries grouped by day, newest first, with each day's spending. A summary line shows the count, income, spending and transfers for the filter.
- 100 entries at a time, with Show more.
- Tap a row to open it: details, then **Edit** and **Delete**.
- **Edit** opens the same form, filled in. Save changes, Cancel, or Delete this entry. It works for income, expenses and transfers.
- **Delete** asks you to confirm.

## Rules
- A transfer fee expense is locked: edit or delete the transfer and its fee follows. Changing a transfer's fee adds, updates or removes the fee expense for you.
- Every edit and delete is announced in the group (who, what, and the previous amount), so the shared ledger stays honest.
- Editing keeps the transaction number, even if you move the date to another month.
- Budget alerts are not re-evaluated on an edit.
- There is no undo for a delete. The group message keeps the details so you can enter it again.

## Check it works
1. Open Ledger: this month's entries appear. Tap one: Edit and Delete show.
2. Edit an entry, change the amount, Save changes. The list shows the new amount and the group gets "TRANSACTION EDITED".
3. Delete a test entry. The group gets "TRANSACTION DELETED".
4. Open a transfer fee row: it says to change it by editing the transfer.

## Tests (fake database and fake Telegram)
node test/ledger.test.mjs   python3 test/ledger.ui.test.py   plus the earlier suites
