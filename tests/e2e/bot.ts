import type { Page } from "@playwright/test";

type Ent = { kind: string; screen: { x: number; y: number }; life: number; ring?: number; r: number };
interface Api {
  phase(): string;
  drill(): string | null;
  drillTime(): number | null;
  entities(): Ent[];
  clutchIdeal(): number | null;
  speed: number;
}
declare global {
  interface Window {
    __alt: Api;
  }
}

export const phase = (p: Page) => p.evaluate(() => (window.__altitude as Api).phase());

export async function waitPhase(p: Page, want: string, timeout = 120_000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if ((await phase(p)) === want) return;
    await p.waitForTimeout(50);
  }
  throw new Error(`timed out waiting for phase ${want}, at ${await phase(p)}`);
}

/**
 * Plays the four drills through real mouse input until results.
 * Reaction delays are human-ish; clutch clicks ahead of the ideal moment to absorb input latency.
 */
export async function playRun(p: Page, opts: { lazy?: boolean } = {}) {
  const clicked = new Set<string>();
  for (;;) {
    const s = await p.evaluate(() => {
      const a = window.__altitude as Api;
      return { phase: a.phase(), drill: a.drill(), t: a.drillTime(), ents: a.entities(), ideal: a.clutchIdeal(), speed: a.speed };
    });
    if (s.phase === "results") return;
    if (s.phase !== "drill" || opts.lazy) {
      await p.waitForTimeout(30);
      continue;
    }
    const e = s.ents[0];
    if (s.drill === "track") {
      if (e) await p.mouse.move(e.screen.x, e.screen.y);
      continue;
    }
    if (!e) {
      await p.waitForTimeout(8);
      continue;
    }
    if (s.drill === "flick") {
      await p.mouse.click(e.screen.x, e.screen.y);
    } else if (s.drill === "read") {
      const enemy = s.ents.find((x) => x.kind === "enemy" && x.life > 0.15);
      const key = enemy ? `${Math.round(enemy.screen.x)},${Math.round(enemy.screen.y)}` : "";
      if (enemy && !clicked.has(key)) {
        clicked.add(key);
        await p.mouse.click(enemy.screen.x, enemy.screen.y);
      } else await p.waitForTimeout(8);
    } else if (s.drill === "clutch" && s.ideal !== null && s.t !== null) {
      const lead = 25 * s.speed;
      if (s.t >= s.ideal - lead) await p.mouse.click(e.screen.x, e.screen.y);
      else await p.waitForTimeout(4);
    }
  }
}

export async function signInitials(p: Page, letters: string) {
  for (const l of letters) await p.locator(`.key[data-k="${l}"]`).click();
  await p.locator("#done").click();
}
