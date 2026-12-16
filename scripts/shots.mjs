// Screenshots of every screen for visual review: node scripts/shots.mjs <outdir> [baseURL]
import { chromium } from "@playwright/test";
const out = process.argv[2] ?? "shots";
const base = process.argv[3] ?? "http://localhost:4317";
const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
const api = (fn) => p.evaluate(fn);
await p.goto(base + "/");
await p.evaluate(() => { localStorage.clear(); const d = new Date(); const day = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
  const mk = (i, a, t, ar) => ({ id: "s" + i, initials: i, altitude: a, tier: t, archetype: ar, scores: [700, 600, 650, 720], day, at: Date.now() - a });
  localStorage.setItem("altitude:v1:entries", JSON.stringify([mk("ZAP", 8420, "Jet Stream", "Entry"), mk("MIA", 7310, "Cirrus", "Closer"), mk("JDK", 6150, "Altocumulus", "Tracker"), mk("KAT", 5480, "Altocumulus", "Playmaker"), mk("RIO", 3920, "Cumulus", "All-Rounder")])); });
await p.reload(); await p.waitForTimeout(800);
await p.screenshot({ path: `${out}/1-attract.png` });
await p.mouse.click(800, 450); await p.waitForTimeout(700);
await p.screenshot({ path: `${out}/2-intro.png` });
const until = async (ph, d) => { for (;;) { const s = await api(() => [window.__altitude.phase(), window.__altitude.drill()]); if (s[0] === ph && (!d || s[1] === d)) return; await p.waitForTimeout(40); } };
for (const d of ["flick", "track", "read", "clutch"]) {
  await until("drill", d);
  await p.waitForTimeout(d === "read" ? 2600 : 2000);
  const e = await api(() => window.__altitude.entities());
  if (e[0] && d === "track") await p.mouse.move(e[0].screen.x, e[0].screen.y);
  if (e[0] && d === "flick") { await p.mouse.click(e[0].screen.x, e[0].screen.y); await p.waitForTimeout(60); }
  await p.waitForTimeout(80);
  await p.screenshot({ path: `${out}/3-${d}.png` });
  if (d === "flick") { await until("interlude"); await p.waitForTimeout(500); await p.screenshot({ path: `${out}/4-interlude.png` }); }
}
await until("results"); await p.waitForTimeout(3600);
await p.screenshot({ path: `${out}/5-results.png` });
for (const l of "LOK") await p.locator(`.key[data-k="${l}"]`).click();
await p.locator("#done").click(); await p.waitForTimeout(700);
await p.screenshot({ path: `${out}/6-saved.png` });
await p.goto(base + "/board.html"); await p.waitForTimeout(800);
await p.screenshot({ path: `${out}/7-board.png` });
await b.close();
console.log("shots done");
