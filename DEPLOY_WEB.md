# Web version: sign in from a normal browser (v2.7.0)

The app now also opens in a normal browser (laptop, desktop, any phone browser).
You sign in with the "Log in with Telegram" button. Telegram asks you to confirm in the Telegram app, and the server lets you in only if your Telegram ID is on the allowed list.
You stay signed in for 30 days.

Inside Telegram nothing changes. The browser version is always the **full** app (Assets, Close and everything else).

## Your web address
You do not need to buy or set up anything. The app already has an address: the one where it is hosted on Cloudflare Pages,
which looks like `expense-logger-e4h.pages.dev` (check it under Cloudflare, Workers & Pages, your project). That is the web address.

## Set-up, in this order (so nobody is locked out)
1. **Upload this version** (`index.html` and the whole `functions` folder). Nothing else changes yet.
   Until step 3 is done the Telegram app works as before for anyone who opens the bot, and web sign-in stays off.
2. **Get the Telegram ID of each person.** Open the app inside Telegram, go to Dashboard, scroll to the bottom:
   it says **"Your Telegram ID: 123456789"**. Livia does the same on her phone and sends you her number.
3. **Set the allowed list.** Cloudflare, Workers & Pages, your project, Settings, Environment variables, Production:
   add `ALLOWED_USER_IDS` with both numbers separated by a comma, for example `111111111,222222222`.
   Then redeploy (Deployments, the latest one, Retry deployment) so the setting takes effect.
   **Important:** once this is set, only these people can use the app, in Telegram too. Put both IDs in before you save.
4. **Tell the bot its web address.** In Telegram open **@BotFather**, send `/setdomain`, choose **@Dhen_expense_bot**,
   then send the address without `https://`, for example `expense-logger-e4h.pages.dev`.
5. **Sign in.** Open `https://expense-logger-e4h.pages.dev` in a browser, tap the Telegram button, confirm in Telegram. Done.

## If something does not work
| What you see | What it means |
|---|---|
| The button says "Bot domain invalid" | Step 4 is missing or has a typo in the address. |
| "Web sign-in is switched off" | Step 3 is missing, or the project was not redeployed afterwards. |
| "This Telegram account (ID …) is not on the allowed list" | Add that number to `ALLOWED_USER_IDS` and redeploy. |
| "Could not find the bot's name" | Add `BOT_USERNAME` (for example `Dhen_expense_bot`) as an environment variable. |
| The button does not appear at all | Telegram's script was blocked (ad blocker or no connection). Try another browser. |

## Good to know
- **Sign out** is at the bottom of the Dashboard. It also clears the data the app keeps in that browser. Use it on any shared computer.
- To remove someone, delete their ID from `ALLOWED_USER_IDS` and redeploy. Their access ends at their next request, in Telegram and on the web.
- To end every browser sign-in at once, add an environment variable `SESSION_SECRET` with any long random text (or change it) and redeploy.
- If you later attach your own domain to the project, run `/setdomain` again for the new address.
- The browser version is not a separate app: the same data, the same locked months, the same everything.
