// Round history. Roles of a round are only visible here once its result is final.
import { esc } from "./ui.js";
import { characterFor, artUrl } from "./characters.js";
import { roundKeys } from "./scoring.js";

export function historyHtml(rounds, players, settings, currentKey) {
  const keys = roundKeys(rounds).reverse();
  if (!keys.length) return `<p class="muted center">No rounds yet.</p>`;
  const name = (u) => esc(players[u]?.nickname ?? "Player");
  return keys.map((k) => {
    const r = rounds[k], n = k.slice(1);
    if (r.skipped) return `<details class="hround"><summary>Round ${n} <span class="chip warn">Skipped</span></summary><p class="muted">The host skipped this round. Nobody received points.</p></details>`;
    if (!r.result) return `<details class="hround"><summary>Round ${n} <span class="chip">${k === currentKey ? "In progress" : "Unfinished"}</span></summary><p class="muted">Characters stay secret until the round ends.</p></details>`;
    const x = r.result;
    const verdict = x.noGuess ? '<span class="chip warn">No guess</span>' : x.correct ? '<span class="chip ok">Correct</span>' : '<span class="chip bad">Wrong</span>';
    const rows = Object.keys(x.roles).map((u) => {
      const c = characterFor(settings, x.roles[u]);
      return `<tr><td>${name(u)}</td><td><img class="thumb" src="${artUrl(c.art)}" alt="">${esc(c.name)}</td><td class="plus">+${(x.points[u] ?? 0).toLocaleString()}</td></tr>`;
    }).join("");
    return `<details class="hround"><summary>Round ${n} ${verdict}</summary>
      <p><b>Police:</b> ${name(x.policeUid)} · <b>Thief:</b> ${name(x.thiefUid)}<br>
      ${x.noGuess ? "Police didn't name anyone in time." : `Police accused <b>${name(x.guess)}</b>.`}</p>
      <table class="breakdown"><thead><tr><th>Player</th><th>Character</th><th>Points</th></tr></thead><tbody>${rows}</tbody></table></details>`;
  }).join("");
}
