// Stills at the middle of each scene for review: node stills.mjs
import { chromium } from "@playwright/test";
import path from "node:path";
const dir = path.dirname(new URL(import.meta.url).pathname);
const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
await p.goto("file://" + path.join(dir, "film.html"));
await p.evaluate(() => window.READY);
const tl = await p.evaluate(() => window.TIMELINE);
console.log("total", tl.total, Object.fromEntries(Object.entries(tl.T).map(([k, v]) => [k, +v.start.toFixed(1)])));
for (const id of tl.order) {
  const s = tl.T[id];
  const t = s.start + s.len * (id === "booth" || id === "jetbrains" || id === "close" ? 0.85 : 0.5);
  await p.evaluate((t) => window.seek(t), t);
  await p.waitForTimeout(150);
  await p.screenshot({ path: path.join(dir, "stills", `${id}.jpg`), quality: 70, type: "jpeg" });
}
await b.close();
