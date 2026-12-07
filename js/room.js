// Room lifecycle: create, join, presence, leave, host hand-over.
import {
  db, ref, get, set, remove, runTransaction, onValue, onDisconnect,
  serverTimestamp, ensureAuth, isDenied
} from "./firebase.js";
import { generateRoomCode, MAX_PLAYERS } from "./characters.js";
import { nicknameTaken, pickSuccessor, activePlayers } from "./lobby.js";

export class RoomError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

const roomRef = (code, path = "") => ref(db, `rooms/${code}${path ? "/" + path : ""}`);

// Reserve one of the 10 seats (s0..s9). The rules only let a seat be claimed once,
// which is how the 10-player limit is enforced even with simultaneous joins.
async function claimSeat(code, uid) {
  const seats = (await get(roomRef(code, "seats"))).val() || {};
  const mine = Object.keys(seats).find((k) => seats[k] === uid);
  if (mine) return mine;
  for (let i = 0; i < MAX_PLAYERS; i++) {
    const key = `s${i}`;
    if (seats[key]) continue;
    try { await set(roomRef(code, `seats/${key}`), uid); return key; }
    catch (e) { if (!isDenied(e)) throw e; /* someone else took it - try the next one */ }
  }
  throw new RoomError("ROOM_FULL", "This room is full (10 players max).");
}

async function addPlayer(code, uid, nickname) {
  const seatKey = await claimSeat(code, uid);
  try {
    await set(roomRef(code, `players/${uid}`), { nickname, joinedAt: serverTimestamp(), seatKey, status: "active" });
  } catch (e) {
    await remove(roomRef(code, `seats/${seatKey}`)).catch(() => {});
    if (isDenied(e)) throw new RoomError("JOIN_DENIED", "Couldn't join - the game may have just started.");
    throw e;
  }
}

export async function createRoom(nickname, settings) {
  const uid = await ensureAuth();
  for (let attempt = 0; attempt < 15; attempt++) {
    const code = generateRoomCode();
    let res;
    try {
      // Transaction = collision check + create in one atomic step.
      res = await runTransaction(roomRef(code, "meta"), (cur) =>
        cur === null ? { hostUid: uid, status: "lobby", createdAt: Date.now(), roundNo: 0 } : undefined);
    } catch (e) {
      if (isDenied(e)) continue;
      throw e;
    }
    if (!res.committed) continue;              // code already in use -> pick another
    await set(roomRef(code, "settings"), settings);
    await addPlayer(code, uid, nickname);
    return { code, uid };
  }
  throw new RoomError("NO_CODE", "Couldn't create a room right now. Please try again.");
}

export async function joinRoom(code, nickname) {
  const uid = await ensureAuth();
  const meta = (await get(roomRef(code, "meta"))).val();
  if (!meta) throw new RoomError("NOT_FOUND", `Room ${code} doesn't exist. Check the code and try again.`);
  const players = (await get(roomRef(code, "players"))).val() || {};
  const me = players[uid];
  if (me) {
    if (me.status === "left") throw new RoomError("LEFT", "You left this game earlier, so you can't rejoin it.");
    return { code, uid, rejoined: true };                    // same browser coming back
  }
  if (meta.status === "ended") throw new RoomError("ENDED", "That game has already ended.");
  if (meta.status !== "lobby") throw new RoomError("STARTED", "That game has already started - new players can't join.");
  if (Object.values(players).filter((p) => p.status === "active").length >= MAX_PLAYERS)
    throw new RoomError("ROOM_FULL", "This room is full (10 players max).");
  if (nicknameTaken(players, nickname))
    throw new RoomError("NAME_TAKEN", `"${nickname}" is already used in this room. Pick another nickname.`);
  await addPlayer(code, uid, nickname);
  return { code, uid, rejoined: false };
}

// One presence entry per open tab. onDisconnect removes it if the phone drops,
// so "online" = has at least one connection entry. Nothing here ends the player's game.
export function startPresence(code, uid) {
  const connId = Math.random().toString(36).slice(2, 10);
  const connRef = roomRef(code, `players/${uid}/conns/${connId}`);
  const stop = onValue(ref(db, ".info/connected"), async (snap) => {
    if (snap.val() !== true) return;
    try { await onDisconnect(connRef).remove(); await set(connRef, true); }
    catch (e) { console.warn("presence", e); }
  });
  return () => { stop(); remove(connRef).catch(() => {}); };
}

export async function saveRoomSettings(code, settings) {
  await set(roomRef(code, "settings"), settings);
}

// Take over as host when the current host is gone. The transaction makes sure only
// ONE of several simultaneous claimants can win.
export async function claimHost(code, oldHost, myUid) {
  const res = await runTransaction(roomRef(code, "meta/hostUid"),
    (cur) => (cur === null || cur === oldHost ? myUid : undefined));
  return res.committed;
}

export async function leaveRoom({ code, uid, meta, players, stopPresence }) {
  stopPresence?.();
  if (meta?.status === "ended") return;
  if (meta?.hostUid === uid) {
    const next = pickSuccessor(players, uid, { requireOnline: false });
    if (next) await set(roomRef(code, "meta/hostUid"), next).catch(() => {});
  }
  if (meta?.status === "lobby") {
    const seatKey = players?.[uid]?.seatKey;
    await remove(roomRef(code, `players/${uid}`)).catch(() => {});
    if (seatKey) await remove(roomRef(code, `seats/${seatKey}`)).catch(() => {});
  } else {
    await set(roomRef(code, `players/${uid}/status`), "left").catch(() => {});
  }
}

export const countActive = (players) => activePlayers(players).length;
