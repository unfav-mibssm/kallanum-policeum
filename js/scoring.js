// Pure scoring helpers. Round results are written to Firebase exactly once and
// never edited; running totals are always the SUM of those stored results, so a
// refresh / reconnect can never double-count a round.
import { POLICE, THIEF, slotKey, normalizeSettings } from "./characters.js";

export function uidWithSlot(roles, slot) {
  return Object.keys(roles).find((u) => roles[u] === slot) ?? null;
}

export function pointsFor(slot, caught, settings) {
  const s = normalizeSettings(settings);
  if (slot === POLICE) return caught ? s.characters[slotKey(POLICE)].score : 0;
  if (slot === THIEF) return caught ? s.characters[slotKey(THIEF)].score : s.thiefEscape;
  return s.characters[slotKey(slot)].score;
}

// roles: {uid: slot}; guessTarget: uid | null | undefined (no guess)
export function buildResult({ roles, settings, guessTarget }) {
  const policeUid = uidWithSlot(roles, POLICE);
  const thiefUid = uidWithSlot(roles, THIEF);
  const noGuess = !guessTarget;
  const correct = !noGuess && guessTarget === thiefUid;
  const points = {};
  for (const [uid, slot] of Object.entries(roles)) points[uid] = pointsFor(slot, correct, settings);
  const result = { policeUid, thiefUid, correct, noGuess, points, roles: { ...roles } };
  if (!noGuess) result.guess = guessTarget;
  return result;
}

export const roundKeys = (rounds) =>
  Object.keys(rounds || {}).filter((k) => /^r\d+$/.test(k)).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));

export function computeTotals(rounds) {
  const totals = {};
  for (const k of roundKeys(rounds)) {
    const r = rounds[k];
    if (!r?.result || r.skipped) continue;
    for (const [uid, pts] of Object.entries(r.result.points || {})) totals[uid] = (totals[uid] || 0) + Number(pts || 0);
  }
  return totals;
}

// Highest first. Equal scores share a rank (1,1,3...). Ties keep join order.
export function buildStandings(players, totals) {
  const rows = Object.entries(players || {}).map(([uid, p]) => ({
    uid, nickname: p.nickname, status: p.status, joinedAt: p.joinedAt || 0,
    total: totals?.[uid] || 0
  }));
  rows.sort((a, b) => b.total - a.total || a.joinedAt - b.joinedAt);
  let rank = 0;
  rows.forEach((r, i) => { if (i === 0 || r.total !== rows[i - 1].total) rank = i + 1; r.rank = rank; });
  return rows;
}
