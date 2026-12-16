import { clamp01 } from "../core/scoring";
import { mulberry32, range } from "../core/rng";
import { ARENA_H, ARENA_W, DRILL_MS, type Drill, type DrillResult, type Entity, type Feedback } from "./drill";

/**
 * CLUTCH: a ring closes on a core. Click the instant it lines up with the core's edge.
 * Fixed schedule of rounds that get quicker, so everyone gets the same number of chances.
 * Measures timing precision under rising pressure.
 */
export const CLUTCH = {
  coreR: 62,
  startR: 380,
  /** Error (ms) that scores zero for a round. */
  zeroAtMs: 200,
  gapMs: 450,
};

interface Round {
  id: number;
  x: number;
  y: number;
  start: number;
  dur: number;
  /** Moment the ring meets the core edge. */
  ideal: number;
  errMs: number | null;
}

export class ClutchDrill implements Drill {
  readonly id = "clutch" as const;
  readonly title = "Clutch";
  readonly skill = "Timing under pressure";
  readonly hint = "Click when the ring meets the core.";

  readonly rounds: Round[] = [];
  private now = 0;
  private stray = 0;

  constructor(seed: number) {
    const rng = mulberry32(seed);
    let t = 500;
    let id = 1;
    for (;;) {
      const dur = Math.max(820, 1600 - (id - 1) * 95);
      if (t + dur > DRILL_MS) break;
      const ideal = t + dur * (1 - CLUTCH.coreR / CLUTCH.startR);
      this.rounds.push({
        id: id++,
        x: range(rng, 420, ARENA_W - 420),
        y: range(rng, 340, ARENA_H - 300),
        start: t,
        dur,
        ideal,
        errMs: null,
      });
      t += dur + CLUTCH.gapMs;
    }
  }

  private current(t: number): Round | null {
    for (const r of this.rounds) if (t >= r.start && t < r.start + r.dur) return r;
    return null;
  }

  ringAt(r: Round, t: number): number {
    return Math.max(0, CLUTCH.startR * (1 - (t - r.start) / r.dur));
  }

  update(t: number): Feedback[] {
    this.now = t;
    return [];
  }

  pointerDown(x: number, y: number, t: number): Feedback | null {
    this.now = t;
    const r = this.current(t);
    if (!r || r.errMs !== null) {
      this.stray++;
      return { kind: "miss", x, y };
    }
    r.errMs = Math.abs(t - r.ideal);
    const q = roundQuality(r.errMs);
    return q > 0 ? { kind: "hit", x: r.x, y: r.y, quality: q } : { kind: "wrong", x: r.x, y: r.y };
  }

  pointerMove(): void {}

  entities(): Entity[] {
    const r = this.current(this.now);
    if (!r || r.errMs !== null) return [];
    return [{ id: r.id, kind: "core", x: r.x, y: r.y, r: CLUTCH.coreR, ring: this.ringAt(r, this.now), life: (this.now - r.start) / r.dur }];
  }

  /** Arena-time ideal click moment of the current round (for the test bot). */
  idealNow(): number | null {
    const r = this.current(this.now);
    return r && r.errMs === null ? r.ideal : null;
  }

  liveScore(): number {
    const sum = this.rounds.reduce((a, r) => a + (r.errMs === null ? 0 : roundQuality(r.errMs)), 0);
    return Math.round((1000 * sum) / this.rounds.length);
  }

  result(): DrillResult {
    const taken = this.rounds.filter((r) => r.errMs !== null);
    const avg = taken.length ? Math.round(taken.reduce((a, r) => a + (r.errMs ?? 0), 0) / taken.length) : 0;
    const perfect = taken.filter((r) => (r.errMs ?? 999) <= 30).length;
    return {
      id: this.id,
      score: this.liveScore(),
      stats: { rounds: this.rounds.length, taken: taken.length, avgErrorMs: avg, perfect },
      headline: taken.length ? `${avg} ms off · ${perfect} perfect` : "No rounds taken",
    };
  }
}

export function roundQuality(errMs: number): number {
  return clamp01(1 - errMs / CLUTCH.zeroAtMs);
}
