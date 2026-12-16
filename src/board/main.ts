/** Second-monitor leaderboard. Reads the same localStorage as the game; updates live, offline. */
import "../styles.css";
import "./board.css";
import { Leaderboard, MemoryStorage } from "../core/leaderboard";
import { dayKey } from "../core/rng";
import { DRILL_ORDER, MAX_ALTITUDE, tierFor } from "../core/scoring";
import { escapeHtml, Live, loadSettings, safeStorage, type LiveMsg } from "../live";
import { Scene } from "../render/scene";

const byId = (id: string) => document.getElementById(id)!;
const storage = safeStorage();
const board = new Leaderboard(storage ?? new MemoryStorage());
const scene = new Scene(document.getElementById("sky") as HTMLCanvasElement);
let fresh: string | null = null;
let nowFlying: Extract<LiveMsg, { type: "live" }> | null = null;
let liveAt = 0;

function render(): void {
  const day = dayKey();
  const top = board.top(day, 10);
  byId("tv-event").textContent = `${loadSettings(storage).event} · ${new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}`;
  byId("tv-list").innerHTML = top.length
    ? top
        .map(
          (e, i) =>
            `<li class="${e.id === fresh ? "me flash" : ""}"><span class="n">${i + 1}</span><span class="who">${escapeHtml(e.initials)}</span><span class="t">${escapeHtml(e.tier)} · ${escapeHtml(e.archetype)}</span><span class="m">${e.altitude.toLocaleString("en-US")} m</span></li>`,
        )
        .join("")
    : `<li class="empty">The sky is empty. First climb takes the top spot.</li>`;
  byId("tv-plays").textContent = String(board.day(day).length);
  const best = board.best(1)[0];
  byId("tv-best").innerHTML = best ? `${best.altitude.toLocaleString("en-US")} m <small>${escapeHtml(best.initials)}</small>` : "–";
  renderNow();
}

function renderNow(): void {
  const flying = nowFlying && Date.now() - liveAt < 8000 && nowFlying.phase !== "attract" && nowFlying.phase !== "saved";
  if (!flying || !nowFlying) {
    byId("tv-now").innerHTML = `<p class="kicker">Now flying</p><div class="stat dim">Waiting for a pilot</div>`;
    return;
  }
  const drill = DRILL_ORDER[nowFlying.drill];
  const label = nowFlying.phase === "results" ? "Landing" : drill ? `Drill ${nowFlying.drill + 1}/4 · ${drill[0]!.toUpperCase()}${drill.slice(1)}` : "Taking off";
  byId("tv-now").innerHTML = `<p class="kicker">Now flying</p><div class="stat">${nowFlying.altitude.toLocaleString("en-US")} m</div><div class="sub">${label} · ${tierFor(nowFlying.altitude).name}</div><div class="gauge"><i></i></div>`;
  byId("tv-now").querySelector<HTMLElement>(".gauge i")!.style.width = `${(100 * nowFlying.altitude) / MAX_ALTITUDE}%`;
}

new Live().on((msg) => {
  if (msg.type === "entry") {
    fresh = msg.entry.id;
    render();
    setTimeout(() => {
      fresh = null;
      render();
    }, 12000);
  } else if (msg.type === "live") {
    nowFlying = msg;
    liveAt = Date.now();
    renderNow();
  } else {
    render();
  }
});
window.addEventListener("storage", render);
window.addEventListener("resize", () => scene.resize());
setInterval(render, 5000);
render();

let last = performance.now();
function loop(): void {
  const now = performance.now();
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  scene.sky.scroll += dt * 0.015;
  const h = nowFlying && Date.now() - liveAt < 8000 ? nowFlying.altitude / MAX_ALTITUDE : 0.35;
  scene.frame(dt, now / 1000, h, [], null);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
