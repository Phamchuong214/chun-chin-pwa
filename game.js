// Trò chém hoa quả: hoa quả và bom bay lên trên video, vuốt ngón tay để chém.
// Lâu không ai chém thì lưỡi dao tự động sẽ chém hoa quả (né bom).
// Chỉ là lớp phủ vui chơi, không điều khiển được video.
(() => {
  // e: emoji, c: màu nước ép, f: màu ruột, s: màu hạt, k: màu vỏ ở mặt cắt
  const FRUITS = [
    { e: "🍉", c: "#ff3b4f", f: "#ff5a6b", s: "#2b1a12", k: "#3f9a3a" },
    { e: "🍎", c: "#ffe9a8", f: "#fff3c9", s: "#6b3b16", k: "#e3262e" },
    { e: "🍊", c: "#ff9a1a", f: "#ffb340", s: "#fff0c0", k: "#ff8a00" },
    { e: "🍌", c: "#fff1a0", f: "#fff6c8", s: "#9b7b2a", k: "#ffd23a" },
    { e: "🍍", c: "#ffd93b", f: "#ffe46b", s: "#e0a800", k: "#c98a1a" },
    { e: "🍓", c: "#ff2d55", f: "#ff5a76", s: "#ffe27a", k: "#e01e3c" },
    { e: "🍑", c: "#ffb07a", f: "#ffc89a", s: "#8a3d1a", k: "#ff8a6a" },
    { e: "🥝", c: "#8fd14f", f: "#9ee05a", s: "#1d1d1d", k: "#7a5a2a" },
    { e: "🍇", c: "#a35bd1", f: "#c99be6", s: "#6a2e8e", k: "#7a3aa8" },
    { e: "🍋", c: "#fff35c", f: "#fff58a", s: "#fffbd0", k: "#ffd800" },
    { e: "🥭", c: "#ffae1f", f: "#ffc24d", s: "#e08a00", k: "#7fb33a" },
    { e: "🍐", c: "#e7f0a0", f: "#f6f6c8", s: "#6b4a1a", k: "#b5d34a" },
    { e: "🥥", c: "#ffffff", f: "#ffffff", s: "#e8e8e8", k: "#6b4423" },
    { e: "🍒", c: "#d1123a", f: "#e8355a", s: "#ffd0a0", k: "#a50d2b" }
  ];
  const AUTO_AFTER = 6;      // giây không ai chém -> tự chém
  const BOMB_CHANCE = 0.18;  // tỉ lệ một vật bay lên là bom
  const MAX_PARTICLES = 420; // giới hạn để iPhone chạy mượt

  const cv = document.getElementById("game"), ctx = cv.getContext("2d");
  let W = 0, H = 0, DPR = 1, R = 60;
  const sprites = new Map();
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = W * DPR; cv.height = H * DPR;
    cv.style.width = W + "px"; cv.style.height = H + "px";
    R = Math.max(50, Math.min(W, H) * 0.13);
    sprites.clear();
  }
  window.addEventListener("resize", resize); resize();

  // Ảnh quả vẽ sẵn 1 lần (có viền sáng + bóng), sau đó chỉ cần drawImage -> nhanh hơn nhiều.
  function sprite(e) {
    let s = sprites.get(e); if (s) return s;
    const size = Math.ceil(R * 2.6), c = document.createElement("canvas");
    c.width = c.height = Math.ceil(size * DPR);
    const g = c.getContext("2d"); g.scale(DPR, DPR);
    g.font = `${R * 1.6}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    g.textAlign = "center"; g.textBaseline = "middle";
    const cx = size / 2, cy = size / 2 + R * 0.08;
    g.shadowColor = "rgba(0,0,0,.45)"; g.shadowBlur = R * 0.22; g.shadowOffsetY = R * 0.08;
    g.fillText(e, cx, cy);
    g.shadowColor = "rgba(255,255,255,.9)"; g.shadowBlur = R * 0.12; g.shadowOffsetY = 0;
    g.fillText(e, cx, cy);
    g.shadowColor = "transparent"; g.fillText(e, cx, cy);
    s = { c, size }; sprites.set(e, s); return s;
  }

  // ---------- Âm thanh (Web Audio, không cần file) ----------
  let ac = null, master = null, comp = null, noiseBuf = null;
  try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (_) {} // iOS: không bị nút gạt im lặng tắt tiếng
  function audio() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
      ac = new AC();
      comp = ac.createDynamicsCompressor(); comp.connect(ac.destination);
      master = ac.createGain(); master.gain.value = 0.9; master.connect(comp);
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return ac;
  }
  // Gọi trong mỗi lần chạm: iOS chỉ cho mở/khôi phục âm thanh khi đang có thao tác chạm.
  function unlockAudio() {
    const a = audio(); if (!a) return;
    if (a.state !== "running") a.resume().catch(() => {});
    const b = a.createBuffer(1, 1, 22050), s = a.createBufferSource(); s.buffer = b; s.connect(a.destination); s.start(0);
  }
  ["pointerdown", "touchstart", "touchend", "click"].forEach(ev => window.addEventListener(ev, unlockAudio, { capture: true, passive: true }));
  document.addEventListener("visibilitychange", () => { if (!document.hidden && ac) ac.resume().catch(() => {}); });

  function play(fn) { // nếu âm thanh đang tạm dừng thì khôi phục rồi phát, không bỏ mất tiếng
    const a = audio(); if (!a) return;
    if (a.state === "running") fn(a);
    else a.resume().then(() => { if (a.state === "running") fn(a); }).catch(() => {});
  }
  function noise(dur, type, f0, f1, vol, q = 1, delay = 0) {
    play(a => {
      const t = a.currentTime + delay, src = a.createBufferSource(), fl = a.createBiquadFilter(), g = a.createGain();
      src.buffer = noiseBuf; fl.type = type; fl.Q.value = q;
      fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(fl); fl.connect(g); g.connect(master); src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
    });
  }
  function tone(dur, f0, f1, vol, type = "sine", delay = 0) {
    play(a => {
      const t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
      o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
    });
  }
  let lastSwoosh = 0, lastSlice = 0;
  const sfx = {
    swoosh() { const n = performance.now(); if (n - lastSwoosh < 120) return; lastSwoosh = n;
      noise(0.2, "bandpass", 700 + Math.random() * 300, 4500, 0.4, 0.9); },
    slice() {
      const n = performance.now(), stack = n - lastSlice < 60; lastSlice = n;
      const p = 0.85 + Math.random() * 0.3;
      noise(0.09, "highpass", 4200 * p, 2000, stack ? 0.3 : 0.55);          // tiếng "xoẹt" của dao
      noise(0.28, "lowpass", 1600 * p, 180, stack ? 0.35 : 0.7, 1.5, 0.01); // tiếng "bộp" nước ép
      tone(0.1, 700 * p, 220, 0.22, "triangle");
    },
    combo(n) { [0, 4, 7, 12, 16].slice(0, Math.min(5, n)).forEach((s, i) => { const f = 523 * Math.pow(2, s / 12);
      tone(0.16, f, f, 0.16, "square", i * 0.07); tone(0.16, f * 2, f * 2, 0.06, "sine", i * 0.07); }); },
    boom() {
      noise(1.6, "lowpass", 2500, 50, 1.0, 0.7);
      tone(1.0, 160, 28, 1.0, "sine"); tone(0.5, 90, 40, 0.6, "sawtooth");
      noise(0.35, "highpass", 3000, 600, 0.6);
      noise(0.8, "bandpass", 400, 120, 0.5, 2, 0.12);
    },
    fuse() { noise(0.06, "highpass", 6000, 5000, 0.05); }
  };

  // ---------- Dữ liệu ----------
  const items = [], halves = [], parts = [], splats = [], rings = [], fireballs = [], smokes = [], slashes = [], trail = [], pops = [];
  let score = 0, combo = 0, comboT = 0, last = performance.now(), nextWave = 900;
  let shake = 0, flash = 0, slowmo = 0, idle = 0, autoCd = 0, autoBlade = null, stroke = 0, hue = 190;

  function addPart(p) { if (parts.length < MAX_PARTICLES) parts.push(p); }

  function launch(kind, x, delay) {
    const g = H * 1.05, peak = H * (0.5 + Math.random() * 0.3);
    const base = kind === "bomb" ? { bomb: true, c: "#222" } : FRUITS[Math.floor(Math.random() * FRUITS.length)];
    items.push({ ...base, x, y: H + R * 1.5, vx: (W / 2 - x) * (0.15 + Math.random() * 0.35) + (Math.random() - 0.5) * 60,
      vy: -Math.sqrt(2 * g * peak), g, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 3, delay,
      r: R, blink: Math.random() * 6 });
  }
  function spawnWave() {
    const m = Math.random();
    if (m < 0.14) { const n = 4 + Math.floor(Math.random() * 3); // tràng hoa quả
      for (let i = 0; i < n; i++) launch("fruit", W * (0.15 + 0.7 * i / (n - 1)), i * 110); }
    else { const n = 1 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) launch(Math.random() < BOMB_CHANCE ? "bomb" : "fruit", W * (0.15 + Math.random() * 0.7), i * 220); }
  }

  // ---------- Vẽ ----------
  function drawFruit(f, x, y, rot) {
    const s = sprite(f.e);
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.drawImage(s.c, -s.size / 2, -s.size / 2, s.size, s.size);
    ctx.restore();
  }
  // Nửa quả: ảnh quả bị cắt + mặt cắt có ruột, vỏ và hạt.
  function drawHalf(h) {
    const s = sprite(h.e), r = h.r;
    ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(h.rot);
    ctx.save(); ctx.beginPath(); ctx.rect(h.side < 0 ? -s.size : 0, -s.size, s.size, s.size * 2); ctx.clip();
    ctx.drawImage(s.c, -s.size / 2, -s.size / 2, s.size, s.size); ctx.restore();
    const ex = h.side * r * 0.02, rx = r * 0.2, ry = r * 0.66;
    ctx.fillStyle = h.k; ctx.beginPath(); ctx.ellipse(ex, 0, rx * 1.15, ry * 1.08, 0, 0, Math.PI * 2); ctx.fill();
    const g = ctx.createRadialGradient(ex, 0, 1, ex, 0, ry);
    g.addColorStop(0, "#ffffff"); g.addColorStop(0.25, h.f); g.addColorStop(1, h.c);
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(ex, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = h.s;
    for (let i = 0; i < 5; i++) { const t = (i - 2) / 2.6; ctx.beginPath(); ctx.ellipse(ex + Math.sin(i * 2.1) * rx * 0.35, t * ry * 0.75, rx * 0.14, ry * 0.07, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  function drawBomb(b, now) {
    const r = b.r * 0.72;
    ctx.save(); ctx.translate(b.x, b.y);
    // quầng đỏ nhấp nháy cảnh báo
    const pulse = 0.5 + 0.5 * Math.sin(now / 90 + b.blink);
    const aura = ctx.createRadialGradient(0, 0, r * 0.8, 0, 0, r * 1.9);
    aura.addColorStop(0, `rgba(255,40,30,${0.35 + 0.35 * pulse})`); aura.addColorStop(1, "rgba(255,40,30,0)");
    ctx.fillStyle = aura; ctx.beginPath(); ctx.arc(0, 0, r * 1.9, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(b.rot * 0.25);
    const body = ctx.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.1, 0, 0, r);
    body.addColorStop(0, "#6b6b7a"); body.addColorStop(0.45, "#26262e"); body.addColorStop(1, "#050507");
    ctx.fillStyle = body; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = Math.max(2, r * 0.06); ctx.strokeStyle = "#ff3b30"; ctx.globalAlpha = 0.6 + 0.4 * pulse;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.98, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
    ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.beginPath(); ctx.ellipse(-r * 0.38, -r * 0.42, r * 0.22, r * 0.12, -0.7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#3a3a44"; ctx.fillRect(-r * 0.25, -r * 1.12, r * 0.5, r * 0.26); // nắp
    ctx.strokeStyle = "#c9a36b"; ctx.lineWidth = Math.max(2, r * 0.09); ctx.lineCap = "round"; // ngòi
    const fx = r * 0.45, fy = -r * 1.55;
    ctx.beginPath(); ctx.moveTo(0, -r * 1.1); ctx.quadraticCurveTo(r * 0.05, -r * 1.5, fx, fy); ctx.stroke();
    const sp = ctx.createRadialGradient(fx, fy, 0, fx, fy, r * 0.45); // tia lửa
    sp.addColorStop(0, "#ffffff"); sp.addColorStop(0.3, "#ffe14d"); sp.addColorStop(0.7, "rgba(255,120,0,.6)"); sp.addColorStop(1, "rgba(255,80,0,0)");
    ctx.fillStyle = sp; ctx.beginPath(); ctx.arc(fx, fy, r * (0.35 + 0.15 * Math.random()), 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    const a = b.rot * 0.25, wx = b.x + Math.cos(a) * fx - Math.sin(a) * fy, wy = b.y + Math.sin(a) * fx + Math.cos(a) * fy;
    for (let k = 0; k < 2; k++) addPart({ t: "spark", x: wx, y: wy, vx: (Math.random() - 0.5) * 220, vy: (Math.random() - 0.7) * 220, life: 0.3, max: 0.3, fire: true });
  }
  function star(x, y, r, rot) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.beginPath();
    for (let i = 0; i < 8; i++) { const rr = i % 2 ? r * 0.35 : r, a = i * Math.PI / 4; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    ctx.closePath(); ctx.fill(); ctx.restore();
  }

  function segDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }

  // ---------- Chém ----------
  function slice(f, ang, auto) {
    if (f.bomb) return explode(f);
    const nx = -Math.sin(ang), ny = Math.cos(ang);
    [-1, 1].forEach(s => halves.push({ ...f, rot: ang + Math.PI / 2, vr: s * (2 + Math.random() * 3),
      vx: f.vx * 0.4 + nx * s * 170, vy: Math.min(f.vy * 0.3, 0) + ny * s * 170 - 160, side: s, life: 2 }));
    for (let i = 0; i < 26; i++) { const a = Math.random() * Math.PI * 2, v = 120 + Math.random() * 420;
      addPart({ t: "drop", x: f.x, y: f.y, vx: Math.cos(a) * v + Math.cos(ang) * 120, vy: Math.sin(a) * v - 120, r: R * (0.04 + Math.random() * 0.07), c: f.c, life: 0.9, max: 0.9 }); }
    for (let i = 0; i < 8; i++) { const a = Math.random() * Math.PI * 2, v = 200 + Math.random() * 300;
      addPart({ t: "star", x: f.x, y: f.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: R * (0.08 + Math.random() * 0.08), rot: Math.random() * 3, life: 0.5, max: 0.5 }); }
    splats.push({ x: f.x, y: f.y, r: R * (0.6 + Math.random() * 0.3), c: f.c, life: 2.5, seed: Math.random() * 100 });
    rings.push({ x: f.x, y: f.y, r: R * 0.5, life: 0.35, max: 0.35, c: "#fff", w: 6, grow: 7 });
    slashes.push({ x: f.x, y: f.y, ang, len: R * 4, life: 0.25 });
    score++; combo++; comboT = 0.45;
    pops.push({ x: f.x, y: f.y - R, t: 0.9, max: 0.9, txt: "+1", big: 0.6 });
    sfx.slice();
    if (!auto) idle = 0;
  }

  function explode(b) {
    sfx.boom(); shake = 0.7; flash = 1; slowmo = 0.45;
    fireballs.push({ x: b.x, y: b.y, r: R * 0.4, life: 0.7, max: 0.7 });
    for (let i = 0; i < 8; i++) { const a = Math.random() * Math.PI * 2, d = R * 0.6 * Math.random();
      fireballs.push({ x: b.x + Math.cos(a) * d, y: b.y + Math.sin(a) * d, r: R * 0.2, life: 0.5 + Math.random() * 0.3, max: 0.8 }); }
    for (let i = 0; i < 14; i++) { const a = Math.random() * Math.PI * 2, v = 60 + Math.random() * 160;
      smokes.push({ x: b.x, y: b.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, r: R * (0.3 + Math.random() * 0.3), life: 1.6, max: 1.6 }); }
    for (let i = 0; i < 50; i++) { const a = Math.random() * Math.PI * 2, v = 300 + Math.random() * 700;
      addPart({ t: "spark", x: b.x, y: b.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.7, max: 0.7, fire: true, big: true }); }
    for (let i = 0; i < 12; i++) { const a = Math.random() * Math.PI * 2, v = 250 + Math.random() * 400;
      addPart({ t: "drop", x: b.x, y: b.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 200, r: R * 0.09, c: "#1a1a1a", life: 1.2, max: 1.2 }); }
    rings.push({ x: b.x, y: b.y, r: R * 0.6, life: 0.6, max: 0.6, c: "#ffe066", w: 16, grow: 14 });
    rings.push({ x: b.x, y: b.y, r: R * 0.3, life: 0.45, max: 0.45, c: "#ffffff", w: 8, grow: 20 });
    for (let i = items.length - 1; i >= 0; i--) { const f = items[i]; // sóng nổ làm vỡ mọi quả đang bay
      if (f.delay <= 0 && !f.bomb) { items.splice(i, 1);
        for (let k = 0; k < 10; k++) { const a = Math.random() * Math.PI * 2, v = 100 + Math.random() * 300;
          addPart({ t: "drop", x: f.x, y: f.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: R * 0.06, c: f.c, life: 0.8, max: 0.8 }); } } }
    pops.push({ x: W / 2, y: H * 0.4, t: 1.6, max: 1.6, txt: "BÙM! 💥", big: 1.4, gold: true });
    score = Math.max(0, score - 5); combo = 0;
  }

  function cut(ax, ay, bx, by, auto) {
    const ang = Math.atan2(by - ay, bx - ax);
    // Tìm hết vật bị trúng trước, rồi mới chém (bom nổ sẽ xoá các quả khác khỏi danh sách)
    const hits = items.filter(f => f.delay <= 0 && segDist(f.x, f.y, ax, ay, bx, by) < (f.bomb ? f.r * 0.95 : f.r * 0.85));
    hits.sort((a, b) => (b.bomb ? 1 : 0) - (a.bomb ? 1 : 0) || 0);
    for (const f of hits) { const i = items.indexOf(f); if (i < 0) continue; items.splice(i, 1); slice(f, ang, auto); }
  }

  // ---------- Vuốt tay (app.js gọi qua lớp chặn) ----------
  let lastPt = null;
  window.FruitGame = {
    start(x, y) { hitVehicles(x - 1, y, x + 1, y); stroke++; lastPt = { x, y }; trail.push({ x, y, t: 0.3, s: stroke }); idle = 0; autoBlade = null; unlockAudio(); },
    move(x, y) {
      if (!lastPt) { lastPt = { x, y }; return; }
      const d = Math.hypot(x - lastPt.x, y - lastPt.y);
      if (d < 2) return;
      if (d > 18) sfx.swoosh();
      cut(lastPt.x, lastPt.y, x, y, false); hitVehicles(lastPt.x, lastPt.y, x, y);
      trail.push({ x, y, t: 0.3, s: stroke }); lastPt = { x, y }; idle = 0;
    },
    end() { lastPt = null; },
    get _debug() { return { items, launch: (k, x) => launch(k, x, 0), vehicles, spawnVehicle: () => spawnVehicle() }; }
  };

  // ---------- Chém tự động ----------
  function planAuto() {
    const cands = items.filter(f => f.delay <= 0 && !f.bomb && f.y < H * 0.75 && f.y > R && f.x > R && f.x < W - R);
    if (!cands.length) return;
    const f = cands[Math.floor(Math.random() * cands.length)];
    for (let k = 0; k < 8; k++) {
      const ang = (Math.random() - 0.5) * 1.4 + (Math.random() < 0.5 ? 0 : Math.PI);
      const L = R * 4.5, dx = Math.cos(ang) * L, dy = Math.sin(ang) * L;
      const ax = f.x - dx / 2, ay = f.y - dy / 2, bx = f.x + dx / 2, by = f.y + dy / 2;
      if (!items.some(b => b.bomb && b.delay <= 0 && segDist(b.x, b.y, ax, ay, bx, by) < b.r * 1.8)) {
        autoBlade = { ax, ay, bx, by, t: 0, dur: 0.15, s: ++stroke, px: ax, py: ay }; sfx.swoosh(); return; }
    }
  }
  function stepAuto(dt) {
    if (!autoBlade) return;
    const b = autoBlade; b.t += dt;
    const k = Math.min(1, b.t / b.dur), x = b.ax + (b.bx - b.ax) * k, y = b.ay + (b.by - b.ay) * k;
    cut(b.px, b.py, x, y, true);
    trail.push({ x, y, t: 0.3, s: b.s }); b.px = x; b.py = y;
    if (k >= 1) autoBlade = null;
  }

  // Vệt dao: dải thon nhọn ở đuôi, to ở đầu, có quầng màu đổi dần theo combo.
  function drawTrail() {
    let seg = [];
    const flush = () => {
      if (seg.length < 2) { seg = []; return; }
      const L = [], Rr = [];
      for (let i = 0; i < seg.length; i++) {
        const p = seg[i], q = seg[Math.min(i + 1, seg.length - 1)], o = seg[Math.max(i - 1, 0)];
        const a = Math.atan2(q.y - o.y, q.x - o.x), k = p.t / 0.3, w = (2 + R * 0.16 * (i / (seg.length - 1))) * k;
        L.push([p.x - Math.sin(a) * w, p.y + Math.cos(a) * w]); Rr.push([p.x + Math.sin(a) * w, p.y - Math.cos(a) * w]);
      }
      const path = () => { ctx.beginPath(); L.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
        for (let i = Rr.length - 1; i >= 0; i--) ctx.lineTo(Rr[i][0], Rr[i][1]); ctx.closePath(); };
      ctx.save();
      ctx.shadowColor = `hsl(${hue},100%,60%)`; ctx.shadowBlur = R * 0.35;
      ctx.fillStyle = `hsla(${hue},100%,70%,.85)`; path(); ctx.fill();
      ctx.restore();
      ctx.save(); ctx.translate(0, 0); ctx.fillStyle = "#fff"; ctx.globalAlpha = 0.95;
      const s = 0.45; ctx.beginPath();
      L.forEach(([x, y], i) => { const [rx, ry] = Rr[i]; const mx = (x + rx) / 2, my = (y + ry) / 2;
        const px = mx + (x - mx) * s, py = my + (y - my) * s; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
      for (let i = Rr.length - 1; i >= 0; i--) { const [x, y] = L[i], [rx, ry] = Rr[i]; const mx = (x + rx) / 2, my = (y + ry) / 2;
        ctx.lineTo(mx + (rx - mx) * s, my + (ry - my) * s); }
      ctx.closePath(); ctx.fill(); ctx.restore();
      seg = [];
    };
    for (let i = 0; i < trail.length; i++) { if (seg.length && seg[seg.length - 1].s !== trail[i].s) flush(); seg.push(trail[i]); }
    flush();
  }

  // ---------- Xe cộ chạy qua màn hình (ô tô, xe buýt, cứu thương, cứu hoả, máy cày, tàu hoả, máy bay, trực thăng) ----------
  // Emoji xe mặc định quay đầu sang TRÁI; máy bay ✈️ chĩa lên góc phải (-45°).
  const VEHICLES = [
    { e: "🚗", kind: "car", ground: true },
    { e: "🚙", kind: "car", ground: true },
    { e: "🚌", kind: "bus", ground: true },
    { e: "🚑", kind: "ambulance", ground: true },
    { e: "🚒", kind: "fire", ground: true },
    { e: "🚜", kind: "tractor", ground: true },
    { e: "🚂", kind: "train", ground: true },
    { e: "✈️", kind: "plane", ground: false, base: -Math.PI / 4 },
    { e: "🚁", kind: "heli", ground: false }
  ];
  const VEH_FIRST = 6, VEH_MIN = 10, VEH_MAX = 20; // giây: lần đầu, khoảng cách ngẫu nhiên giữa các xe
  const vehicles = [], vSprites = new Map();
  let vehT = VEH_FIRST, vehBus = null;

  function vSprite(e) {
    const key = e + "|" + R; let s = vSprites.get(key); if (s) return s;
    const size = Math.ceil(R * 3.4), c = document.createElement("canvas");
    c.width = c.height = Math.ceil(size * DPR);
    const g = c.getContext("2d"); g.scale(DPR, DPR);
    g.font = `${R * 2.3}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    g.textAlign = "center"; g.textBaseline = "middle";
    g.shadowColor = "rgba(0,0,0,.45)"; g.shadowBlur = R * 0.25; g.shadowOffsetY = R * 0.1;
    g.fillText(e, size / 2, size / 2);
    g.shadowColor = "rgba(255,255,255,.95)"; g.shadowBlur = R * 0.14; g.shadowOffsetY = 0; g.fillText(e, size / 2, size / 2);
    s = { c, size }; vSprites.set(key, s); return s;
  }

  // Đường âm riêng cho xe, to hơn tiếng chém.
  function vbus() {
    const a = audio(); if (!a) return null;
    if (!vehBus) { vehBus = a.createGain(); vehBus.gain.value = 1.6; vehBus.connect(comp); }
    return vehBus;
  }
  function vOut(a, v) { // mỗi xe có 1 nút âm lượng + cân bằng trái/phải theo vị trí
    const g = a.createGain(); g.gain.value = 0.0001;
    let out = g;
    if (a.createStereoPanner) { const p = a.createStereoPanner(); g.connect(p); p.connect(vbus()); v.pan = p; }
    else g.connect(vbus());
    v.vol = g; return out;
  }
  function osc(a, type, f, dest, t0) { const o = a.createOscillator(); o.type = type; o.frequency.value = f; if (dest) o.connect(dest); o.start(t0); return o; }
  function nsrc(a, dest, t0) { const s = a.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.connect(dest); s.start(t0, Math.random()); return s; }
  function filt(a, type, f, q, dest) { const fl = a.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q || 1; fl.connect(dest); return fl; }

  // Tiếng động cơ chạy liên tục khi xe trên màn hình
  function startEngine(v) {
    play(a => {
      if (v.done) return;
      const t = a.currentTime, out = vOut(a, v), nodes = v.nodes = [];
      const lfoTo = (param, rate, depth, type = "sine") => { const l = osc(a, type, rate, null, t); const d = a.createGain(); d.gain.value = depth; l.connect(d); d.connect(param); nodes.push(l); };
      if (v.kind === "car" || v.kind === "bus") {
        const lp = filt(a, "lowpass", v.kind === "bus" ? 300 : 420, 2, out);
        const eg = a.createGain(); eg.gain.value = 0.5; eg.connect(lp);
        const o = osc(a, "sawtooth", v.kind === "bus" ? 42 : 58, eg, t); nodes.push(o);
        lfoTo(o.frequency, 0.7, 6);
        nodes.push(nsrc(a, filt(a, "bandpass", 200, 1, (() => { const g = a.createGain(); g.gain.value = 0.25; g.connect(out); return g; })()), t));
      } else if (v.kind === "tractor") { // tiếng "pạch pạch pạch" của máy cày
        const lp = filt(a, "lowpass", 380, 3, out);
        const am = a.createGain(); am.gain.value = 0.35; am.connect(lp);
        nodes.push(osc(a, "square", 38, am, t));
        lfoTo(am.gain, 9, 0.35, "square");
      } else if (v.kind === "ambulance" || v.kind === "fire") { // còi hụ
        const g = a.createGain(); g.gain.value = 0.45; g.connect(out);
        const o = osc(a, v.kind === "fire" ? "sawtooth" : "square", 760, filt(a, "lowpass", 2200, 1, g), t); nodes.push(o);
        if (v.kind === "fire") lfoTo(o.frequency, 0.45, 330, "triangle"); // hú lên xuống
        else lfoTo(o.frequency, 1.4, 150, "square");                       // "tò te tò te"
        const lp = filt(a, "lowpass", 400, 2, out); const eg = a.createGain(); eg.gain.value = 0.3; eg.connect(lp);
        nodes.push(osc(a, "sawtooth", 50, eg, t));
      } else if (v.kind === "train") { // xình xịch
        const bp = filt(a, "bandpass", 900, 1.2, out);
        const am = a.createGain(); am.gain.value = 0.45; am.connect(bp);
        nodes.push(nsrc(a, am, t));
        lfoTo(am.gain, 4, 0.45, "sawtooth");
        const lp = filt(a, "lowpass", 160, 2, out); const rg = a.createGain(); rg.gain.value = 0.4; rg.connect(lp);
        nodes.push(osc(a, "square", 30, rg, t)); lfoTo(rg.gain, 8, 0.25, "square");
      } else if (v.kind === "plane") { // phản lực ù ù
        const lp = filt(a, "lowpass", 900, 0.7, out); const g1 = a.createGain(); g1.gain.value = 0.9; g1.connect(lp);
        nodes.push(nsrc(a, g1, t));
        const hp = filt(a, "bandpass", 3500, 2, out); const g2 = a.createGain(); g2.gain.value = 0.18; g2.connect(hp);
        nodes.push(nsrc(a, g2, t));
        const g3 = a.createGain(); g3.gain.value = 0.3; g3.connect(out); nodes.push(osc(a, "sine", 75, g3, t));
        v.planeFilter = lp;
      } else if (v.kind === "heli") { // phành phạch
        const bp = filt(a, "lowpass", 500, 1, out);
        const am = a.createGain(); am.gain.value = 0.6; am.connect(bp);
        nodes.push(nsrc(a, am, t)); lfoTo(am.gain, 13, 0.6, "square");
      }
    });
  }
  function stopEngine(v) {
    v.done = true;
    if (!v.vol || !ac) return;
    const t = ac.currentTime;
    v.vol.gain.cancelScheduledValues(t); v.vol.gain.setTargetAtTime(0.0001, t, 0.15);
    (v.nodes || []).forEach(n => { try { n.stop(t + 0.8); } catch (_) {} });
  }

  // Còi đặc trưng của từng loại xe
  function honk(v) {
    play(a => {
      const t = a.currentTime, out = a.createGain(); out.gain.value = 1;
      if (v.pan && a.createStereoPanner) { const p = a.createStereoPanner(); p.pan.value = v.pan.pan.value; out.connect(p); p.connect(vbus()); } else out.connect(vbus());
      const beep = (freqs, start, dur, type = "square", vol = 0.5, cut = 2500) => {
        const g = a.createGain(), lp = filt(a, "lowpass", cut, 1, out); g.connect(lp);
        g.gain.setValueAtTime(0.0001, t + start); g.gain.exponentialRampToValueAtTime(vol, t + start + 0.02);
        g.gain.setValueAtTime(vol, t + start + dur - 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + start + dur);
        freqs.forEach(f => { const o = osc(a, type, f, g, t + start); o.stop(t + start + dur + 0.05); });
      };
      const whistle = (freqs, start, dur) => {
        const g = a.createGain(); g.connect(out);
        g.gain.setValueAtTime(0.0001, t + start); g.gain.exponentialRampToValueAtTime(0.45, t + start + 0.08);
        g.gain.setValueAtTime(0.45, t + start + dur - 0.15); g.gain.exponentialRampToValueAtTime(0.0001, t + start + dur);
        freqs.forEach(f => { const o = osc(a, "sine", f, g, t + start); const l = osc(a, "sine", 6, null, t + start); const d = a.createGain(); d.gain.value = f * 0.012; l.connect(d); d.connect(o.frequency); o.stop(t + start + dur + 0.05); l.stop(t + start + dur + 0.05); });
        const n = nsrc(a, filt(a, "bandpass", freqs[0] * 2, 3, (() => { const h = a.createGain(); h.gain.value = 0.08; h.connect(g); return h; })()), t + start); n.stop(t + start + dur);
      };
      switch (v.kind) {
        case "car": beep([392, 494], 0, 0.18); beep([392, 494], 0.26, 0.4); break;                   // bíp bíp
        case "bus": beep([233, 294, 349], 0, 0.7, "sawtooth", 0.45, 1500); break;                    // bừ...ừ
        case "tractor": beep([196, 247], 0, 0.3, "square", 0.5, 1200); beep([196, 247], 0.4, 0.55, "square", 0.5, 1200); break;
        case "ambulance": case "fire": beep([523, 659], 0, 0.15); beep([523, 659], 0.2, 0.15); beep([523, 659], 0.4, 0.35); break;
        case "train": whistle([587, 740, 880], 0, 0.9); whistle([587, 740, 880], 1.05, 1.4); break; // tu...tuuu
        case "plane": whistle([330, 415], 0, 1.2); break;
        case "heli": beep([880], 0, 0.12, "sine", 0.35); beep([880], 0.2, 0.12, "sine", 0.35); break;
      }
    });
  }

  function honkNow(v) {
    honk(v); v.bump = 0.3;
    pops.push({ x: v.x, y: v.y - R * 1.4, t: 0.9, max: 0.9, txt: v.kind === "train" ? "Tu tuuu!" : (v.kind === "ambulance" || v.kind === "fire") ? "Tò te!" : v.kind === "plane" ? "Ù ù!" : "Bíp bíp!", big: 0.55 });
  }

  function spawnVehicle() {
    const d = VEHICLES[Math.floor(Math.random() * VEHICLES.length)];
    const v = { ...d, t: 0, honks: [] };
    const fromLeft = Math.random() < 0.5;
    let ang;
    if (d.ground) ang = (fromLeft ? 0 : Math.PI) + (Math.random() - 0.5) * 0.5;   // ngang, hơi dốc
    else ang = Math.random() * Math.PI * 2;                                       // bay mọi hướng
    // điểm xuất phát ngoài mép màn hình, đi xuyên qua một điểm ngẫu nhiên giữa màn hình
    const cx = W * (0.25 + Math.random() * 0.5), cy = H * (d.ground ? 0.35 + Math.random() * 0.45 : 0.2 + Math.random() * 0.6);
    const dist = Math.hypot(W, H) * 0.65 + R * 3;
    v.x = cx - Math.cos(ang) * dist; v.y = cy - Math.sin(ang) * dist;
    const speed = Math.hypot(W, H) / (d.kind === "plane" ? 3.5 : d.kind === "tractor" ? 8 : 5.5);
    v.vx = Math.cos(ang) * speed; v.vy = Math.sin(ang) * speed; v.ang = ang; v.life = (dist * 2) / speed;
    // tàu hoả kéo thêm toa
    if (d.kind === "train") v.cars = 3;
    // còi 1–2 lần khi đang ở trong màn hình
    const n = 1 + (Math.random() < 0.6 ? 1 : 0);
    for (let i = 0; i < n; i++) v.honks.push(v.life * (0.3 + 0.35 * i + Math.random() * 0.1));
    vehicles.push(v); startEngine(v);
  }

  function updateVehicles(dt, now) {
    vehT -= dt;
    if (vehT <= 0) { spawnVehicle(); vehT = VEH_MIN + Math.random() * (VEH_MAX - VEH_MIN); }
    for (let i = vehicles.length - 1; i >= 0; i--) {
      const v = vehicles[i];
      v.t += dt; v.x += v.vx * dt; v.y += v.vy * dt;
      if (v.t >= v.life) { stopEngine(v); vehicles.splice(i, 1); continue; }
      while (v.honks.length && v.t >= v.honks[0]) { v.honks.shift(); honkNow(v); }
      // âm lượng to dần khi vào màn hình, nhỏ dần khi ra; trái/phải theo vị trí
      if (v.vol && ac) {
        const inside = Math.max(0, 1 - Math.max(0, Math.abs(v.x - W / 2) - W / 2) / (W * 0.4)) * Math.max(0, 1 - Math.max(0, Math.abs(v.y - H / 2) - H / 2) / (H * 0.5));
        v.vol.gain.setTargetAtTime(Math.max(0.0001, 0.9 * inside), ac.currentTime, 0.1);
        if (v.pan) v.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, (v.x / W) * 2 - 1)), ac.currentTime, 0.1);
        if (v.planeFilter) v.planeFilter.frequency.setTargetAtTime(500 + 1200 * inside, ac.currentTime, 0.2);
      }
      drawVehicle(v, now);
    }
  }

  function drawVehicle(v, now) {
    const flip = Math.cos(v.ang) > 0; // đi sang phải thì lật hình
    const bob = v.ground ? Math.sin(now / 90) * R * 0.04 : Math.sin(now / 300) * R * 0.1;
    const bump = v.bump > 0 ? (v.bump -= 1 / 60, Math.sin(v.bump * 40) * R * 0.08) : 0;
    const one = (e, x, y) => {
      const s = vSprite(e);
      ctx.save(); ctx.translate(x, y + bob + bump);
      if (v.base !== undefined) ctx.rotate(v.ang - v.base);         // máy bay quay mũi theo hướng bay
      else if (!v.ground) { if (flip) ctx.scale(-1, 1); }                  // trực thăng: chỉ quay trái/phải
      else { if (flip) ctx.scale(-1, 1); ctx.rotate(flip ? -v.ang : v.ang - Math.PI); } // xe: nghiêng theo dốc
      ctx.drawImage(s.c, -s.size / 2, -s.size / 2, s.size, s.size); ctx.restore();
    };
    const gap = R * 2.1, bx = -Math.cos(v.ang) * gap, by = -Math.sin(v.ang) * gap;
    for (let k = v.cars || 0; k >= 1; k--) one("🚃", v.x + bx * k, v.y + by * k);
    one(v.e, v.x, v.y);
    // khói / bụi phía sau
    if (Math.random() < 0.5) {
      const tx = v.x - Math.cos(v.ang) * R * (1.1 + (v.cars || 0) * 2.1), ty = v.y - Math.sin(v.ang) * R * (1.1 + (v.cars || 0) * 2.1) + (v.ground ? R * 0.5 : 0);
      if (v.kind === "train") smokes.push({ x: v.x + Math.cos(v.ang) * R * 0.3, y: v.y - R * 1.0, vx: -v.vx * 0.1, vy: -60, r: R * 0.25, life: 1.2, max: 1.2, light: true });
      else if (v.ground) smokes.push({ x: tx, y: ty, vx: -v.vx * 0.05, vy: -20, r: R * 0.15, life: 0.8, max: 0.8, light: true });
      else if (v.kind === "plane") smokes.push({ x: tx, y: ty, vx: 0, vy: 0, r: R * 0.12, life: 1.4, max: 1.4, light: true, white: true });
    }
  }

  // Chạm/vuốt trúng xe thì xe bấm còi
  function hitVehicles(ax, ay, bx, by) {
    for (const v of vehicles) {
      if ((v.hitCd || 0) > performance.now()) continue;
      if (segDist(v.x, v.y, ax, ay, bx, by) < R * 1.2) { v.hitCd = performance.now() + 900; honkNow(v); }
    }
  }

  // ---------- Vòng lặp ----------
  function frame(now) {
    let dt = Math.min(0.05, (now - last) / 1000); last = now;
    const realDt = dt;
    if (slowmo > 0) { slowmo -= realDt; dt *= 0.35; } // chậm lại khi bom nổ
    nextWave -= dt * 1000;
    if (nextWave <= 0 && items.length < 7) { spawnWave(); nextWave = 1100 + Math.random() * 1200; }
    idle += realDt;
    if (idle > AUTO_AFTER) { autoCd -= realDt; if (autoCd <= 0 && !autoBlade) { planAuto(); autoCd = 0.35 + Math.random() * 0.5; } }
    stepAuto(realDt);
    hue = (hue + realDt * 40 + (combo > 1 ? realDt * 200 : 0)) % 360;

    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (shake > 0) { shake -= realDt; const m = R * 0.35 * shake; ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m); }

    for (let i = splats.length - 1; i >= 0; i--) { // vết nước ép loang
      const s = splats[i]; s.life -= realDt; if (s.life <= 0) { splats.splice(i, 1); continue; }
      ctx.globalAlpha = Math.min(0.5, s.life * 0.3); ctx.fillStyle = s.c;
      for (let k = 0; k < 7; k++) { const a = s.seed + k * 0.9, d = s.r * (k ? 0.55 + 0.2 * Math.sin(s.seed * k) : 0);
        ctx.beginPath(); ctx.arc(s.x + Math.cos(a) * d, s.y + Math.sin(a) * d, s.r * (k ? 0.28 + 0.1 * Math.cos(k * s.seed) : 0.6), 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.globalAlpha = 1;

    for (let i = smokes.length - 1; i >= 0; i--) { // khói
      const s = smokes[i]; s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.97; s.vy = s.vy * 0.97 - 20 * dt; s.r += R * 0.6 * dt;
      if (s.life <= 0) { smokes.splice(i, 1); continue; }
      ctx.globalAlpha = (s.light ? 0.3 : 0.45) * s.life / s.max; ctx.fillStyle = s.white ? "#ffffff" : s.light ? "#d8d8d8" : "#3a3a3a"; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    updateVehicles(realDt, now);

    for (let i = items.length - 1; i >= 0; i--) {
      const f = items[i];
      if (f.delay > 0) { f.delay -= dt * 1000; continue; }
      f.vy += f.g * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.rot += f.vr * dt;
      if (f.y > H + R * 2 && f.vy > 0) { items.splice(i, 1); continue; }
      if (f.bomb) { drawBomb(f, now); if (Math.random() < realDt * 5) sfx.fuse(); }
      else drawFruit(f, f.x, f.y, f.rot);
    }
    for (let i = halves.length - 1; i >= 0; i--) {
      const h = halves[i];
      h.vy += h.g * dt; h.x += h.vx * dt; h.y += h.vy * dt; h.rot += h.vr * dt; h.life -= dt;
      if (h.life <= 0 || h.y > H + R * 2) { halves.splice(i, 1); continue; }
      ctx.globalAlpha = Math.min(1, h.life * 2); drawHalf(h); ctx.globalAlpha = 1;
    }

    for (let i = fireballs.length - 1; i >= 0; i--) { // cầu lửa
      const f = fireballs[i]; f.life -= dt; f.r += R * 5 * dt * (f.life / f.max + 0.2);
      if (f.life <= 0) { fireballs.splice(i, 1); continue; }
      const k = f.life / f.max, g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
      g.addColorStop(0, `rgba(255,255,230,${k})`); g.addColorStop(0.3, `rgba(255,210,60,${k})`);
      g.addColorStop(0.65, `rgba(255,90,20,${k * 0.8})`); g.addColorStop(1, "rgba(120,20,0,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
    }

    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]; p.life -= dt;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      const k = p.life / p.max;
      if (p.t === "drop") { // giọt nước ép có đuôi
        p.vy += 900 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        ctx.globalAlpha = Math.min(1, k * 1.6); ctx.strokeStyle = p.c; ctx.lineCap = "round"; ctx.lineWidth = p.r * 2;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.025, p.y - p.vy * 0.025); ctx.stroke();
        ctx.fillStyle = "rgba(255,255,255,.7)"; ctx.beginPath(); ctx.arc(p.x - p.r * 0.3, p.y - p.r * 0.3, p.r * 0.35, 0, Math.PI * 2); ctx.fill();
      } else if (p.t === "star") {
        p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.9; p.vy *= 0.9; p.rot += dt * 8;
        ctx.globalAlpha = k; ctx.fillStyle = "#fffbe0"; star(p.x, p.y, p.r * (0.5 + k), p.rot);
      } else { // tia lửa
        p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.93; p.vy = p.vy * 0.93 + 200 * dt;
        ctx.globalAlpha = Math.min(1, k * 2);
        ctx.strokeStyle = p.fire ? (Math.random() < 0.5 ? "#ffe14d" : "#ff7a1a") : "#fff";
        ctx.lineWidth = p.big ? 4 : 2.5; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    for (let i = rings.length - 1; i >= 0; i--) { // sóng tròn
      const r = rings[i]; r.life -= dt; r.r += R * r.grow * dt;
      if (r.life <= 0) { rings.splice(i, 1); continue; }
      ctx.globalAlpha = r.life / r.max; ctx.strokeStyle = r.c; ctx.lineWidth = r.w * (r.life / r.max) + 1;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;

    for (let i = slashes.length - 1; i >= 0; i--) { // tia chém sáng xuyên qua quả
      const s = slashes[i]; s.life -= realDt; if (s.life <= 0) { slashes.splice(i, 1); continue; }
      const k = s.life / 0.25, dx = Math.cos(s.ang) * s.len / 2, dy = Math.sin(s.ang) * s.len / 2;
      const g = ctx.createLinearGradient(s.x - dx, s.y - dy, s.x + dx, s.y + dy);
      g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, `rgba(255,255,255,${k})`); g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.strokeStyle = g; ctx.lineWidth = 2 + 12 * k; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(s.x - dx, s.y - dy); ctx.lineTo(s.x + dx, s.y + dy); ctx.stroke();
    }

    for (let i = trail.length - 1; i >= 0; i--) { trail[i].t -= realDt; if (trail[i].t <= 0) trail.splice(i, 1); }
    drawTrail();

    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (let i = pops.length - 1; i >= 0; i--) { // chữ nổi, phóng to rồi thu lại
      const p = pops[i]; p.t -= realDt; p.y -= 45 * realDt;
      if (p.t <= 0) { pops.splice(i, 1); continue; }
      const age = p.max - p.t, sc = age < 0.15 ? 0.4 + age / 0.15 * 0.9 : Math.max(1, 1.3 - (age - 0.15) * 2);
      ctx.save(); ctx.translate(p.x, p.y); ctx.scale(sc, sc);
      ctx.globalAlpha = Math.min(1, p.t * 2.5); ctx.font = `900 ${R * p.big}px -apple-system,"Arial Rounded MT Bold",sans-serif`;
      ctx.lineJoin = "round"; ctx.lineWidth = R * 0.12; ctx.strokeStyle = "rgba(0,0,0,.7)"; ctx.strokeText(p.txt, 0, 0);
      if (p.gold) { const g = ctx.createLinearGradient(0, -R * p.big / 2, 0, R * p.big / 2); g.addColorStop(0, "#fff7b0"); g.addColorStop(0.5, "#ffd23f"); g.addColorStop(1, "#ff8a00"); ctx.fillStyle = g; }
      else ctx.fillStyle = "#fff";
      ctx.fillText(p.txt, 0, 0); ctx.restore();
    }
    if (comboT > 0) { comboT -= realDt; if (comboT <= 0) {
      if (combo >= 3) { pops.push({ x: W / 2, y: H * 0.3, t: 1.4, max: 1.4, txt: `Tuyệt vời! x${combo}`, big: 1, gold: true }); sfx.combo(combo); score += combo;
        for (let i = 0; i < 24; i++) { const a = Math.random() * Math.PI * 2, v = 200 + Math.random() * 400;
          addPart({ t: "star", x: W / 2, y: H * 0.3, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: R * 0.12, rot: 0, life: 0.8, max: 0.8 }); } }
      combo = 0; } }

    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (score) { // bảng điểm
      const fs = Math.max(22, R * 0.42), t = String(score);
      ctx.font = `900 ${fs}px -apple-system,sans-serif`; const tw = ctx.measureText(t).width;
      const w = tw + fs * 2.2, h = fs * 1.5, x = W - w - 14, y = 12;
      ctx.fillStyle = "rgba(0,0,0,.45)"; ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, y, w, h, h / 2); else ctx.rect(x, y, w, h); ctx.fill();
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.font = `${fs}px "Apple Color Emoji","Segoe UI Emoji",sans-serif`; ctx.fillText("🍉", x + fs * 0.4, y + h / 2 + 1);
      ctx.font = `900 ${fs}px -apple-system,sans-serif`; ctx.fillStyle = "#fff"; ctx.fillText(t, x + fs * 1.7, y + h / 2 + 1);
    }
    if (flash > 0) { flash -= realDt * 2.5; ctx.fillStyle = `rgba(255,250,230,${Math.max(0, flash) * 0.85})`; ctx.fillRect(0, 0, W, H); }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
