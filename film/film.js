// Altitude film. Every frame is a pure function of t (seconds): window.seek(t) sets the whole stage and
// resolves once the gameplay frame for t is decoded. The picture in the gameplay scenes is real footage:
// CDP screencast frames of the built game, played by a human-paced bot through real mouse input
// (capture/capture-game.mjs). Beats are timed from vo/durations.js and vo/words.js.
// window.TIMELINE and window.EVENTS (sound cues) drive audio.py and mix.py. Adapted from the Leapfrog film.
(function () {
  const $ = (id) => document.getElementById(id);
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const ease = (x) => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  const out = (x) => 1 - Math.pow(1 - clamp(x), 3);
  const seg = (u, a, b) => ease((u - a) / (b - a));
  const segO = (u, a, b) => out((u - a) / (b - a));
  const css = (el, o) => { for (const k in o) el.style[k] = o[k]; };
  const show = (el, p, dy = 18) => css(el, { opacity: p, transform: `translateY(${(1 - p) * dy}px)` });

  const W = window.WORDS, D = window.DUR, DATA = window.DATA, FPS = 30, FADE = 0.4;
  const ORDER = ["hook", "brand", "flick", "track", "read", "clutch", "climb", "sign", "board", "booth", "jetbrains", "close"];
  const GAP = 0.5, LEAD = 0.35;
  // Drill scenes hold ~10 s of real play each; the rest follow the voice.
  const MIN = { hook: 6.5, brand: 4.2, flick: 9.8, track: 9.0, read: 9.6, clutch: 9.6, climb: 8.6, sign: 6.2, board: 13.5, booth: 12.5, jetbrains: 9.5, close: 6.0 };
  const T = {}; let acc = 0.2;
  for (const id of ORDER) { const len = Math.max(MIN[id], D[id] + GAP + 0.9); T[id] = { start: acc, voice: acc + LEAD, len }; acc += len; }
  const TOTAL = +(acc + 0.4).toFixed(3);
  const EVENTS = [];
  const ev = (t, type, o = {}) => EVENTS.push({ t: +t.toFixed(3), type, ...o });
  const wf = (id, word) => { const ws = W[id]; const k = ws.findIndex((x) => x[0].toLowerCase().replace(/[^a-z]/g, "").startsWith(word)); return T[id].voice + ws[Math.max(0, k)][1]; };
  window.TIMELINE = { order: ORDER, beats: ORDER, T, total: TOTAL, duck: [] };
  window.EVENTS = EVENTS; window.DIEGETIC = [];

  // ---------- picture: which clip frame shows at film time t ----------
  const R = DATA.run, B = DATA.board;
  // [clip, clipTimeAtSceneStart]
  const PIC = {
    hook: [R, 0.4],
    brand: [R, Math.max(0.4 + T.hook.len, R.m.click - 1.6)],
    flick: [R, R.m["drill-flick"] + 0.3],
    track: [R, R.m["drill-track"] + 0.3],
    read: [R, R.m["drill-read"] + 0.3],
    clutch: [R, R.m["drill-clutch"] + 0.3],
    climb: [R, R.m.results - 0.2],
    sign: [R, Math.max(R.m.results - 0.2 + T.climb.len, R.m.save - 3.4)],
  };
  // Board: 6 s of the live "Now flying" gauge mid-run, then the save landing.
  const BOARD_SPLIT = 6.0;
  function frameFor(t) {
    for (const id of ORDER) {
      const s = T[id];
      if (t < s.start || t >= s.start + s.len) continue;
      const u = t - s.start;
      if (id === "board") {
        const ct = u < BOARD_SPLIT ? B.m.click + 24 + u : B.m.save - 1.2 + (u - BOARD_SPLIT);
        return [B, ct];
      }
      const p = PIC[id];
      return p ? [p[0], p[1] + u] : null;
    }
    return null;
  }
  const img = $("gp");
  let shown = "";
  function picture(t) {
    // Hold the last gameplay frame while a card scene fades in over it.
    const f = frameFor(t) || frameFor(t - FADE);
    if (!f) { img.style.visibility = "hidden"; return Promise.resolve(); }
    const [clip, ct] = f;
    const k = Math.max(1, Math.min(clip.frames, Math.round(ct * FPS) + 1));
    const src = `clips/${clip.name}/${String(k).padStart(5, "0")}.jpg`;
    img.style.visibility = "visible";
    if (src === shown) return Promise.resolve();
    shown = src;
    img.src = src;
    return img.decode().catch(() => {});
  }

  // Game clicks become soft pops in the mix (the screencast has no audio).
  for (const id of ["flick", "read", "clutch"]) {
    const s = T[id], c0 = PIC[id][1];
    for (const c of R.clicks) { const ft = s.start + (c - c0); if (ft > s.start + 0.1 && ft < s.start + s.len - 0.1) ev(ft, "pop", { v: 0.35, k: Math.floor(c * 7) % 5 }); }
  }
  const sv = T.sign.start + (R.m.save - PIC.sign[1]); if (sv < T.sign.start + T.sign.len) ev(sv, "chime");
  ev(T.board.start + BOARD_SPLIT + 1.2, "chime");

  // ---------- overlays ----------
  const WIN = {};
  ORDER.forEach((id, i) => { WIN["s-" + id] = [i ? T[id].start : -1, i < ORDER.length - 1 ? T[ORDER[i + 1]].start + FADE + 0.05 : TOTAL + 2]; });
  for (const id of ["flick", "track", "read", "clutch", "climb", "board", "booth", "jetbrains", "close"]) ev(T[id].start - 0.05, "whoosh", { v: 0.35 });
  ev(T.brand.start + 0.2, "chime");

  function hook() {}
  function brand() {}
  const lower = (id) => (t) => show($("lw-" + id), segO(t - T[id].start, 0.25, 0.8) * (1 - seg(t - T[id].start, T[id].len - 0.7, T[id].len - 0.2)), 24);
  function climb() {}
  function sign() {}
  function board(t) { show($("bd-pill"), segO(t - T.board.start, 0.3, 0.9), 10); }

  const E = DATA.evidence;
  $("bt1v").textContent = `${E.soak.runs} runs`;
  $("bt1d").textContent = `Back to back in one page: heap ${E.soak.heapStart} → ${E.soak.heapEnd} MB, event listeners ${E.soak.listeners} → ${E.soak.listeners}.`;
  const BT = [0, 1, 2].map((i) => T.booth.voice + [0.25, 0.48, 0.72][i] * D.booth);
  BT.forEach((x, i) => ev(x, "check", { k: i }));
  function booth(t) {
    const u = t - T.booth.start;
    show($("bt-k"), segO(u, 0.1, 0.6), 14); show($("bt-h"), segO(u, 0.2, 0.8), 18);
    $("bt-hl").style.setProperty("--hl-w", `${100 * seg(t, wf("booth", "long"), wf("booth", "long") + 0.6)}%`);
    BT.forEach((x, i) => show($("bt" + i), seg(t, x - 0.35, x + 0.25), 26));
  }

  $("jb0l").innerHTML = E.runConfigs.map((n) => `<li>▸ ${n}</li>`).join("");
  $("jb1v").textContent = E.inspect.value;
  $("jb1d").textContent = E.inspect.detail;
  $("jb2v").textContent = `${E.tests.unit + E.tests.e2e}`;
  $("jb2d").textContent = `${E.tests.unit} unit (Vitest) + ${E.tests.e2e} end-to-end (Playwright bot through real mouse input), on GitHub Actions.`;
  const JB = [0.3, 0.55, 0.8].map((p) => T.jetbrains.voice + p * D.jetbrains);
  JB.forEach((x, i) => ev(x, "check", { k: i }));
  function jetbrains(t) {
    $("jb-hl").style.setProperty("--hl-w", `${100 * seg(t, wf("jetbrains", "intellij"), wf("jetbrains", "intellij") + 0.6)}%`);
    JB.forEach((x, i) => show($("jb" + i), seg(t, x - 0.35, x + 0.25), 26));
  }

  ev(T.close.start + 0.15, "chime"); ev(wf("close", "fly"), "final");
  function close(t) {
    const u = t - T.close.start;
    const m = segO(u, 0.1, 0.9); css($("cl-wm"), { opacity: m, transform: `translateY(${(1 - m) * 30}px)` });
    show($("cl-line"), seg(t, wf("close", "step") - 0.2, wf("close", "step") + 0.4), 16);
    $("cl-hl").style.setProperty("--hl-w", `${100 * seg(t, wf("close", "fly"), wf("close", "fly") + 0.5)}%`);
    show($("cl-url"), seg(t, wf("close", "fly") + 0.5, wf("close", "fly") + 1.1), 10);
  }

  const RUN = { "s-hook": hook, "s-brand": brand, "s-flick": lower("flick"), "s-track": lower("track"), "s-read": lower("read"), "s-clutch": lower("clutch"), "s-climb": climb, "s-sign": sign, "s-board": board, "s-booth": booth, "s-jetbrains": jetbrains, "s-close": close };
  window.seek = function (t) {
    for (const id in WIN) {
      const [a, b] = WIN[id], el = $(id);
      const on = t > a - 0.01 && t < b + 0.01;
      el.style.visibility = on ? "visible" : "hidden";
      if (!on) { el.style.opacity = "0"; continue; }
      el.style.opacity = String(id === "s-hook" ? 1 : seg(t, a, a + FADE));
      RUN[id](t);
    }
    return picture(t);
  };
  EVENTS.sort((a, b) => a.t - b.t);
  window.READY = document.fonts.ready.then(() => window.seek(0));
})();
