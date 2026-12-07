// Small inline SVG icon set + decorative illustrations (no emoji, no external files).
// Icons use currentColor so CSS colours them.
const P = {
  crown: ['<path d="M3.5 8.5l4.6 4 3.9-7.5 3.9 7.5 4.6-4-1.8 10.5H5.3z" fill="currentColor"/>', true],
  copy: '<rect x="8" y="8" width="12" height="12" rx="3"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  share: '<circle cx="18" cy="5.5" r="2.8"/><circle cx="6" cy="12" r="2.8"/><circle cx="18" cy="18.5" r="2.8"/><path d="M8.6 10.6l6.8-3.8M8.6 13.4l6.8 3.8"/>',
  sliders: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  play: ['<path d="M7 4.5l12 7.5-12 7.5z" fill="currentColor"/>', true],
  flag: '<path d="M5.5 21V3.5"/><path d="M5.5 4.5h12l-2.6 4 2.6 4h-12" />',
  door: '<path d="M10 4H5.5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1H10"/><path d="M15 8l4.5 4-4.5 4M19 12H9.5"/>',
  trophy: '<path d="M7.5 4h9v5.5a4.5 4.5 0 0 1-9 0z"/><path d="M7.5 6H4.5v1.5a3 3 0 0 0 3 3M16.5 6h3v1.5a3 3 0 0 1-3 3M12 14v4M8 20.5h8M9.5 18h5"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  book: '<path d="M5.5 4h10a3 3 0 0 1 3 3v13h-10a3 3 0 0 1-3-3z"/><path d="M9 8.5h6M9 12.5h6"/>',
  skip: ['<path d="M5 5l9 7-9 7z" fill="currentColor"/><path d="M18 5v14"/>', false],
  search: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  cross: '<path d="M6 6l12 12M18 6L6 18"/>',
  lock: '<rect x="5" y="11" width="14" height="9.5" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  home: '<path d="M4 11l8-7 8 7v9H4z"/><path d="M10 20v-5.5h4V20"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l8.5-8.5M16 7l3 3"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="4.5"/><circle cx="9" cy="9" r="1.2" fill="currentColor"/><circle cx="15" cy="15" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>',
  arrow: '<path d="M5 12h14M13.5 6l6 6-6 6"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  undo: '<path d="M4 12a8 8 0 1 0 2.6-5.9M4 4v5h5"/>',
  edit: '<path d="M4.5 19.5l1-4.5L16 4.5l3.5 3.5L9 18.5z"/><path d="M13.5 7l3.5 3.5"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>',
  chevron: '<path d="M9 5l7 7-7 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  siren: '<path d="M7 17v-4.5a5 5 0 0 1 10 0V17"/><path d="M4.5 20.5h15M5.5 17h13M12 3v2M4.8 6.3l1.4 1.4M19.2 6.3l-1.4 1.4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.8v.2"/>'
};

export function icon(name, size = 22, cls = "") {
  const d = P[name];
  const body = Array.isArray(d) ? d[0] : d;
  return `<svg class="ic ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

export const sparkle = (cls = "") => `<svg class="spark ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5c.8 5.6 3.4 8.7 10.5 10.5-7.1 1.8-9.7 4.9-10.5 10.5C11.2 16.9 8.6 13.8 1.5 12 8.6 10.2 11.2 7.1 12 1.5z" fill="currentColor"/></svg>`;

// Rank medal: ribbon + coin with the number (1 gold, 2 silver, 3 bronze, others plain).
export function medal(rank, size = 34) {
  const col = rank === 1 ? ["#ffd23f", "#e8b400"] : rank === 2 ? ["#dfe5f5", "#9aa4c8"] : rank === 3 ? ["#ffab70", "#d9783a"] : ["#fff7e0", "#c9c2a3"];
  return `<svg class="medal" width="${size}" height="${size}" viewBox="0 0 40 40" aria-label="Rank ${rank}">
    ${rank <= 3 ? '<path d="M11 2l6 12h6L29 2z" fill="#ff6b6b" stroke="#1b1f4b" stroke-width="2.4" stroke-linejoin="round"/>' : ""}
    <circle cx="20" cy="${rank <= 3 ? 24 : 20}" r="${rank <= 3 ? 13 : 15}" fill="${col[0]}" stroke="#1b1f4b" stroke-width="2.8"/>
    <circle cx="20" cy="${rank <= 3 ? 24 : 20}" r="${rank <= 3 ? 9 : 11}" fill="none" stroke="${col[1]}" stroke-width="2"/>
    <text x="20" y="${rank <= 3 ? 29 : 25}" text-anchor="middle" font-family="Fredoka,system-ui,sans-serif" font-weight="700" font-size="${rank <= 3 ? 15 : 14}" fill="#1b1f4b">${rank}</text></svg>`;
}

export const sirenArt = () => `<svg class="siren-art" viewBox="0 0 120 90" aria-hidden="true">
  <g class="rays" stroke="#ff6b6b" stroke-width="5" stroke-linecap="round"><path d="M14 42L3 36"/><path d="M20 22L12 13"/><path d="M60 11V1"/><path d="M100 22l8-9"/><path d="M106 42l11-6"/></g>
  <path d="M30 70V50a30 30 0 0 1 60 0v20z" fill="#ff6b6b" stroke="#1b1f4b" stroke-width="5" stroke-linejoin="round"/>
  <path d="M42 52a18 18 0 0 1 14-14" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none" opacity=".85"/>
  <rect x="20" y="70" width="80" height="15" rx="6" fill="#ffd23f" stroke="#1b1f4b" stroke-width="5"/></svg>`;

export const magnifierArt = () => `<svg class="siren-art" viewBox="0 0 120 90" aria-hidden="true">
  <circle cx="52" cy="40" r="26" fill="#fff7e0" stroke="#1b1f4b" stroke-width="6"/>
  <path d="M38 34a16 16 0 0 1 12-10" stroke="#8fd0ff" stroke-width="6" stroke-linecap="round" fill="none"/>
  <path d="M72 60l26 22" stroke="#1b1f4b" stroke-width="12" stroke-linecap="round"/><path d="M72 60l26 22" stroke="#ffd23f" stroke-width="5" stroke-linecap="round"/></svg>`;

export const scalesArt = () => `<svg class="siren-art" viewBox="0 0 120 90" aria-hidden="true">
  <path d="M60 14v62M36 76h48" stroke="#1b1f4b" stroke-width="7" stroke-linecap="round"/>
  <path d="M24 26h72" stroke="#1b1f4b" stroke-width="7" stroke-linecap="round"/>
  <path d="M24 26L12 54h24zM96 26L84 54h24z" fill="#ffd23f" stroke="#1b1f4b" stroke-width="5" stroke-linejoin="round"/>
  <circle cx="60" cy="14" r="8" fill="#ff6b6b" stroke="#1b1f4b" stroke-width="5"/></svg>`;

export const deckArt = () => `<div class="deck" aria-hidden="true"><i></i><i></i><i></i></div>`;

// Falling confetti for the final screen (pure CSS animation, no emoji).
export function confetti(n = 22) {
  const cols = ["#ffd23f", "#ff6b6b", "#3ddc97", "#8fd0ff", "#ffffff"];
  let out = '<div class="confetti" aria-hidden="true">';
  for (let i = 0; i < n; i++) {
    const left = (i * 97) % 100, delay = ((i * 37) % 30) / 10, dur = 3 + ((i * 13) % 20) / 10, rot = (i * 53) % 360;
    out += `<i style="left:${left}%;background:${cols[i % cols.length]};animation-delay:${delay}s;animation-duration:${dur}s;--r:${rot}deg"></i>`;
  }
  return out + "</div>";
}
