# Recipes Through Time

A personal recipe and drink app. Recipes, bar drinks, timers, cooking log and 40 themes.

- Runs entirely in the browser (installable as a home-screen app). Hosted on GitHub Pages.
- Recipes live in **recipe books**. Each book is one small .json file in the Google Drive of the person who started it (in My Drive), shared with anyone else who uses it. You can keep several books and switch between them.
- Google access uses the `drive.file` permission only: the app can open files it created or that you picked, nothing else in your Drive.
- Works offline: the app, your recipes, fonts and themes are kept on the phone. Changes made offline wait on the phone and save when you're back online.
- No server, no AI, no ads, no tracking.

## Files
Everything sits at the top level of the repo:
`index.html`, `config.js`, `sw.js`, `manifest.webmanifest`, `privacy.html`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `README.md`.

Never upload personal files (recipe backups, the client-secret JSON from Google Cloud). The repo is public.

## Google Cloud setup
Recipes Through Time uses the same Google Cloud project as Budget Crisis. Both apps live at `https://yummygravy.github.io`, so the same OAuth client, API key and project number work for both, and nothing needs changing in Google Cloud.

The Google sign-in screen shows the consent screen's app name, currently "Budget Crisis". To make it fit both apps, rename it in Google Cloud Console → Google Auth Platform → Branding.

## About the key in config.js
`config.js` holds the Google OAuth client ID, an API key and the project number. All three are meant to be public in a browser app: the browser has to send them to Google, so anyone can see them in any site's code. None of them gives access to anyone's Drive. That always takes the person's own Google sign-in, and then only to the recipe file (`drive.file`).

What keeps the API key from being misused is its restrictions in Google Cloud Console → APIs & Services → Credentials → the key:
- **Application restrictions:** Websites, with `https://yummygravy.github.io/*` only.
- **API restrictions:** Restrict key, with only **Google Picker API** ticked. That's the one thing the key is used for.

GitHub or Google may email a "secret exposed" warning about it. With those two restrictions set, it's safe to ignore. Never put the OAuth **client secret** in the repo. This app doesn't use one.

## First run
1. **First person:** open the site → **Continue with Google** → name the book → **Start a new recipe book**. Then Settings › **Restore from backup file** and pick the backup made from the Claude version.
2. **Everyone else:** share the file from Settings › Backup & sharing. They open the site → **Continue with Google** → **Open a recipe book shared with me** → pick the book.
3. Add to home screen: Chrome ⋮ → **Add to home screen** (or **Install app**). On iPhone: Safari → Share → **Add to Home Screen**.

## Your data
- Don't edit a book's .json by hand or move it to the trash. Renaming it in Drive is fine.
- Drive keeps earlier versions of the file (Drive → the file → **Manage versions**).
- Settings › Backup & sharing downloads a .json backup or a spreadsheet (.csv).
- Display settings (theme, text sizes, fireworks) and cooking progress are saved per device.

## Updating
Upload the changed files to the repo. Each release bumps the `?v=` number on `config.js` in `index.html`, the cache name in `sw.js`, and `APP_VERSION` in `index.html`, and adds an entry to the top of `CHANGELOG` in `index.html` (shown in Settings › Update log). Data in Drive is never touched by an update.

## Troubleshooting
- **"Chrome blocked the sign-in window":** tap the button again; sign-in has to start from a tap.
- **"Access blocked" / "redirect_uri_mismatch":** the Authorized JavaScript origin in Google Cloud doesn't match `https://yummygravy.github.io` exactly.
- **"Sign in to sync" after an hour:** Google sign-ins last an hour. Tapping Continue with Google (or saving a change) renews it.
