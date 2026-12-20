// Trò cắt hoa quả: hoa quả và bom bay lên trên video, vuốt ngón tay để chém.
// Nếu lâu không ai chém, "lưỡi dao tự động" sẽ tự chém hoa quả (né bom).
// Chỉ là lớp phủ vui chơi, không điều khiển được video.
(() => {
  const FRUITS = [
    { e: "🍉", c: "#ff4d5e" }, { e: "🍎", c: "#ff5a4a" }, { e: "🍊", c: "#ffa31a" },
    { e: "🍌", c: "#ffe066" }, { e: "🍍", c: "#ffd43b" }, { e: "🍓", c: "#ff3b5c" },
    { e: "🍑", c: "#ffb07a" }, { e: "🥝", c: "#8fd14f" }, { e: "🍇", c: "#9b59b6" },
    { e: "🍋", c: "#fff35c" }, { e: "🥭", c: "#ffb627" }, { e: "🍐", c: "#c5e17a" },
    { e: "🥥", c: "#f5f5f5" }, { e: "🍒", c: "#e0234e" }
  ];
  const AUTO_AFTER = 6;      // giây không ai chém -> tự chém
  const BOMB_CHANCE = 0.16;  // tỉ lệ một vật bay lên là bom

  const cv = document.getElementById("game"), ctx = cv.getContext("2d");
  let W = 0, H = 0, DPR = 1, R = 60;
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = W * DPR; cv.height = H * DPR;
    cv.style.width = W + "px"; cv.style.height = H + "px";
    R = Math.max(48, Math.min(W, H) * 0.13); // quả to
  }
  window.addEventListener("resize", resize); resize();

  // ---------- Âm thanh (tự tạo bằng Web Audio, không cần file) ----------
  let ac = null, master = null, noiseBuf = null;
  function audio() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
      ac = new AC(); master = ac.createGain(); master.gain.value = 0.55; master.connect(ac.destination);
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state === "suspended") ac.resume().catch(() => {});
    return ac;
  }
  function noise(dur, type, f0, f1, vol, q = 1) {
    const a = audio(); if (!a || a.state !== "running") return;
    const t = a.currentTime, src = a.createBufferSource(), fl = a.createBiquadFilter(), g = a.createGain();
    src.buffer = noiseBuf; fl.type = type; fl.Q.value = q;
    fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(fl); fl.connect(g); g.connect(master); src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
  }
  function tone(dur, f0, f1, vol, type = "sine") {
    const a = audio(); if (!a || a.state !== "running") return;
    const t = a.currentTime, o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
  }
  let lastSwoosh = 0;
  const sfx = {
    swoosh() { const n = performance.now(); if (n - lastSwoosh < 140) return; lastSwoosh = n; noise(0.22, "bandpass", 900, 4200, 0.35, 0.8); },
    slice() { noise(0.12, "highpass", 3000, 1500, 0.5); noise(0.25, "lowpass", 1400, 200, 0.6); tone(0.12, 520 + Math.random() * 200, 180, 0.25, "triangle"); },
    combo(n) { [0, 4, 7, 12].slice(0, Math.min(4, n - 1)).forEach((s, i) => setTimeout(() => { const f = 523 * Math.pow(2, s / 12); tone(0.18, f, f, 0.18, "square"); }, i * 70)); },
    boom() { noise(1.2, "lowpass", 1800, 60, 1.0); tone(0.9, 140, 30, 0.9, "sine"); noise(0.3, "highpass", 2500, 800, 0.5); },
    fuse() { noise(0.08, "highpass", 5000, 4000, 0.06); }
  };
  ["pointerdown", "touchstart", "click", "keydown"].forEach(ev => window.addEventListener(ev, () => audio(), { capture: true, passive: true }));

  // ---------- Đối tượng ----------
  const items = [], halves = [], drops = [], splats = [], rings = [], sparks = [], slashes = [], trail = [], pops = [];
  let score = 0, combo = 0, comboT = 0, last = performance.now(), nextWave = 900;
  let shake = 0, flash = 0, idle = 0, autoCd = 0, autoBlade = null, stroke = 0;

  function launch(kind, x, delay) {
    const g = H * 1.05;
    const peak = H * (0.5 + Math.random() * 0.3);
    const f = kind === "bomb" ? { e: "💣", c: "#333", bomb: true } : FRUITS[Math.floor(Math.random() * FRUITS.length)];
    items.push({ ...f, x, y: H + R, vx: (W / 2 - x) * (0.15 + Math.random() * 0.35) + (Math.random() - 0.5) * 60,
      vy: -Math.sqrt(2 * g * peak), g, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 3, delay, r: f.bomb ? R * 0.85 : R });
  }
  function spawnWave() {
    if (Math.random() < 0.15) { // tràng hoa quả
      const n = 4 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) launch("fruit", W * (0.15 + 0.7 * i / (n - 1)), i * 120);
    } else {
      const n = 1 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) launch(Math.random() < BOMB_CHANCE ? "bomb" : "fruit", W * (0.15 + Math.random() * 0.7), i * 200);
    }
  }

  function drawEmoji(e, x, y, rot, size, clip) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    if (clip) { ctx.beginPath(); ctx.rect(clip < 0 ? -size * 1.2 : 0, -size * 1.2, size * 1.2, size * 2.4); ctx.clip(); }
    ctx.font = `${size * 1.6}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(e, 0, size * 0.08);
    if (clip) { ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.fillRect(-2, -size * 0.75, 4, size * 1.5); } // mặt cắt
    ctx.restore();
  }
  function segDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }
  function burst(x, y, c, n, sp, size) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = sp * (0.3 + Math.random());
      drops.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80, r: size * (0.5 + Math.random()), c, life: 0.6 + Math.random() * 0.6 });
    }
  }

  function slice(f, ang, auto) {
    if (f.bomb) return explode(f);
    const nx = -Math.sin(ang), ny = Math.cos(ang);
    [-1, 1].forEach(s => halves.push({ e: f.e, x: f.x, y: f.y, rot: ang + Math.PI / 2, vr: s * (2 + Math.random() * 3),
      vx: f.vx * 0.4 + nx * s * 160, vy: f.vy * 0.3 + ny * s * 160 - 140, g: f.g, side: s, life: 1.8, r: f.r }));
    burst(f.x, f.y, f.c, 28, 380, R * 0.09);
    for (let i = 0; i < 3; i++) splats.push({ x: f.x + (Math.random() - 0.5) * R, y: f.y + (Math.random() - 0.5) * R,
      r: R * (0.35 + Math.random() * 0.45), c: f.c, life: 2.2, rot: Math.random() * 6 });
    rings.push({ x: f.x, y: f.y, r: R * 0.4, life: 0.35, c: f.c });
    slashes.push({ x: f.x, y: f.y, ang, len: R * 3.2, life: 0.22 });
    for (let i = 0; i < 10; i++) { const a = Math.random() * Math.PI * 2, v = 150 + Math.random() * 350;
      sparks.push({ x: f.x, y: f.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.4 + Math.random() * 0.3 }); }
    score++; combo++; comboT = 0.4;
    pops.push({ x: f.x, y: f.y - R, t: 0.9, txt: "+1", big: 0.55 });
    sfx.slice();
    if (!auto) idle = 0;
  }

  function explode(b) {
    sfx.boom(); shake = 0.6; flash = 1;
    burst(b.x, b.y, "#ffcc33", 40, 700, R * 0.12);
    burst(b.x, b.y, "#ff5522", 30, 500, R * 0.1);
    burst(b.x, b.y, "#555", 20, 300, R * 0.14);
    rings.push({ x: b.x, y: b.y, r: R * 0.5, life: 0.6, c: "#ffdd55", big: true });
    for (let i = items.length - 1; i >= 0; i--) { const f = items[i]; // bom làm nổ tung mọi quả đang bay
      if (f.delay <= 0 && !f.bomb) { items.splice(i, 1); burst(f.x, f.y, f.c, 14, 300, R * 0.08); } }
    pops.push({ x: W / 2, y: H * 0.4, t: 1.5, txt: "BÙM! 💥", big: 1.3 });
    score = Math.max(0, score - 5); combo = 0;
  }

  function cut(ax, ay, bx, by, auto) {
    const ang = Math.atan2(by - ay, bx - ax);
    for (let i = items.length - 1; i >= 0; i--) {
      const f = items[i];
      if (f.delay > 0) continue;
      if (segDist(f.x, f.y, ax, ay, bx, by) < f.r * 0.85) { items.splice(i, 1); slice(f, ang, auto); }
    }
  }

  // ---------- Nét vuốt (từ lớp chặn trong app.js) ----------
  let lastPt = null;
  window.FruitGame = {
    start(x, y) { stroke++; lastPt = { x, y }; trail.push({ x, y, t: 0.28, s: stroke }); idle = 0; autoBlade = null; audio(); },
    move(x, y) {
      if (!lastPt) { lastPt = { x, y }; return; }
      if (Math.hypot(x - lastPt.x, y - lastPt.y) > 25) sfx.swoosh();
      cut(lastPt.x, lastPt.y, x, y, false);
      trail.push({ x, y, t: 0.28, s: stroke }); lastPt = { x, y }; idle = 0;
    },
    end() { lastPt = null; }
  };

  // ---------- Chém tự động ----------
  function planAuto() {
    const cands = items.filter(f => f.delay <= 0 && !f.bomb && f.y < H * 0.75 && f.y > R && f.x > R && f.x < W - R);
    if (!cands.length) return;
    const f = cands[Math.floor(Math.random() * cands.length)];
    for (let k = 0; k < 6; k++) { // tìm đường chém qua quả mà không trúng bom
      const ang = (Math.random() - 0.5) * 1.4 + (Math.random() < 0.5 ? 0 : Math.PI);
      const L = R * 4, dx = Math.cos(ang) * L, dy = Math.sin(ang) * L;
      const ax = f.x - dx / 2, ay = f.y - dy / 2, bx = f.x + dx / 2, by = f.y + dy / 2;
      const hitsBomb = items.some(b => b.bomb && b.delay <= 0 && segDist(b.x, b.y, ax, ay, bx, by) < b.r * 1.6);
      if (!hitsBomb) { autoBlade = { ax, ay, bx, by, t: 0, dur: 0.16, s: ++stroke, px: ax, py: ay }; sfx.swoosh(); return; }
    }
  }
  function stepAuto(dt) {
    if (!autoBlade) return;
    const b = autoBlade; b.t += dt;
    const k = Math.min(1, b.t / b.dur), x = b.ax + (b.bx - b.ax) * k, y = b.ay + (b.by - b.ay) * k;
    cut(b.px, b.py, x, y, true);
    trail.push({ x, y, t: 0.28, s: b.s, auto: true }); b.px = x; b.py = y;
    if (k >= 1) autoBlade = null;
  }

  // ---------- Vòng lặp ----------
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    nextWave -= dt * 1000;
    if (nextWave <= 0 && items.length < 7) { spawnWave(); nextWave = 1100 + Math.random() * 1200; }
    idle += dt;
    if (idle > AUTO_AFTER) { autoCd -= dt; if (autoCd <= 0 && !autoBlade) { planAuto(); autoCd = 0.35 + Math.random() * 0.5; } }
    stepAuto(dt);

    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (shake > 0) { shake -= dt; const m = R * 0.25 * shake; ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m); }

    for (let i = splats.length - 1; i >= 0; i--) { // vết nước ép
      const s = splats[i]; s.life -= dt; if (s.life <= 0) { splats.splice(i, 1); continue; }
      ctx.globalAlpha = Math.min(0.45, s.life * 0.3); ctx.fillStyle = s.c;
      ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.rot); ctx.scale(1.3, 0.8);
      ctx.beginPath(); ctx.arc(0, 0, s.r, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
    ctx.globalAlpha = 1;

    for (let i = items.length - 1; i >= 0; i--) {
      const f = items[i];
      if (f.delay > 0) { f.delay -= dt * 1000; continue; }
      f.vy += f.g * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.rot += f.vr * dt;
      if (f.y > H + R * 2 && f.vy > 0) { items.splice(i, 1); continue; }
      if (f.bomb) {
        ctx.save(); ctx.shadowColor = "rgba(255,60,40,.9)"; ctx.shadowBlur = 18 + Math.sin(now / 80) * 8;
        drawEmoji(f.e, f.x, f.y, f.rot * 0.3, f.r); ctx.restore();
        const a = f.rot * 0.3 - 0.8, fx = f.x + Math.cos(a) * f.r * 0.75, fy = f.y + Math.sin(a) * f.r * 0.75; // tia lửa ngòi nổ
        for (let k = 0; k < 2; k++) sparks.push({ x: fx, y: fy, vx: (Math.random() - 0.5) * 160, vy: (Math.random() - 0.8) * 160, life: 0.25, fire: true });
        if (Math.random() < dt * 6) sfx.fuse();
      } else {
        ctx.save(); ctx.shadowColor = "rgba(0,0,0,.4)"; ctx.shadowBlur = 10;
        drawEmoji(f.e, f.x, f.y, f.rot, f.r); ctx.restore();
      }
    }
    for (let i = halves.length - 1; i >= 0; i--) {
      const h = halves[i];
      h.vy += h.g * dt; h.x += h.vx * dt; h.y += h.vy * dt; h.rot += h.vr * dt; h.life -= dt;
      if (h.life <= 0 || h.y > H + R * 2) { halves.splice(i, 1); continue; }
      ctx.globalAlpha = Math.min(1, h.life * 2);
      drawEmoji(h.e, h.x, h.y, h.rot, h.r, h.side); ctx.globalAlpha = 1;
    }
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      d.vy += 700 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.life -= dt;
      if (d.life <= 0) { drops.splice(i, 1); continue; }
      ctx.globalAlpha = Math.min(1, d.life * 1.5); ctx.fillStyle = d.c;
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (let i = rings.length - 1; i >= 0; i--) { // vòng sóng
      const r = rings[i]; r.life -= dt; r.r += (r.big ? R * 9 : R * 6) * dt;
      if (r.life <= 0) { rings.splice(i, 1); continue; }
      ctx.globalAlpha = Math.min(1, r.life * (r.big ? 1.5 : 2.5)); ctx.strokeStyle = r.big ? r.c : "#fff"; ctx.lineWidth = r.big ? 14 : 5;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (let i = sparks.length - 1; i >= 0; i--) { // tia sáng
      const s = sparks[i]; s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.92; s.vy *= 0.92;
      if (s.life <= 0) { sparks.splice(i, 1); continue; }
      ctx.globalAlpha = Math.min(1, s.life * 3); ctx.fillStyle = s.fire ? (Math.random() < 0.5 ? "#ffd23f" : "#ff6a1f") : "#fff";
      const z = s.fire ? 3 : 4; ctx.fillRect(s.x - z / 2, s.y - z / 2, z, z);
    }
    ctx.globalAlpha = 1;
    for (let i = slashes.length - 1; i >= 0; i--) { // vệt sáng chém ngang quả
      const s = slashes[i]; s.life -= dt; if (s.life <= 0) { slashes.splice(i, 1); continue; }
      const k = s.life / 0.22, dx = Math.cos(s.ang) * s.len / 2, dy = Math.sin(s.ang) * s.len / 2;
      const g = ctx.createLinearGradient(s.x - dx, s.y - dy, s.x + dx, s.y + dy);
      g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, `rgba(255,255,255,${k})`); g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.strokeStyle = g; ctx.lineWidth = 3 + 10 * k; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(s.x - dx, s.y - dy); ctx.lineTo(s.x + dx, s.y + dy); ctx.stroke();
    }
    for (let i = trail.length - 1; i >= 0; i--) { trail[i].t -= dt; if (trail[i].t <= 0) trail.splice(i, 1); }
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    for (let i = 1; i < trail.length; i++) { // vệt dao: quầng xanh + lõi trắng
      const a = trail[i - 1], b = trail[i]; if (a.s !== b.s) continue;
      const k = b.t / 0.28;
      ctx.strokeStyle = `rgba(140,215,255,${0.5 * k})`; ctx.lineWidth = 6 + 18 * k;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.strokeStyle = `rgba(255,255,255,${0.95 * k})`; ctx.lineWidth = 2 + 7 * k;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (let i = pops.length - 1; i >= 0; i--) { // chữ nổi
      const p = pops[i]; p.t -= dt; p.y -= 50 * dt;
      if (p.t <= 0) { pops.splice(i, 1); continue; }
      ctx.globalAlpha = Math.min(1, p.t * 2); ctx.font = `900 ${R * p.big}px -apple-system,sans-serif`;
      ctx.lineWidth = 6; ctx.strokeStyle = "rgba(0,0,0,.65)"; ctx.strokeText(p.txt, p.x, p.y);
      ctx.fillStyle = p.big > 0.9 ? "#ffd23f" : "#fff"; ctx.fillText(p.txt, p.x, p.y);
    }
    ctx.globalAlpha = 1;
    if (comboT > 0) { comboT -= dt; if (comboT <= 0) {
      if (combo >= 3) { pops.push({ x: W / 2, y: H * 0.3, t: 1.4, txt: `Tuyệt vời! x${combo}`, big: 1 }); sfx.combo(combo); score += combo; }
      combo = 0; } }
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (score) { // điểm
      ctx.font = `900 ${Math.max(22, R * 0.45)}px -apple-system,sans-serif`; ctx.textAlign = "right"; ctx.textBaseline = "top";
      const t = "🍉 " + score, x = W - 16, y = 12;
      ctx.lineWidth = 5; ctx.strokeStyle = "rgba(0,0,0,.6)"; ctx.strokeText(t, x, y); ctx.fillStyle = "#fff"; ctx.fillText(t, x, y);
    }
    if (flash > 0) { flash -= dt * 2.5; ctx.fillStyle = `rgba(255,255,255,${Math.max(0, flash) * 0.8})`; ctx.fillRect(0, 0, W, H); }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
