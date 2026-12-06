// A LOCAL stand-in for Firebase Realtime Database + Anonymous Auth, used only by the tests.
// It runs the project's REAL firebase/database.rules.json through a small rules evaluator,
// so permission_denied behaves like production for the checks we rely on.
// (It is an approximation written for this project - always also try the real Firebase Emulator / Rules Playground.)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const RULES = JSON.parse(fs.readFileSync(path.join(here, "../../firebase/database.rules.json"), "utf8")).rules;

// ---------------- rules evaluator ----------------
String.prototype.matches = function (re) { return re.test(String(this)); };
const clone = (v) => (v === undefined ? null : JSON.parse(JSON.stringify(v)));
const segs = (p) => String(p).split("/").filter(Boolean);
const getAt = (tree, p) => { let c = tree; for (const s of p) { if (c == null || typeof c !== "object") return null; c = c[s]; } return c === undefined ? null : c; };

class Snap {
  constructor(tree, p) { this.tree = tree; this.p = p; }
  val() { const v = getAt(this.tree, this.p); return v === null ? null : (typeof v === "object" ? clone(v) : v); }
  exists() { return getAt(this.tree, this.p) !== null; }
  child(c) { if (typeof c !== "string") throw new Error("child() needs a string"); return new Snap(this.tree, [...this.p, ...segs(c)]); }
  parent() { if (!this.p.length) throw new Error("no parent"); return new Snap(this.tree, this.p.slice(0, -1)); }
  hasChildren(keys) { const v = getAt(this.tree, this.p); if (!v || typeof v !== "object") return false; return keys ? keys.every((k) => v[k] != null) : Object.keys(v).length > 0; }
  isNumber() { return typeof getAt(this.tree, this.p) === "number"; }
  isString() { return typeof getAt(this.tree, this.p) === "string"; }
  isBoolean() { return typeof getAt(this.tree, this.p) === "boolean"; }
}

const cache = new Map();
function run(expr, scope) {
  if (typeof expr === "boolean") return expr;
  const names = Object.keys(scope);
  const key = names.join(",") + "|" + expr;
  let fn = cache.get(key);
  if (!fn) { fn = new Function(...names, `"use strict"; return (${expr});`); cache.set(key, fn); }
  try { return fn(...names.map((n) => scope[n])) === true; } catch { return false; }
}

function ruleChild(node, seg, binds) {
  if (!node) return null;
  if (node[seg] && !seg.startsWith(".") && !seg.startsWith("$") && typeof node[seg] === "object") return node[seg];
  const w = Object.keys(node).find((k) => k.startsWith("$"));
  if (w) { binds[w] = seg; return node[w]; }
  return null;
}

function scopeFor(binds, oldTree, newTree, p, auth, now) {
  return { ...binds, auth: auth ? { uid: auth } : null, now, root: new Snap(oldTree, []), data: new Snap(oldTree, p), newData: new Snap(newTree, p) };
}

function checkWrite(p, oldTree, newTree, auth, now) {
  let node = RULES; const binds = {};
  for (let k = 0; k <= p.length; k++) {
    if (node && node[".write"] !== undefined && run(node[".write"], scopeFor(binds, oldTree, newTree, p.slice(0, k), auth, now))) return true;
    if (k === p.length) break;
    node = ruleChild(node, p[k], binds);
    if (!node) return false;
  }
  return false;
}

function validateSubtree(node, binds, p, oldTree, newTree, auth, now) {
  const v = getAt(newTree, p);
  if (v === null) return true;
  if (node && node[".validate"] !== undefined && !run(node[".validate"], scopeFor(binds, oldTree, newTree, p, auth, now))) return false;
  if (v && typeof v === "object") {
    for (const k of Object.keys(v)) {
      const b = { ...binds };
      const child = ruleChild(node, k, b);
      if (child && !validateSubtree(child, b, [...p, k], oldTree, newTree, auth, now)) return false;
    }
  }
  return true;
}

function nodeAt(p) { let node = RULES; const binds = {}; for (const s of p) { node = ruleChild(node, s, binds); if (!node) return { node: null, binds }; } return { node, binds }; }

function checkRead(p, tree, auth, now) {
  let node = RULES; const binds = {};
  for (let k = 0; k <= p.length; k++) {
    if (node && node[".read"] !== undefined && run(node[".read"], scopeFor(binds, tree, tree, p.slice(0, k), auth, now))) return true;
    if (k === p.length) break;
    node = ruleChild(node, p[k], binds);
    if (!node) return false;
  }
  return false;
}

function setAt(tree, p, value) {
  if (!p.length) return value === null ? {} : value;
  let c = tree;
  for (let i = 0; i < p.length - 1; i++) { if (c[p[i]] == null || typeof c[p[i]] !== "object") c[p[i]] = {}; c = c[p[i]]; }
  if (value === null) delete c[p[p.length - 1]]; else c[p[p.length - 1]] = value;
  return tree;
}
function prune(o) { if (o && typeof o === "object") { for (const k of Object.keys(o)) { prune(o[k]); if (o[k] === null || (typeof o[k] === "object" && !Object.keys(o[k]).length)) delete o[k]; } } return o; }

// ---------------- server ----------------
export class MockServer {
  constructor() { this.tree = {}; this.skew = 0; this.pages = new Map(); this.log = []; this.deniedCount = 0; }
  now() { return Date.now() + this.skew; }
  resolve(v, now) {
    if (v && typeof v === "object") { if (v[".sv"] === "timestamp") return now; const o = Array.isArray(v) ? [] : {}; for (const k of Object.keys(v)) o[k] = this.resolve(v[k], now); return o; }
    return v;
  }

  // Apply [{path, value}] atomically with rules for `auth`. Returns {} or {error}.
  write(ops, auth) {
    const now = this.now();
    const oldTree = this.tree;
    const next = clone(oldTree);
    const resolved = ops.map((o) => ({ p: segs(o.path), v: o.value === null || o.value === undefined ? null : this.resolve(clone(o.value), now) }));
    for (const o of resolved) setAt(next, o.p, o.v);
    prune(next);
    for (const o of resolved) {
      if (!auth || !checkWrite(o.p, oldTree, next, auth, now)) return this.deny("write", o.p);
      const { node, binds } = nodeAt(o.p);
      if (!validateSubtree(node, binds, o.p, oldTree, next, auth, now)) return this.deny("validate", o.p);
    }
    this.tree = next;
    this.notify();
    return {};
  }
  deny(kind, p) { this.deniedCount++; this.log.push(`DENIED ${kind} /${p.join("/")}`); return { error: { code: "PERMISSION_DENIED", message: `PERMISSION_DENIED: ${kind} /${p.join("/")}` } }; }

  readAt(p, auth) {
    if (p[0] === ".info") return { value: p[1] === "serverTimeOffset" ? this.skew : true };
    if (!auth || !checkRead(p, this.tree, auth, this.now())) return { error: { code: "PERMISSION_DENIED", message: `PERMISSION_DENIED: read /${p.join("/")}` } };
    return { value: clone(getAt(this.tree, p)) };
  }

  // ---- per page bookkeeping ----
  pageRec(page) { if (!this.pages.has(page)) this.pages.set(page, { docId: null, subs: new Map(), disc: [], auth: null, q: Promise.resolve() }); return this.pages.get(page); }
  endDoc(rec) {
    const ops = rec.disc; rec.disc = []; rec.subs.clear();
    for (const d of ops) this.write([{ path: d.path, value: d.op === "remove" ? null : d.value }], rec.auth);
  }
  closePage(page) { const rec = this.pages.get(page); if (rec) { this.endDoc(rec); this.pages.delete(page); } }

  deliver(rec, page, id, value, error) {
    rec.q = rec.q.then(() => page.evaluate(([i, v, e]) => window.__mockDeliver && window.__mockDeliver(i, v, e), [id, value, error ?? null]).catch(() => {}));
  }
  notify() {
    for (const [page, rec] of this.pages) {
      for (const [id, s] of rec.subs) {
        const r = this.readAt(s.p, rec.auth);
        const js = JSON.stringify(r.error ? "ERR" : r.value);
        if (js !== s.last) { s.last = js; this.deliver(rec, page, id, r.value ?? null, r.error); }
      }
    }
  }
  setSkew(ms) { this.skew = ms; this.notify(); }

  // ---- RPC from the browser mock ----
  handle(ctxState, source, op, a) {
    const page = source.page; const rec = this.pageRec(page);
    if (a.docId !== rec.docId) { this.endDoc(rec); rec.docId = a.docId; }
    rec.auth = ctxState.signedIn ? ctxState.uid : null;
    switch (op) {
      case "whoami": return { uid: ctxState.signedIn ? ctxState.uid : null };
      case "signIn": ctxState.signedIn = true; rec.auth = ctxState.uid; return { uid: ctxState.uid };
      case "sub": {
        const p = segs(a.path); const r = this.readAt(p, rec.auth);
        rec.subs.set(a.id, { p, last: JSON.stringify(r.error ? "ERR" : r.value) });
        this.deliver(rec, page, a.id, r.value ?? null, r.error);
        return {};
      }
      case "unsub": rec.subs.delete(a.id); return {};
      case "get": case "peek": return this.readAt(segs(a.path), rec.auth);
      case "write": return this.write(a.ops, rec.auth);
      case "txn": {
        const cur = getAt(this.tree, segs(a.path));
        if (JSON.stringify(cur) !== a.expect) return { retry: true };
        const r = this.write([{ path: a.path, value: a.value }], rec.auth);
        return r.error ? r : { value: clone(getAt(this.tree, segs(a.path))) };
      }
      case "onDisc": rec.disc.push({ path: a.path, op: a.op, value: a.value }); return {};
      default: return { error: { code: "UNKNOWN", message: op } };
    }
  }
}

// Wire a BrowserContext (one "phone") to the server and swap the Firebase CDN for the mock.
let uidCounter = 0;
export async function attachPhone(context, server, label) {
  const ctxState = { uid: `${label}-${Math.random().toString(36).slice(2, 10)}-${++uidCounter}`, signedIn: false };
  await context.exposeBinding("__mockCall", (source, op, args) => server.handle(ctxState, source, op, args ?? {}));
  context.on("page", (pg) => pg.on("close", () => server.closePage(pg)));
  await context.route("https://www.gstatic.com/firebasejs/**", (route) => {
    const f = route.request().url().split("/").pop();
    const file = path.join(here, "mock-firebase", f);
    if (fs.existsSync(file)) return route.fulfill({ status: 200, contentType: "text/javascript", body: fs.readFileSync(file) });
    return route.abort();
  });
  await context.route("https://fonts.googleapis.com/**", (r) => r.fulfill({ status: 200, contentType: "text/css", body: "" }));
  await context.route("https://fonts.gstatic.com/**", (r) => r.abort());
  return ctxState;
}
