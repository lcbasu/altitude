import { expect, test } from "@playwright/test";
import { playRun, signInitials, waitPhase } from "./bot";

/**
 * Booth endurance: many back-to-back sessions in one page, like a full event day.
 * Checks the heap and DOM do not grow, frames stay smooth, and every run lands on the board.
 * Time runs 8x (?speed=8) so 25 sessions take minutes, not half an hour.
 */
const RUNS = Number(process.env.SOAK_RUNS ?? 25);

test(`soak: ${RUNS} consecutive sessions without leaks or slowdown`, async ({ page }) => {
  test.setTimeout(RUNS * 40_000);
  await page.goto("/?speed=8");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  const metrics = async () => {
    await cdp.send("HeapProfiler.collectGarbage");
    const { metrics } = await cdp.send("Performance.getMetrics");
    const m = Object.fromEntries(metrics.map((x) => [x.name, x.value]));
    return { heapMB: m.JSHeapUsedSize! / 1048576, nodes: m.Nodes!, listeners: m.JSEventListeners! };
  };
  const samples: { heapMB: number; nodes: number; listeners: number }[] = [];
  for (let i = 0; i < RUNS; i++) {
    await waitPhase(page, "attract");
    await page.mouse.click(800, 450);
    await waitPhase(page, "intro");
    await playRun(page, { lazy: i % 3 === 2 });
    const l = String.fromCharCode(65 + (i % 26));
    await signInitials(page, l + l + l);
    await waitPhase(page, "saved");
    await page.mouse.click(800, 450);
    samples.push(await metrics());
  }
  const first = samples[2]!;
  const lastS = samples[samples.length - 1]!;
  const frames = await page.evaluate(() => (window.__altitude as { frameStats(): { p50: number; p95: number; max: number } }).frameStats());
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("altitude:v1:entries") ?? "[]").length);
  const report = { runs: RUNS, stored, heapMB: { after3: +first.heapMB.toFixed(2), end: +lastS.heapMB.toFixed(2) }, nodes: { after3: first.nodes, end: lastS.nodes }, listeners: { after3: first.listeners, end: lastS.listeners }, frameMs: frames };
  console.log("SOAK", JSON.stringify(report));
  test.info().annotations.push({ type: "soak", description: JSON.stringify(report) });
  expect(stored).toBe(RUNS);
  expect(lastS.heapMB - first.heapMB).toBeLessThan(3);
  // The board lists grow until today's top 10 is full, then stay flat.
  expect(lastS.nodes - first.nodes).toBeLessThan(200);
  expect(lastS.listeners - first.listeners).toBeLessThanOrEqual(5);
  // Booth hardware has a GPU; CI runners render canvas in software, so CI gets a looser frame budget.
  expect(frames.p95).toBeLessThan(process.env.CI ? 50 : 25);
});
