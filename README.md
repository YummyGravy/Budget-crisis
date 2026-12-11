# Budget Crisis: Google Drive version, setup

Do Parts 1–2 from my earlier message first (GitHub repo + Google Cloud Console). In Google Cloud, the Authorized JavaScript origin is **https://yummygravy.github.io**, and the API key website is **https://yummygravy.github.io/***. Then:

## 3. Fill in config.js
Open `config.js` in Notepad and paste in your **Client ID**, **API key** and **project number** between the quotes. Save.
(Or send them to me and I'll fill it in.)

## 4. Upload to GitHub
1. Open your `budget-crisis` repo on github.com → **Add file → Upload files**.
2. Drag in **everything inside the `budget-crisis` folder**: `index.html`, `app.js`, `styles.css`, `config.js`, `sw.js`, `manifest.webmanifest`, `README.md`, and the `icons` folder. They need to sit at the top level of the repo, not inside a subfolder.
   - ⚠️ **Don't upload the "Keep private" folder.** It holds your purchase history and stays on your phone or PC.
3. **Commit changes**. Wait about a minute, then open **https://yummygravy.github.io/Budget-crisis/** (the capital B matters).

## 5. First run: you
1. Open the address in Chrome on your phone → **Continue with Google** → pick your account → **Allow**.
2. Fill in both closing days (22 and 25), the joint income (11400), and Taylor's Google email. Then tap **Start a new Budget Crisis file**.
   - This creates **Budget Crisis data.json** in your Drive and shares it with Taylor.
3. Tap **I'm Matt**.
4. **Import your history:** tap **Import CSV** on the banner (or Manage → Import from CSV) and pick `Budget Crisis history Oct-Nov 2026.csv` from the "Keep private" folder. Then do the same with `Budget Crisis recurring bills.csv`.
   - Put both files on your phone first (Drive or Downloads), or do this step on the PC.
   - Your original sheet export works too, but the history file has the categories already sorted out.
5. Chrome ⋮ → **Add to home screen → Install**.

## 6. First run: Taylor
1. She opens the same address → **Continue with Google** → **Allow**.
2. **Open the file shared with me** → picks **Budget Crisis data.json** (it's under "Shared with me").
3. **I'm Taylor**, then Add to home screen.

That's it. Neither of you does steps 5–6 again, even on a new phone, except signing in.

---

## Day to day
- **Opening the app:** your numbers show right away. If it's been more than an hour, a bar at the top says *"Showing what was saved on this phone"*. Tap **Continue with Google** to sync. Adding or changing anything will ask you to continue too.
- **Taylor's entries** show up within about a minute while the app is open, or right away when you tap ↻ or reopen it.
- **Both saving at once is safe.** Every save re-reads the file first, so neither phone overwrites the other.

## Your data
- It's one file: **Budget Crisis data.json** in your Drive. Don't edit it by hand, and don't rename or move it to the trash.
- **Drive keeps earlier versions automatically.** If something ever goes wrong: right-click the file in Drive → **Manage versions** (or File information → Versions).
- **Manage → Save a spreadsheet copy to Drive** creates a normal Google Sheet of every entry, readable without the app.
- If the app ever disappeared, that spreadsheet copy plus the JSON file are everything.

## If something goes wrong
- **"Chrome blocked the sign-in window":** tap the button again. Google's sign-in opens in a small window, and it has to come straight from a tap.
- **Weekly sign-out keeps happening:** the Google Cloud app is probably still in "Testing." Go to Google Cloud Console → OAuth consent screen / Google Auth Platform → **Audience → Publish app**.
- **"Access blocked" or "redirect_uri_mismatch" at sign-in:** the Authorized JavaScript origin must be exactly `https://USERNAME.github.io`, with no slash or path after it.
- **Updating the app later:** upload the changed files to the repo again (same steps as 4). Your data isn't touched.
