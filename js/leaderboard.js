// HTML builders for standings, the round breakdown and the final podium.
import { esc, avatar } from "./ui.js";
import { characterFor } from "./characters.js";

const medal = (rank) => (rank === 1 ? "🥇" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : `#${rank}`);

export function standingsList(rows, myUid) {
  return `<ol class="standings">${rows.map((r) => `
    <li class="${r.uid === myUid ? "me" : ""} ${r.status === "left" ? "left" : ""}">
      <span class="rank">${medal(r.rank)}</span>${avatar(r.uid, r.nickname)}
      <span class="pname">${esc(r.nickname)}${r.uid === myUid ? ' <em class="you">you</em>' : ""}${r.status === "left" ? ' <em class="tag-left">Left game</em>' : ""}</span>
      <span class="score">${r.total.toLocaleString()}</span>
    </li>`).join("")}</ol>`;
}

// Per-player breakdown of ONE finished round + running total.
export function roundBreakdown(result, players, settings, totals, myUid) {
  const rows = Object.keys(result.roles).map((uid) => ({
    uid, name: players[uid]?.nickname ?? "Player", ch: characterFor(settings, result.roles[uid]),
    pts: result.points[uid] ?? 0, total: totals[uid] ?? 0
  })).sort((a, b) => b.total - a.total || b.pts - a.pts);
  return `<table class="breakdown"><thead><tr><th>Player</th><th>Character</th><th>Round</th><th>Total</th></tr></thead><tbody>
    ${rows.map((r) => `<tr class="${r.uid === myUid ? "me" : ""}">
      <td>${esc(r.name)}</td><td>${r.ch.emoji} ${esc(r.ch.name)}</td>
      <td class="plus">+${r.pts.toLocaleString()}</td><td><b>${r.total.toLocaleString()}</b></td></tr>`).join("")}
  </tbody></table>`;
}

export function podium(rows, myUid) {
  const top = rows.filter((r) => r.rank <= 3);
  const first = rows.filter((r) => r.rank === 1);
  const rest = rows.filter((r) => r.rank > 3);
  const order = [2, 1, 3];
  const byRank = (k) => top.filter((r) => r.rank === k);
  const cols = order.map((k) => byRank(k)).filter((g) => g.length).map((g) => {
    const k = g[0].rank;
    return `<div class="pod p${k}">${g.map((r) => `
      <div class="pod-person">${k === 1 ? '<div class="crown">👑</div>' : ""}${avatar(r.uid, r.nickname)}
      <div class="pname">${esc(r.nickname)}${r.uid === myUid ? " (you)" : ""}</div>
      <div class="score">${r.total.toLocaleString()}</div>${r.status === "left" ? '<div class="tag-left">Left game</div>' : ""}</div>`).join("")}
      <div class="pod-block">${medal(k)}</div></div>`;
  }).join("");
  return `<div class="podium">${cols}</div>
    ${first.length > 1 ? '<p class="muted center">It\'s a tie for first place! 🤝</p>' : ""}
    ${rest.length ? standingsList(rest, myUid) : ""}`;
}
