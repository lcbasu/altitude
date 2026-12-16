import { expect, test } from "@playwright/test";
import { phase, playRun, signInitials, waitPhase } from "./bot";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
});

test("full booth loop: start, four drills, results, initials, live board, clean reset", async ({ page, context }) => {
  await page.goto("/");
  const board = await context.newPage();
  await board.goto("/board.html");
  await expect(board.locator("#tv-list")).toContainText("The sky is empty");

  await expect(page.locator("#s-attract")).toHaveClass(/on/);
  await page.mouse.click(800, 450);
  await waitPhase(page, "intro");
  await playRun(page);

  await expect(page.locator("#s-results")).toHaveClass(/on/);
  await expect(page.locator("body")).toHaveClass(/landed/, { timeout: 8000 });
  const outcome = await page.evaluate(() => (window.__altitude as { outcome(): { altitude: number; tier: string; scores: number[] } }).outcome());
  console.log("bot outcome", JSON.stringify(outcome));
  expect(outcome.altitude).toBeGreaterThan(6000);
  for (const s of outcome.scores) expect(s).toBeGreaterThan(300);
  await expect(page.locator("#res-alt")).toHaveText(`${outcome.altitude.toLocaleString("en-US")} m`);
  await expect(page.locator("#res-tier")).toHaveText(outcome.tier);
  await expect(page.locator("#res-bars li")).toHaveCount(4);

  await signInitials(page, "LOK");
  await expect(page.locator("#s-saved")).toHaveClass(/on/);
  await expect(page.locator("#saved-rank")).toHaveText("#1 today");
  await expect(page.locator("#saved-board li.me")).toContainText("LOK");

  // Second monitor updated live, no reload.
  await expect(board.locator("#tv-list li").first()).toContainText("LOK");
  await expect(board.locator("#tv-plays")).toHaveText("1");

  // Click through to attract: clean reset for the next pilot.
  await page.mouse.click(800, 450);
  await waitPhase(page, "attract");
  await expect(page.locator("#attract-top")).toContainText("LOK");
  await page.mouse.click(800, 450);
  await waitPhase(page, "intro");
});

test("walk-away player auto-saves as ??? and the booth returns to attract", async ({ page }) => {
  await page.goto("/?speed=10");
  await page.mouse.click(800, 450);
  await playRun(page, { lazy: true });
  await waitPhase(page, "saved", 30_000);
  await expect(page.locator("#saved-board li.me")).toContainText("???");
  await waitPhase(page, "attract", 30_000);
});

test("keyboard works for initials and start", async ({ page }) => {
  await page.goto("/?speed=10");
  await page.keyboard.press("Enter");
  await waitPhase(page, "intro");
  await playRun(page, { lazy: true });
  await page.keyboard.type("ab9");
  await page.keyboard.press("Backspace");
  await page.keyboard.type("z");
  await page.keyboard.press("Enter");
  await expect(page.locator("#saved-board li.me")).toContainText("ABZ");
});

test("operator panel: settings persist, CSV export, two-step reset", async ({ page }) => {
  await page.goto("/?speed=10");
  await page.mouse.click(800, 450);
  await playRun(page, { lazy: true });
  await signInitials(page, "OPS");
  await page.keyboard.press("Control+Shift+O");
  await expect(page.locator("#operator")).toBeVisible();
  await page.locator("#op-event").fill("Test Arena");
  await page.locator("#op-event").dispatchEvent("change");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.locator("#op-csv").click()]);
  expect(dl.suggestedFilename()).toMatch(/^altitude-\d{4}-\d{2}-\d{2}\.csv$/);
  await page.locator("#op-reset").click();
  await expect(page.locator("#op-reset")).toHaveText("Click again to reset");
  await page.locator("#op-reset").click();
  await expect(page.locator("#op-reset")).toHaveText("Cleared 1");
  await page.reload();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("altitude:v1:settings")!).event)).toBe("Test Arena");
  expect(await phase(page)).toBe("attract");
});

test("hiding the tab mid-run voids the run instead of saving a broken score", async ({ page }) => {
  await page.goto("/");
  await page.mouse.click(800, 450);
  await waitPhase(page, "drill");
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  expect(await phase(page)).toBe("attract");
  expect(await page.evaluate(() => localStorage.getItem("altitude:v1:entries"))).toBeNull();
});

test("works offline after first load (service worker)", async ({ page, context }) => {
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator(".wordmark")).toHaveText("Altitude");
  await page.goto("/board.html");
  await expect(page.locator("#tv-list")).toBeVisible();
  await context.setOffline(false);
});
