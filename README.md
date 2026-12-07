# കള്ളനും പോലീസും · Kallanum Policeum

A realtime party game for **3–10 friends sitting together**, each on their own phone.
Scratch your digital chit, call the Police, and find the Thief!

* **Frontend:** plain HTML + CSS + JavaScript (no build step) → hosted free on **GitHub Pages**
* **Backend:** **Firebase Realtime Database + Anonymous Auth** on the free **Spark** plan
* **Cost:** ₹0 / $0. No paid service, no Cloud Functions, no Blaze plan, no custom domain needed.

---

## 1. What's in this folder

```
kallanum-policeum/
├── index.html                 the one page of the app
├── .nojekyll                  tells GitHub Pages to serve files as-is
├── css/        style.css (design system) · animations.css · responsive.css
├── assets/
│   └── characters/            the 20 original SVG illustrations (police.svg … artist.svg), used exactly as supplied
├── js/
│   ├── config.js              YOUR Firebase web config (already filled in)
│   ├── firebase.js            Firebase start-up, anonymous sign-in, shared clock
│   ├── storage.js             localStorage (nickname, last room, host settings)
│   ├── characters.js          characters, settings validation, room codes, role dealing
│   ├── lobby.js               who is online / who becomes host (pure logic)
│   ├── police.js              Call-Police timeline + timer maths (pure logic)
│   ├── scoring.js             points, totals, ranking (pure logic)
│   ├── room.js                create / join / presence / leave / host hand-over
│   ├── game.js                start round, call police, guess, result, skip, end
│   ├── reconnect.js           "can this phone get back into its room?"
│   ├── settings.js            host settings sheet + read-only rules sheet
│   ├── scratch-card.js        the canvas scratch-card
│   ├── leaderboard.js         standings, round breakdown, podium
│   ├── history.js             round history
│   ├── screens.js             every screen's HTML
│   ├── ui.js                  toasts, dialogs, sheets
│   ├── icons.js               inline SVG icons, medals, siren/scales art, confetti
│   └── app.js                 the controller that wires everything together
├── firebase/
│   ├── database.rules.json    ⭐ SECURITY RULES – publish these in Firebase
│   └── firebase.json          (only needed if you use the Firebase CLI)
├── documentation/
│   ├── FIREBASE_SETUP.md      step-by-step Firebase setup
│   ├── GITHUB_PAGES.md        step-by-step publishing, updating, rolling back, versions
│   ├── DATABASE_STRUCTURE.md  what is stored where
│   └── SECURITY.md            the security model, honestly
└── tests/                     optional – automated tests (not used by the website)
```

## 2. Quick start (15 minutes)

1. **Firebase** – follow [`documentation/FIREBASE_SETUP.md`](documentation/FIREBASE_SETUP.md)
   (enable *Anonymous* sign-in, create the Realtime Database, paste `firebase/database.rules.json` into **Rules → Publish**).
2. **GitHub Pages** – follow [`documentation/GITHUB_PAGES.md`](documentation/GITHUB_PAGES.md)
   (create a repository, upload this folder, turn on Pages).
3. Open `https://<your-username>.github.io/<repository-name>/` on every phone and play.

> The site must be opened over **https** (GitHub Pages does this automatically). Opening `index.html`
> by double-click (`file://`) will not work because browsers block JavaScript modules there.
> To test on your computer run `python3 -m http.server 8000` inside this folder and open `http://localhost:8000`.

## 3. How to play

1. One player taps **Create Room** and tells everyone the 4-character code (or taps **Share link**).
2. Everyone else taps **Join Room** and types the code.
3. The host (optional) opens **⚙️ Settings**, then taps **Start Game** (needs 3–10 players).
4. Everybody **scratches** their card to see their character. Keep it secret!
5. When everyone is ready, anybody taps **🚨 Call Police**. The first tap wins.
6. The Police gets a countdown (default 60 s) to accuse someone. Everyone else watches.
7. Points are shown, the host taps **Next Round**… or **End Game** for the final leaderboard.

### Characters (20 illustrated characters)

There are **5 main characters** (always dealt first, in this order) and **15 extras**. The host can edit the **name and points of all 20**.

| # | Main character | Default points |
|---|----------------|----------------|
| 1 | Police | 100 |
| 2 | Thief | 0 |
| 3 | King | 1000 |
| 4 | Minister | 500 |
| 5 | Queen | 900 |

The host **chooses 5 of the 15 extras** for slots 6–10 (the same character may be picked several times; the order chosen is the dealing order).
Defaults: **6 Bhadan 300 · 7 Soldier 400 · 8 Judge 600 · 9 Merchant 350 · 10 Doctor 450**.
Other extras: Farmer 250, Teacher 400, Lawyer 550, Shopkeeper 300, Mayor 700, Postman 200, Fisherman 250, Landlord 650, Watchman 350, Artist 300.

| Players | Characters dealt |
|---------|------------------|
| 3 | Police, Thief, King |
| 4 | + Minister |
| 5 | + Queen |
| 6 | main five + 1st chosen extra |
| 7 | main five + first 2 chosen extras |
| 8 / 9 | … first 3 / first 4 chosen extras |
| 10 | main five + all 5 chosen extras |

### Scoring

| Situation | Police | Thief | Everyone else |
|-----------|--------|-------|---------------|
| Police names the Thief | Police score (100) | Thief score (0) | their character score |
| Police names the wrong person | 0 | **Thief escape reward (100)** | their character score |
| Police runs out of time (No Guess) | 0 | **Thief escape reward (100)** | their character score |

"Thief escape reward" is a separate host setting (default 100) so the Thief's own character score can stay 0.

## 4. Decisions I made where the brief was ambiguous

* **Roles are generated by the host's phone**, because a site with no server has nowhere else to shuffle. Other players
  can never read them (the database rules refuse), but the host's phone technically can. See `documentation/SECURITY.md`.
* **Player identity = Firebase Anonymous Auth id**, not the nickname. It lives in the browser. If someone clears the
  site data they cannot take their seat back (the game explains this). Two tabs in the same browser share one identity.
* **Totals are never stored as a number you could edit.** Each round's result is written once and totals are the sum of
  those results, so refreshing or reconnecting can't count a round twice.
* **Rooms are not auto-deleted** (that would need a server). They are a few kilobytes each. See `FIREBASE_SETUP.md` for cleaning up.
* **Late joiners can't join** after round 1 starts and **leavers can't return** (as specified). Disconnects (closed browser, lost signal) are *not* "leaving".
* **Host hand-over** waits 6 s of disconnection (so a brief drop doesn't cost the host) and then the earliest-joined online player takes over. A host who taps *Leave* hands over immediately.
* **Character art** is your 20 SVG files in `assets/characters/`, loaded as images (not redrawn). The interface uses SVG icons instead of emoji.

## 5. Tests

`tests/` contains tests that I used while building (they are **not** part of the website):

```bash
# logic only (fast, no browser)
node --test tests/logic.test.mjs
# full browser simulation with several phones – needs: npm i playwright && npx playwright install chromium
node tests/e2e/run.mjs
```

The browser test uses a **local stand-in for Firebase** that runs your real `database.rules.json` through a small rules
evaluator. It's a good safety net, but it is not Google's own emulator – see "Known limits" in `SECURITY.md`.

## 6. Version history

Use git tags `v0.1` … `v1.0` (see `documentation/GITHUB_PAGES.md`). This folder is **v1.1.0** (see `CHANGELOG.md`).
