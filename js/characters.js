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
export const FIXED_NAMES = Object.freeze(["Police", "Thief", "King", "Minister", "Queen"]);
export const EMOJIS = Object.freeze(["👮", "🦹", "👑", "🧑‍💼", "👸", "💂", "🛡️", "⚔️", "🏹", "🎖️"]);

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
export function defaultSettings() {
  const names = [...FIXED_NAMES, "Bhadan", "Bhadan", "Bhadan", "Bhadan", "Bhadan"];
  const scores = [100, 0, 1000, 500, 900, 300, 300, 300, 300, 300];
  const characters = {};
  names.forEach((name, i) => { characters[slotKey(i)] = { name, score: scores[i] }; });
  return { timer: TIMER_MIN, thiefEscape: 100, characters };
}

const toInt = (v) => {
  if (typeof v === "number") return Number.isInteger(v) ? v : NaN;
  const s = String(v ?? "").trim();
  return /^-?\d+$/.test(s) ? Number(s) : NaN;
};

// Merge anything (localStorage / Firebase / form) onto the defaults, fixing bad values.
export function normalizeSettings(raw) {
  const d = defaultSettings();
  if (!raw || typeof raw !== "object") return d;
  const t = toInt(raw.timer);
  if (t >= TIMER_MIN && t <= TIMER_MAX) d.timer = t;
  const e = toInt(raw.thiefEscape);
  if (e >= 0 && e <= SCORE_MAX) d.thiefEscape = e;
  for (let i = 0; i < 10; i++) {
    const c = raw.characters?.[slotKey(i)];
    if (!c) continue;
    const sc = toInt(c.score);
    if (sc >= 0 && sc <= SCORE_MAX) d.characters[slotKey(i)].score = sc;
    if (i >= 5 && typeof c.name === "string") {
      const nm = c.name.replace(/\s+/g, " ").trim();
      if (nm && nm.length <= NAME_MAX && !FIXED_NAMES.some((f) => f.toLowerCase() === nm.toLowerCase())) {
        d.characters[slotKey(i)].name = nm;
      }
    }
  }
  return d;
}

// Strict validation for the settings form. Returns friendly messages per field.
export function validateSettings(input) {
  const errors = {};
  const cleaned = defaultSettings();

  const t = toInt(input?.timer);
  if (!(t >= TIMER_MIN && t <= TIMER_MAX)) errors.timer = `Timer must be a whole number between ${TIMER_MIN} and ${TIMER_MAX} seconds.`;
  else cleaned.timer = t;

  const e = toInt(input?.thiefEscape);
  if (!(e >= 0 && e <= SCORE_MAX)) errors.thiefEscape = `Thief escape reward must be a whole number from 0 to ${SCORE_MAX}.`;
  else cleaned.thiefEscape = e;

  for (let i = 0; i < 10; i++) {
    const key = slotKey(i);
    const c = input?.characters?.[key] ?? {};
    const sc = toInt(c.score);
    if (!(sc >= 0 && sc <= SCORE_MAX)) errors[`${key}.score`] = `Score for slot ${i + 1} must be a whole number from 0 to ${SCORE_MAX}.`;
    else cleaned.characters[key].score = sc;

    if (i >= 5) {
      const nm = String(c.name ?? "").replace(/\s+/g, " ").trim();
      if (!nm) errors[`${key}.name`] = `Slot ${i + 1} needs a name.`;
      else if (nm.length > NAME_MAX) errors[`${key}.name`] = `Slot ${i + 1}: at most ${NAME_MAX} characters.`;
      else if (FIXED_NAMES.some((f) => f.toLowerCase() === nm.toLowerCase())) errors[`${key}.name`] = `Slot ${i + 1}: "${nm}" is already a fixed character.`;
      else cleaned.characters[key].name = nm;
    }
  }
  return { ok: Object.keys(errors).length === 0, errors, cleaned };
}

export function characterList(settings) {
  const s = normalizeSettings(settings);
  return Array.from({ length: 10 }, (_, i) => ({
    slot: i, key: slotKey(i), name: s.characters[slotKey(i)].name,
    score: s.characters[slotKey(i)].score, emoji: EMOJIS[i]
  }));
}

export function characterFor(settings, slot) {
  return characterList(settings)[slot] ?? { slot, name: "?", score: 0, emoji: "❔" };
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
