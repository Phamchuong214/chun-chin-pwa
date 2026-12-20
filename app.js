(() => {
  const cfg = Object.assign({ query: "chun chin", titleFilter: "", shuffle: true, youtubeApiKey: "" }, window.APP_CONFIG || {});
  let queue = [], idx = -1, player = null, watchdog = null, unlocked = false;

  // ---- Chặn mọi thao tác điều khiển ----
  ["contextmenu", "dblclick", "wheel", "touchmove", "gesturestart", "dragstart", "selectstart"].forEach(ev =>
    document.addEventListener(ev, e => e.preventDefault(), { passive: false }));
  document.addEventListener("keydown", e => { e.preventDefault(); e.stopPropagation(); }, true);

  const isIOS = /[?&]ios=1/.test(location.search) || /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const DEBUG = /[?&]debug=1/.test(location.search);
  const dbgEl = document.getElementById("dbg");
  const log = (...a) => { if (!DEBUG) return; dbgEl.style.display = "block";
    dbgEl.textContent = (new Date().toLocaleTimeString() + " " + a.join(" ") + "\n" + dbgEl.textContent).slice(0, 1500); };
  window.addEventListener("error", e => log("JS lỗi:", e.message));

  // Chạm lần đầu: bật tiếng + toàn màn hình. Trên iPhone, chạm phải rơi vào chính khung video
  // (iOS chỉ cho bật tiếng khi người dùng chạm trực tiếp vào trình phát), nên lớp chặn chỉ bật
  // SAU khi video đã chạy có tiếng. Từ đó mọi chạm đều bị bỏ qua.
  let userTapped = false, shieldOn = false, autoUnmuteAt = 0;
  const shield = document.getElementById("shield");
  const setShield = on => { shieldOn = on; shield.style.display = on ? "block" : "none";
    const f = document.getElementById("player"); if (f) f.style.pointerEvents = on ? "none" : "auto"; log("shield", on); };
  const unlock = () => {
    userTapped = true; goFullscreen();
    if (player && player.unMute) { player.unMute(); player.setVolume(100); player.playVideo(); }
  };
  ["pointerdown", "touchstart", "click"].forEach(ev => {
    shield.addEventListener(ev, e => { e.preventDefault(); if (ev === "pointerdown" && player && player.isMuted && player.isMuted()) unlock(); }, { passive: false });
    document.querySelectorAll(".mask").forEach(m => m.addEventListener(ev, () => unlock(), { passive: true }));
  });
  // Vuốt trên lớp chặn = cắt hoa quả (không ảnh hưởng tới video).
  const G = () => window.FruitGame;
  shield.addEventListener("pointerdown", e => { G() && G().start(e.clientX, e.clientY); });
  shield.addEventListener("pointermove", e => { if (e.buttons || e.pointerType === "touch") G() && G().move(e.clientX, e.clientY); });
  ["pointerup", "pointercancel", "pointerleave"].forEach(ev => shield.addEventListener(ev, () => G() && G().end()));
  // Chạm vào iframe làm trang mất focus -> coi như người dùng đã chạm.
  window.addEventListener("blur", () => { userTapped = true; goFullscreen(); log("tap vào video"); });
  setShield(false);

  function goFullscreen() {
    const el = document.documentElement;
    if (document.fullscreenElement || document.webkitFullscreenElement) return;
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    if (req) { try { const p = req.call(el, { navigationUI: "hide" }); if (p && p.catch) p.catch(() => {}); } catch (_) {} }
    if (screen.orientation && screen.orientation.lock) screen.orientation.lock("landscape").catch(() => {});
  }

  // Giữ màn hình luôn sáng.
  async function keepAwake() {
    try { if ("wakeLock" in navigator) { const l = await navigator.wakeLock.request("screen"); l.addEventListener("release", () => {}); } } catch (_) {}
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { keepAwake(); if (player && player.playVideo) player.playVideo(); } });
  keepAwake();

  // ---- Danh sách video ----
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const okTitle = t => !cfg.titleFilter || (t || "").toLowerCase().includes(cfg.titleFilter.toLowerCase());

  async function loadFromApi() {
    if (!cfg.youtubeApiKey) return [];
    const out = []; let page = "";
    for (let n = 0; n < 4; n++) {
      const u = new URL("https://www.googleapis.com/youtube/v3/search");
      Object.entries({ part: "snippet", q: cfg.query, type: "video", videoEmbeddable: "true", maxResults: "50", key: cfg.youtubeApiKey })
        .forEach(([k, v]) => u.searchParams.set(k, v));
      if (page) u.searchParams.set("pageToken", page);
      const r = await fetch(u); if (!r.ok) break;
      const j = await r.json();
      (j.items || []).forEach(it => out.push({ id: it.id.videoId, title: it.snippet.title }));
      page = j.nextPageToken; if (!page) break;
    }
    return out;
  }

  async function buildList() {
    let list = [];
    try { list = await loadFromApi(); } catch (_) {}
    if (!list.length) {
      try { const r = await fetch("videos.json", { cache: "no-cache" }); list = (await r.json()).videos || []; } catch (_) {}
    }
    const seen = new Set();
    list = list.filter(v => v.id && !seen.has(v.id) && seen.add(v.id) && okTitle(v.title));
    return list.map(v => v.id);
  }

  let all = [];
  function nextId() {
    idx++;
    if (idx >= queue.length) { queue = cfg.shuffle ? shuffle(all.slice()) : all.slice(); idx = 0; }
    return queue[idx];
  }

  function playNext() {
    clearTimeout(watchdog);
    const id = nextId();
    if (!id) return;
    log("tải video", id);
    player.loadVideoById(id);
    armWatchdog();
  }
  // Nếu video cứ "đang tải" quá 30 giây thì bỏ qua sang video khác.
  // (Không bỏ qua khi video chỉ đang chờ người dùng chạm để phát, tránh vòng lặp xoay mãi.)
  function armWatchdog() {
    clearTimeout(watchdog);
    watchdog = setTimeout(() => {
      const st = player.getPlayerState();
      log("watchdog state", st);
      if (st === YT.PlayerState.BUFFERING) playNext();
    }, 30000);
  }

  // ---- Bố cục: chỉ hiện đúng khung video 16:9 ----
  const PAD = 200; // phần iframe thừa trên/dưới để đẩy tiêu đề, logo, "More videos" ra ngoài
  function layout() {
    const W = window.innerWidth, H = window.innerHeight;
    const vw = Math.min(W, H * 16 / 9), vh = vw * 9 / 16;
    const x = (W - vw) / 2, y = (H - vh) / 2;
    const f = document.getElementById("player");
    if (f) Object.assign(f.style, { left: x + "px", top: (y - PAD) + "px", width: vw + "px", height: (vh + 2 * PAD) + "px" });
    const set = (id, l, t, w, h) => Object.assign(document.getElementById(id).style,
      { left: l + "px", top: t + "px", width: Math.max(0, w) + "px", height: Math.max(0, h) + "px" });
    const e = 1; // chồng 1px để không lộ mép
    set("mT", 0, 0, W, y + e);
    set("mB", 0, y + vh - e, W, H - y - vh + e);
    set("mL", 0, 0, x + e, H);
    set("mR", x + vw - e, 0, W - x - vw + e, H);
  }
  window.addEventListener("resize", layout);
  window.addEventListener("orientationchange", () => setTimeout(layout, 300));
  layout();

  if (location.protocol === "file:") {
    const m = document.getElementById("msg");
    m.textContent = "Không mở trực tiếp file index.html. Hãy nhấp đúp \"Chay app.command\" để chạy app.";
    m.style.display = "flex";
    return;
  }

  // ---- YouTube IFrame Player ----
  window.onYouTubeIframeAPIReady = async () => {
    all = await buildList();
    if (!all.length) return;
    const first = nextId();
    player = window.__p = new YT.Player("player", {
      videoId: first,
      playerVars: {
        autoplay: 1, mute: 1, controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3,
        modestbranding: 1, rel: 0, showinfo: 0, autohide: 1, playsinline: 1, cc_load_policy: 0, origin: location.origin
      },
      events: {
        onReady: e => {
          layout(); setShield(false);
          log("ready, iOS=" + isIOS);
          e.target.playVideo();
          armWatchdog();
          // Máy tính: thử bật tiếng luôn (Chrome cho phép nếu đã quen trang). iPhone: phải chạm.
          if (!isIOS) setTimeout(() => { autoUnmuteAt = Date.now(); try { e.target.unMute(); e.target.setVolume(100); } catch (_) {} }, 800);
        },
        onStateChange: e => {
          const S = YT.PlayerState, p = e.target;
          log("state", e.data, "muted", p.isMuted());
          if (e.data === S.ENDED) playNext();
          else if (e.data === S.PLAYING) {
            clearTimeout(watchdog);
            if (userTapped && p.isMuted()) { p.unMute(); p.setVolume(100); }
            setTimeout(() => { if (p.getPlayerState() === S.PLAYING && !p.isMuted()) setShield(true); }, 1500);
          } else if (e.data === S.PAUSED) {
            if (Date.now() - autoUnmuteAt < 2000) { p.mute(); p.playVideo(); return; } // trình duyệt chặn tiếng -> phát tắt tiếng
            userTapped = true; // chỉ người dùng mới làm dừng được -> dùng lần chạm này để bật tiếng
            p.unMute(); p.setVolume(100); p.playVideo();
          } else if (e.data === S.BUFFERING) armWatchdog();
        },
        onError: e => { log("lỗi video", e.data); setTimeout(playNext, 500); }
      }
    });
  };

  const s = document.createElement("script");
  s.src = "https://www.youtube.com/iframe_api";
  document.head.appendChild(s);

  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
