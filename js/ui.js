// Small DOM helpers: escaping, toasts, modal dialogs and bottom sheets.
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g,
  (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function toast(message, kind = "info", ms = 3200) {
  const host = document.getElementById("toasts");
  if (!host) return;
  const el = document.createElement("div");
  el.className = `toast ${kind}`;
  el.setAttribute("role", "status");
  el.textContent = message;
  host.appendChild(el);
  setTimeout(() => { el.classList.add("out"); setTimeout(() => el.remove(), 300); }, ms);
}

export function haptic(ms = 12) { try { navigator.vibrate?.(ms); } catch { /* unsupported */ } }

export function openLayer(html, { sheet = false, dismissable = true, onClose } = {}) {
  const layer = document.createElement("div");
  layer.className = "layer";
  layer.innerHTML = `<div class="backdrop"></div><div class="${sheet ? "sheet" : "modal"}" role="dialog" aria-modal="true">${html}</div>`;
  document.getElementById("overlay").appendChild(layer);
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    layer.classList.remove("open");
    setTimeout(() => layer.remove(), 200);
    onClose?.();
  };
  layer.querySelector(".backdrop").addEventListener("click", () => { if (dismissable) close(); });
  layer.addEventListener("click", (e) => { if (e.target.closest("[data-close]")) close(); });
  requestAnimationFrame(() => layer.classList.add("open"));
  return { el: layer, close };
}

export function closeAllLayers() {
  document.querySelectorAll("#overlay .layer").forEach((l) => { l.classList.remove("open"); setTimeout(() => l.remove(), 200); });
}

export function confirmDialog({ title, message, confirmText = "Confirm", cancelText = "Cancel", danger = false }) {
  return new Promise((resolve) => {
    const { el, close } = openLayer(
      `<h3>${esc(title)}</h3><p class="muted">${esc(message)}</p>
       <div class="row gap"><button class="btn ghost" data-act="no">${esc(cancelText)}</button>
       <button class="btn ${danger ? "danger" : "primary"}" data-act="yes">${esc(confirmText)}</button></div>`,
      { onClose: () => finish(false) });
    let done = false;
    function finish(v) { if (done) return; done = true; resolve(v); }
    el.addEventListener("click", (e) => {
      const b = e.target.closest("[data-act]");
      if (!b) return;
      finish(b.dataset.act === "yes");
      close();
    });
  });
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch {
    try {
      const t = document.createElement("textarea");
      t.value = text; t.style.position = "fixed"; t.style.opacity = "0";
      document.body.appendChild(t); t.select();
      const ok = document.execCommand("copy");
      t.remove();
      return ok;
    } catch { return false; }
  }
}

export const hue = (str) => { let h = 0; for (const c of String(str)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
export const avatar = (uid, name) =>
  `<span class="avatar" style="--h:${hue(uid)}">${esc((name || "?").trim().charAt(0).toUpperCase())}</span>`;
