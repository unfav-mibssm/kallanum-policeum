// Screen templates (pure functions -> HTML strings). Clicks are wired up in app.js
// through data-action attributes, so these contain no logic about Firebase.
import { esc, avatar } from "./ui.js";
import { characterFor, artUrl, MAX_PLAYERS } from "./characters.js";
import { sortedPlayers, isOnline } from "./lobby.js";
import { fmtClock } from "./police.js";
import { standingsList, roundBreakdown, podium } from "./leaderboard.js";
import { icon, sparkle, sirenArt, magnifierArt, scalesArt, deckArt, confetti } from "./icons.js";
import { APP_VERSION } from "./config.js";

const img = (art, cls = "") => `<img class="${cls}" src="${artUrl(art)}" alt="" draggable="false">`;
const btnIcon = (name, label) => `${icon(name, 22)}<span>${label}</span>`;

export const loadingScreen = (text = "Loading…") =>
  `<section class="screen center-screen"><div class="spinner"></div><p class="muted">${esc(text)}</p></section>`;

const hero = (small = false) => `<div class="hero">
  ${small ? "" : `<div class="hero-cards"><div class="hc hc1">${img("police")}</div><div class="hc hc2">${img("thief")}</div>
    ${sparkle("s1")}${sparkle("s2")}${sparkle("s3")}</div>`}
  <h1 class="title ml ${small ? "small" : ""}">കള്ളനും പോലീസും</h1>
  ${small ? "" : `<p class="tagline">Kallanum Policeum</p>
  <p class="subtitle">One secret thief. One sharp-eyed police. Everyone else is a suspect.</p>`}
</div>`;

export function homeScreen({ nickname, resume }) {
  return `<section class="screen home">
    ${hero()}
    <div class="paper">
      <label class="field"><span>Your nickname</span>
        <input id="nick" class="input" maxlength="16" autocomplete="off" autocapitalize="words" placeholder="e.g. Anu" value="${esc(nickname)}"></label>
      <button class="btn primary big" data-action="create">${btnIcon("dice", "Create Room")}</button>
      <button class="btn secondary big" data-action="join-open">${btnIcon("key", "Join Room")}</button>
    </div>
    ${resume ? `<div class="paper resume"><p>You were in room <b class="mono">${esc(resume)}</b></p>
      <div class="row gap"><button class="btn ghost" data-action="forget-room">Forget it</button><button class="btn primary" data-action="rejoin">Rejoin</button></div></div>` : ""}
    <p class="foot">3–10 friends · one phone each · sit together and play<br>
      <button class="link" data-action="clear-prefs">Clear saved preferences</button> · v${APP_VERSION}</p>
  </section>`;
}

export function joinSheet(prefill = "") {
  return `<h3>Join a room</h3><p class="muted">Ask the host for the 4-character room code.</p>
    <label class="field"><span>Room code</span>
      <input id="join-code" class="input code-input" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" inputmode="text" placeholder="ABCD" value="${esc(prefill)}"></label>
    <p class="form-error" id="join-error" role="alert" hidden></p>
    <div class="row gap"><button class="btn ghost" data-close>Cancel</button><button class="btn primary" data-action="join-submit">Join</button></div>`;
}

export const reconnectingScreen = (code) => `<section class="screen center-screen">
  ${hero(true)}<div class="spinner"></div><h2>Reconnecting…</h2>
  <p class="muted">Getting you back into room <b class="mono">${esc(code)}</b></p></section>`;

export function errorScreen({ title, message, retry, forget }) {
  return `<section class="screen center-screen">
    <div class="big-art">${img("thief")}</div><h2>${esc(title)}</h2><p class="muted">${esc(message)}</p>
    <div class="stack" style="width:100%">${retry ? '<button class="btn primary" data-action="rejoin">Try again</button>' : ""}
    <button class="btn ${retry ? "ghost" : "primary"}" data-action="${forget ? "forget-room" : "go-home"}">Back to home</button></div></section>`;
}

const topbar = (c) => `<header class="topbar">
  <button class="chip room-chip" data-action="copy-code" aria-label="Copy room code">Room <b class="mono">${esc(c.code)}</b>${icon("copy", 15)}</button>
  ${c.roundNo ? `<span class="chip gold">Round ${c.roundNo}</span>` : ""}
  <button class="icon-btn" data-action="menu" aria-label="Menu">${icon("menu", 24)}</button></header>`;

// ---- lobby -------------------------------------------------------------------
export function lobbyScreen(c) {
  const list = sortedPlayers(c.players).filter((p) => p.status === "active");
  const items = list.map((p) => `<li class="player ${isOnline(p) ? "" : "offline"}">
      ${avatar(p.uid, p.nickname)}<span class="pname">${esc(p.nickname)}</span>
      ${p.uid === c.meta.hostUid ? `<span class="chip gold">${icon("crown", 15)}Host</span>` : ""}
      ${p.uid === c.uid ? '<em class="you">you</em>' : ""}
      ${isOnline(p) ? "" : '<span class="chip">offline</span>'}</li>`).join("");
  return `<section class="screen lobby">
    <header class="topbar"><span class="chip gold">Lobby</span><button class="icon-btn" data-action="menu" aria-label="Menu">${icon("menu", 24)}</button></header>
    <div class="paper code-card">
      <span class="label">Room code</span>
      <button class="room-code mono" data-action="copy-code" aria-label="Copy room code">${esc(c.code)}</button>
      <div class="row gap"><button class="btn small ghost" data-action="copy-code">${btnIcon("copy", "Copy code")}</button>
      <button class="btn small ghost" data-action="share">${btnIcon("share", "Share link")}</button></div>
    </div>
    <div class="paper"><div class="card-head"><h2>Players</h2><span class="pill">${list.length} / ${MAX_PLAYERS}</span></div>
      <ul class="players">${items}</ul></div>
    ${c.isHost ? `<div class="stack">
        <button class="btn mint big" data-action="start-game">${btnIcon("play", "Start Game")}</button>
        <div class="row gap"><button class="btn ghost" data-action="settings">${btnIcon("sliders", "Settings")}</button>
        <button class="btn ghost danger-text" data-action="end-game">${btnIcon("flag", "End Game")}</button></div></div>`
      : `<p class="center wait-note pulse-text">Waiting for the host to start the game…</p>
        <button class="btn ghost" data-action="rules">${btnIcon("book", "Game rules")}</button>`}
  </section>`;
}

// ---- dealing / reveal ------------------------------------------------------------
export const dealingScreen = (c) => `<section class="screen center-screen">
  ${topbar(c)}<div style="flex:1"></div>${deckArt()}<h2>Shuffling the chits…</h2>
  <p class="muted">Dealing characters to everyone</p><div style="flex:1"></div></section>`;

function roleNote(slot, s) {
  if (slot === 0) return "Catch the Thief to earn your points. The timer starts when someone calls.";
  if (slot === 1) return `Don't get caught! If the Police is wrong or too slow you earn ${s.thiefEscape}.`;
  return "Keep a straight face and don't give yourself away.";
}

export function revealScreen(c) {
  const ch = characterFor(c.settings, c.myRole);
  return `<section class="screen reveal">
    ${topbar(c)}
    <h2 class="center on-blue">${c.revealed ? "Your character" : "Scratch to reveal"}</h2>
    <p class="center on-blue muted" style="margin-top:-8px">${c.revealed ? "Keep it secret from everyone." : "Rub the silver card with your finger."}</p>
    <div class="scratch-wrap ${c.revealed ? "is-revealed" : ""}">
      <div class="char-card slot-${ch.slot}">
        ${img(ch.art, "char-art")}
        <div class="char-plaque"><div class="char-name">${esc(ch.name)}</div><div class="char-score">${ch.score.toLocaleString()} pts</div></div>
      </div>
      ${c.revealed ? "" : '<canvas class="foil" id="foil" aria-label="Scratch card"></canvas>'}
    </div>
    ${c.revealed
      ? `<p class="center on-blue char-note">${esc(roleNote(ch.slot, c.settings))}</p>
         <button class="btn danger big pulse" data-action="call-police">${btnIcon("siren", "Call Police")}</button>
         <p class="on-blue muted small center">Anyone can call – the first press counts.</p>`
      : '<button class="link" data-action="reveal-now">Can\'t scratch? Tap to reveal</button>'}
  </section>`;
}

// ---- call police / guessing ------------------------------------------------------
const timerBox = (deadline, totalMs) => `<div class="timer" data-deadline="${deadline}" data-total="${totalMs}">
  <div class="timer-num">--:--</div><div class="timer-bar"><i></i></div></div>`;

const peekChip = (c) => {
  const ch = characterFor(c.settings, c.myRole);
  return `<button class="peek" data-action="peek">${c.peek
    ? `${img(ch.art)}<span>You are <b>${esc(ch.name)}</b></span>`
    : `<span class="peek-eye">${icon("eye", 18)}</span><span>Peek at my character</span>`}</button>`;
};

export function roundScreen(c) {
  const r = c.round, name = (u) => esc(c.players[u]?.nickname ?? "Someone");
  let body = "";
  if (c.phase === "calling") {
    body = `<div class="announce">${sirenArt()}<h2>${name(r.call.by)} called the police!</h2><p class="muted">Finding out who the Police is…</p></div>`;
  } else if (c.phase === "announce") {
    body = `<div class="announce big"><div class="badge-art">${img("police")}</div>${sirenArt()}<h1>${name(r.police.uid)} is Police!</h1>
      <p class="muted">${c.iAmPolice ? "Get ready to name the Thief…" : "The Police is about to name the Thief…"}</p></div>`;
  } else if (c.phase === "guessing" && c.iAmPolice) {
    const targets = c.targets.map((p) => `<button class="target" data-action="accuse" data-uid="${esc(p.uid)}">
        ${avatar(p.uid, p.nickname)}<span class="pname">${esc(p.nickname)}</span><span class="go">Accuse${icon("chevron", 14)}</span></button>`).join("");
    body = `<h2 class="center on-blue">Who is the Thief?</h2>${timerBox(r.police.deadline, c.timerMs)}
      <div class="targets">${targets}</div>`;
  } else if (c.phase === "guessing") {
    body = `<div class="announce">${magnifierArt()}<h2>${name(r.police.uid)} is identifying the Thief…</h2>
      ${timerBox(r.police.deadline, c.timerMs)}<p class="muted">Stay calm. Don't give anything away.</p></div>`;
  } else {
    const text = r.guess
      ? (c.iAmPolice ? `You accused <b>${name(r.guess.target)}</b>. Waiting for the verdict…` : `${name(r.police.uid)} accused <b>${name(r.guess.target)}</b>…`)
      : "Time's up! No guess was made.";
    body = `<div class="announce">${scalesArt()}<h2>${text}</h2><div class="spinner"></div></div>`;
  }
  return `<section class="screen round">${topbar(c)}<div class="round-body">${body}</div>${peekChip(c)}</section>`;
}

// ---- result ----------------------------------------------------------------------
function hostControls(c) {
  if (!c.isHost) return `<p class="center wait-note pulse-text">Waiting for the host to start the next round…</p>`;
  return `<div class="stack"><button class="btn mint big" data-action="next-round">${btnIcon("play", "Next Round")}</button>
    <button class="btn ghost danger-text" data-action="end-game">${btnIcon("flag", "End Game")}</button></div>`;
}
const nav = `<div class="row gap"><button class="btn ghost" data-action="history">${btnIcon("clock", "History")}</button><button class="btn ghost" data-action="leaderboard">${btnIcon("trophy", "Leaderboard")}</button></div>`;

export function resultScreen(c) {
  const x = c.round.result, nm = (u) => esc(c.players[u]?.nickname ?? "Player");
  const tone = x.noGuess ? "warn" : x.correct ? "ok" : "bad";
  const line = x.noGuess
    ? `${nm(x.policeUid)} ran out of time and gets <b>0</b>. ${nm(x.thiefUid)} escapes with <b>${(x.points[x.thiefUid] ?? 0).toLocaleString()}</b>!`
    : x.correct
      ? `${nm(x.policeUid)} accused <b>${nm(x.guess)}</b> – <b>correct!</b>`
      : `${nm(x.policeUid)} accused <b>${nm(x.guess)}</b> – <b>wrong.</b> The Thief escapes!`;
  const thiefArt = characterFor(c.settings, 1).art;
  return `<section class="screen result">${topbar(c)}
    <div class="verdict ${tone}"><div class="verdict-art">${img(thiefArt)}</div>
      <h1>${nm(x.thiefUid)} was the Thief!</h1><p>${line}</p></div>
    <div class="paper">${roundBreakdown(x, c.players, c.settings, c.totals, c.uid)}</div>
    ${hostControls(c)}${nav}</section>`;
}

export function skippedScreen(c) {
  return `<section class="screen result">${topbar(c)}
    <div class="verdict warn"><div class="verdict-art">${icon("skip", 52)}</div><h1>Round ${c.roundNo} skipped</h1>
    <p>The host skipped this round. Nobody received points.</p></div>
    <div class="paper"><h3>Current standings</h3>${standingsList(c.standings, c.uid)}</div>
    ${hostControls(c)}${nav}</section>`;
}

export function finalScreen(c) {
  return `<section class="screen final">${confetti()}
    <div class="trophy-art">${icon("trophy", 64)}</div>
    <h1 class="title ml small">കള്ളനും പോലീസും</h1><h2 class="center on-blue">Final leaderboard</h2>
    ${c.standings.every((r) => r.total === 0) && !c.hasRounds ? '<p class="muted center">The game ended before any round was played.</p>' : ""}
    <div class="paper">${podium(c.standings, c.uid)}</div>
    <div class="stack"><button class="btn ghost" data-action="history">${btnIcon("clock", "Round history")}</button>
    <button class="btn primary big" data-action="go-home">${btnIcon("home", "Back to home")}</button></div></section>`;
}

export const leaderboardSheet = (c) => `<h3>Leaderboard</h3>${standingsList(c.standings, c.uid)}<button class="btn primary" data-close>Close</button>`;
export { fmtClock, btnIcon };
