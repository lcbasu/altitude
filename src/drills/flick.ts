import { clamp01 } from "../core/scoring";
import { mulberry32, range, type Rng } from "../core/rng";
import { ARENA_H, ARENA_W, DRILL_MS, type Drill, type DrillResult, type Entity, type Feedback } from "./drill";

/**
 * FLICK: one target at a time, random spot, random delay so it cannot be pre-clicked.
 * Measures reaction time and accuracy. The spot sequence is seeded: same course for everyone today.
 */
export const FLICK = {
  radius: 42,
  lifetimeMs: 1400,
  delayMin: 220,
  delayMax: 620,
  /** Sum of hit quality a pro reaches in 15 s; maps to 1000. */
  proRaw: 21,
  misclickPenalty: 0.35,
};

/** Hit quality from reaction time: 1.0 at <=200 ms, falling to 0.2 at >=1000 ms. */
export function flickQuality(rtMs: number): number {
  return 1 - 0.8 * clamp01((rtMs - 200) / 800);
}

interface Target {
  id: number;
  x: number;
  y: number;
  appearAt: number;
}

export class FlickDrill implements Drill {
  readonly id = "flick" as const;
  readonly title = "Flick";
  readonly skill = "Reaction + precision";
  readonly hint = "Click each target as fast as you can.";

  private readonly rng: Rng;
  private target: Target;
  private nextId = 1;
  private hits = 0;
  private timeouts = 0;
  private misclicks = 0;
  private raw = 0;
  private rts: number[] = [];
  private now = 0;

  constructor(seed: number) {
    this.rng = mulberry32(seed);
    this.target = this.spawn(0);
  }

  private spawn(after: number): Target {
    const m = FLICK.radius + 40;
    return {
      id: this.nextId++,
      x: range(this.rng, m, ARENA_W - m),
      y: range(this.rng, m + 60, ARENA_H - m),
      appearAt: after + range(this.rng, FLICK.delayMin, FLICK.delayMax),
    };
  }

  update(t: number): Feedback[] {
    this.now = t;
    const out: Feedback[] = [];
    if (t >= DRILL_MS) return out;
    if (t > this.target.appearAt + FLICK.lifetimeMs) {
      this.timeouts++;
      out.push({ kind: "expire", x: this.target.x, y: this.target.y });
      this.target = this.spawn(this.target.appearAt + FLICK.lifetimeMs);
    }
    return out;
  }

  pointerDown(x: number, y: number, t: number): Feedback | null {
    this.update(t);
    if (t >= DRILL_MS) return null;
    const tg = this.target;
    if (t < tg.appearAt) {
      this.misclicks++;
      this.raw -= FLICK.misclickPenalty;
      return { kind: "miss", x, y };
    }
    if (Math.hypot(x - tg.x, y - tg.y) <= FLICK.radius) {
      const rt = t - tg.appearAt;
      const q = flickQuality(rt);
      this.hits++;
      this.rts.push(rt);
      this.raw += q;
      this.target = this.spawn(t);
      return { kind: "hit", x: tg.x, y: tg.y, quality: q };
    }
    this.misclicks++;
    this.raw -= FLICK.misclickPenalty;
    return { kind: "miss", x, y };
  }

  pointerMove(): void {}

  entities(): Entity[] {
    const tg = this.target;
    if (this.now < tg.appearAt || this.now >= DRILL_MS) return [];
    return [{ id: tg.id, kind: "target", x: tg.x, y: tg.y, r: FLICK.radius, life: clamp01((this.now - tg.appearAt) / FLICK.lifetimeMs) }];
  }

  liveScore(): number {
    return Math.round(1000 * clamp01(this.raw / FLICK.proRaw));
  }

  result(): DrillResult {
    const avg = this.rts.length ? Math.round(this.rts.reduce((a, b) => a + b, 0) / this.rts.length) : 0;
    const shots = this.hits + this.misclicks;
    const acc = shots ? Math.round((this.hits / shots) * 100) : 0;
    return {
      id: this.id,
      score: this.liveScore(),
      stats: { hits: this.hits, avgReactionMs: avg, accuracyPct: acc, timeouts: this.timeouts },
      headline: this.hits ? `${this.hits} hits · ${avg} ms avg` : "No hits",
    };
  }
}
