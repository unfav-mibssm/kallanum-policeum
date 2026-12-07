// Kallanum Policeum - main controller: state, Firebase listeners, screen routing, actions.
import {
  db, ref, onValue, serverNow, ensureAuth, authErrorMessage, isDenied
} from "./firebase.js";
import { storage } from "./storage.js";
import {
  MIN_PLAYERS, POLICE, normalizeSettings, validateNickname, validateRoomCode, normalizeRoomCode
} from "./characters.js";
import { activePlayers, hostIsGone, pickSuccessor } from "./lobby.js";
import { roundPhase, GRACE_MS, fmtClock } from "./police.js";
import { buildResult, computeTotals, buildStandings, uidWithSlot, roundKeys } from "./scoring.js";
import { createRoom, joinRoom, startPresence, leaveRoom, claimHost, saveRoomSettings, RoomError } from "./room.js";
import { startRound, callPolice, writePolice, submitGuess, writeResult, skipRound, endGame, readRoles } from "./game.js";
import { checkReconnect } from "./reconnect.js";
import { initScratch } from "./scratch-card.js";
import { openSettings, openRules } from "./settings.js";
import { historyHtml } from "./history.js";
import * as S from "./screens.js";
import { icon } from "./icons.js";
import { esc, toast, openLayer, closeAllLayers, confirmDialog, copyText, haptic } from "./ui.js";

const $app = document.getElementById("app");

const state = {
  uid: null, code: null, screen: "boot", error: null, resumeCode: null,
  meta: null, settings: null, players: {}, rounds: {}, myRole: null, roleKey: null,
  loaded: {}, unsubs: [], roleUnsub: null, stopPresence: null,
  hostGoneSince: null, attempts: {}, peekUntil: 0, fadeUntil: 0, prevHost: undefined,
  scratch: null, dealingSince: 0
};

const ready = () => !!state.code && ["meta", "settings", "players", "rounds"].every((k) => state.loaded[k]);

// ============================================================================
// Context + views
// ============================================================================
function ctx() {
  const { meta, players, rounds, uid, code } = state;
  const now = serverNow();
  const key = meta?.round || null;
  const round = key ? rounds[key] : null;
  const settings = normalizeSettings(state.settings);
  const totals = computeTotals(rounds);
  return {
    uid, code, meta, players, rounds, settings, totals, key, round, now,
    roundNo: meta?.roundNo || 0,
    isHost: meta?.hostUid === uid,
    myRole: state.myRole,
    phase: round ? roundPhase(round, now) : "none",
    iAmPolice: !!round?.police && round.police.uid === uid,
    targets: activePlayers(players).filter((p) => p.uid !== uid),
    standings: buildStandings(players, totals),
    hasRounds: roundKeys(rounds).some((k) => rounds[k].result),
    timerMs: settings.timer * 1000,
    peek: Date.now() < state.peekUntil,
    revealed: !!key && storage.isRevealed(code, key, uid) && Date.now() >= state.fadeUntil
  };
}

function currentView() {
  const s = state;
  if (s.screen === "boot") return { name: "boot", html: S.loadingScreen("Starting…") };
  if (s.screen === "home") return { name: "home", html: S.homeScreen({ nickname: storage.getNickname(), resume: s.resumeCode }) };
  if (s.screen === "reconnecting") return { name: "reconnecting", html: S.reconnectingScreen(s.code || s.resumeCode || "") };
  if (s.screen === "error") return { name: "error", html: S.errorScreen(s.error || { title: "Something went wrong", message: "Please try again." }) };
  if (!ready() || !s.meta) return { name: "loading", html: S.loadingScreen("Joining room…") };

  const c = ctx();
  if (c.meta.status === "ended") return { name: "final", html: S.finalScreen(c) };
  if (c.meta.status === "lobby") return { name: "lobby", html: S.lobbyScreen(c) };

  if (c.round?.skipped) return { name: `skipped-${c.key}`, html: S.skippedScreen(c) };
  if (c.round?.result) return { name: `result-${c.key}`, html: S.resultScreen(c) };
  if (!c.round || c.myRole == null) return { name: "dealing", html: S.dealingScreen(c) };
  if (c.phase === "reveal") {
    return {
      name: `reveal-${c.key}`, html: S.revealScreen(c),
      after() {
        state.scratch = null;
        const canvas = document.getElementById("foil");
        if (!canvas) return;
        state.scratch = initScratch(canvas, {
          onReveal() {
            haptic(25);
            state.fadeUntil = Date.now() + 450;
            storage.markRevealed(state.code, state.meta.round, state.uid);
            setTimeout(render, 480);
          }
        });
      }
    };
  }
  return { name: `round-${c.key}`, html: S.roundScreen(c) };
}

let lastHtml = "", lastName = "";
function render() {
  let v;
  try { v = currentView(); } catch (e) { console.error(e); return; }
  const a = document.activeElement;
  const typing = a && $app.contains(a) && /^(INPUT|TEXTAREA)$/.test(a.tagName);
  if (v.name === lastName && typing) return;                // never wipe a field the user is typing in
  if (v.name !== lastName || v.html !== lastHtml) {
    const changedScreen = v.name !== lastName;
    $app.innerHTML = v.html;
    lastHtml = v.html; lastName = v.name;
    if (changedScreen) window.scrollTo(0, 0);
    v.after?.();
  }
  updateTimers();
}
const scheduleRender = () => requestAnimationFrame(render);

function updateTimers() {
  document.querySelectorAll(".timer").forEach((el) => {
    const rem = Math.max(0, Number(el.dataset.deadline) - serverNow());
    el.querySelector(".timer-num").textContent = fmtClock(rem);
    el.querySelector(".timer-bar i").style.width = `${Math.min(100, (rem / Number(el.dataset.total)) * 100)}%`;
    el.classList.toggle("low", rem < 10000);
  });
}

// ============================================================================
// Room subscriptions
// ============================================================================
function teardown() {
  state.unsubs.forEach((u) => { try { u(); } catch { /* ignore */ } });
  state.unsubs = [];
  try { state.roleUnsub?.(); } catch { /* ignore */ }
  state.roleUnsub = null;
  try { state.stopPresence?.(); } catch { /* ignore */ }
  state.stopPresence = null;
  Object.assign(state, { code: null, meta: null, settings: null, players: {}, rounds: {}, myRole: null,
    roleKey: null, loaded: {}, hostGoneSince: null, attempts: {}, prevHost: undefined, scratch: null });
}

function enterRoom(code) {
  teardown();
  state.code = code; state.screen = "room"; state.error = null; state.resumeCode = null;
  storage.setLastRoom(code, state.uid);
  state.stopPresence = startPresence(code, state.uid);
  const sub = (name, path, apply) => {
    state.unsubs.push(onValue(ref(db, `rooms/${code}/${path}`), (s) => {
      apply(s.val()); state.loaded[name] = true; onData();
    }, (err) => { console.warn("listener", path, err); if (isDenied(err)) onDenied(); }));
  };
  sub("meta", "meta", (v) => { state.meta = v; });
  sub("settings", "settings", (v) => { state.settings = v; });
  sub("players", "players", (v) => { state.players = v || {}; });
  sub("rounds", "rounds", (v) => { state.rounds = v || {}; });
  render();
}

function onDenied() {
  if (state.screen !== "room") return;
  state.screen = "error";
  state.error = { title: "No access to this room", message: "You aren't a player in this room, or it is no longer available.", forget: true };
  teardown(); scheduleRender();
}

function onData() {
  if (!state.code) return;
  if (ready() && !state.meta) {                                  // room was deleted
    storage.clearLastRoom();
    teardown();
    state.screen = "error";
    state.error = { title: "Room not found", message: "This room no longer exists.", forget: true };
    return scheduleRender();
  }
  if (state.meta) {
    if (state.meta.round !== state.roleKey) watchRole(state.meta.round || null);
    if (state.prevHost !== undefined && state.prevHost !== state.meta.hostUid) {
      if (state.meta.hostUid === state.uid) toast("You're the host now", "ok", 4500);
      else toast(`${state.players[state.meta.hostUid]?.nickname ?? "Someone"} is the host now`, "info", 4000);
    }
    state.prevHost = state.meta.hostUid;
  }
  scheduleRender();
  hostDrive();
}

function watchRole(key) {
  try { state.roleUnsub?.(); } catch { /* ignore */ }
  state.roleKey = key; state.myRole = null; state.roleUnsub = null; state.dealingSince = Date.now();
  if (!key) return;
  // Reads ONLY my own role. The database rules refuse reads of anyone else's.
  state.roleUnsub = onValue(ref(db, `rooms/${state.code}/roles/${key}/${state.uid}/slot`),
    (s) => { state.myRole = s.val(); scheduleRender(); }, () => {});
}

// ============================================================================
// Background duties (run every 500 ms): host driving the round, host hand-over
// ============================================================================
function once(id, gapMs, fn) {
  const last = state.attempts[id] || 0;
  if (Date.now() - last < gapMs) return;
  state.attempts[id] = Date.now();
  Promise.resolve().then(fn).catch((e) => console.warn(id, e?.code || e?.message || e));
}

function hostDrive() {
  const { meta, rounds, uid, code } = state;
  if (!ready() || !meta || meta.status !== "playing") return;
  const key = meta.round, r = rounds[key];
  if (!r || r.result || r.skipped || !r.call) return;
  const s = normalizeSettings(state.settings);

  // Anyone-can-call: reveal who the Police is. Host does it; the Police's own phone is a back-up.
  if (!r.police) {
    if (meta.hostUid === uid) {
      once(`police:${key}`, 2500, async () => {
        const police = uidWithSlot(await readRoles(code, key), POLICE);
        if (police) await writePolice(code, key, police, r.call.at, s.timer);
      });
    } else if (state.myRole === POLICE) {
      once(`policeSelf:${key}`, 2500, () => writePolice(code, key, uid, r.call.at, s.timer));
    }
    return;
  }
  // Host settles the round: right after a guess, or shortly after the deadline (No Guess).
  if (meta.hostUid === uid && (r.guess || serverNow() >= r.police.deadline + GRACE_MS)) {
    once(`result:${key}`, 2500, async () => {
      const cur = state.rounds[key];
      if (!cur || cur.result || cur.skipped) return;
      const roles = await readRoles(code, key);
      await writeResult(code, key, buildResult({ roles, settings: s, guessTarget: cur.guess?.target }));
    });
  }
}

function checkHostSuccession() {
  const { meta, players, uid, code } = state;
  if (!ready() || !meta || meta.status === "ended" || meta.hostUid === uid) { state.hostGoneSince = null; return; }
  if (!hostIsGone(players, meta.hostUid)) { state.hostGoneSince = null; return; }
  state.hostGoneSince ??= Date.now();
  const grace = players[meta.hostUid]?.status === "left" ? 0 : 6000;       // short drop-outs don't lose the host
  if (Date.now() - state.hostGoneSince < grace) return;
  if (pickSuccessor(players, meta.hostUid) !== uid) return;                // only the earliest-joined online player tries
  once("claimhost", 3000, () => claimHost(code, meta.hostUid, uid));
}

setInterval(() => {
  try { render(); hostDrive(); checkHostSuccession(); } catch (e) { console.warn(e); }
}, 500);
document.addEventListener("visibilitychange", () => { if (!document.hidden) { render(); hostDrive(); } });

// Connection banner
{
  let t = null;
  onValue(ref(db, ".info/connected"), (s) => {
    const banner = document.getElementById("banner");
    clearTimeout(t);
    if (s.val() === true) banner.hidden = true;
    else t = setTimeout(() => { banner.hidden = false; }, 2500);
  });
}

// ============================================================================
// Navigation
// ============================================================================
function goHome() {
  teardown();
  state.screen = "home"; state.error = null;
  render();
}

async function reconnect(last) {
  teardown();
  state.screen = "reconnecting"; state.code = null; state.resumeCode = last.code;
  render();
  const res = await checkReconnect(last, state.uid);
  if (res.ok) { enterRoom(last.code); return; }
  if (res.clear) storage.clearLastRoom();
  state.screen = "error";
  state.error = { title: res.title, message: res.message, retry: !!res.retry, forget: !res.retry };
  state.resumeCode = res.retry ? last.code : null;
  render();
}

// ============================================================================
// Actions (buttons)
// ============================================================================
async function busy(el, fn) {
  if (el) el.disabled = true;
  try { await fn(); }
  catch (e) {
    console.warn(e);
    toast(e instanceof RoomError ? e.message : isDenied(e) ? "That action isn't allowed right now." : "Something went wrong. Please try again.", "error");
  } finally { if (el) el.disabled = false; }
}

function readNick() {
  const input = document.getElementById("nick");
  const v = validateNickname(input ? input.value : storage.getNickname());
  if (!v.ok) { toast(v.error, "error"); input?.focus(); return null; }
  storage.setNickname(v.value);
  return v.value;
}

const actions = {
  create(el) {
    const nick = readNick(); if (!nick) return;
    return busy(el, async () => {
      const settings = normalizeSettings(storage.getHostSettings());      // host's saved preferences
      const { code } = await createRoom(nick, settings);
      enterRoom(code);
    });
  },

  "join-open"() {
    const nick = readNick(); if (!nick) return;
    const prefill = normalizeRoomCode(new URLSearchParams(location.search).get("room") || "").slice(0, 4);
    const { el } = openLayer(S.joinSheet(prefill), { sheet: true });
    setTimeout(() => el.querySelector("#join-code")?.focus(), 250);
  },

  "join-submit"(el) {
    const input = document.getElementById("join-code"), err = document.getElementById("join-error");
    const showErr = (m) => { err.hidden = false; err.textContent = m; };
    err.hidden = true;
    const v = validateRoomCode(input.value);
    if (!v.ok) return showErr(v.error);
    const nick = validateNickname(document.getElementById("nick")?.value ?? storage.getNickname());
    if (!nick.ok) return showErr(nick.error);
    el.disabled = true;
    return joinRoom(v.value, nick.value).then(({ code }) => {
      closeAllLayers(); enterRoom(code);
    }).catch((e) => {
      showErr(e instanceof RoomError ? e.message : "Couldn't join. Check your connection and try again.");
    }).finally(() => { el.disabled = false; });
  },

  async "start-game"(el) {
    const { players, meta, code } = state;
    if (activePlayers(players).length < MIN_PLAYERS) return toast("Not enough players! You need at least 3 players to start the game.", "error", 4200);
    await busy(el, () => startRound({ code, meta, players }));
  },

  async "next-round"(el) {
    const { players, meta, code } = state;
    if (activePlayers(players).length < MIN_PLAYERS) return toast("Fewer than 3 players are still in the game. Please end the game.", "error", 4500);
    await busy(el, () => startRound({ code, meta, players }));
  },

  settings() {
    openSettings({
      settings: state.settings, locked: (state.meta?.roundNo || 0) > 0,
      onSave: async (cleaned) => { await saveRoomSettings(state.code, cleaned); storage.setHostSettings(cleaned); }
    });
  },
  rules() { openRules(state.settings); },

  async "call-police"(el) {
    const { code, uid, meta } = state;
    await busy(null, async () => {
      el.disabled = true;
      try { await callPolice(code, meta.round, uid); haptic(40); }
      catch (e) { if (!isDenied(e)) throw e; /* someone else was first - that's fine */ }
    });
  },

  async accuse(el) {
    const target = el.dataset.uid, name = state.players[target]?.nickname ?? "this player";
    const ok = await confirmDialog({ title: "Accuse " + name + "?", message: `Are you sure you want to accuse ${name}? You only get one guess.`, confirmText: "Yes, accuse!", cancelText: "Not yet" });
    if (!ok) return;
    document.querySelectorAll(".target").forEach((b) => { b.disabled = true; });
    await busy(null, async () => {
      try { await submitGuess(state.code, state.meta.round, state.uid, target); }
      catch (e) {
        if (isDenied(e)) toast("Too late - the guess couldn't be accepted (time is up or you already guessed).", "error", 4500);
        else throw e;
      }
    });
  },

  async "skip-round"() {
    const ok = await confirmDialog({ title: "Skip this round?", message: "The round will be cancelled and NOBODY gets points for it. Earlier scores stay as they are.", confirmText: "Skip round", danger: true });
    if (ok) await busy(null, () => skipRound(state.code, state.meta.round));
  },

  async "end-game"() {
    const ok = await confirmDialog({ title: "End this game?", message: "Are you sure you want to end this game? The final leaderboard will be displayed.", confirmText: "End game", danger: true });
    if (ok) await busy(null, () => endGame(state.code));
  },

  async leave() {
    const lobby = state.meta?.status === "lobby", ended = state.meta?.status === "ended";
    if (!ended) {
      const ok = await confirmDialog({
        title: "Leave the game?",
        message: lobby ? "You'll be removed from the room." : "You'll be marked as 'Left game' and keep your score, but you can't come back.",
        confirmText: "Leave", danger: true
      });
      if (!ok) return;
    }
    await busy(null, async () => {
      await leaveRoom({ code: state.code, uid: state.uid, meta: state.meta, players: state.players, stopPresence: state.stopPresence });
      state.stopPresence = null;
      storage.clearLastRoom(); goHome();
    });
  },

  "go-home"() { storage.clearLastRoom(); goHome(); },
  "forget-room"() { storage.clearLastRoom(); state.resumeCode = null; goHome(); },
  rejoin() { const l = storage.getLastRoom(); if (l) reconnect(l); else goHome(); },
  "clear-prefs"() {
    storage.clearPreferences();
    const n = document.getElementById("nick"); if (n) n.value = "";
    toast("Saved nickname and host settings cleared.", "ok");
  },

  async "copy-code"() { toast((await copyText(state.code)) ? `Room code ${state.code} copied` : `Room code: ${state.code}`, "ok"); },
  async share() {
    const url = `${location.origin}${location.pathname}?room=${state.code}`;
    if (navigator.share) { try { await navigator.share({ title: "Join my Kallanum Policeum game", text: `Room code ${state.code}`, url }); return; } catch { /* cancelled */ } }
    toast((await copyText(url)) ? "Invite link copied" : url, "ok");
  },

  peek() { state.peekUntil = Date.now() + 4000; render(); setTimeout(render, 4100); },
  "reveal-now"() { state.scratch?.reveal(); },

  leaderboard() { const c = ctx(); openLayer(S.leaderboardSheet(c), { sheet: true }); },
  history() {
    openLayer(`<h3>Round history</h3><div class="history">${historyHtml(state.rounds, state.players, normalizeSettings(state.settings), state.meta?.round)}</div><button class="btn primary" data-close>Close</button>`, { sheet: true });
  },

  menu() {
    const c = ctx();
    const inRound = c.meta.status === "playing" && c.round && !c.round.result && !c.round.skipped;
    const ended = c.meta.status === "ended";
    openLayer(`<h3>Menu</h3><div class="menu">
      <button class="btn ghost" data-action="leaderboard">${icon("trophy", 22)}<span>Leaderboard</span></button>
      <button class="btn ghost" data-action="history">${icon("clock", 22)}<span>Round history</span></button>
      <button class="btn ghost" data-action="rules">${icon("book", 22)}<span>Game rules</span></button>
      ${c.isHost && inRound ? `<button class="btn ghost" data-action="skip-round">${icon("skip", 22)}<span>Skip this round</span></button>` : ""}
      ${c.isHost && !ended ? `<button class="btn ghost danger-text" data-action="end-game">${icon("flag", 22)}<span>End game</span></button>` : ""}
      <button class="btn ghost danger-text" data-action="${ended ? "go-home" : "leave"}">${icon(ended ? "home" : "door", 22)}<span>${ended ? "Back to home" : "Leave game"}</span></button>
    </div><button class="btn primary" data-close>Close</button>`, { sheet: true });
  }
};

document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-action]");
  if (!el || el.disabled) return;
  const fn = actions[el.dataset.action];
  if (!fn) return;
  if (el.closest(".menu")) closeAllLayers();
  Promise.resolve(fn(el)).catch((err) => console.warn(err));
});

document.addEventListener("input", (e) => {
  if (e.target.id === "nick") storage.setNickname(e.target.value.slice(0, 16));
  if (e.target.id === "join-code") e.target.value = normalizeRoomCode(e.target.value).slice(0, 4);
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Enter") return;
  if (e.target.id === "join-code") document.querySelector('[data-action="join-submit"]')?.click();
  if (e.target.id === "nick") document.querySelector('[data-action="create"]')?.click();
});

// ============================================================================
// Boot
// ============================================================================
async function boot() {
  render();
  try { state.uid = await ensureAuth(); }
  catch (e) {
    state.screen = "error";
    state.error = { title: "Can't start the game", message: authErrorMessage(e), retry: false };
    return render();
  }
  const last = storage.getLastRoom();
  if (last) return reconnect(last);
  goHome();
  if (new URLSearchParams(location.search).get("room") && storage.getNickname()) actions["join-open"]();
}
boot();
export { state };       // handy for debugging in the console
