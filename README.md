# Budget Crisis

A small shared purchase tracker for a household. Each person buys things on their own card; the app works out what the joint account owes each of them back before their card closes.

- Runs entirely in the browser (installable as a home-screen app). Hosted on GitHub Pages.
- All data lives in one file, **Budget Crisis data.json**, in the owner's Google Drive, shared with the other people in the household.
- Google access uses the `drive.file` permission only: the app can open files it created or that you picked, nothing else in your Drive.
- No server, no AI, no ads, no tracking.

## Files
Everything sits at the top level of the repo:
`index.html`, `app.js`, `styles.css`, `themes.css`, `themes.js`, `themes-fx.js`, `qrcode.js`, `config.js`, `sw.js`, `manifest.webmanifest`, `privacy.html`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`.

Never upload personal exports (purchase history CSVs, the client-secret JSON from Google Cloud). The repo is public.

## Google Cloud setup (once)
- OAuth client (Web): **Authorized JavaScript origin** = `https://USERNAME.github.io` (no slash or path).
- API key restricted to the website `https://USERNAME.github.io/*`, with Google Picker API and Google Drive API enabled.
- OAuth consent screen published (otherwise sign-in expires every week).
- Put the Client ID, API key and project number in `config.js`.

## First run
1. **First person:** open the site → **Continue with Google** → fill in closing days, income and the other person's email → **Start a new Budget Crisis file**. This creates the Drive file and shares it.
2. **Everyone else:** open the site → **Continue with Google** → **Open the file shared with me** → pick **Budget Crisis data.json**.
3. Add to home screen: Chrome ⋮ → **Add to home screen**. On iPhone: Safari → Share → **Add to Home Screen**.
4. Old history can be brought in from **Settings › Your data › Import from CSV**.

## Your data
- Don't edit the JSON by hand, rename it, or move it to the trash.
- Drive keeps earlier versions of the file (Drive → the file → **Manage versions**).
- **Settings › Your data › Save a spreadsheet copy to Drive** makes a normal Google Sheet of every entry.
- Changes save in the background; if there's no signal they wait on the phone and save later.

## Updating
Upload the changed files to the repo. Each release bumps the `?v=` number in `index.html`, the cache name in `sw.js`, and `APP_VERSION` in `app.js` (shown in Settings › About). It also adds a dated entry at the top of the update log (the `changelog` block near the end of `index.html`), which shows in Settings › Update log. Data in Drive is never touched by an update.

## Troubleshooting
- **"Chrome blocked the sign-in window":** tap the button again; sign-in has to start from a tap.
- **"Access blocked" / "redirect_uri_mismatch":** the Authorized JavaScript origin doesn't match the site address exactly.
- **Signed out every week:** the consent screen is still in "Testing"; publish it.
