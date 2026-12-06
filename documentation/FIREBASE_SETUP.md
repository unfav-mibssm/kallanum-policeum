# Firebase setup (free Spark plan) – step by step

You already created the Firebase project **policetheifgame** and its Realtime Database
(`asia-southeast1`). Your web config is already in `js/config.js`. What is left is switching on
sign-in and **publishing the security rules**. The game will not work (and is not safe) until you do both.

> Stay on the **Spark (free)** plan. Never click "Upgrade" / "Blaze". Nothing in this game needs it.

## 1. Switch on Anonymous sign-in (free)

1. Open <https://console.firebase.google.com> → your project **policetheifgame**.
2. Left menu → **Build → Authentication** → **Get started**.
3. Tab **Sign-in method** → click **Anonymous** → turn on **Enable** → **Save**.

Players never see a login. Anonymous sign-in just gives every phone a random private ID. That ID is what
the security rules use to know who is the host, who is the Police, and whose character is whose.

## 2. Publish the security rules  ⭐ (most important)

1. **Build → Realtime Database** → tab **Rules**.
2. Delete everything in the editor.
3. Open `firebase/database.rules.json` from this project, copy **all** of it, paste it in.
4. Click **Publish**.

Check: the editor must NOT contain `".read": true` / `".write": true` at the top level.
If Firebase shows a red error, you probably copied only part of the file – copy it all again.

*(Optional, for developers)* With the Firebase CLI: `firebase deploy --only database` using `firebase/firebase.json`.

## 3. Allow your GitHub Pages address

1. **Authentication → Settings → Authorized domains → Add domain**.
2. Add `YOUR-USERNAME.github.io` (without `https://` and without the repository name).

## 4. (Recommended, free) Restrict the API key to your website

The Firebase "apiKey" in `js/config.js` is *not a password* – every Firebase website exposes it. Still, you can stop
other websites from using it:

1. <https://console.cloud.google.com/apis/credentials> (same Google account, project **policetheifgame**).
2. Open **Browser key (auto created by Firebase)** → **Application restrictions → Websites**.
3. Add `https://YOUR-USERNAME.github.io/*` and `http://localhost/*` → **Save**.

Never put a *service account* file, a `-adminsdk-` JSON file or any private key in this project. The `.gitignore` blocks them.

## 5. Free-plan limits to know about

| Limit (Spark) | What it means for you |
|---|---|
| 100 simultaneous connections | About 100 phones online at the same moment (≈ 9 full rooms). Plenty for friends. |
| 1 GB stored | One game is a few KB. You can't realistically fill this. |
| 10 GB / month download | Far more than a living-room game uses. |

If you ever exceed a free limit, Firebase **stops serving** the database until the quota resets – it does **not** charge you
unless *you* upgrade to Blaze.

## 6. Back up and restore game data

The source code history lives in GitHub. The **live game data** lives in Firebase and is not in git.

* **Backup:** Realtime Database → **Data** tab → the ⋮ menu at the top right → **Export JSON**. Save the file.
* **Restore:** same ⋮ menu → **Import JSON** (merges/overwrites at the selected location).
* Game data is temporary by nature (rooms), so most people never need this. Use it if you want to keep a final leaderboard.

## 7. Cleaning up old rooms (free, manual)

Rooms are tiny and are never deleted automatically (that would require a server). To tidy up:
**Realtime Database → Data → rooms → hover a room → click the red ✕ → Delete.**

## 8. Test the rules (optional but good)

* **Rules Playground** (in the Rules tab): simulate a read/write as an authenticated user.
* **Firebase Emulator Suite** (free, runs on your computer): `firebase emulators:start --only database,auth`.
* `tests/e2e/run.mjs` in this project runs a full multi-phone simulation against a *stand-in* of Firebase that uses these same rules.

## Troubleshooting

| Message in the game | Cause / fix |
|---|---|
| "Anonymous sign-in is switched off…" | Step 1 not done. |
| "That action isn't allowed right now." / permission denied | Rules not published (step 2) or an old copy was published. Publish the newest `database.rules.json`. |
| Everything loads forever | Wrong `databaseURL` in `js/config.js`, or no internet. |
