# Security model – what is protected, and the honest limits

A website that talks straight to Firebase has **no secret server code**. The only thing that can stop cheating is the
**database rules** (`firebase/database.rules.json`), which Google runs on *their* servers, plus a data layout designed so
that clients are trusted as little as possible. All of it is free (Spark plan, Anonymous Auth, no Cloud Functions).

## Who is who
Each browser silently signs in anonymously and gets a random **uid**. The rules know `auth.uid`; nicknames are only labels.
Reconnecting = same browser, same uid. Clearing browser data = new uid = you can't reclaim the old seat (the game says so).

## What the rules enforce

| Cheat attempt | Result |
|---|---|
| Read someone else's character | **Denied** – `roles/<round>/<uid>` is readable only by `<uid>` (and the host, see limits) |
| Change my own character | **Denied** – role nodes are write-once and only the host may create them |
| Become host while the host is online | **Denied** – host change allowed only (a) by the current host, or (b) by an active player when the host has no live connection / has left |
| Two players grab host at once | One wins – the second write fails because the new host is already online; the app also uses a transaction |
| Change room settings / scores / characters | **Denied** for everyone except the host, and only in the lobby before round 1; locked afterwards. The main five always keep their own art, extras can only be one of the 15 extra ids |
| Give myself points / write a result | **Denied** – only the host can write `result`, once, and the rules check Police uid, Thief uid, that `correct` really matches the guess, and that "No Guess" is only possible after the deadline |
| Skip a round | Host only, and never after a result exists (so skipping can't erase or add points) |
| Press Call Police twice | **Denied** – `call` is write-once |
| Guess twice / change the guess | **Denied** – `guess` is write-once |
| Guess when I'm not Police / accuse myself / accuse a stranger | **Denied** |
| Guess after the deadline | **Denied** – server time must be ≤ `police/deadline` |
| Stretch the timer | **Denied** – `deadline` must equal `call.at + 4 s + settings.timer` |
| Join after round 1 / a 11th player | **Denied** – seats can only be claimed in the lobby and there are exactly 10 |
| Restart or add rounds to an ended game | **Denied** – `status: ended` can never change |
| List all rooms | **Denied** – there is no read permission on `rooms` itself; you need the code |
| Write unknown fields | **Denied** (`$other: .validate false`) |

## Limits you should know about (no pretending)

1. **The host's phone can see everyone's role.** With no server, *someone* must shuffle the characters and later announce the Police /
   settle the round. That is the host. The app never displays other people's roles and the rules hide them from everyone else,
   but a technical host who opens the browser developer tools could look. For a game of friends sitting in one room this is
   the same trust as the person folding the paper chits. The only complete fix needs trusted server code (Cloud Functions need the
   paid Blaze plan; free alternatives such as Cloudflare Workers exist but are outside this project's Firebase-only brief).
2. **Points are validated, not recomputed.** The rules check structure, the real Thief, the real guess and the "correct" flag, but the numeric
   point amounts are computed by the host's browser. A modified host client could award wrong amounts. Ordinary players cannot.
3. **Anonymous accounts are cheap.** Someone who knows a room code could join while it's in the lobby (that's how joining works). 4-character codes
   (≈1 million combinations) can be guessed by a determined script; nothing sensitive is in a lobby (nicknames only). Don't share a code publicly.
4. **Spam.** Anyone can create rooms. They are tiny, but you may need to delete junk rooms by hand (see `FIREBASE_SETUP.md`).
   Optional hardening: Firebase **App Check** with reCAPTCHA (free tier) – not enabled here to keep setup simple.
5. **Presence uses connection records.** If a phone goes to sleep it may count as "offline"; this never ends the player's game (only *Leave game* does).
6. **Testing status.** I could run the rules only through my own evaluator (`tests/e2e/mock-backend.mjs`), not Google's Emulator, because
   my build environment has no internet. It found and fixed real mistakes, but please also run the Rules Playground / Emulator once
   (see `FIREBASE_SETUP.md` §8) and play one real game with friends' phones before relying on it.

## Secrets
* `js/config.js` holds the public web config – safe to publish; restrict the API key to your domain (`FIREBASE_SETUP.md` §4).
* **Never** add service-account or Admin SDK keys to this repository. `.gitignore` blocks common names.
* `localStorage` stores only convenience data (nickname, last room, host's preferred settings, "I already scratched" flag).
  Roles, scores and host rights are never read from it.
