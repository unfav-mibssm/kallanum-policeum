# Database structure (Firebase Realtime Database)

Everything lives under `rooms/<CODE>` where `<CODE>` is the 4-character room code
(letters A–Z without I and O, digits 2–9).

```
rooms/ABCD/
├── meta/
│   ├── hostUid        uid of the current host (can be handed over)
│   ├── status         "lobby" | "playing" | "ended"      (ended is final)
│   ├── roundNo        0, 1, 2 …  (round 0 = settings still editable)
│   ├── round          "r1", "r2" … key of the current round
│   └── createdAt      ms timestamp
├── settings/          written by the host in the lobby, LOCKED once roundNo > 0
│   ├── timer          Police guessing time in seconds (60–600)
│   ├── thiefEscape    points the Thief gets when Police is wrong / too slow
│   ├── characters/c0 … c9 { name, score, art }   the 10 DEALT slots (unchanged meaning: slot 0 Police … slot 9)
│   │      c0–c4 = Police, Thief, King, Minister, Queen (art fixed; name + score editable)
│   │      c5–c9 = the 5 extras the host chose, in dealing order (art = any of the 15 extra ids, duplicates allowed)
│   └── pool/<extraId> { name, score }   names/points of all 15 extras (so edits to unselected extras are kept)
├── seats/s0 … s9      uid  – a seat can be claimed only once (this enforces "max 10 players")
├── players/<uid>/
│   ├── nickname, joinedAt (server time), seatKey
│   ├── status         "active" | "left"   (left is final)
│   └── conns/<id>     true while a browser tab is connected (removed automatically on disconnect)
├── rounds/r1/                       PUBLIC round state – contains no secrets until the result exists
│   ├── startedAt
│   ├── call           { by, at }          first Call Police press (write-once)
│   ├── police         { uid, deadline }   announced Police + authoritative end time
│   ├── guess          { by, target, at }  the Police's one guess (write-once)
│   ├── result         { policeUid, thiefUid, guess?, correct, noGuess, points{uid:n}, roles{uid:slot}, at }  (write-once)
│   └── skipped        true                (only possible while there is no result)
└── roles/r1/<uid>/slot    SECRET: 0 Police, 1 Thief, 2 King … 9 (an index into settings/characters) readable only by that uid (and the host)
```

Why it is shaped like this

* **Private vs public.** `roles/…` is the only place a character exists before the round ends, and each child is readable only by its owner.
  `rounds/…` can be read by everyone because it never contains a role until `result` is written.
* **Write-once nodes** (`call`, `police`, `guess`, `result`, `skipped`, `roles`) are protected by `!data.exists()` in the rules, which is what
  prevents double Call Police, double guesses and double scoring – even if someone presses twice or refreshes.
* **Totals are derived.** There is no editable "score" field; a player's total is the sum of `rounds/*/result/points/<uid>`.
  A skipped round has no `result`, so it can never add points.
* **The timer is a server timestamp.** `police/deadline = call.at + 4 s + settings.timer`, enforced by the rules.
  Phones compare it with Firebase's own clock (`.info/serverTimeOffset`), so refreshing can't reset or extend it.
* **History** is just the `rounds` node, so it needs no extra storage.
