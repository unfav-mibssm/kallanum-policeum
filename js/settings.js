// Host settings sheet (editable in the lobby) and read-only "Game rules" view.
//   - timer + Thief escape reward
//   - the 5 main characters: name + points editable (the characters themselves are fixed)
//   - 5 "extra" slots (slots 6-10): pick any of the 15 extras, duplicates allowed, order = dealing order
//   - names + points of all 15 extras
import { openLayer, esc, toast } from "./ui.js";
import { icon } from "./icons.js";
import {
  characterList, normalizeSettings, defaultSettings, validateSettings, slotKey,
  ROSTER, EXTRA_IDS, TIMER_MIN, TIMER_MAX, NAME_MAX, artUrl, rosterEntry
} from "./characters.js";

const thumb = (art, cls = "sthumb") => `<img class="${cls}" src="${artUrl(art)}" alt="" draggable="false">`;

function rulesTable(settings) {
  const s = normalizeSettings(settings);
  return `<table class="breakdown rules"><thead><tr><th>#</th><th>Character</th><th>Points</th></tr></thead><tbody>
    ${characterList(s).map((c) => `<tr><td>${c.slot + 1}</td><td><img class="thumb" src="${artUrl(c.art)}" alt="">${esc(c.name)}</td><td><b>${c.score.toLocaleString()}</b></td></tr>`).join("")}
  </tbody></table>
  <p class="muted small">With N players the first N characters are dealt (3 players: ${esc(characterList(s).slice(0, 3).map((c) => c.name).join(", "))}). Correct guess: Police gets the Police points and the Thief gets the Thief points. Wrong guess or no guess: Police gets 0 and the Thief gets <b>${s.thiefEscape}</b>.</p>
  <p class="muted small">Police guessing time: <b>${s.timer} s</b></p>`;
}

export function openRules(settings) {
  return openLayer(`<h3>Game rules</h3>${rulesTable(settings)}<button class="btn primary" data-close>Got it</button>`, { sheet: true });
}

export function openSettings({ settings, locked, onSave }) {
  if (locked) {
    return openLayer(`<h3>Game settings</h3><p class="muted small">${icon("lock", 14)} Settings are locked once the first round starts.</p>${rulesTable(settings)}<button class="btn primary" data-close>Close</button>`, { sheet: true });
  }

  const draft = JSON.parse(JSON.stringify(normalizeSettings(settings)));   // raw form values live here
  let foldOpen = false;

  const mainRows = () => ROSTER.slice(0, 5).map((r, i) => {
    const c = draft.characters[slotKey(i)];
    return `<div class="srow">${thumb(r.id)}
      <input class="input" name="c${i}.name" maxlength="${NAME_MAX}" value="${esc(c.name)}" aria-label="Name of ${esc(r.name)}" autocomplete="off">
      <input class="input num" name="c${i}.score" inputmode="numeric" pattern="[0-9]*" value="${esc(c.score)}" aria-label="Points for ${esc(r.name)}"></div>`;
  }).join("");

  const lineupRows = () => [5, 6, 7, 8, 9].map((k) => {
    const art = draft.characters[slotKey(k)].art, p = draft.pool[art];
    return `<div class="slot-pick" data-slot="${k}">
      <span class="slot-no">${k + 1}</span>
      <button class="mini" data-pick="${k}" aria-label="Change slot ${k + 1}" style="width:44px;height:44px;padding:0;overflow:hidden">${thumb(art)}</button>
      <button class="slot-name" data-pick="${k}">${esc(p.name)}<small>${esc(p.score)} pts · tap to change</small></button>
      <span class="slot-ctrl"><button class="mini" data-move="-1" data-slot="${k}" ${k === 5 ? "disabled" : ""} aria-label="Move up">${icon("up", 18)}</button>
      <button class="mini" data-move="1" data-slot="${k}" ${k === 9 ? "disabled" : ""} aria-label="Move down">${icon("down", 18)}</button></span></div>`;
  }).join("");

  const poolRows = () => EXTRA_IDS.map((id) => `<div class="srow">${thumb(id)}
      <input class="input" name="pool.${id}.name" maxlength="${NAME_MAX}" value="${esc(draft.pool[id].name)}" aria-label="Name of ${esc(rosterEntry(id).name)}" autocomplete="off">
      <input class="input num" name="pool.${id}.score" inputmode="numeric" pattern="[0-9]*" value="${esc(draft.pool[id].score)}" aria-label="Points for ${esc(rosterEntry(id).name)}"></div>`).join("");

  const body = () => `
    <div class="form stack">
      <label class="field"><span>Police guessing time (seconds, ${TIMER_MIN}–${TIMER_MAX})</span>
        <input class="input" name="timer" inputmode="numeric" pattern="[0-9]*" value="${esc(draft.timer)}"></label>
      <label class="field"><span>Thief escape reward (Police wrong or too slow)</span>
        <input class="input" name="thiefEscape" inputmode="numeric" pattern="[0-9]*" value="${esc(draft.thiefEscape)}"></label>
      <div class="sec-title">Main characters</div>
      <div class="sshead"><span></span><span>Name</span><span>Points</span></div>
      ${mainRows()}
      <div class="sec-title">Extra characters in play (slots 6–10)</div>
      <p class="muted small" style="margin:0">Dealt in this order when 6 to 10 players join. You can pick the same character more than once.</p>
      ${lineupRows()}
      <details class="fold" id="pool-fold" ${foldOpen ? "open" : ""}><summary><span>Edit all 15 extra characters</span>${icon("chevron", 18)}</summary>
        <div class="stack"><div class="sshead"><span></span><span>Name</span><span>Points</span></div>${poolRows()}</div></details>
      <p class="form-error" id="form-error" role="alert" hidden></p>
    </div>`;

  const { el, close } = openLayer(`
    <div class="card-head"><h3>Game settings</h3><button class="icon-btn" data-close aria-label="Close">${icon("cross", 20)}</button></div>
    <p class="muted small" style="margin:0">Names and points of all 20 characters can be edited. Settings lock when round 1 starts.</p>
    <div class="sbody">${body()}</div>
    <div class="row gap sticky-actions">
      <button class="btn ghost" data-act="reset">Reset</button>
      <button class="btn primary" data-act="save">Save settings</button>
    </div>`, { sheet: true });

  const sbody = el.querySelector(".sbody");
  const redraw = () => { sbody.innerHTML = body(); };
  const field = (n) => sbody.querySelector(`[name="${n}"]`);

  // copy what's typed into the draft (so a redraw never loses edits)
  function collect() {
    const v = (n) => field(n)?.value ?? "";
    draft.timer = v("timer"); draft.thiefEscape = v("thiefEscape");
    for (let i = 0; i < 5; i++) { draft.characters[slotKey(i)].name = v(`c${i}.name`); draft.characters[slotKey(i)].score = v(`c${i}.score`); }
    for (const id of EXTRA_IDS) { draft.pool[id].name = v(`pool.${id}.name`); draft.pool[id].score = v(`pool.${id}.score`); }
    foldOpen = !!sbody.querySelector("#pool-fold")?.open;
  }

  function choose(slot) {
    collect();
    const current = draft.characters[slotKey(slot)].art;
    const grid = EXTRA_IDS.map((id) => `<button class="pick ${id === current ? "on" : ""}" data-art="${id}">
      <img src="${artUrl(id)}" alt="" draggable="false"><span>${esc(draft.pool[id].name)}</span><small>${esc(draft.pool[id].score)} pts</small></button>`).join("");
    const picker = openLayer(`<div class="card-head"><h3>Slot ${slot + 1}: choose a character</h3><button class="icon-btn" data-close aria-label="Close">${icon("cross", 20)}</button></div>
      <div class="picker">${grid}</div>`, { sheet: true });
    picker.el.addEventListener("click", (e) => {
      const b = e.target.closest("[data-art]");
      if (!b) return;
      draft.characters[slotKey(slot)].art = b.dataset.art;
      redraw(); picker.close();
    });
  }

  el.addEventListener("click", async (e) => {
    const pickBtn = e.target.closest("[data-pick]");
    if (pickBtn) return choose(Number(pickBtn.dataset.pick));
    const mv = e.target.closest("[data-move]");
    if (mv) {
      collect();
      const a = Number(mv.dataset.slot), b = a + Number(mv.dataset.move);
      const ca = draft.characters[slotKey(a)], cb = draft.characters[slotKey(b)];
      [ca.art, cb.art] = [cb.art, ca.art];
      return redraw();
    }
    const b = e.target.closest("[data-act]");
    if (!b) return;
    if (b.dataset.act === "reset") {
      Object.assign(draft, JSON.parse(JSON.stringify(defaultSettings())));
      foldOpen = false;
      return redraw();
    }
    collect();
    const v = validateSettings(draft);
    sbody.querySelectorAll(".invalid").forEach((i) => i.classList.remove("invalid"));
    const err = field("timer") && sbody.querySelector("#form-error");
    if (!v.ok) {
      const keys = Object.keys(v.errors);
      if (keys.some((k) => k.startsWith("pool."))) { const f = sbody.querySelector("#pool-fold"); if (f) f.open = true; }
      keys.forEach((k) => field(k)?.classList.add("invalid"));
      err.hidden = false; err.textContent = v.errors[keys[0]];
      field(keys[0])?.focus();
      return;
    }
    err.hidden = true;
    b.disabled = true;
    try { await onSave(v.cleaned); toast("Settings saved", "ok"); close(); }
    catch (ex) { b.disabled = false; err.hidden = false; err.textContent = ex.message || "Couldn't save settings."; }
  });
  return { el, close };
}
