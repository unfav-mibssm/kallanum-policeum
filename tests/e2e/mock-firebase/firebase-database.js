const docId = (window.__mockDoc ||= Math.random().toString(36).slice(2));
const call = (op, a = {}) => window.__mockCall(op, { ...a, docId });
const mkErr = (e) => Object.assign(new Error(e.message), { code: e.code });
const clone = (v) => (v === undefined || v === null ? null : JSON.parse(JSON.stringify(v)));
const norm = (p) => String(p || "").split("/").filter(Boolean).join("/");

export const getDatabase = () => ({});
export const ref = (db, p = "") => ({ path: norm(p), key: norm(p).split("/").pop() });
export const serverTimestamp = () => ({ ".sv": "timestamp" });

const snap = (path, value) => {
  const v = clone(value);
  const s = {
    key: norm(path).split("/").pop() || null,
    val: () => clone(v), exists: () => v !== null,
    child: (c) => { let cur = v; for (const k of norm(c).split("/")) cur = cur && typeof cur === "object" ? cur[k] : null; return snap(norm(path) + "/" + norm(c), cur ?? null); },
    forEach: (fn) => { if (v && typeof v === "object") for (const k of Object.keys(v)) if (fn(snap(path + "/" + k, v[k])) === true) return true; return false; }
  };
  return s;
};

const subs = new Map(); let nextId = 1;
window.__mockDeliver = (id, val, err) => {
  const s = subs.get(id); if (!s) return;
  if (err) s.onErr?.(mkErr(err)); else s.cb(snap(s.path, val));
};
export function onValue(r, cb, onErr) {
  const id = nextId++;
  subs.set(id, { cb, onErr, path: r.path });
  call("sub", { id, path: r.path });
  return () => { subs.delete(id); call("unsub", { id }); };
}
export async function get(r) {
  const res = await call("get", { path: r.path });
  if (res.error) throw mkErr(res.error);
  return snap(r.path, res.value);
}
const w = async (ops) => { const res = await call("write", { ops }); if (res.error) throw mkErr(res.error); };
export const set = (r, value) => w([{ path: r.path, value }]);
export const remove = (r) => w([{ path: r.path, value: null }]);
export const update = (r, values) => w(Object.entries(values).map(([k, v]) => ({ path: norm(r.path + "/" + k), value: v })));

export async function runTransaction(r, fn) {
  let cur = null;                                   // like an un-cached client: first guess is null
  for (let i = 0; i < 25; i++) {
    const next = fn(clone(cur));
    if (next === undefined) return { committed: false, snapshot: snap(r.path, cur) };
    const res = await call("txn", { path: r.path, expect: JSON.stringify(cur), value: next });
    if (res.error) throw mkErr(res.error);
    if (res.retry) { const p = await call("peek", { path: r.path }); if (p.error) throw mkErr(p.error); cur = p.value ?? null; continue; }
    return { committed: true, snapshot: snap(r.path, res.value) };
  }
  throw new Error("transaction: too many retries");
}
export function onDisconnect(r) {
  return {
    remove: async () => { await call("onDisc", { path: r.path, op: "remove" }); },
    set: async (value) => { await call("onDisc", { path: r.path, op: "set", value }); }
  };
}
