# Budget Pal

**Use the app:** https://gravyfbg.github.io/Budget-Pal/ · [Privacy](https://gravyfbg.github.io/Budget-Pal/privacy.html)

A small shared purchase tracker for a household. Each person buys things on their own card; the app works out what the joint account owes each of them back before their card closes.

- Runs entirely in the browser (installable as a home-screen app). Hosted on GitHub Pages.
- All data lives in one file, **Budget Pal data.json** (files made before the rename are called **Budget Crisis data.json** and still work), in the owner's Google Drive, shared with the other people in the household.
- Google access uses the `drive.file` permission only: the app can open files it created or that you picked, nothing else in your Drive.
- No server, no AI, no ads, no tracking.

## Files
Everything sits at the top level of the repo:
`index.html`, `app.js`, `styles.css`, `themes.css`, `themes.js`, `themes-fx.js`, `qrcode.js`, `config.js`, `sw.js`, `manifest.webmanifest`, `privacy.html`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`.

Never upload personal exports (purchase history CSVs, the client-secret JSON from Google Cloud). The repo is public.

## Google Cloud setup (once)
- OAuth client (Web): **Authorized JavaScript origin** = `https://gravyfbg.github.io` (no slash or path; the `/Budget-Pal/` part isn't included).
- API key restricted to the website `https://gravyfbg.github.io/*`, with Google Picker API and Google Drive API enabled.
- OAuth consent screen published (otherwise sign-in expires every week).
- Put the Client ID, API key and project number in `config.js`.
- If you host your own copy, use your own GitHub username in place of `gravyfbg` above.

## First run
1. **First person:** open the site → **Continue with Google** → fill in closing days, income and the other person's email → **Start a new Budget Pal file**. This creates the Drive file and shares it.
2. **Everyone else:** open the site → **Continue with Google** → **Open the file shared with me** → pick **Budget Pal data.json**.
3. Add to home screen: Chrome ⋮ → **Add to home screen**. On iPhone: Safari → Share → **Add to Home Screen**.
4. Old history can be brought in from **Settings › Your data › Import from CSV**.

## Your data
- Don't edit the JSON by hand, rename it, or move it to the trash.
- Drive keeps earlier versions of the file (Drive → the file → **Manage versions**).
- **Settings › Your data › Save a spreadsheet copy to Drive** makes a normal Google Sheet of every entry.
- Changes save in the background; if there's no signal they wait on the phone and save later.

## Updating
Upload the changed files to the repo. Each release bumps the `?v=` number in `index.html`, the cache name in `sw.js`, and `APP_VERSION` in `app.js` (shown in Settings › About). It also adds a dated entry at the top of the update log (the `changelog` block near the end of `index.html`), which shows in Settings › Update log. Data in Drive is never touched by an update.

## Moving the site
If the GitHub username or repo name changes, the web address changes too. GitHub doesn't redirect old github.io addresses, so:
- Add the new origin in Google Cloud (OAuth client and API key) before using the new address. A repo rename alone doesn't change the origin; a username change does.
- Everyone removes the old home-screen app and installs it again from the new address.
- Settings saved on the phone (theme, text size) don't move across; the data in Drive is untouched.

## Troubleshooting
- **"Chrome blocked the sign-in window":** tap the button again; sign-in has to start from a tap.
- **"Access blocked" / "origin_mismatch" / "redirect_uri_mismatch":** the Authorized JavaScript origin doesn't match the site address exactly.
- **Signed out every week:** the consent screen is still in "Testing"; publish it.
