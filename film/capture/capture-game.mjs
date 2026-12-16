// Records real gameplay of the built game for the film: CDP screencast (JPEG frames + timestamps) -> CFR mp4.
// A human-paced bot plays through real mouse input (no game hooks are written to, only read for target positions).
//   node capture/capture-game.mjs <name> <url> <mode>
//   mode: run (attract -> 4 drills -> results -> initials -> saved) | board (board page, a live entry lands)
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";

const [name, url, mode] = process.argv.slice(2);
const dir = path.dirname(new URL(import.meta.url).pathname);
const fdir = path.join(dir, "frames-" + name);
rmSync(fdir, { recursive: true, force: true });
mkdirSync(fdir, { recursive: true });

const CURSOR = `
  addEventListener("DOMContentLoaded", () => {
    const c = document.createElement("div");
    c.id = "fake-cursor";
    c.style.cssText = "position:fixed;left:0;top:0;width:34px;height:34px;margin:-17px 0 0 -17px;border:3px solid #fff;border-radius:50%;box-shadow:0 0 0 2px rgba(11,26,58,.55),inset 0 0 0 2px rgba(11,26,58,.35);pointer-events:none;z-index:99;transition:transform .08s";
    const d = document.createElement("div");
    d.style.cssText = "position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px 0 0 -3px;border-radius:50%;background:#fff";
    c.appendChild(d);
    document.body.appendChild(c);
    addEventListener("pointermove", (e) => { c.style.left = e.clientX + "px"; c.style.top = e.clientY + "px"; }, true);
    addEventListener("pointerdown", () => { c.style.transform = "scale(.7)"; }, true);
    addEventListener("pointerup", () => { c.style.transform = ""; }, true);
  });`;

const SAMPLE = (day) => {
  const mk = (i, a, t, ar, h) => ({ id: "s" + i, initials: i, altitude: a, tier: t, archetype: ar, scores: [700, 600, 650, 720], day, at: Date.now() - h * 3600e3 });
  return [mk("ZAP", 8620, "Jet Stream", "Entry", 5), mk("MIA", 7310, "Cirrus", "Closer", 4), mk("JDK", 6950, "Cirrus", "Tracker", 3), mk("KAT", 5480, "Altocumulus", "Playmaker", 2.5), mk("RIO", 4920, "Cumulus", "All-Rounder", 2), mk("VEX", 4310, "Cumulus", "Entry", 1.5), mk("NOA", 3720, "Cumulus", "Closer", 1), mk("PIP", 2650, "Stratus", "Tracker", 0.5)];
};

const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
await ctx.addInitScript(CURSOR);
const page = await ctx.newPage();
const origin = new URL(url).origin;
await page.goto(origin + "/");
await page.evaluate((entries) => {
  localStorage.clear();
  localStorage.setItem("altitude:v1:entries", JSON.stringify(entries));
  localStorage.setItem("altitude:v1:settings", JSON.stringify({ event: "Fan Fest", sound: true, reducedMotion: false }));
}, SAMPLE(await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; })));

let rec = null;
if (mode === "board") {
  rec = await ctx.newPage(); // the board is the recorded page; `page` plays a quick run in the background
  await rec.goto(origin + "/board.html");
} else {
  await page.goto(url);
  rec = page;
}
await rec.waitForTimeout(1200);

// ---- screencast ----
const cdp = await ctx.newCDPSession(rec);
const frames = [];
cdp.on("Page.screencastFrame", async (f) => {
  const k = frames.length;
  writeFileSync(path.join(fdir, `f${String(k).padStart(5, "0")}.jpg`), Buffer.from(f.data, "base64"));
  frames.push(f.metadata.timestamp);
  try { await cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }); } catch {}
});
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
const marks = {};
const t0 = Date.now();
marks.t0epoch = t0 / 1000;
const mark = (k) => (marks[k] = (Date.now() - t0) / 1000);
marks.clicks = [];
const click = async (p) => { marks.clicks.push((Date.now() - t0) / 1000); await p.mouse.down(); await p.waitForTimeout(40); await p.mouse.up(); };

const api = (p) => p.evaluate(() => { const a = window.__altitude; return { phase: a.phase(), drill: a.drill(), t: a.drillTime(), ents: a.entities(), ideal: a.clutchIdeal() }; });
const rnd = (a, b) => a + Math.random() * (b - a);
let cur = { x: 960, y: 700 };
async function glide(p, x, y, ms) {
  const n = Math.max(3, Math.round(ms / 16));
  const s = { ...cur };
  for (let i = 1; i <= n; i++) {
    const k = i / n, e = 1 - Math.pow(1 - k, 3);
    cur = { x: s.x + (x - s.x) * e, y: s.y + (y - s.y) * e };
    await p.mouse.move(cur.x, cur.y);
    await p.waitForTimeout(14);
  }
}

async function playHuman(p) {
  const seen = new Set();
  let lastDrill = null;
  for (;;) {
    const s = await api(p);
    if (s.phase === "results") return;
    if (s.drill !== lastDrill && s.phase === "drill") { lastDrill = s.drill; mark("drill-" + s.drill); }
    if (s.phase !== "drill") { await p.waitForTimeout(20); continue; }
    if (s.drill === "track") {
      const e = s.ents[0];
      if (e) { cur = { x: cur.x + (e.screen.x - cur.x) * 0.22 + rnd(-9, 9), y: cur.y + (e.screen.y - cur.y) * 0.22 + rnd(-9, 9) }; await p.mouse.move(cur.x, cur.y); }
      await p.waitForTimeout(12);
      continue;
    }
    if (s.drill === "flick" || s.drill === "read") {
      const e = s.ents.find((x) => (s.drill === "flick" || x.kind === "enemy") && !seen.has(x.id + ":" + Math.round(x.x)));
      if (!e) { await p.waitForTimeout(10); continue; }
      seen.add(e.id + ":" + Math.round(e.x));
      await p.waitForTimeout(rnd(70, 140));
      await glide(p, e.screen.x + rnd(-10, 10), e.screen.y + rnd(-10, 10), rnd(140, 210));
      await click(p);
      continue;
    }
    if (s.drill === "clutch") {
      const e = s.ents[0];
      if (!e || s.ideal === null) { await p.waitForTimeout(10); continue; }
      if (Math.hypot(cur.x - e.screen.x, cur.y - e.screen.y) > 30) await glide(p, e.screen.x + rnd(-15, 15), e.screen.y + rnd(-15, 15), 220);
      const s2 = await api(p);
      if (s2.ideal !== null && s2.t !== null && s2.t >= s2.ideal - 30 + rnd(-25, 25)) await click(p);
      else await p.waitForTimeout(4);
    }
  }
}

if (mode === "run") {
  await glide(page, 1100, 640, 600);
  await page.waitForTimeout(7000);
  mark("click");
  await page.mouse.down(); await page.waitForTimeout(50); await page.mouse.up();
  await playHuman(page);
  mark("results");
  await page.waitForTimeout(4200);
  for (const l of "LOK") {
    const b = await page.locator(`.key[data-k="${l}"]`).boundingBox();
    await glide(page, b.x + b.width / 2, b.y + b.height / 2, 380);
    await page.mouse.down(); await page.waitForTimeout(50); await page.mouse.up();
    await page.waitForTimeout(260);
  }
  const d = await page.locator("#done").boundingBox();
  await glide(page, d.x + d.width / 2, d.y + d.height / 2, 420);
  await page.waitForTimeout(300);
  mark("save");
  await page.mouse.down(); await page.waitForTimeout(50); await page.mouse.up();
  await page.waitForTimeout(5200);
  mark("end");
  console.log("outcome", JSON.stringify(await page.evaluate(() => window.__altitude.outcome())));
} else {
  await rec.waitForTimeout(2500);
  // A real human-paced run in the game window; the board shows it live, then the save lands.
  await page.goto(origin + "/");
  await page.waitForTimeout(800);
  mark("click");
  await page.mouse.click(960, 540);
  await playHuman(page);
  await page.waitForTimeout(3500);
  await page.keyboard.type("LOK");
  mark("save");
  await page.keyboard.press("Enter");
  await rec.waitForTimeout(6500);
  mark("end");
}
await cdp.send("Page.stopScreencast");
await browser.close();

// ---- frames -> constant 30 fps mp4 ----
const list = frames.map((ts, i) => {
  const next = frames[i + 1] ?? ts + 1 / 30;
  return `file '${path.join(fdir, `f${String(i).padStart(5, "0")}.jpg`)}'\nduration ${(next - ts).toFixed(4)}`;
});
writeFileSync(path.join(fdir, "list.txt"), list.join("\n") + `\nfile '${path.join(fdir, `f${String(frames.length - 1).padStart(5, "0")}.jpg`)}'\n`);
const cdir = path.join(dir, "..", "clips");
mkdirSync(cdir, { recursive: true });
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", path.join(fdir, "list.txt"), "-vf", "fps=30,format=yuv420p", "-c:v", "libx264", "-crf", "16", "-preset", "medium", path.join(cdir, name + ".mp4")]);
const span = frames.length ? frames[frames.length - 1] - frames[0] : 0;
writeFileSync(path.join(cdir, name + ".json"), JSON.stringify({ firstFrameEpoch: frames[0], frames: frames.length, seconds: +span.toFixed(2), fps: +(frames.length / span).toFixed(1), marks }, null, 1));
console.log(name, frames.length, "frames", span.toFixed(1), "s", (frames.length / span).toFixed(1), "fps", JSON.stringify(marks));
