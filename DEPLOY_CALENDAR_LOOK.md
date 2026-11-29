# Calendar and new look (stage 1): deploy and check

No database change. Upload to GitHub (drag the whole `functions` folder so paths are kept):
- `index.html` (changed: new colours, font, bottom bar, Calendar)
- `functions/api/calendar.js` (new)
- `functions/api/ledger.js` (changed: single-day filter)
- `functions/api/telegram-webhook.js` is unchanged since the Ledger version
- `DESIGN.md` (new, optional: the design direction)
Check the Cloudflare build is from your newest commit and says Success.

## What you get
- A new look: soft blue-grey ground, white cards, indigo accent, Manrope font. Dark mode follows Telegram.
- A fixed bottom bar: Log, Transfer, Ledger, Calendar, Dashboard.
- **Calendar:** month grid with each day's total, shaded by size. Switch Spent, Income or Net. Tap a day to see its entries, then Edit or Delete. Open it with the Calendar tab or startapp=calendar.

## Check it works
1. Calendar tab: the current month shows. Days with entries show an amount.
2. Tap a day: its entries appear below. Tap one to open Edit and Delete.
3. Switch to Income and Net: shading changes.
4. Edit an entry from the calendar and save: you return to the calendar.
5. Open the app in Telegram dark mode: the colours switch.

## Not yet (stage 2)
Category and asset icons, account badges and logos, the denser Cashflow screen, restyled Log and Assets screens.

## Tests (fake database and fake Telegram)
node test/ledger.test.mjs (now includes the calendar API)   python3 test/calendar.ui.test.py   plus the earlier suites
