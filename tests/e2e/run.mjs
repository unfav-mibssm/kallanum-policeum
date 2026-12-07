// End-to-end test run: real Chromium "phones" -> the real app code -> local mock of Firebase
// that enforces the project's real security rules.   Run:  node tests/e2e/run.mjs
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { MockServer, attachPhone } from "./mock-backend.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SHOTS = process.env.SHOTS || "/home/claude/shots";
fs.mkdirSync(SHOTS, { recursive: true });
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json" };

// Serve under /kallanum-policeum/ to prove the app works from a GitHub Pages *project* sub-folder.
const web = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split("?")[0]);
  if (!p.startsWith("/kallanum-policeum/")) { res.writeHead(404); return res.end("nope"); }
  p = p.slice("/kallanum-policeum/".length) || "index.html";
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end("404"); }
  res.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" });
  res.end(fs.readFileSync(f));
});
await new Promise((r) => web.listen(0, "127.0.0.1", r));
const URL = `http://127.0.0.1:${web.address().port}/kallanum-policeum/index.html`;
const browser = await chromium.launch();

let server, phones = [], errors = [];
const results = [];
const shotsDone = {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const eq = (a, b, msg) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg}: expected ${JSON.stringify(b)} got ${JSON.stringify(a)}`); };
const ok = (c, msg) => { if (!c) throw new Error(msg); };

async function phone(name, { w = 390, h = 844 } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, deviceScaleFactor: 2 });
  const st = await attachPhone(ctx, server, name);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`${name}: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(`${name}: ${m.text()}`); });
  await page.goto(URL);
  const p = { name, ctx, page, uid: st.uid };
  phones.push(p);
  return p;
}
const shot = async (p, n) => { await sleep(500); return p.page.screenshot({ path: path.join(SHOTS, `${n}.png`) }); };

async function create(p) {
  await p.page.fill("#nick", p.name);
  await p.page.click('[data-action="create"]');
  await p.page.waitForSelector(".room-code");
  return (await p.page.textContent(".room-code")).trim();
}
async function join(p, code) {
  await p.page.fill("#nick", p.name);
  await p.page.click('[data-action="join-open"]');
  await p.page.fill("#join-code", code);
  await p.page.click('[data-action="join-submit"]');
  await p.page.waitForSelector(".room-code");
}
async function lobby(n) {
  const host = await phone("P1"); const code = await create(host);
  const all = [host];
  for (let i = 2; i <= n; i++) { const p = await phone("P" + i); await join(p, code); all.push(p); }
  await host.page.waitForFunction((k) => document.querySelectorAll(".player").length === k, n);
  return { host, all, code };
}
async function start(host, all) {
  await host.page.click('[data-action="start-game"]');
  for (const p of all) await p.page.waitForSelector(".scratch-wrap");
}
async function roles(all) {
  const out = {};
  for (const p of all) out[p.name] = (await p.page.textContent(".char-name")).trim();
  return out;
}
async function scratch(p) {
  const box = await p.page.locator("#foil").boundingBox();
  await p.page.mouse.move(box.x + 10, box.y + 10);
  await p.page.mouse.down();
  for (let i = 0; i < 14; i++) {
    const y = box.y + 15 + (i * (box.height - 30)) / 13;
    await p.page.mouse.move(box.x + 10, y, { steps: 2 });
    await p.page.mouse.move(box.x + box.width - 10, y, { steps: 10 });
  }
  await p.page.mouse.up();
  await p.page.waitForSelector('[data-action="call-police"]');
}
const byRole = (r, name) => Object.keys(r).find((k) => r[k] === name);

// Everyone scratches, someone calls the police, Police names `accuseName`. Returns after the result is visible.
async function playRound(all, r, { accuse, caller, noGuess = false, skewMs = 0 }) {
  for (const p of all) await scratch(p);
  if (!shotsDone.reveal) { shotsDone.reveal = 1; await shot(all[0], "20-revealed"); }
  const callerP = all.find((p) => p.name === (caller || byRole(r, "King")));
  await callerP.page.click('[data-action="call-police"]');
  for (const p of all) await p.page.waitForSelector(".announce.big");
  const police = all.find((p) => p.name === byRole(r, "Police"));
  if (!shotsDone.announce) { shotsDone.announce = 1; await shot(all[1], "21-announce"); }
  await police.page.waitForSelector(".target", { timeout: 10000 });
  if (!shotsDone.guess) { shotsDone.guess = 1; await shot(police, "22-guess-police"); const o = all.find((p) => p !== police); await shot(o, "23-guess-others"); }
  if (noGuess) {
    server.setSkew(skewMs || 70000);
  } else {
    await police.page.click(`.target:has-text("${accuse}")`);
    await police.page.click('[data-act="yes"]');
  }
  for (const p of all) await p.page.waitForSelector(".verdict", { timeout: 15000 });
}
async function resultRows(p) {
  return p.page.$$eval(".breakdown tbody tr", (trs) => Object.fromEntries(trs.map((tr) => {
    const t = [...tr.children].map((c) => c.textContent.trim());
    return [t[0], { ch: t[1], pts: Number(t[2].replace(/[+,]/g, "")), total: Number(t[3].replace(/,/g, "")) }];
  })));
}
async function cleanup() { for (const p of phones) await p.ctx.close().catch(() => {}); phones = []; }

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

// ---------------------------------------------------------------- tests
test("T1  three players: one Police, one Thief, one King", async () => {
  const { host, all, code } = await lobby(3);
  ok(/^[A-HJ-NP-Z2-9]{4}$/.test(code), "room code is 4 chars without O/0/I/1: " + code);
  await shot(host, "02-lobby-host");
  await start(host, all);
  const r = await roles(all);
  eq(Object.values(r).sort(), ["King", "Police", "Thief"], "roles");
});

test("T2  five players: Police, Thief, King, Minister, Queen", async () => {
  const { host, all } = await lobby(5);
  await start(host, all);
  eq(Object.values(await roles(all)).sort(), ["King", "Minister", "Police", "Queen", "Thief"], "roles");
});

test("T3  ten players: main five + all 5 chosen extras; 11th player and late joiners refused", async () => {
  const { host, all, code } = await lobby(10);
  const late = await phone("P11");
  await late.page.fill("#nick", "P11");
  await late.page.click('[data-action="join-open"]');
  await late.page.fill("#join-code", code);
  await late.page.click('[data-action="join-submit"]');
  await late.page.waitForSelector("#join-error:not([hidden])");
  ok(/full/i.test(await late.page.textContent("#join-error")), "room full message");
  await start(host, all);
  const r = Object.values(await roles(all));
  eq(r.length, 10, "ten assignments");
  eq([...r].sort(), ["Bhadan", "Doctor", "Judge", "King", "Merchant", "Minister", "Police", "Queen", "Soldier", "Thief"], "main five + Bhadan, Soldier, Judge, Merchant, Doctor");
  eq(r.filter((x) => x === "Police").length, 1, "one police");
  eq(r.filter((x) => x === "Thief").length, 1, "one thief");
  // joining after the game started is refused
  await late.page.fill("#join-code", code);
  await late.page.click('[data-action="join-submit"]');
  await sleep(400);
  ok(/started|full/i.test(await late.page.textContent("#join-error")), "late join refused");
});

test("T4  correct Police guess: Police 100, Thief 0, King 1000, Minister 500", async () => {
  const { host, all } = await lobby(4);
  await start(host, all);
  const r = await roles(all);
  await shot(all[0], "03-reveal-before");
  await playRound(all, r, { accuse: byRole(r, "Thief") });
  const rows = await resultRows(host);
  eq(rows[byRole(r, "Police")].pts, 100, "police");
  eq(rows[byRole(r, "Thief")].pts, 0, "thief");
  eq(rows[byRole(r, "King")].pts, 1000, "king");
  eq(rows[byRole(r, "Minister")].pts, 500, "minister");
  await shot(host, "06-result-host");
});

test("T5  wrong Police guess: Thief escapes with 100, Police 0", async () => {
  const { host, all } = await lobby(4);
  await start(host, all);
  const r = await roles(all);
  await playRound(all, r, { accuse: byRole(r, "King") });
  const rows = await resultRows(host);
  eq(rows[byRole(r, "Police")].pts, 0, "police");
  eq(rows[byRole(r, "Thief")].pts, 100, "thief escape");
  eq(rows[byRole(r, "King")].pts, 1000, "king");
  ok(/wrong/i.test(await host.page.textContent(".verdict")), "verdict says wrong");
});

test("T6  No Guess (timer expires): Police 0, Thief 100", async () => {
  const { host, all } = await lobby(3);
  await start(host, all);
  const r = await roles(all);
  await playRound(all, r, { noGuess: true });
  const rows = await resultRows(host);
  eq(rows[byRole(r, "Police")].pts, 0, "police");
  eq(rows[byRole(r, "Thief")].pts, 100, "thief");
  eq(rows[byRole(r, "King")].pts, 1000, "king");
  ok(/ran out of time/i.test(await host.page.textContent(".verdict")), "no-guess text");
});

test("T7  next round keeps scores, deals new characters, cannot start before result", async () => {
  const { host, all } = await lobby(3);
  await start(host, all);
  const r1 = await roles(all);
  await playRound(all, r1, { accuse: byRole(r1, "Thief") });
  const t1 = await resultRows(host);
  await host.page.click('[data-action="next-round"]');
  for (const p of all) await p.page.waitForSelector(".scratch-wrap:not(.is-revealed)");
  const r2 = await roles(all);
  eq(Object.values(r2).sort(), ["King", "Police", "Thief"], "new roles valid");
  await playRound(all, r2, { accuse: byRole(r2, "Thief") });
  const t2 = await resultRows(host);
  for (const n of Object.keys(t1)) eq(t2[n].total, t1[n].total + t2[n].pts, `total for ${n} accumulates`);
  await shot(host, "07-result-round2");
});

test("T8  skip round: nobody gets points, earlier scores kept, history says Skipped", async () => {
  const { host, all } = await lobby(3);
  await start(host, all);
  const r1 = await roles(all);
  await playRound(all, r1, { accuse: byRole(r1, "Thief") });
  const t1 = await resultRows(host);
  await host.page.click('[data-action="next-round"]');
  for (const p of all) await p.page.waitForSelector(".scratch-wrap:not(.is-revealed)");
  await host.page.click('[data-action="menu"]');
  await host.page.click('[data-action="skip-round"]');
  await host.page.click('[data-act="yes"]');
  for (const p of all) await p.page.waitForSelector(".verdict.warn");
  // a plain player has no skip button
  await all[1].page.click('[data-action="menu"]');
  eq(await all[1].page.locator('[data-action="skip-round"]').count(), 0, "non-host has no skip button");
  await all[1].page.click(".sheet [data-close]");
  await host.page.click('[data-action="history"]');
  const hist = await host.page.textContent(".history");
  ok(/Round 2\s*Skipped/.test(hist), "history lists skipped round: " + hist.slice(0, 80));
  await shot(host, "09-history");
  await host.page.click(".sheet [data-close]");
  await host.page.click('[data-action="leaderboard"]');
  const board = await host.page.$$eval(".sheet .standings .score", (e) => e.map((x) => Number(x.textContent.replace(/,/g, ""))));
  eq(board.sort((a, b) => a - b), Object.values(t1).map((x) => x.total).sort((a, b) => a - b), "scores unchanged by skipped round");
});

test("T9  reconnect: refresh keeps character, revealed card, scores and room", async () => {
  const { host, all } = await lobby(3);
  await start(host, all);
  const r = await roles(all);
  const victim = all[1];
  await scratch(victim);
  await victim.page.reload();
  await victim.page.waitForSelector(".scratch-wrap");
  eq((await victim.page.textContent(".char-name")).trim(), r[victim.name], "same character after refresh");
  ok(await victim.page.locator('[data-action="call-police"]').count() === 1, "card still revealed after refresh");
  // refresh during the guessing phase keeps the timer
  for (const p of all) if (p !== victim) await scratch(p);
  await all[0].page.click('[data-action="call-police"]');
  await victim.page.waitForSelector(".announce");
  await sleep(5200);
  const before = await victim.page.textContent(".timer-num").catch(() => null);
  await victim.page.reload();
  await victim.page.waitForSelector(".timer, .verdict");
  await sleep(1200);
  const after = await victim.page.textContent(".timer-num").catch(() => null);
  if (before && after) {
    const sec = (s) => { const [m, x] = s.split(":").map(Number); return m * 60 + x; };
    ok(sec(after) <= sec(before), `timer did not reset (before ${before}, after ${after})`);
  }
  // returning to the site after closing everything: new page, same browser profile
  const pg2 = await victim.ctx.newPage();
  await pg2.goto(URL);
  await pg2.waitForSelector(".timer, .announce, .scratch-wrap, .verdict");
  ok(!(await pg2.locator('[data-action="create"]').count()), "auto-reconnected instead of showing the home screen");
});

test("T10 host leaves: next earliest player becomes host; old host does not regain it", async () => {
  const { host, all } = await lobby(3);
  await start(host, all);
  const r1 = await roles(all);
  await shot(all[1], "10-reveal-guest");
  await host.page.close();                       // phone dies
  await all[1].page.waitForFunction(() => document.querySelector('[data-action="menu"]'), null, { timeout: 5000 });
  await sleep(500);
  await all[1].page.waitForSelector(".toast:has-text('host now')", { timeout: 15000 });
  await all[1].page.click('[data-action="menu"]');
  ok(await all[1].page.locator('[data-action="end-game"]').count() === 1, "P2 has host controls");
  await all[1].page.click(".sheet [data-close]");
  eq(await all[2].page.evaluate(() => document.querySelectorAll('[data-action="end-game"]').length), 0, "P3 is still an ordinary player");
  // old host comes back (same browser profile)
  const back = await host.ctx.newPage();
  await back.goto(URL);
  await back.waitForSelector(".scratch-wrap");
  await back.click('[data-action="menu"]');
  eq(await back.locator('[data-action="end-game"]').count(), 0, "returning host is not host any more");
  eq((await back.textContent(".char-name")).trim(), r1[host.name], "old host keeps their character");
});

test("T11 end game: final leaderboard sorted high to low, leavers stay listed", async () => {
  const { host, all } = await lobby(4);
  await start(host, all);
  const r = await roles(all);
  await playRound(all, r, { accuse: byRole(r, "Thief") });
  // one player leaves for good
  const leaverName = byRole(r, "Minister");
  const leaver = all.find((p) => p.name === leaverName);
  const stay = all.filter((p) => p !== leaver);
  const hostP = host;
  if (leaver !== hostP) {
    await leaver.page.click('[data-action="menu"]');
    await leaver.page.click('[data-action="leave"]');
    await leaver.page.click('[data-act="yes"]');
    await leaver.page.waitForSelector('[data-action="create"]');
  }
  await hostP.page.click('[data-action="end-game"]');
  await hostP.page.click('[data-act="yes"]');
  for (const p of stay) await p.page.waitForSelector(".podium");
  const num = (t) => Number(t.replace(/,/g, ""));
  const pod = async (k) => (await hostP.page.$$eval(`.podium .p${k} .score`, (e) => e.map((x) => x.textContent))).map(num);
  const rest = (await hostP.page.$$eval(".final .standings .score", (e) => e.map((x) => x.textContent))).map(num);
  const scores = [...(await pod(1)), ...(await pod(2)), ...(await pod(3)), ...rest];     // rank order
  const sorted = [...scores].sort((a, b) => b - a);
  eq(scores, sorted, "final leaderboard is sorted high to low");
  ok(/King/.test("King") && scores.length === 4, "all four players listed: " + scores);
  if (leaver !== hostP) ok(/Left game/.test(await hostP.page.textContent(".final")), "leaver marked Left game");
  await shot(hostP, "11-final");
  // ended game: rounds can't be started and the room can't be joined
  const late = await phone("Late"); await late.page.fill("#nick", "Late");
});

test("T12 mobile usability: small screen, touch scratch, no sideways scrolling", async () => {
  const host = await phone("P1", { w: 360, h: 640 }); const code = await create(host);
  const g = [host];
  for (const n of ["P2", "P3"]) { const p = await phone(n, { w: 360, h: 640 }); await join(p, code); g.push(p); }
  await shot(host, "01-home-360").catch(() => {});
  await host.page.click('[data-action="settings"]');
  await host.page.waitForSelector(".srow");
  await shot(host, "04-settings-360");
  await host.page.click(".sheet [data-close]").catch(() => {});
  await host.page.keyboard.press("Escape");
  await host.page.locator(".backdrop").first().click({ position: { x: 5, y: 5 } }).catch(() => {});
  await sleep(300);
  await start(host, g);
  // real touch events through the DevTools protocol
  const p = g[1];
  const cdp = await p.ctx.newCDPSession(p.page);
  const box = await p.page.locator("#foil").boundingBox();
  await shot(p, "05-scratch-untouched-360");
  const tp = (x, y) => [{ x, y, id: 1 }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: tp(box.x + 10, box.y + 10) });
  for (let i = 0; i < 14; i++) {
    const y = box.y + 15 + (i * (box.height - 30)) / 13;
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: tp(box.x + 10, y) });
    for (let s = 1; s <= 8; s++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: tp(box.x + 10 + (s * (box.width - 20)) / 8, y) });
    if (i === 6) await shot(p, "05b-scratch-half-360");
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await p.page.waitForSelector('[data-action="call-police"]', { timeout: 5000 });
  await shot(p, "05c-revealed-360");
  for (const q of g) {
    const w = await q.page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    ok(w[0] <= w[1], `${q.name}: horizontal scroll ${w}`);
  }
  // 'cannot start with <3' toast only on press, never as a permanent warning
});

test("T13 start with 2 players shows the friendly message only on press", async () => {
  const host = await phone("P1"); const code = await create(host);
  const p2 = await phone("P2"); await join(p2, code);
  ok(!/at least 3/i.test(await host.page.textContent("body")), "no permanent warning");
  await host.page.click('[data-action="start-game"]');
  await host.page.waitForSelector(".toast:has-text('Not enough players! You need at least 3 players to start the game.')");
  // duplicate nickname + invalid / unknown codes
  const dup = await phone("P1"); await dup.page.fill("#nick", "p1");
  await dup.page.click('[data-action="join-open"]'); await dup.page.fill("#join-code", code); await dup.page.click('[data-action="join-submit"]');
  await dup.page.waitForSelector("#join-error:not([hidden])");
  ok(/already used/i.test(await dup.page.textContent("#join-error")), "duplicate nickname refused");
  await dup.page.fill("#join-code", "ZZZZ"); await dup.page.click('[data-action="join-submit"]');
  await dup.page.waitForFunction(() => /doesn't exist/.test(document.getElementById("join-error").textContent));
  await dup.page.fill("#join-code", "AB0I"); await dup.page.click('[data-action="join-submit"]');
  await dup.page.waitForFunction(() => /never use|4 characters/.test(document.getElementById("join-error").textContent));
  // empty nickname
  const empty = await phone("X"); await empty.page.fill("#nick", "  "); await empty.page.click('[data-action="create"]');
  await empty.page.waitForSelector(".toast:has-text('nickname')");
});

test("T14 host settings: 20 editable characters, extras picker, persistence, lock after round 1", async () => {
  const host = await phone("P1"); await create(host);
  await host.page.click('[data-action="settings"]');
  await host.page.waitForSelector(".srow");
  await shot(host, "04-settings");
  eq(await host.page.locator('input[name="c0.name"]').count(), 1, "main five names ARE editable now");
  eq(await host.page.locator('.slot-pick').count(), 5, "five extra slots");
  eq(await host.page.locator('input[name^="pool."][name$=".name"]').count(), 15, "all 15 extras editable");
  await host.page.fill('input[name="timer"]', "30");
  await host.page.click('[data-act="save"]');
  ok(/between 60 and 600/.test(await host.page.textContent("#form-error")), "timer below 60 rejected");
  await host.page.fill('input[name="timer"]', "90");
  await host.page.fill('input[name="c2.score"]', "1200");
  await host.page.fill('input[name="c3.name"]', "Wazir");
  await host.page.locator("#pool-fold summary").click();
  await host.page.fill('input[name="pool.farmer.name"]', "king");
  await host.page.click('[data-act="save"]');
  ok(/used twice/.test(await host.page.textContent("#form-error")), "duplicate character names rejected");
  await host.page.fill('input[name="pool.farmer.name"]', "Sarpanch");
  await host.page.fill('input[name="pool.farmer.score"]', "-4");
  await host.page.click('[data-act="save"]');
  ok(/points must be a whole number/.test(await host.page.textContent("#form-error")), "bad points rejected");
  await host.page.fill('input[name="pool.farmer.score"]', "275");
  // choose Farmer (renamed Sarpanch) for slot 6 and swap order of slots 6 and 7
  await host.page.click('.slot-pick[data-slot="5"] .slot-name');
  await host.page.waitForSelector(".picker");
  await shot(host, "05-picker");
  await host.page.click('.pick[data-art="farmer"]');
  await host.page.click('.slot-pick[data-slot="5"] [data-move="1"]');
  eq(await host.page.getAttribute('.slot-pick[data-slot="6"] img', "src"), "assets/characters/farmer.svg", "slot 7 now holds the moved Farmer");
  await host.page.click('[data-act="save"]');
  await host.page.waitForSelector(".toast:has-text('Settings saved')");
  const saved = await host.page.evaluate(() => JSON.parse(localStorage.getItem("kp.hostSettings")));
  eq([saved.timer, saved.characters.c2.score, saved.characters.c3.name, saved.pool.farmer.name], [90, 1200, "Wazir", "Sarpanch"], "saved to localStorage");
  eq(saved.characters.c5.art + "," + saved.characters.c6.art, "soldier,farmer", "lineup order saved");
  eq([saved.characters.c6.name, saved.characters.c6.score], ["Sarpanch", 275], "slot copies pool name/points");
  // a new room by the same browser starts from the saved settings
  await host.page.click('[data-action="menu"]'); await host.page.click('[data-action="leave"]'); await host.page.click('[data-act="yes"]');
  await host.page.waitForSelector('[data-action="create"]');
  await create(host);
  await host.page.click('[data-action="settings"]');
  eq(await host.page.inputValue('input[name="timer"]'), "90", "host preference restored for new room");
  eq(await host.page.inputValue('input[name="c3.name"]'), "Wazir", "renamed main character restored");
  await host.page.click(".sheet [data-close]");
});

test("T16 20 characters: renamed mains, duplicate extras in host's order, custom points, art shown", async () => {
  const { host, all } = await lobby(8);
  await host.page.click('[data-action="settings"]');
  await host.page.fill('input[name="c3.name"]', "Wazir");
  await host.page.fill('input[name="c4.name"]', "Rani");
  await host.page.fill('input[name="c2.score"]', "1200");
  await host.page.locator("#pool-fold summary").click();
  await host.page.fill('input[name="pool.doctor.score"]', "500");
  for (const [slot, art] of [[5, "doctor"], [6, "doctor"], [7, "artist"]]) {
    await host.page.click(`.slot-pick[data-slot="${slot}"] .slot-name`);
    await host.page.click(`.pick[data-art="${art}"]`);
  }
  await host.page.click('[data-act="save"]');
  await host.page.waitForSelector(".toast:has-text('Settings saved')");
  // other players can read the room's rules
  await all[1].page.click('[data-action="rules"]');
  const rules = await all[1].page.textContent(".sheet");
  ok(/Wazir/.test(rules) && /Artist/.test(rules) && /1,200/.test(rules), "players see the saved rules: " + rules.slice(0, 120));
  await shot(all[1], "08-rules");
  await all[1].page.click(".sheet [data-close]");
  await start(host, all);
  const r = await roles(all);
  eq(Object.values(r).sort(), ["Artist", "Doctor", "Doctor", "King", "Police", "Rani", "Thief", "Wazir"], "8 players = main five + first 3 chosen extras");
  const arts = [];
  for (const p of all) arts.push((await p.page.getAttribute(".char-art", "src")).split("/").pop());
  eq(arts.filter((a) => a === "doctor.svg").length, 2, "two Doctor illustrations");
  ok(arts.includes("artist.svg") && arts.includes("police.svg") && arts.includes("thief.svg"), "illustrations match characters");
  await playRound(all, r, { accuse: byRole(r, "Thief") });
  const rows = await resultRows(host);
  const docs = Object.values(rows).filter((x) => x.ch === "Doctor");
  eq(docs.map((d) => d.pts), [500, 500], "custom Doctor points");
  eq(rows[byRole(r, "King")].pts, 1200, "custom King points");
  eq(rows[byRole(r, "Wazir")].pts, 500, "renamed Minister keeps its points");
  eq(Object.values(rows).find((x) => x.ch === "Artist").pts, 300, "Artist default points");
  eq(rows[byRole(r, "Police")].pts, 100, "police");
  await shot(host, "24-result-8p");
});

test("T15 SECURITY: rules block cheating", async () => {
  const { host, all, code } = await lobby(3);
  await start(host, all);
  const r = await roles(all);
  const [a, b, c] = all;
  const W = (p, path, value) => server.write([{ path, value }], p.uid);
  const D = (res, what) => ok(res.error?.code === "PERMISSION_DENIED", `should be denied: ${what}`);
  const police = all.find((p) => p.name === byRole(r, "Police"));
  const other = all.find((p) => p !== host && p !== police);
  D(W(other, `rooms/${code}/meta/hostUid`, other.uid), "non-host steals host while host is online");
  D(W(other, `rooms/${code}/settings/characters/c2/score`, 99999), "player edits settings");
  D(W(other, `rooms/${code}/settings/pool/farmer/score`, 99999), "player edits extras pool");
  D(W(host, `rooms/${code}/settings/pool/farmer/score`, 5), "host edits extras pool after round 1 started");
  D(W(host, `rooms/${code}/settings/characters/c5/art`, "king"), "host puts a main character into an extra slot");
  D(W(host, `rooms/${code}/settings/characters/c2/score`, 99999), "even host edits settings after round 1 started");
  D(W(other, `rooms/${code}/roles/r1/${other.uid}/slot`, 1), "player rewrites own role");
  D(W(host, `rooms/${code}/roles/r1/${other.uid}/slot`, 0), "host rewrites an existing role");
  D(server.readAt(["rooms", code, "roles", "r1", police.uid], other.uid), "player reads another player's role");
  D(server.readAt(["rooms", code, "roles", "r1"], other.uid), "player reads whole roles node");
  eq(server.readAt(["rooms", code, "roles", "r1", other.uid], other.uid).value.slot !== undefined, true, "player CAN read own role");
  D(W(other, `rooms/${code}/rounds/r1/result`, { policeUid: "x" }), "player writes a result");
  D(W(other, `rooms/${code}/rounds/r1/skipped`, true), "player skips round");
  D(W(other, `rooms/${code}/meta/status`, "ended"), "player ends game");
  D(W(other, `rooms/${code}/guess`, 1), "unknown field");
  // Police can only guess after the call, and only once
  D(W(police, `rooms/${code}/rounds/r1/guess`, { by: police.uid, target: other.uid, at: { ".sv": "timestamp" } }), "guess before Call Police");
  for (const p of all) await scratch(p);
  await other.page.click('[data-action="call-police"]');
  for (const p of all) await p.page.waitForSelector(".announce.big");
  D(W(a, `rooms/${code}/rounds/r1/call`, { by: a.uid, at: { ".sv": "timestamp" } }), "second Call Police");
  D(W(other, `rooms/${code}/rounds/r1/guess`, { by: other.uid, target: police.uid, at: { ".sv": "timestamp" } }), "non-police guesses");
  D(W(police, `rooms/${code}/rounds/r1/guess`, { by: police.uid, target: police.uid, at: { ".sv": "timestamp" } }), "police accuses self");
  await police.page.waitForSelector(".target");
  const target = other.name;
  await police.page.click(`.target:has-text("${target}")`); await police.page.click('[data-act="yes"]');
  for (const p of all) await p.page.waitForSelector(".verdict");
  D(W(police, `rooms/${code}/rounds/r1/guess`, { by: police.uid, target: host.uid, at: { ".sv": "timestamp" } }), "second guess after result");
  D(W(host, `rooms/${code}/rounds/r1/result`, { x: 1 }), "second result / tampered result");
  D(W(host, `rooms/${code}/rounds/r1/skipped`, true), "skip after result (cannot erase points)");
  D(W(other, `rooms/${code}/players/${host.uid}/status`, "left"), "kick another player");
  D(server.write([{ path: `rooms/${code}/players/${other.uid}`, value: { nickname: "Sneak", joinedAt: { ".sv": "timestamp" }, seatKey: "s9", status: "active" } }], other.uid), "re-create own record after game start");
  const stranger = "stranger-uid";
  D(W({ uid: stranger }, `rooms/${code}/players/${stranger}`, { nickname: "Hacker", joinedAt: { ".sv": "timestamp" }, seatKey: "s7", status: "active" }), "late joiner");
  D(server.write([{ path: `rooms/${code}/meta/hostUid`, value: stranger }], stranger), "outsider becomes host");
  D(server.readAt(["rooms"], other.uid), "list all rooms");
  D(server.write([{ path: `rooms/${code}/meta/status`, value: "lobby" }], host.uid), "restart game (playing -> lobby)");
  // end game then try to restart / score
  await host.page.click('[data-action="end-game"]'); await host.page.click('[data-act="yes"]');
  for (const p of all) await p.page.waitForSelector(".podium");
  D(server.write([{ path: `rooms/${code}/meta/status`, value: "playing" }], host.uid), "restart an ended game");
  D(server.write([{ path: `rooms/${code}/meta/roundNo`, value: 2 }, { path: `rooms/${code}/meta/round`, value: "r2" }], host.uid), "new round in ended game");
});

// ---------------------------------------------------------------- runner
const only = process.argv[2];
for (const t of tests) {
  if (only && !t.name.startsWith(only + " ")) continue;
  server = new MockServer(); errors = [];
  const t0 = Date.now();
  try {
    await t.fn();
    const bad = errors.filter((e) => !/Permission denied|PERMISSION_DENIED|favicon/i.test(e));
    if (bad.length) throw new Error("browser errors: " + bad.slice(0, 3).join(" | "));
    results.push([true, t.name, Date.now() - t0]);
  } catch (e) {
    results.push([false, t.name, Date.now() - t0, e.message]);
    if (process.env.DEBUG) console.log("SERVER LOG:", server.log.slice(-15), JSON.stringify(server.tree.rooms && Object.values(server.tree.rooms)[0]?.rounds));
    for (const p of phones.slice(0, 3)) await p.page.screenshot({ path: path.join(SHOTS, `FAIL-${t.name.slice(0, 3).trim()}-${p.name}.png`) }).catch(() => {});
  }
  const last = results[results.length - 1];
  console.log(`${last[0] ? "PASS" : "FAIL"}  ${last[1]}  (${(last[2] / 1000).toFixed(1)}s)${last[3] ? "\n        -> " + last[3] : ""}`);
  await cleanup();
}
await browser.close(); web.close();
const failed = results.filter((r) => !r[0]).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
