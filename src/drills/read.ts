import { clamp01 } from "../core/scoring";
import { mulberry32, range } from "../core/rng";
import { ARENA_H, ARENA_W, DRILL_MS, type Drill, type DrillResult, type Entity, type Feedback } from "./drill";

/**
 * READ: shapes pop up; click the red diamonds (threats), never the blue circles (teammates).
 * A go/no-go test of decision speed and discipline. Shape AND colour differ, so it is colour-blind safe.
 */
export const READ = {
  radius: 44,
  lifetimeMs: 950,
  allyShare: 0.35,
  friendlyFirePenalty: 2.5,
  /** Reaction time that starts to cost score, and the floor of the speed factor. */
  fastMs: 320,
  slowMs: 900,
};

interface Spawn {
  id: number;
  kind: "enemy" | "ally";
  x: number;
  y: number;
  at: number;
  state: "pending" | "live" | "hit" | "gone";
}

export class ReadDrill implements Drill {
  readonly id = "read" as const;
  readonly title = "Read";
  readonly skill = "Decisions under pressure";
  readonly hint = "Click red diamonds. Never the blue circles.";

  readonly schedule: Spawn[] = [];
  private now = 0;
  private hits = 0;
  private friendly = 0;
  private missed = 0;
  private stray = 0;
  private rts: number[] = [];

  constructor(seed: number) {
    const rng = mulberry32(seed);
    let t = 700;
    let id = 1;
    while (t < DRILL_MS - READ.lifetimeMs) {
      const m = READ.radius + 50;
      this.schedule.push({
        id: id++,
        kind: rng() < READ.allyShare ? "ally" : "enemy",
        x: range(rng, m, ARENA_W - m),
        y: range(rng, m + 60, ARENA_H - m),
        at: t,
        state: "pending",
      });
      // Gaps tighten as the drill goes on.
      const pace = 1 - 0.35 * (t / DRILL_MS);
      t += range(rng, 430, 760) * pace;
    }
  }

  enemies(): number {
    return this.schedule.filter((s) => s.kind === "enemy").length;
  }

  update(t: number): Feedback[] {
    this.now = t;
    const out: Feedback[] = [];
    for (const s of this.schedule) {
      if (s.state === "pending" && t >= s.at) s.state = "live";
      if (s.state === "live" && t >= s.at + READ.lifetimeMs) {
        s.state = "gone";
        if (s.kind === "enemy") {
          this.missed++;
          out.push({ kind: "expire", x: s.x, y: s.y });
        }
      }
    }
    return out;
  }

  pointerDown(x: number, y: number, t: number): Feedback | null {
    this.update(t);
    // Topmost (latest) live shape under the cursor wins.
    for (let i = this.schedule.length - 1; i >= 0; i--) {
      const s = this.schedule[i]!;
      if (s.state !== "live" || Math.hypot(x - s.x, y - s.y) > READ.radius) continue;
      s.state = "hit";
      if (s.kind === "enemy") {
        this.hits++;
        const rt = t - s.at;
        this.rts.push(rt);
        return { kind: "hit", x: s.x, y: s.y, quality: 1 - 0.5 * clamp01((rt - READ.fastMs) / (READ.slowMs - READ.fastMs)) };
      }
      this.friendly++;
      return { kind: "wrong", x: s.x, y: s.y };
    }
    this.stray++;
    return { kind: "miss", x, y };
  }

  pointerMove(): void {}

  entities(): Entity[] {
    return this.schedule
      .filter((s) => s.state === "live")
      .map((s) => ({ id: s.id, kind: s.kind, x: s.x, y: s.y, r: READ.radius, life: clamp01((this.now - s.at) / READ.lifetimeMs) }));
  }

  private score(enemiesSoFar: number): number {
    if (enemiesSoFar === 0) return 0;
    const correct = clamp01((this.hits - READ.friendlyFirePenalty * this.friendly - 0.25 * this.stray) / enemiesSoFar);
    const avg = this.rts.length ? this.rts.reduce((a, b) => a + b, 0) / this.rts.length : READ.slowMs;
    const speed = 1 - 0.45 * clamp01((avg - READ.fastMs) / (READ.slowMs - READ.fastMs));
    return Math.round(1000 * correct * speed);
  }

  liveScore(): number {
    return this.score(this.enemies());
  }

  result(): DrillResult {
    const avg = this.rts.length ? Math.round(this.rts.reduce((a, b) => a + b, 0) / this.rts.length) : 0;
    return {
      id: this.id,
      score: this.score(this.enemies()),
      stats: { threats: this.enemies(), hits: this.hits, friendlyFire: this.friendly, missed: this.missed, avgReactionMs: avg },
      headline: `${this.hits}/${this.enemies()} threats · ${this.friendly} friendly fire`,
    };
  }
}
