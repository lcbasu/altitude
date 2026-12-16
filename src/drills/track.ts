import { clamp01 } from "../core/scoring";
import { mulberry32, range } from "../core/rng";
import { ARENA_H, ARENA_W, DRILL_MS, type Drill, type DrillResult, type Entity, type Feedback } from "./drill";

/**
 * TRACK: keep the cursor on a drifting orb that speeds up. No clicking.
 * Measures smooth tracking, the skill behind spraying and following strafes.
 */
export const TRACK = {
  radius: 48,
  /** On-target share that scores 0 and 1000. */
  floor: 0.15,
  pro: 0.85,
  /** Path time warp: tau = t + accel * t^2 (seconds), so the orb speeds up. */
  accel: 0.045,
  maxStepMs: 100,
};

export class TrackDrill implements Drill {
  readonly id = "track" as const;
  readonly title = "Track";
  readonly skill = "Smooth tracking";
  readonly hint = "Keep your cursor on the orb. No clicking.";

  private readonly w: number[];
  private readonly ph: number[];
  private px: number | null = null;
  private py = 0;
  private last = 0;
  private onMs = 0;
  private seenMs = 0;
  private on = false;
  private pos = { x: ARENA_W / 2, y: ARENA_H / 2 };

  constructor(seed: number) {
    const rng = mulberry32(seed);
    this.w = [range(rng, 0.55, 0.75), range(rng, 1.1, 1.5), range(rng, 0.45, 0.65), range(rng, 0.95, 1.35)];
    this.ph = [0, 1, 2, 3].map(() => range(rng, 0, Math.PI * 2));
    this.pos = this.at(0);
  }

  /** Orb position at drill time t (ms). Pure, so tests and the renderer agree. */
  at(tMs: number): { x: number; y: number } {
    const s = tMs / 1000;
    const tau = s + TRACK.accel * s * s;
    const [w0, w1, w2, w3] = this.w as [number, number, number, number];
    const [p0, p1, p2, p3] = this.ph as [number, number, number, number];
    const ax = ARENA_W / 2 - TRACK.radius - 70;
    const ay = ARENA_H / 2 - TRACK.radius - 70;
    return {
      x: ARENA_W / 2 + ax * (0.62 * Math.sin(w0 * tau + p0) + 0.38 * Math.sin(w1 * tau + p1)),
      y: ARENA_H / 2 + 30 + ay * (0.62 * Math.sin(w2 * tau + p2) + 0.38 * Math.sin(w3 * tau + p3)),
    };
  }

  update(t: number): Feedback[] {
    const end = Math.min(t, DRILL_MS);
    // Integrate in small steps so a slow frame cannot award a long on-target streak.
    while (this.last < end) {
      const step = Math.min(TRACK.maxStepMs, end - this.last);
      const mid = this.at(this.last + step / 2);
      const on = this.px !== null && Math.hypot(this.px - mid.x, this.py - mid.y) <= TRACK.radius;
      if (on) this.onMs += step;
      this.seenMs += step;
      this.last += step;
      this.on = on;
    }
    this.pos = this.at(end);
    return [];
  }

  pointerDown(): Feedback | null {
    return null;
  }

  pointerMove(x: number, y: number): void {
    this.px = x;
    this.py = y;
  }

  entities(): Entity[] {
    if (this.last >= DRILL_MS) return [];
    return [{ id: 1, kind: "orb", x: this.pos.x, y: this.pos.y, r: TRACK.radius, life: this.last / DRILL_MS, on: this.on }];
  }

  share(): number {
    return this.seenMs ? this.onMs / this.seenMs : 0;
  }

  liveScore(): number {
    // Score against the full drill length so the live number only ever climbs.
    const share = this.onMs / DRILL_MS;
    return Math.round(1000 * clamp01((share - TRACK.floor * (this.seenMs / DRILL_MS)) / (TRACK.pro - TRACK.floor)));
  }

  result(): DrillResult {
    const pct = Math.round(this.share() * 100);
    return {
      id: this.id,
      score: Math.round(1000 * clamp01((this.share() - TRACK.floor) / (TRACK.pro - TRACK.floor))),
      stats: { onTargetPct: pct, onTargetMs: Math.round(this.onMs) },
      headline: `${pct}% on target`,
    };
  }
}
