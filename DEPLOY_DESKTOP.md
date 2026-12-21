# Desktop layout, asset values and mortgage schedule (v2.8.0 to v2.10.0)

## What to upload
- `index.html` (the whole desktop layer and the asset values panel are inside it)
- `functions/api/_utils.js` (version string)
- `functions/api/assetvalues.js` (new: reads and saves asset values)
- `functions/api/_mortgage.js` (new: the mortgage schedule)
- `functions/api/_close.js` (Close judges valuations by each line's own rhythm)
- `functions/api/dashboard.js` (one line: the snapshot age never goes below zero)

No SQL migration. No new environment variables. No one-time steps.

## Check the asset values after upload
1. Desktop, Assets: the "Asset values" panel is at the top and lists your registry lines.
2. Type a value for each line, press Save once. It should say how many values were saved and the lines turn "Up to date". The mortgage row should read "From the schedule".
3. Dashboard, Close for that month: the "valued" check should name only lines that are really overdue.
4. Not tested against your real database: the first real save is the true test. If it fails, tell me the message shown under the panel heading.

## Check after upload
1. Open the app in a normal browser on a wide screen, signed in. You should see the sidebar and top bar, and "v2.8.0" at the bottom of the sidebar.
2. Narrow the window below 1024 px: the phone layout returns. Use "Desktop view" (bottom right) or the Auto / Desktop / Mobile switch in the sidebar.
3. Open the app inside Telegram: it must look exactly as before.

## Do not do yet
- Keep `ALLOWED_USER_IDS` as it is. Add Livia's Telegram ID there only when she is ready to sign in; the desktop layer works for both of you.

## Not tested on real devices
Tests ran in headless Chromium with a stubbed API. The real Telegram login button, a real phone and Safari or Firefox were not tried.

## Known old test failures (not caused by this release)
- `test/close.ui.test.py`: one check on the manual items fails and a later step stops on a missing element; it failed the same way on v2.7.0.
- `test/ledger.ui.test.py`: "badges add no text" fails the same way on v2.7.0.
