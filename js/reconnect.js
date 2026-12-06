// Decide whether this browser can go back into the room it was last in.
import { db, ref, get } from "./firebase.js";

export async function checkReconnect(last, uid) {
  const code = last.code;
  if (last.uid && last.uid !== uid) {
    return { ok: false, clear: true, title: "Different device identity",
      message: "This browser's player ID changed (site data was cleared or you're on another browser), so we can't put you back in your old seat." };
  }
  let meta, me;
  try {
    meta = (await get(ref(db, `rooms/${code}/meta`))).val();
    if (meta) me = (await get(ref(db, `rooms/${code}/players/${uid}`))).val();
  } catch {
    return { ok: false, clear: false, retry: true, title: "Can't reach the game",
      message: "We couldn't reach the game server. Check your connection and try again." };
  }
  if (!meta) return { ok: false, clear: true, title: "Room not found", message: `Room ${code} doesn't exist any more.` };
  if (!me) return { ok: false, clear: true, title: "Not in this room", message: `You aren't a player in room ${code}.` };
  if (me.status === "left") return { ok: false, clear: true, title: "You left this game", message: "You chose to leave this game, so your seat can't be taken back." };
  return { ok: true };
}
