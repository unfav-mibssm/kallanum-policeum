// Host settings sheet (editable in the lobby) and read-only "Game rules" view.
import { openLayer, esc, toast } from "./ui.js";
import {
  characterList, defaultSettings, normalizeSettings, validateSettings,
  TIMER_MIN, TIMER_MAX, NAME_MAX
} from "./characters.js";

function rulesTable(settings) {
  const s = normalizeSettings(settings);
  return `<table class="breakdown rules"><thead><tr><th></th><th>Character</th><th>Score</th></tr></thead><tbody>
    ${characterList(s).map((c) => `<tr><td>${c.emoji}</td><td>${esc(c.name)}</td><td><b>${c.score.toLocaleString()}</b></td></tr>`).join("")}
  </tbody></table>
  <p class="muted small">With N players the first N characters are dealt (3 players: Police, Thief, King …). Correct guess: Police gets the Police score, Thief gets the Thief score. Wrong guess or no guess: Police gets 0 and the Thief gets <b>${s.thiefEscape}</b>.</p>
  <p class="muted small">⏱ Police guessing time: <b>${s.timer} s</b></p>`;
}

export function openRules(settings) {
  const l = openLayer(`<h3>Game rules 📜</h3>${rulesTable(settings)}<button class="btn primary" data-close>Got it</button>`, { sheet: true });
  return l;
}

export function openSettings({ settings, locked, onSave }) {
  if (locked) {
    return openLayer(`<h3>Game settings 🔒</h3><p class="muted small">Settings are locked once the first round starts.</p>${rulesTable(settings)}<button class="btn primary" data-close>Close</button>`, { sheet: true });
  }
  const s = normalizeSettings(settings);
  const rows = characterList(s).map((c) => {
    const fixed = c.slot < 5;
    return `<div class="srow" data-slot="${c.slot}">
      <span class="semoji">${c.emoji}</span>
      <div class="sname">${fixed
        ? `<div class="fixed" title="Fixed name">${esc(c.name)} 🔒</div>`
        : `<input class="input" name="c${c.slot}.name" maxlength="${NAME_MAX}" value="${esc(c.name)}" aria-label="Name for slot ${c.slot + 1}" autocomplete="off">`}</div>
      <input class="input num" name="c${c.slot}.score" inputmode="numeric" pattern="[0-9]*" value="${c.score}" aria-label="Score for ${esc(c.name)}">
    </div>`;
  }).join("");

  const { el, close } = openLayer(`
    <div class="card-head"><h3>Game settings ⚙️</h3><button class="icon-btn" data-close aria-label="Close">✕</button></div>
    <p class="muted small">Characters 1–5 have fixed names (you can change their scores). Characters 6–10 are fully custom. Settings lock when round 1 starts.</p>
    <div class="form">
      <label class="field"><span>Police guessing time (seconds, ${TIMER_MIN}–${TIMER_MAX})</span>
        <input class="input" name="timer" inputmode="numeric" pattern="[0-9]*" value="${s.timer}"></label>
      <label class="field"><span>Thief escape reward (when Police is wrong or runs out of time)</span>
        <input class="input" name="thiefEscape" inputmode="numeric" pattern="[0-9]*" value="${s.thiefEscape}"></label>
      <div class="shead"><span></span><span>Character</span><span>Score</span></div>
      ${rows}
      <p class="form-error" id="form-error" role="alert" hidden></p>
    </div>
    <div class="row gap sticky-actions">
      <button class="btn ghost" data-act="reset">Reset</button>
      <button class="btn primary" data-act="save">Save settings</button>
    </div>`, { sheet: true });

  const fields = () => Object.fromEntries([...el.querySelectorAll("[name]")].map((i) => [i.name, i]));

  el.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    if (b.dataset.act === "reset") {
      const d = defaultSettings(), f = fields();
      f.timer.value = d.timer; f.thiefEscape.value = d.thiefEscape;
      for (let i = 0; i < 10; i++) {
        f[`c${i}.score`].value = d.characters[`c${i}`].score;
        if (f[`c${i}.name`]) f[`c${i}.name`].value = d.characters[`c${i}`].name;
      }
      return;
    }
    const f = fields();
    const input = { timer: f.timer.value, thiefEscape: f.thiefEscape.value, characters: {} };
    for (let i = 0; i < 10; i++) {
      input.characters[`c${i}`] = { score: f[`c${i}.score`].value, name: f[`c${i}.name`]?.value };
    }
    const v = validateSettings(input);
    Object.values(f).forEach((i) => i.classList.remove("invalid"));
    const err = el.querySelector("#form-error");
    if (!v.ok) {
      Object.keys(v.errors).forEach((k) => f[k]?.classList.add("invalid"));
      err.hidden = false; err.textContent = Object.values(v.errors)[0];
      f[Object.keys(v.errors)[0]]?.focus();
      return;
    }
    err.hidden = true;
    b.disabled = true;
    try { await onSave(v.cleaned); toast("Settings saved ✅", "ok"); close(); }
    catch (ex) { b.disabled = false; err.hidden = false; err.textContent = ex.message || "Couldn't save settings."; }
  });
  return { el, close };
}
