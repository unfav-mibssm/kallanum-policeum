// Firebase initialisation. Loaded straight from Google's CDN so the site stays
// 100% static (no npm / bundler needed) and works on GitHub Pages.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, signInAnonymously, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getDatabase, ref, get, set, update, remove, onValue,
  runTransaction, serverTimestamp, onDisconnect
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js";
import { firebaseConfig } from "./config.js";

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getDatabase(app);
export { ref, get, set, update, remove, onValue, runTransaction, serverTimestamp, onDisconnect };

// ---- shared clock -----------------------------------------------------------
// Firebase tells us how far our device clock is from the server clock.
let serverOffset = 0;
onValue(ref(db, ".info/serverTimeOffset"), (s) => { serverOffset = Number(s.val()) || 0; });
export const serverNow = () => Date.now() + serverOffset;

// ---- anonymous sign-in --------------------------------------------------------
// Every browser gets a random, persistent player id (uid). It is our
// "reconnection identifier" and what the database rules use to know who is who.
let authPromise = null;
export function ensureAuth() {
  if (!authPromise) {
    authPromise = new Promise((resolve, reject) => {
      const stop = onAuthStateChanged(auth, async (user) => {
        if (user) { stop(); resolve(user.uid); return; }
        try { await signInAnonymously(auth); }
        catch (e) { stop(); authPromise = null; reject(e); }
      });
    });
  }
  return authPromise;
}

export function isDenied(e) {
  return /PERMISSION_DENIED/i.test(`${e?.code || ""} ${e?.message || ""}`);
}

export function authErrorMessage(e) {
  const code = String(e?.code || "");
  if (code.includes("operation-not-allowed") || code.includes("admin-restricted")) {
    return "Anonymous sign-in is switched off in Firebase. Open Firebase console > Authentication > Sign-in method and enable \"Anonymous\".";
  }
  if (code.includes("network")) return "Can't reach Firebase. Check your internet connection.";
  return "Couldn't sign in to the game server. Please refresh and try again.";
}
