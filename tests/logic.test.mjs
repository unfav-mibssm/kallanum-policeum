// Pure-logic unit tests.   node --test tests/logic.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {
  distribute, defaultSettings, validateSettings, normalizeSettings, generateRoomCode, validateRoomCode,
  ROOM_ALPHABET, ROOM_CODE_RE, validateNickname, characterList, shuffle, ROSTER, EXTRA_IDS, MAIN_IDS
} from "../js/characters.js";
import { buildResult, computeTotals, buildStandings, pointsFor } from "../js/scoring.js";
import { pickSuccessor, nicknameTaken, hostIsGone } from "../js/lobby.js";
import { roundPhase, deadlineFor, ANNOUNCE_MS } from "../js/police.js";

const ids = (n) => Array.from({ length: n }, (_, i) => `u${i + 1}`);

test("room codes: 4 chars, never O/0/I/1, collisions are retried by caller", () => {
  assert.equal(ROOM_ALPHABET.length, 32);
  for (const bad of "O0I1") assert.ok(!ROOM_ALPHABET.includes(bad));
  for (let i = 0; i < 5000; i++) assert.match(generateRoomCode(), ROOM_CODE_RE);
  assert.equal(validateRoomCode("ab0i").ok, false);
  assert.equal(validateRoomCode(" k7m2 ").value, "K7M2");
});

test("distribution: 3..10 players, exactly one Police and one Thief, only enabled slots", () => {
  for (let n = 3; n <= 10; n++) {
    for (let rep = 0; rep < 200; rep++) {
      const a = distribute(ids(n));
      const slots = Object.values(a).sort((x, y) => x - y);
      assert.deepEqual(slots, Array.from({ length: n }, (_, i) => i));       // first n slots, once each
      assert.equal(slots.filter((s) => s === 0).length, 1);
      assert.equal(slots.filter((s) => s === 1).length, 1);
    }
  }
  assert.throws(() => distribute(ids(2)));
  assert.throws(() => distribute(ids(11)));
});

test("distribution is random (every player can be Police) and default lineup matches the brief", () => {
  const seen = new Set();
  for (let i = 0; i < 400; i++) { const a = distribute(ids(4)); seen.add(Object.keys(a).find((u) => a[u] === 0)); }
  assert.equal(seen.size, 4);
  const names = characterList(defaultSettings()).map((c) => `${c.name}:${c.score}`);
  assert.deepEqual(names, ["Police:100", "Thief:0", "King:1000", "Minister:500", "Queen:900",
    "Bhadan:300", "Soldier:400", "Judge:600", "Merchant:350", "Doctor:450"]);
});

test("roster: 20 characters, 5 main + 15 extras, art ids unique", () => {
  assert.equal(ROSTER.length, 20); assert.equal(MAIN_IDS.length, 5); assert.equal(EXTRA_IDS.length, 15);
  assert.deepEqual(MAIN_IDS, ["police", "thief", "king", "minister", "queen"]);
  assert.equal(new Set(ROSTER.map((c) => c.id)).size, 20);
});

test("dealing order: 3..5 players use the main five in order, 6..10 add the host's extras in the order chosen", () => {
  const s = defaultSettings();
  const lineup = (n) => characterList(s).slice(0, n).map((c) => c.name);
  assert.deepEqual(lineup(3), ["Police", "Thief", "King"]);
  assert.deepEqual(lineup(4), ["Police", "Thief", "King", "Minister"]);
  assert.deepEqual(lineup(5), ["Police", "Thief", "King", "Minister", "Queen"]);
  assert.deepEqual(lineup(6), ["Police", "Thief", "King", "Minister", "Queen", "Bhadan"]);
  assert.deepEqual(lineup(8), ["Police", "Thief", "King", "Minister", "Queen", "Bhadan", "Soldier", "Judge"]);
  assert.deepEqual(lineup(10).slice(5), ["Bhadan", "Soldier", "Judge", "Merchant", "Doctor"]);
  // custom order with duplicates: Doctor, Doctor, Artist, Farmer, Doctor
  const c = structuredClone(s);
  ["doctor", "doctor", "artist", "farmer", "doctor"].forEach((art, i) => { c.characters[`c${5 + i}`].art = art; });
  const v = validateSettings(c);
  assert.ok(v.ok, JSON.stringify(v.errors));
  const names = characterList(v.cleaned).slice(5).map((x) => `${x.name}:${x.score}`);
  assert.deepEqual(names, ["Doctor:450", "Doctor:450", "Artist:300", "Farmer:250", "Doctor:450"]);
  assert.deepEqual(characterList(v.cleaned).slice(5).map((x) => x.art), ["doctor", "doctor", "artist", "farmer", "doctor"]);
});

test("settings validation: all 20 names/points editable, art of main five fixed, bad input rejected", () => {
  const s = defaultSettings();
  assert.ok(validateSettings(s).ok);
  const t = structuredClone(s); t.timer = 59; assert.ok(validateSettings(t).errors.timer);
  const t2 = structuredClone(s); t2.timer = "abc"; assert.ok(validateSettings(t2).errors.timer);
  const t3 = structuredClone(s); t3.timer = 601; assert.ok(validateSettings(t3).errors.timer);
  // main five can now be renamed / re-scored, but they stay the same characters
  const m = structuredClone(s); m.characters.c0.name = "Inspector"; m.characters.c2.score = "1200"; m.characters.c0.art = "thief";
  const mv = validateSettings(m);
  assert.ok(mv.ok);
  assert.equal(mv.cleaned.characters.c0.name, "Inspector"); assert.equal(mv.cleaned.characters.c2.score, 1200);
  assert.equal(mv.cleaned.characters.c0.art, "police");
  // extras: edit any of the 15, including ones that are not selected
  const e = structuredClone(s); e.pool.mayor.name = "Sarpanch"; e.pool.mayor.score = 777;
  assert.equal(validateSettings(e).cleaned.pool.mayor.score, 777);
  // blank / too long / duplicate names, bad points
  const b1 = structuredClone(s); b1.pool.farmer.name = "   "; assert.ok(validateSettings(b1).errors["pool.farmer.name"]);
  const b2 = structuredClone(s); b2.characters.c3.name = "x".repeat(17); assert.ok(validateSettings(b2).errors["c3.name"]);
  const b3 = structuredClone(s); b3.pool.farmer.name = "king"; assert.ok(validateSettings(b3).errors["pool.farmer.name"]);   // clashes with King
  const b4 = structuredClone(s); b4.characters.c4.score = -5; assert.ok(validateSettings(b4).errors["c4.score"]);
  const b5 = structuredClone(s); b5.pool.judge.score = "1.5"; assert.ok(validateSettings(b5).errors["pool.judge.score"]);
  const z = structuredClone(s); z.characters.c4.score = "0"; assert.ok(validateSettings(z).ok);                // zero is fine
  const l = structuredClone(s); l.characters.c6.art = "police"; assert.ok(validateSettings(l).errors["lineup.1"]);   // main characters are not extras
  // older saved settings (no pool / no art) still load
  const old = { timer: 90, thiefEscape: 100, characters: { c0: { name: "Police", score: 100 }, c5: { name: "Guard", score: 5 } } };
  const n = normalizeSettings(old);
  assert.equal(n.timer, 90); assert.equal(n.characters.c5.name, "Guard"); assert.equal(n.characters.c6.name, "Soldier");
});

test("nicknames", () => {
  assert.equal(validateNickname("   ").ok, false);
  assert.equal(validateNickname("x".repeat(17)).ok, false);
  assert.equal(validateNickname("  Anu   K ").value, "Anu K");
  assert.ok(nicknameTaken({ a: { nickname: "Anu" } }, " anu "));
});

const roles4 = { a: 0, b: 1, c: 2, d: 3 };       // a Police, b Thief, c King, d Minister
test("scoring: correct guess", () => {
  const r = buildResult({ roles: roles4, settings: defaultSettings(), guessTarget: "b" });
  assert.deepEqual(r.points, { a: 100, b: 0, c: 1000, d: 500 });
  assert.equal(r.correct, true); assert.equal(r.noGuess, false);
});
test("scoring: wrong guess -> Thief escape 100, Police 0 (never both)", () => {
  const r = buildResult({ roles: roles4, settings: defaultSettings(), guessTarget: "c" });
  assert.deepEqual(r.points, { a: 0, b: 100, c: 1000, d: 500 });
  assert.equal(r.correct, false);
});
test("scoring: no guess -> Police 0, Thief 100", () => {
  const r = buildResult({ roles: roles4, settings: defaultSettings(), guessTarget: undefined });
  assert.deepEqual(r.points, { a: 0, b: 100, c: 1000, d: 500 });
  assert.equal(r.noGuess, true); assert.equal(r.guess, undefined);
});
test("scoring: custom scores and custom escape reward are honoured", () => {
  const s = defaultSettings(); s.characters.c0.score = 250; s.thiefEscape = 40; s.characters.c5.score = 77;
  assert.equal(pointsFor(0, true, s), 250); assert.equal(pointsFor(0, false, s), 0);
  assert.equal(pointsFor(1, true, s), 0); assert.equal(pointsFor(1, false, s), 40);
  assert.equal(pointsFor(5, false, s), 77);
});

test("totals: sum of stored results; skipped rounds add nothing; computing twice gives the same answer", () => {
  const mk = (pts) => ({ result: { points: pts } });
  const rounds = { r1: mk({ a: 100, b: 0 }), r2: { skipped: true }, r3: mk({ a: 5, b: 1000 }), r10: mk({ a: 1, b: 1 }) };
  const t = computeTotals(rounds);
  assert.deepEqual(t, { a: 106, b: 1001 });
  assert.deepEqual(computeTotals(rounds), t);
});

test("standings: high to low, ties share rank, leavers stay listed", () => {
  const players = { a: { nickname: "A", status: "active", joinedAt: 1 }, b: { nickname: "B", status: "left", joinedAt: 2 }, c: { nickname: "C", status: "active", joinedAt: 3 }, d: { nickname: "D", status: "active", joinedAt: 4 } };
  const rows = buildStandings(players, { a: 100, b: 900, c: 100, d: 500 });
  assert.deepEqual(rows.map((r) => [r.nickname, r.rank]), [["B", 1], ["D", 2], ["A", 3], ["C", 3]]);
  assert.equal(rows[0].status, "left");
});

test("host succession: earliest-joined ACTIVE ONLINE player; old host never auto-returns", () => {
  const on = { x: true };
  const players = {
    h: { status: "active", joinedAt: 1 },                    // host, offline
    a: { status: "left", joinedAt: 2, conns: on },
    b: { status: "active", joinedAt: 3 },                    // offline
    c: { status: "active", joinedAt: 4, conns: on },
    d: { status: "active", joinedAt: 5, conns: on }
  };
  assert.ok(hostIsGone(players, "h"));
  assert.equal(pickSuccessor(players, "h"), "c");
  assert.equal(pickSuccessor(players, "h", { requireOnline: false }), "b");
  assert.equal(pickSuccessor({ h: players.h }, "h"), null);
});

test("timeline: server-time based phases, deadline cannot move", () => {
  const callAt = 1_000_000, timer = 60;
  const round = { call: { at: callAt }, police: { uid: "p", deadline: deadlineFor(callAt, timer) } };
  assert.equal(round.police.deadline, callAt + ANNOUNCE_MS + 60_000);
  assert.equal(roundPhase({}, callAt), "reveal");
  assert.equal(roundPhase({ call: { at: callAt } }, callAt + 100), "calling");
  assert.equal(roundPhase(round, callAt + 1000), "announce");
  assert.equal(roundPhase(round, callAt + 5000), "guessing");
  assert.equal(roundPhase({ ...round, guess: { target: "x" } }, callAt + 5000), "judging");
  assert.equal(roundPhase(round, round.police.deadline + 1), "judging");           // time up, waiting for host verdict
  assert.equal(roundPhase({ ...round, result: {} }, 0), "result");
  assert.equal(roundPhase({ ...round, skipped: true }, 0), "skipped");
});

test("shuffle is a permutation", () => {
  const a = [...Array(20).keys()];
  assert.deepEqual(shuffle(a).sort((x, y) => x - y), a);
});
