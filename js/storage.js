// localStorage helpers. Only PREFERENCES live here; the shared game state
// (roles, scores, host) always lives in Firebase and is never trusted from here.
const K = {
  nick: "kp.nickname",
  last: "kp.lastRoom",
  host: "kp.hostSettings",
  revealed: "kp.revealed"
};

function read(key, fallback = null) {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : JSON.parse(v);
  } catch { return fallback; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode / full */ }
}
function drop(key) { try { localStorage.removeItem(key); } catch { /* ignore */ } }

export const storage = {
  getNickname: () => read(K.nick, ""),
  setNickname: (n) => write(K.nick, n),

  getLastRoom: () => read(K.last, null),               // { code, uid }
  setLastRoom: (code, uid) => write(K.last, { code, uid }),
  clearLastRoom: () => drop(K.last),

  getHostSettings: () => read(K.host, null),
  setHostSettings: (s) => write(K.host, s),

  // Remembers that this phone already scratched the card for a round, so a
  // refresh doesn't hide the character again. It is only a visual flag.
  isRevealed(code, round, uid) {
    const all = read(K.revealed, {});
    return !!all[`${code}:${round}:${uid}`];
  },
  markRevealed(code, round, uid) {
    const all = read(K.revealed, {});
    const keys = Object.keys(all);
    if (keys.length > 60) keys.slice(0, 30).forEach((k) => delete all[k]);
    all[`${code}:${round}:${uid}`] = 1;
    write(K.revealed, all);
  },

  // "Clear saved preferences" button: nickname + host settings.
  clearPreferences() { drop(K.nick); drop(K.host); }
};
