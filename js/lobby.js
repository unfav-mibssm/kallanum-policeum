// Pure roster helpers: who is online, who may become host, nickname checks.
export const isOnline = (p) => !!p && !!p.conns && Object.keys(p.conns).length > 0;
export const isActive = (p) => !!p && p.status === "active";

export function sortedPlayers(players) {
  return Object.entries(players || {})
    .map(([uid, p]) => ({ uid, ...p }))
    .sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0) || String(a.seatKey).localeCompare(String(b.seatKey)));
}
export const activePlayers = (players) => sortedPlayers(players).filter(isActive);

export function hostIsGone(players, hostUid) {
  const h = players?.[hostUid];
  return !h || h.status === "left" || !isOnline(h);
}

// Earliest-joined ACTIVE player who is currently online (never the old host).
export function pickSuccessor(players, currentHost, { requireOnline = true } = {}) {
  const c = activePlayers(players).filter((p) => p.uid !== currentHost && (!requireOnline || isOnline(p)));
  return c.length ? c[0].uid : null;
}

export function nicknameTaken(players, nickname) {
  const n = nickname.trim().toLowerCase();
  return Object.values(players || {}).some((p) => String(p.nickname || "").trim().toLowerCase() === n);
}
