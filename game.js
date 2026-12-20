// Trò cắt hoa quả: hoa quả bay lên trên video, vuốt ngón tay để cắt.
// Chỉ là lớp phủ vui chơi, không điều khiển được video.
(() => {
  const FRUITS = [
    { e: "🍉", c: "#ff4d5e" }, { e: "🍎", c: "#ff5a4a" }, { e: "🍊", c: "#ffa31a" },
    { e: "🍌", c: "#ffe066" }, { e: "🍍", c: "#ffd43b" }, { e: "🍓", c: "#ff3b5c" },
    { e: "🍑", c: "#ffb07a" }, { e: "🥝", c: "#8fd14f" }, { e: "🍇", c: "#9b59b6" },
    { e: "🍋", c: "#fff35c" }, { e: "🥭", c: "#ffb627" }, { e: "🍐", c: "#c5e17a" }
  ];
  const cv = document.getElementById("game"), ctx = cv.getContext("2d");
  let W = 0, H = 0, DPR = 1, R = 40;
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = W * DPR; cv.height = H * DPR;
    cv.style.width = W + "px"; cv.style.height = H + "px";
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    R = Math.max(28, Math.min(W, H) * 0.075);
  }
  window.addEventListener("resize", resize); resize();

  const fruits = [], halves = [], drops = [], trail = [], pops = [];
  let score = 0, combo = 0, comboT = 0, last = performance.now(), nextWave = 1200;

  function spawnWave() {
    const n = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const f = FRUITS[Math.floor(Math.random() * FRUITS.length)];
      const x = W * (0.15 + Math.random() * 0.7);
      const g = H * 1.1;                              // trọng lực (px/s²)
      const peak = H * (0.45 + Math.random() * 0.35); // độ cao bay lên
      fruits.push({ ...f, x, y: H + R, vx: (W / 2 - x) * (0.2 + Math.random() * 0.4) + (Math.random() - 0.5) * 80,
        vy: -Math.sqrt(2 * g * peak), g, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 4, delay: i * 180 });
    }
  }

  function drawEmoji(e, x, y, rot, size, clip) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    if (clip) { ctx.beginPath(); ctx.rect(clip < 0 ? -size : 0, -size, size, size * 2); ctx.clip(); }
    ctx.font = `${size * 1.6}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(e, 0, size * 0.08);
    ctx.restore();
  }

  // Khoảng cách từ điểm tới đoạn thẳng (để biết nét vuốt có cắt trúng quả không).
  function segDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }

  function slice(f, ax, ay, bx, by) {
    const ang = Math.atan2(by - ay, bx - ax);
    const nx = -Math.sin(ang), ny = Math.cos(ang);
    [-1, 1].forEach(s => halves.push({ e: f.e, x: f.x, y: f.y, rot: ang + Math.PI / 2, vr: s * 3,
      vx: f.vx * 0.5 + nx * s * 120, vy: f.vy * 0.3 + ny * s * 120 - 100, g: f.g, side: s, life: 1.6 }));
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * Math.PI * 2, v = 80 + Math.random() * 280;
      drops.push({ x: f.x, y: f.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 2 + Math.random() * R * 0.12, c: f.c, life: 0.7 + Math.random() * 0.4 });
    }
    score++; combo++; comboT = 0.35;
    pops.push({ x: f.x, y: f.y - R, t: 0.8, txt: "+1" });
  }

  function tryCut(ax, ay, bx, by) {
    for (let i = fruits.length - 1; i >= 0; i--) {
      const f = fruits[i];
      if (f.delay > 0) continue;
      if (segDist(f.x, f.y, ax, ay, bx, by) < R * 0.9) { slice(f, ax, ay, bx, by); fruits.splice(i, 1); }
    }
  }

  // Nhận nét vuốt từ lớp chặn (shield) — app.js gọi window.FruitGame.move(x, y).
  let lastPt = null, stroke = 0;
  window.FruitGame = {
    start(x, y) { stroke++; lastPt = { x, y }; trail.push({ x, y, t: 0.25, s: stroke }); },
    move(x, y) {
      if (!lastPt) { lastPt = { x, y }; return; }
      tryCut(lastPt.x, lastPt.y, x, y);
      trail.push({ x, y, t: 0.25, s: stroke }); lastPt = { x, y };
    },
    end() { lastPt = null; }
  };

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    nextWave -= dt * 1000;
    if (nextWave <= 0 && fruits.length < 6) { spawnWave(); nextWave = 1400 + Math.random() * 1400; }

    ctx.clearRect(0, 0, W, H);

    for (let i = fruits.length - 1; i >= 0; i--) {
      const f = fruits[i];
      if (f.delay > 0) { f.delay -= dt * 1000; continue; }
      f.vy += f.g * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.rot += f.vr * dt;
      if (f.y > H + R * 2 && f.vy > 0) { fruits.splice(i, 1); continue; }
      ctx.save(); ctx.shadowColor = "rgba(0,0,0,.35)"; ctx.shadowBlur = 8;
      drawEmoji(f.e, f.x, f.y, f.rot, R); ctx.restore();
    }
    for (let i = halves.length - 1; i >= 0; i--) {
      const h = halves[i];
      h.vy += h.g * dt; h.x += h.vx * dt; h.y += h.vy * dt; h.rot += h.vr * dt; h.life -= dt;
      if (h.life <= 0 || h.y > H + R * 2) { halves.splice(i, 1); continue; }
      ctx.globalAlpha = Math.min(1, h.life * 2);
      drawEmoji(h.e, h.x, h.y, h.rot, R, h.side); ctx.globalAlpha = 1;
    }
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      d.vy += 600 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.life -= dt;
      if (d.life <= 0) { drops.splice(i, 1); continue; }
      ctx.globalAlpha = Math.min(1, d.life * 1.5); ctx.fillStyle = d.c;
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
    }
    // Vệt dao
    for (let i = trail.length - 1; i >= 0; i--) { trail[i].t -= dt; if (trail[i].t <= 0) trail.splice(i, 1); }
    if (trail.length > 1) {
      ctx.lineCap = "round"; ctx.lineJoin = "round";
      for (let i = 1; i < trail.length; i++) {
        const a = trail[i - 1], b = trail[i], k = b.t / 0.25;
        if (a.s !== b.s) continue;
        ctx.strokeStyle = `rgba(255,255,255,${0.9 * k})`; ctx.lineWidth = 2 + 8 * k;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    }
    // Chữ +1 và combo
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (let i = pops.length - 1; i >= 0; i--) {
      const p = pops[i]; p.t -= dt; p.y -= 40 * dt;
      if (p.t <= 0) { pops.splice(i, 1); continue; }
      ctx.globalAlpha = Math.min(1, p.t * 2); ctx.font = `bold ${R * 0.6}px -apple-system,sans-serif`;
      ctx.lineWidth = 4; ctx.strokeStyle = "rgba(0,0,0,.6)"; ctx.strokeText(p.txt, p.x, p.y);
      ctx.fillStyle = "#fff"; ctx.fillText(p.txt, p.x, p.y); ctx.globalAlpha = 1;
    }
    if (comboT > 0) { comboT -= dt; if (comboT <= 0) { if (combo >= 3) pops.push({ x: W / 2, y: H * 0.3, t: 1.2, txt: `Tuyệt vời! x${combo}` }); combo = 0; } }
    // Điểm ở góc trên
    if (score) {
      ctx.font = `bold ${Math.max(18, R * 0.5)}px -apple-system,sans-serif`; ctx.textAlign = "right"; ctx.textBaseline = "top";
      const t = "🍉 " + score, x = W - 16, y = 12 + (window.visualViewport ? 0 : 0);
      ctx.lineWidth = 4; ctx.strokeStyle = "rgba(0,0,0,.6)"; ctx.strokeText(t, x, y); ctx.fillStyle = "#fff"; ctx.fillText(t, x, y);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
