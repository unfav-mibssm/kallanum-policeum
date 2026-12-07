# Changelog

## v1.1.0 – new look + 20 characters
**Changed**
* Whole interface redesigned ("sticker pop": one blue / cream / yellow / mint / coral palette, thick outlines, hard shadows). Emoji removed in favour of SVG icons, medals and illustrations.
* Your 20 original character SVGs are used as-is (`assets/characters/*.svg`, byte-identical to the file you supplied) on the scratch card, results, history, settings and rules.
* Characters: 5 main + 15 extras. Host can edit the name and points of all 20, choose any 5 extras (duplicates allowed) for slots 6–10 and reorder them. Defaults: Bhadan 300, Soldier 400, Judge 600, Merchant 350, Doctor 450.
* Names of the main five are now editable (the characters themselves stay fixed: slot 1 is always the Police role, slot 2 the Thief).

**Database** (additive only): `settings/characters/cN` gained an `art` field and `settings/pool` was added. Rounds, roles, scoring, presence and host logic are unchanged.
**You must re-publish `firebase/database.rules.json`** (Firebase console → Realtime Database → Rules → Publish) – the settings validation changed.

**Not touched:** room codes, joining, reconnection, host transfer, timer, call-police, guessing, scoring, skip, end game.

## v1.0.0
First complete game.
