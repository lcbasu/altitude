import "./styles.css";
import { Sfx } from "./audio";
import { Leaderboard, MemoryStorage, type Entry } from "./core/leaderboard";
import { dayKey } from "./core/rng";
import { ARCHETYPES, DRILL_ORDER, MAX_ALTITUDE, percentileAmong, tierFor, toAltitude } from "./core/scoring";
import { Session, TIMING, type Phase } from "./core/session";
import { DRILL_MS } from "./drills/drill";
import { escapeHtml, Live, loadSettings, safeStorage, saveSettings } from "./live";
import { Scene } from "./render/scene";

const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const params = new URLSearchParams(location.search);
// Speed multiplier for tests only (e.g. ?speed=6 for soak tests). Bounded so it can't be abused.
const SPEED = Math.min(10, Math.max(1, Number(params.get("speed")) || 1));
const clock = () => performance.now() * SPEED;

const storage = safeStorage();
const board = new Leaderboard(storage ?? new MemoryStorage());
const settings = loadSettings(storage);
const live = new Live();
const sfx = new Sfx();
sfx.enabled = settings.sound;

const scene = new Scene(byId<HTMLCanvasElement>("sky"));
scene.reducedMotion = settings.reducedMotion;

const session = new Session(dayKey, () => settings.event, (o, initials) => {
  const { entry, rank } = board.add({
    initials,
    altitude: o.altitude,
    tier: o.tier,
    archetype: o.archetypeName,
    scores: o.scores,
    day: dayKey(),
    at: Date.now(),
  });
  live.send({ type: "entry", entry, rank });
  return { id: entry.id, rank };
});

// ---------- screens ----------

function show(phase: Phase): void {
  for (const el of document.querySelectorAll<HTMLElement>(".screen")) el.classList.toggle("on", el.dataset.phase === phase);
  document.body.dataset.phase = phase;
}

function topList(entries: Entry[], highlight?: string): string {
  if (!entries.length) return `<li class="empty">No climbs yet today. Be the first.</li>`;
  return entries
    .map(
      (e, i) =>
        `<li class="${e.id === highlight ? "me" : ""}"><span class="n">${i + 1}</span><span class="who">${escapeHtml(e.initials)}</span><span class="t">${escapeHtml(e.tier)}</span><span class="m">${e.altitude.toLocaleString("en-US")} m</span></li>`,
    )
    .join("");
}

function renderAttract(): void {
  const top = board.top(dayKey(), 3);
  byId("attract-top").innerHTML = top.length
    ? `<p class="kicker">Top of the sky today</p><ol class="board mini">${topList(top)}</ol>`
    : `<p class="kicker">No climbs yet today. Be the first pilot.</p>`;
}

let initials = "";
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789".split("");

function renderSlots(): void {
  byId("slots").innerHTML = [0, 1, 2].map((i) => `<span class="slot ${i === initials.length ? "cur" : ""}">${escapeHtml(initials[i] ?? "")}</span>`).join("");
}

function buildKeys(): void {
  byId("keys").innerHTML =
    LETTERS.map((l) => `<button type="button" class="key" data-k="${l}">${l}</button>`).join("") +
    `<button type="button" class="key wide" data-k="DEL" aria-label="Delete">Del</button>`;
}

function typeKey(k: string): void {
  if (k === "DEL") initials = initials.slice(0, -1);
  else if (initials.length < 3 && /^[A-Z0-9]$/.test(k)) initials += k;
  renderSlots();
}

let climb = { from: 0, to: 0, start: 0, landed: false };

function renderResults(): void {
  const o = session.outcome!;
  const today = board.day(dayKey()).map((e) => e.altitude);
  const tier = tierFor(o.altitude);
  byId("res-tier").textContent = tier.name;
  byId("res-blurb").textContent = tier.blurb;
  const pct = percentileAmong(o.altitude, today);
  byId("res-pct").textContent = !today.length
    ? "First pilot of the day"
    : pct >= 100
      ? "Highest climb of the day so far!"
      : pct > 0
        ? `Higher than ${pct}% of today's pilots`
        : "Every climb counts. Go again and beat it!";
  byId("res-bars").innerHTML = o.results
    .map((r, i) => {
      const name = DRILL_ORDER[i]!;
      return `<li><span class="lbl">${name[0]!.toUpperCase() + name.slice(1)}</span><span class="bar"><i></i></span><span class="val">${r.score}</span><small>${escapeHtml(r.headline)}</small></li>`;
    })
    .join("");
  byId("res-bars").querySelectorAll<HTMLElement>(".bar i").forEach((el, i) => (el.style.width = `${(o.results[i]?.score ?? 0) / 10}%`));
  const a = ARCHETYPES[o.archetype];
  byId("res-style").innerHTML = `<span class="kicker">Your playstyle</span><b>${a.name}</b><span>${a.line}</span>`;
  document.body.classList.remove("landed");
  initials = "";
  renderSlots();
  climb = { from: 0, to: o.altitude, start: clock(), landed: false };
  sfx.climb();
}

function renderSaved(): void {
  const s = session.saved!;
  const top = board.top(dayKey(), 10);
  byId("saved-kicker").textContent = s.initials === "???" ? "Saved" : `Nice flying, ${s.initials}`;
  byId("saved-rank").textContent = `#${s.rank} today`;
  byId("saved-board").innerHTML = topList(top, s.id);
}

session.on((e) => {
  if (e.type === "phase") {
    show(e.phase);
    if (e.phase === "attract") {
      scene.clearEffects();
      renderAttract();
    } else if (e.phase === "intro") {
      lastCount = -1;
    } else if (e.phase === "drill") {
      scene.clearEffects();
    } else if (e.phase === "interlude") {
      const r = session.results[session.results.length - 1]!;
      const next = session.drillIndex + 1;
      const id = DRILL_ORDER[next]!;
      byId("il-done").textContent = `${DRILL_ORDER[session.drillIndex]!.toUpperCase()} complete`;
      byId("il-score").textContent = `+${Math.round((r.score / 1000) * (MAX_ALTITUDE / 4)).toLocaleString("en-US")} m`;
      byId("il-evidence").textContent = r.headline;
      byId("il-next").textContent = id[0]!.toUpperCase() + id.slice(1);
      byId("il-hint").textContent = HINTS[id] ?? "";
    } else if (e.phase === "results") {
      renderResults();
    } else if (e.phase === "saved") {
      renderSaved();
      sfx.fanfare();
    }
    live.send({ type: "live", phase: e.phase, drill: session.drillIndex, altitude: currentAltitude() });
  } else if (e.type === "feedback") {
    scene.feedback(e.fb);
    if (e.fb.kind === "hit") sfx.hit(e.fb.quality);
    else if (e.fb.kind === "wrong") sfx.wrong();
    else sfx.miss();
  }
});

const HINTS: Record<string, string> = {
  flick: "Click each target as fast as you can.",
  track: "Keep your cursor on the orb. No clicking.",
  read: "Click red diamonds. Never the blue circles.",
  clutch: "Click when the ring meets the core.",
};

function currentAltitude(): number {
  const scores = session.results.map((r) => r.score);
  if (session.phase === "drill" && session.drill) scores.push(session.drill.liveScore());
  return toAltitude([...scores, 0, 0, 0, 0].slice(0, 4));
}

// ---------- input ----------

function onPointerDown(ev: PointerEvent): void {
  sfx.unlock();
  const now = clock();
  const target = ev.target as HTMLElement;
  if (target.closest("#operator")) return;
  switch (session.phase) {
    case "attract":
      session.start(now);
      break;
    case "saved":
      session.dismiss(now);
      break;
    case "results": {
      session.input(now);
      const key = target.closest<HTMLElement>(".key");
      if (key) typeKey(key.dataset.k!);
      else if (target.closest("#done")) submit();
      break;
    }
    case "drill": {
      const p = scene.toArena(ev.clientX, ev.clientY);
      session.pointerDown(p.x, p.y, now);
      break;
    }
    default:
      session.input(now);
  }
}

function submit(): void {
  if (session.phase !== "results") return;
  session.submit(initials || "???", clock());
}

window.addEventListener("pointerdown", onPointerDown);
window.addEventListener("pointermove", (ev) => {
  const p = scene.toArena(ev.clientX, ev.clientY);
  session.pointerMove(p.x, p.y, clock());
});
window.addEventListener("keydown", (ev) => {
  if (ev.ctrlKey && ev.shiftKey && ev.key.toLowerCase() === "o") {
    ev.preventDefault();
    toggleOperator();
    return;
  }
  if (!byId("operator").hidden) return;
  const now = clock();
  if (session.phase === "results") {
    session.input(now);
    if (ev.key === "Enter") submit();
    else if (ev.key === "Backspace") typeKey("DEL");
    else if (ev.key.length === 1) typeKey(ev.key.toUpperCase());
  } else if (session.phase === "attract" && (ev.key === "Enter" || ev.key === " ")) {
    sfx.unlock();
    session.start(now);
  } else if (session.phase === "saved" && (ev.key === "Enter" || ev.key === " ")) {
    session.dismiss(now);
  }
});
window.addEventListener("resize", () => scene.resize());
document.addEventListener("visibilitychange", () => {
  // A hidden tab mid-run would distort timing; void the run rather than save a broken score.
  if (document.hidden && (session.phase === "drill" || session.phase === "intro" || session.phase === "interlude")) session.abort(clock());
});
window.addEventListener("contextmenu", (ev) => ev.preventDefault());

// ---------- operator panel ----------

function toggleOperator(force?: boolean): void {
  const p = byId("operator");
  p.hidden = force === undefined ? !p.hidden : !force;
  if (!p.hidden) {
    byId<HTMLInputElement>("op-event").value = settings.event;
    byId<HTMLInputElement>("op-sound").checked = settings.sound;
    byId<HTMLInputElement>("op-motion").checked = settings.reducedMotion;
    const today = board.day(dayKey());
    byId("op-stats").textContent = `${today.length} climbs today · best ${today[0]?.altitude.toLocaleString("en-US") ?? 0} m · ${board.all().length} stored`;
    resetArmed = false;
    byId("op-reset").textContent = "Reset today's board";
  }
}

let resetArmed = false;
function applySettings(): void {
  settings.event = byId<HTMLInputElement>("op-event").value.trim().slice(0, 40) || "Booth";
  settings.sound = byId<HTMLInputElement>("op-sound").checked;
  settings.reducedMotion = byId<HTMLInputElement>("op-motion").checked;
  sfx.enabled = settings.sound;
  scene.reducedMotion = settings.reducedMotion;
  saveSettings(storage, settings);
  live.send({ type: "settings" });
}
for (const id of ["op-event", "op-sound", "op-motion"]) byId(id).addEventListener("change", applySettings);
byId("op-close").addEventListener("click", () => toggleOperator(false));
byId("op-board").addEventListener("click", () => window.open("/board.html", "altitude-board", "popup,width=1280,height=720"));
byId("op-csv").addEventListener("click", () => {
  const url = URL.createObjectURL(new Blob([board.toCSV()], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `altitude-${dayKey()}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
byId("op-reset").addEventListener("click", () => {
  if (!resetArmed) {
    resetArmed = true;
    byId("op-reset").textContent = "Click again to reset";
    return;
  }
  const n = board.clearDay(dayKey());
  live.send({ type: "reset" });
  byId("op-reset").textContent = `Cleared ${n}`;
  resetArmed = false;
  renderAttract();
});
// Touch kiosks: hold the top-left corner for 3 s.
let cornerTimer = 0;
window.addEventListener("pointerdown", (ev) => {
  if (ev.clientX < 60 && ev.clientY < 60) cornerTimer = window.setTimeout(() => toggleOperator(true), 3000);
});
window.addEventListener("pointerup", () => clearTimeout(cornerTimer));

// ---------- main loop ----------

let last = clock();
let lastCount = -1;
let lastLive = 0;
const frameTimes: number[] = [];
let shown = 0;

function loop(): void {
  const now = clock();
  const dtReal = Math.min(0.1, (now - last) / 1000 / SPEED);
  last = now;
  frameTimes.push(dtReal * 1000);
  if (frameTimes.length > 600) frameTimes.shift();

  session.tick(now);
  const phase = session.phase;

  if (phase === "intro") {
    const left = Math.ceil((TIMING.introMs - session.elapsed(now)) / 1000);
    if (left !== lastCount && left > 0) {
      lastCount = left;
      byId("count").textContent = String(left);
      byId("intro-kicker").textContent = "Drill 1 of 4 · Flick";
      byId("intro-hint").textContent = HINTS.flick!;
      sfx.tick(false);
    }
  }

  let altitude = currentAltitude();
  let height01 = 0.3 + (0.7 * altitude) / MAX_ALTITUDE;
  if (phase === "results") {
    const k = Math.min(1, (now - climb.start) / SPEED / 2800);
    const e = 1 - Math.pow(1 - k, 3);
    altitude = Math.round(climb.to * e);
    height01 = 0.1 + (0.9 * altitude) / MAX_ALTITUDE;
    if (altitude !== shown) byId("res-alt").textContent = `${altitude.toLocaleString("en-US")} m`;
    if (k >= 1 && !climb.landed) {
      climb.landed = true;
      document.body.classList.add("landed");
      sfx.fanfare();
    }
    const left = Math.max(0, Math.ceil((TIMING.resultsIdleMs - (now - session.lastInput)) / 1000));
    byId("autosave").textContent = `Auto-saves in ${left}s`;
    scene.sky.scroll += dtReal * (1 - k) * 2.2;
  } else if (phase === "attract") {
    height01 = 0.12;
    scene.sky.scroll += dtReal * 0.02;
  } else if (phase === "saved") {
    height01 = 0.1 + (0.9 * (session.outcome?.altitude ?? 0)) / MAX_ALTITUDE;
  } else {
    scene.sky.scroll += dtReal * 0.05;
  }
  shown = altitude;

  const d = session.drill;
  const inDrill = phase === "drill" && d !== null;
  scene.frame(
    dtReal,
    now / 1000 / SPEED,
    height01,
    inDrill ? d.entities() : [],
    inDrill ? { title: d.title, hint: d.hint, index: session.drillIndex, remaining01: Math.max(0, 1 - session.elapsed(now) / DRILL_MS), altitude } : null,
  );

  if (inDrill && now - lastLive > 500 * SPEED) {
    lastLive = now;
    live.send({ type: "live", phase, drill: session.drillIndex, altitude });
  }
  requestAnimationFrame(loop);
}

// ---------- test + debug hooks (read-only views; harmless in production) ----------

declare global {
  interface Window {
    __altitude: unknown;
  }
}
window.__altitude = {
  phase: () => session.phase,
  drill: () => session.drill?.id ?? null,
  drillTime: () => (session.phase === "drill" ? session.elapsed(clock()) : null),
  entities: () => (session.drill ? session.drill.entities().map((e) => ({ ...e, screen: scene.toScreen(e.x, e.y) })) : []),
  clutchIdeal: () => {
    const d = session.drill as { idealNow?: () => number | null } | null;
    return d?.idealNow ? d.idealNow() : null;
  },
  outcome: () => session.outcome,
  saved: () => session.saved,
  frameStats: () => {
    const s = [...frameTimes].sort((a, b) => a - b);
    return { n: s.length, p50: s[Math.floor(s.length * 0.5)] ?? 0, p95: s[Math.floor(s.length * 0.95)] ?? 0, max: s[s.length - 1] ?? 0 };
  },
  speed: SPEED,
};

buildKeys();
renderSlots();
renderAttract();
show("attract");
requestAnimationFrame(loop);

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => void navigator.serviceWorker.register("/sw.js"));
}
