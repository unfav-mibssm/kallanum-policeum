// Round actions. Every function is one small write; the database rules decide
// whether the caller is allowed to make it.
import { db, ref, get, set, update, serverTimestamp } from "./firebase.js";
import { distribute } from "./characters.js";
import { activePlayers } from "./lobby.js";
import { deadlineFor } from "./police.js";

const R = (code, path) => ref(db, `rooms/${code}/${path}`);

export async function readRoles(code, roundKey) {
  const v = (await get(R(code, `roles/${roundKey}`))).val() || {};   // only the host may read this whole node
  const out = {};
  for (const [uid, o] of Object.entries(v)) out[uid] = o.slot;
  return out;
}

// Host: deal a brand-new round (also used for round 1). One atomic update.
export async function startRound({ code, meta, players }) {
  const ids = activePlayers(players).map((p) => p.uid);
  const roles = distribute(ids);                               // throws unless 3..10 players
  const n = (meta.roundNo || 0) + 1;
  const key = `r${n}`;
  const updates = {
    "meta/status": "playing",
    "meta/roundNo": n,
    "meta/round": key,
    [`rounds/${key}/startedAt`]: serverTimestamp()
  };
  for (const [uid, slot] of Object.entries(roles)) updates[`roles/${key}/${uid}/slot`] = slot;
  await update(ref(db, `rooms/${code}`), updates);
  return key;
}

export const callPolice = (code, key, uid) =>
  set(R(code, `rounds/${key}/call`), { by: uid, at: serverTimestamp() });

export const writePolice = (code, key, policeUid, callAt, timerSec) =>
  set(R(code, `rounds/${key}/police`), { uid: policeUid, deadline: deadlineFor(callAt, timerSec) });

export const submitGuess = (code, key, uid, target) =>
  set(R(code, `rounds/${key}/guess`), { by: uid, target, at: serverTimestamp() });

export const writeResult = (code, key, result) =>
  set(R(code, `rounds/${key}/result`), { ...result, at: serverTimestamp() });

export const skipRound = (code, key) => set(R(code, `rounds/${key}/skipped`), true);

export const endGame = (code) => set(R(code, "meta/status"), "ended");
