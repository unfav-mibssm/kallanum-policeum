// Scratch-card overlay drawn on a <canvas>. The character is ALREADY decided in
// Firebase; this only hides/reveals it visually.
export function initScratch(canvas, { threshold = 0.5, onReveal }) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const probe = document.createElement("canvas");
  probe.width = 36; probe.height = 48;
  const pctx = probe.getContext("2d", { willReadFrequently: true });
  let w = 0, h = 0, drawing = false, last = null, done = false, lastCheck = 0;

  function paintFoil() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const r = canvas.getBoundingClientRect();
    w = r.width; h = r.height;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, "#aeb8e8"); g.addColorStop(0.4, "#f2f5ff"); g.addColorStop(0.62, "#9fabdf"); g.addColorStop(1, "#d7defa");
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(255,255,255,.4)"; ctx.lineWidth = 6;
    for (let x = -h; x < w + h; x += 26) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + h, h); ctx.stroke(); }
    for (let i = 0; i < 70; i++) {
      ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.55})`;
      ctx.beginPath(); ctx.arc(Math.random() * w, Math.random() * h, Math.random() * 2.2 + 0.4, 0, 6.3); ctx.fill();
    }
    // sparkle stars + label (drawn shapes, no emoji)
    const star = (cx, cy, r, col) => {
      ctx.fillStyle = col; ctx.beginPath();
      for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, rr = i % 2 ? r * 0.28 : r; ctx.lineTo(cx + rr * Math.sin(a), cy - rr * Math.cos(a)); }
      ctx.closePath(); ctx.fill();
    };
    star(w * 0.22, h * 0.2, 16, "#ffffff"); star(w * 0.8, h * 0.28, 11, "#ffd23f"); star(w * 0.68, h * 0.8, 15, "#ffffff"); star(w * 0.18, h * 0.76, 10, "#ffd23f");
    ctx.fillStyle = "#1b1f4b"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = "700 30px Fredoka, system-ui, sans-serif"; ctx.fillText("SCRATCH", w / 2, h / 2 - 12);
    ctx.font = "600 15px 'Baloo 2', system-ui, sans-serif"; ctx.fillText("to reveal your character", w / 2, h / 2 + 20);
  }

  const pos = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };

  function line(a, b) {
    ctx.globalCompositeOperation = "destination-out";
    ctx.lineWidth = 40; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }

  function cleared() {
    pctx.clearRect(0, 0, probe.width, probe.height);
    pctx.drawImage(canvas, 0, 0, probe.width, probe.height);
    const d = pctx.getImageData(0, 0, probe.width, probe.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] < 140) n++;
    return n / (d.length / 4);
  }

  function check(force) {
    const now = performance.now();
    if (!force && now - lastCheck < 120) return;
    lastCheck = now;
    if (!done && cleared() >= threshold) reveal();
  }

  function reveal() {
    if (done) return;
    done = true; drawing = false;
    canvas.classList.add("gone");
    onReveal?.();
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (done) return;
    e.preventDefault();
    canvas.setPointerCapture?.(e.pointerId);
    drawing = true; last = pos(e);
    line(last, { x: last.x + 0.1, y: last.y });
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!drawing || done) return;
    e.preventDefault();
    const p = pos(e); line(last, p); last = p; check(false);
  });
  const stop = () => { if (drawing) { drawing = false; check(true); } };
  canvas.addEventListener("pointerup", stop);
  canvas.addEventListener("pointercancel", stop);
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  requestAnimationFrame(paintFoil);
  return { reveal };
}
