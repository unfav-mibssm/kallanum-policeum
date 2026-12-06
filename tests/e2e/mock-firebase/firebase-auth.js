const listeners = new Set();
let docId = window.__mockDoc ||= Math.random().toString(36).slice(2);
const call = (op, a = {}) => window.__mockCall(op, { ...a, docId });
export function getAuth() { return {}; }
export async function signInAnonymously() {
  const r = await call("signIn");
  listeners.forEach((l) => l({ uid: r.uid }));
  return { user: { uid: r.uid } };
}
export function onAuthStateChanged(auth, cb) {
  listeners.add(cb);
  call("whoami").then((r) => cb(r.uid ? { uid: r.uid } : null));
  return () => listeners.delete(cb);
}
