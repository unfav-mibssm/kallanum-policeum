// Pure game-data helpers (no Firebase, no DOM) so they can be unit-tested.

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 10;
export const NICK_MAX = 16;
export const NAME_MAX = 16;
export const TIMER_MIN = 60;      // seconds (1 minute is the default AND the minimum)
export const TIMER_MAX = 600;     // 10 minutes
export const SCORE_MAX = 100000;

export const POLICE = 0;
export const THIEF = 1;

// The 20 illustrated characters (art files: assets/characters/<id>.svg).
// The first 5 are the MAIN characters (always slots 1-5: Police, Thief, King, Minister, Queen).
// The other 15 are EXTRAS; the host picks 5 of them (duplicates allowed) for slots 6-10.
export const ROSTER = Object.freeze([
  Object.freeze({ id: "police", name: "Police", score: 100 }),
  Object.freeze({ id: "thief", name: "Thief", score: 0 }),
  Object.freeze({ id: "king", name: "King", score: 1000 }),
  Object.freeze({ id: "minister", name: "Minister", score: 500 }),
  Object.freeze({ id: "queen", name: "Queen", score: 900 }),
  Object.freeze({ id: "bhadan", name: "Bhadan", score: 300 }),
  Object.freeze({ id: "soldier", name: "Soldier", score: 400 }),
  Object.freeze({ id: "judge", name: "Judge", score: 600 }),
  Object.freeze({ id: "merchant", name: "Merchant", score: 350 }),
  Object.freeze({ id: "doctor", name: "Doctor", score: 450 }),
  Object.freeze({ id: "farmer", name: "Farmer", score: 250 }),
  Object.freeze({ id: "teacher", name: "Teacher", score: 400 }),
  Object.freeze({ id: "lawyer", name: "Lawyer", score: 550 }),
  Object.freeze({ id: "shopkeeper", name: "Shopkeeper", score: 300 }),
  Object.freeze({ id: "mayor", name: "Mayor", score: 700 }),
  Object.freeze({ id: "postman", name: "Postman", score: 200 }),
  Object.freeze({ id: "fisherman", name: "Fisherman", score: 250 }),
  Object.freeze({ id: "landlord", name: "Landlord", score: 650 }),
  Object.freeze({ id: "watchman", name: "Watchman", score: 350 }),
  Object.freeze({ id: "artist", name: "Artist", score: 300 })
]);
export const MAIN_IDS = Object.freeze(ROSTER.slice(0, 5).map((c) => c.id));
export const EXTRA_IDS = Object.freeze(ROSTER.slice(5).map((c) => c.id));
export const DEFAULT_EXTRAS = Object.freeze(["bhadan", "soldier", "judge", "merchant", "doctor"]);
export const rosterEntry = (id) => ROSTER.find((c) => c.id === id);
export const artUrl = (id) => `assets/characters/${id}.svg`;

// 32 symbols: A-Z without I and O, digits 2-9 (no 0 and 1). 32^4 = 1,048,576 codes.
export const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const ROOM_CODE_RE = /^[A-HJ-NP-Z2-9]{4}$/;

export const slotKey = (i) => `c${i}`;

// ---- randomness ---------------------------------------------------------------
export function randomInt(max) {
  // Unbiased integer in [0, max) from the browser's cryptographic generator.
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / max) * max;
  let x;
  do { globalThis.crypto.getRandomValues(buf); x = buf[0]; } while (x >= limit);
  return x % max;
}

export function shuffle(arr, rng = randomInt) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---- room codes ---------------------------------------------------------------
export function generateRoomCode(rng = randomInt) {
  let s = "";
  for (let i = 0; i < 4; i++) s += ROOM_ALPHABET[rng(ROOM_ALPHABET.length)];
  return s;
}
export function normalizeRoomCode(input) {
  return String(input ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}
export function validateRoomCode(input) {
  const code = normalizeRoomCode(input);
  if (code.length !== 4) return { ok: false, error: "Room codes have 4 characters." };
  if (!ROOM_CODE_RE.test(code)) return { ok: false, error: "That code has a character we never use (no O, 0, I or 1). Check it again." };
  return { ok: true, value: code };
}

// ---- nickname -----------------------------------------------------------------
export function validateNickname(raw) {
  const value = String(raw ?? "").replace(/\s+/g, " ").trim();
  if (!value) return { ok: false, error: "Please enter a nickname first." };
  if (value.length > NICK_MAX) return { ok: false, error: `Nicknames can have at most ${NICK_MAX} characters.` };
  return { ok: true, value };
}

// ---- settings -----------------------------------------------------------------
// Stored shape (this is what lives in Firebase under rooms/<code>/settings):
//   timer, thiefEscape,
//   characters: c0..c9  = the 10 "dealt slots"  { name, score, art }
//                c0-c4  = Police, Thief, King, Minister, Queen (art fixed, name + score editable)
//                c5-c9  = the 5 extras the host chose, in order (art = which extra, duplicates allowed)
//   pool: the 15 extras { name, score } keyed by art id (edits to ALL extras live here)
// Everything that deals roles or scores points only reads characters.c0..c9, exactly as before.
export function defaultSettings() {
  const characters = {}, pool = {};
  ROSTER.slice(0, 5).forEach((c, i) => { characters[slotKey(i)] = { name: c.name, score: c.score, art: c.id }; });
  EXTRA_IDS.forEach((id) => { const r = rosterEntry(id); pool[id] = { name: r.name, score: r.score }; });
  DEFAULT_EXTRAS.forEach((id, i) => { characters[slotKey(5 + i)] = { name: pool[id].name, score: pool[id].score, art: id }; });
  return { timer: TIMER_MIN, thiefEscape: 100, characters, pool };
}

const toInt = (v) => {
  if (typeof v === "number") return Number.isInteger(v) ? v : NaN;
  const s = String(v ?? "").trim();
  return /^-?\d+$/.test(s) ? Number(s) : NaN;
};
const cleanName = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
const okName = (n) => n.length >= 1 && n.length <= NAME_MAX;
const okScore = (n) => Number.isInteger(n) && n >= 0 && n <= SCORE_MAX;

// Merge anything (localStorage / Firebase / form) onto the defaults, fixing bad values.
export function normalizeSettings(raw) {
  const d = defaultSettings();
  if (!raw || typeof raw !== "object") return d;
  const t = toInt(raw.timer);
  if (t >= TIMER_MIN && t <= TIMER_MAX) d.timer = t;
  const e = toInt(raw.thiefEscape);
  if (okScore(e)) d.thiefEscape = e;
  // main five: names and scores are editable, the character itself is fixed
  for (let i = 0; i < 5; i++) {
    const c = raw.characters?.[slotKey(i)];
    if (!c) continue;
    const nm = cleanName(c.name), sc = toInt(c.score);
    if (okName(nm)) d.characters[slotKey(i)].name = nm;
    if (okScore(sc)) d.characters[slotKey(i)].score = sc;
  }
  // the 15 extras (names + scores)
  for (const id of EXTRA_IDS) {
    const c = raw.pool?.[id];
    if (!c) continue;
    const nm = cleanName(c.name), sc = toInt(c.score);
    if (okName(nm)) d.pool[id].name = nm;
    if (okScore(sc)) d.pool[id].score = sc;
  }
  // chosen extras, in order. The slot's own saved name/score are what the game uses (as before);
  // the pool value is only a fallback for older/partial data.
  for (let i = 5; i < 10; i++) {
    const c = raw.characters?.[slotKey(i)];
    const art = EXTRA_IDS.includes(c?.art) ? c.art : DEFAULT_EXTRAS[i - 5];
    let name = d.pool[art].name, score = d.pool[art].score;
    if (c) {
      const nm = cleanName(c.name), sc = toInt(c.score);
      if (okName(nm)) name = nm;
      if (okScore(sc)) score = sc;
    }
    d.characters[slotKey(i)] = { name, score, art };
  }
  return d;
}

// Strict validation for the settings form (input has the stored shape).
// Returns friendly messages per field; `cleaned` is ready to save.
export function validateSettings(input) {
  const errors = {};
  const cleaned = defaultSettings();

  const t = toInt(input?.timer);
  if (!(t >= TIMER_MIN && t <= TIMER_MAX)) errors.timer = `Timer must be a whole number between ${TIMER_MIN} and ${TIMER_MAX} seconds.`;
  else cleaned.timer = t;

  const e = toInt(input?.thiefEscape);
  if (!okScore(e)) errors.thiefEscape = `Thief escape reward must be a whole number from 0 to ${SCORE_MAX}.`;
  else cleaned.thiefEscape = e;

  const seen = new Map();                               // lowercase name -> label (all 20 names must differ)
  const checkName = (field, label, raw, set) => {
    const nm = cleanName(raw);
    if (!nm) return void (errors[field] = `${label} needs a name.`);
    if (nm.length > NAME_MAX) return void (errors[field] = `${label}: at most ${NAME_MAX} characters.`);
    const k = nm.toLowerCase();
    if (seen.has(k)) return void (errors[field] = `"${nm}" is used twice (${seen.get(k)} and ${label}). Give every character its own name.`);
    seen.set(k, label);
    set(nm);
  };
  const checkScore = (field, label, raw, set) => {
    const sc = toInt(raw);
    if (!okScore(sc)) errors[field] = `${label}: points must be a whole number from 0 to ${SCORE_MAX}.`;
    else set(sc);
  };

  ROSTER.slice(0, 5).forEach((r, i) => {
    const key = slotKey(i), c = input?.characters?.[key] ?? {};
    checkName(`${key}.name`, r.name, c.name, (v) => { cleaned.characters[key].name = v; });
    checkScore(`${key}.score`, r.name, c.score, (v) => { cleaned.characters[key].score = v; });
  });
  for (const id of EXTRA_IDS) {
    const c = input?.pool?.[id] ?? {}, r = rosterEntry(id);
    checkName(`pool.${id}.name`, r.name, c.name, (v) => { cleaned.pool[id].name = v; });
    checkScore(`pool.${id}.score`, r.name, c.score, (v) => { cleaned.pool[id].score = v; });
  }
  for (let i = 5; i < 10; i++) {
    const art = input?.characters?.[slotKey(i)]?.art;
    if (!EXTRA_IDS.includes(art)) { errors[`lineup.${i - 5}`] = `Slot ${i + 1} needs one of the extra characters.`; continue; }
    cleaned.characters[slotKey(i)] = { name: cleaned.pool[art].name, score: cleaned.pool[art].score, art };
  }
  return { ok: Object.keys(errors).length === 0, errors, cleaned };
}

export function characterList(settings) {
  const s = normalizeSettings(settings);
  return Array.from({ length: 10 }, (_, i) => {
    const c = s.characters[slotKey(i)];
    return { slot: i, key: slotKey(i), name: c.name, score: c.score, art: c.art };
  });
}

export function characterFor(settings, slot) {
  return characterList(settings)[slot] ?? { slot, name: "?", score: 0, art: "police" };
}

// ---- role distribution -----------------------------------------------------------
// n players -> the first n slots (Police, Thief, King, Minister, Queen, Bhadan, Bhadan...)
// shuffled randomly. Always exactly one Police (slot 0) and one Thief (slot 1).
export function distribute(playerIds, rng = randomInt) {
  const n = playerIds.length;
  if (n < MIN_PLAYERS || n > MAX_PLAYERS) throw new Error(`Need ${MIN_PLAYERS}-${MAX_PLAYERS} players, got ${n}.`);
  const slots = shuffle(Array.from({ length: n }, (_, i) => i), rng);
  const out = {};
  playerIds.forEach((id, i) => { out[id] = slots[i]; });
  return out;
}
