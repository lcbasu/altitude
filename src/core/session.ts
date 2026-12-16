/**
 * The booth loop as a pure state machine driven by a clock:
 * attract -> intro -> drill x4 (with interludes) -> results (enter initials) -> saved -> attract.
 * No DOM here, so the whole loop is unit-tested with a fake clock.
 */
import { ClutchDrill } from "../drills/clutch";
import { DRILL_MS, type Drill, type DrillResult, type Feedback } from "../drills/drill";
import { FlickDrill } from "../drills/flick";
import { ReadDrill } from "../drills/read";
import { TrackDrill } from "../drills/track";
import { courseSeed } from "./rng";
import { ARCHETYPES, archetypeFor, DRILL_ORDER, toAltitude, tierFor, type Archetype, type DrillId } from "./scoring";

export type Phase = "attract" | "intro" | "drill" | "interlude" | "results" | "saved";

export const TIMING = {
  introMs: 3000,
  interludeMs: 2200,
  /** Results with no input for this long auto-save as "???" and move on. */
  resultsIdleMs: 30000,
  savedMs: 8000,
};

export interface Outcome {
  results: DrillResult[];
  scores: number[];
  altitude: number;
  tier: string;
  archetype: Archetype;
  archetypeName: string;
}

export function makeDrill(id: DrillId, seed: number): Drill {
  switch (id) {
    case "flick":
      return new FlickDrill(seed);
    case "track":
      return new TrackDrill(seed);
    case "read":
      return new ReadDrill(seed);
    case "clutch":
      return new ClutchDrill(seed);
  }
}

export function outcomeOf(results: DrillResult[]): Outcome {
  const scores = results.map((r) => r.score);
  const altitude = toAltitude(scores);
  const archetype = archetypeFor(scores);
  return { results, scores, altitude, tier: tierFor(altitude).name, archetype, archetypeName: ARCHETYPES[archetype].name };
}

export type SessionEvent =
  | { type: "phase"; phase: Phase; drill?: Drill }
  | { type: "feedback"; fb: Feedback }
  | { type: "drillDone"; result: DrillResult };

export class Session {
  phase: Phase = "attract";
  phaseStart = 0;
  lastInput = 0;
  drillIndex = -1;
  drill: Drill | null = null;
  results: DrillResult[] = [];
  outcome: Outcome | null = null;
  private listeners: ((e: SessionEvent) => void)[] = [];

  /** Rank of the saved entry for today, set by submit(). */
  saved: { initials: string; rank: number; id: string } | null = null;

  constructor(
    private day: () => string,
    private event: () => string,
    /** Writes the run to the leaderboard; returns its id and today's rank. */
    private persist: (o: Outcome, initials: string) => { id: string; rank: number },
  ) {}

  on(fn: (e: SessionEvent) => void): () => void {
    this.listeners.push(fn);
    return () => {
      this.listeners = this.listeners.filter((f) => f !== fn);
    };
  }

  private emit(e: SessionEvent): void {
    for (const fn of this.listeners) fn(e);
  }

  private go(phase: Phase, now: number): void {
    this.phase = phase;
    this.phaseStart = now;
    this.lastInput = now;
    this.emit({ type: "phase", phase, drill: this.drill ?? undefined });
  }

  /** Time inside the current phase. */
  elapsed(now: number): number {
    return now - this.phaseStart;
  }

  start(now: number): void {
    if (this.phase !== "attract") return;
    this.results = [];
    this.outcome = null;
    this.saved = null;
    this.drillIndex = -1;
    this.drill = null;
    this.go("intro", now);
  }

  /** Back to attract with nothing saved (tab hidden, operator abort). */
  abort(now: number): void {
    this.drill = null;
    this.drillIndex = -1;
    this.results = [];
    this.outcome = null;
    this.go("attract", now);
  }

  private beginDrill(i: number, now: number): void {
    const id = DRILL_ORDER[i]!;
    this.drillIndex = i;
    this.drill = makeDrill(id, courseSeed(this.day(), this.event(), id));
    this.go("drill", now);
  }

  tick(now: number): void {
    const t = this.elapsed(now);
    switch (this.phase) {
      case "intro":
        if (t >= TIMING.introMs) this.beginDrill(0, now);
        break;
      case "drill": {
        const d = this.drill!;
        for (const fb of d.update(Math.min(t, DRILL_MS))) this.emit({ type: "feedback", fb });
        if (t >= DRILL_MS) {
          const result = d.result();
          this.results.push(result);
          this.emit({ type: "drillDone", result });
          if (this.results.length === DRILL_ORDER.length) {
            this.outcome = outcomeOf(this.results);
            this.drill = null;
            this.go("results", now);
          } else {
            this.go("interlude", now);
          }
        }
        break;
      }
      case "interlude":
        if (t >= TIMING.interludeMs) this.beginDrill(this.drillIndex + 1, now);
        break;
      case "results":
        if (now - this.lastInput >= TIMING.resultsIdleMs) this.submit("???", now);
        break;
      case "saved":
        if (t >= TIMING.savedMs) this.go("attract", now);
        break;
      case "attract":
        break;
    }
  }

  /** Save the run under these initials (or "???" on idle) and show the saved screen. */
  submit(initials: string, now: number): void {
    if (this.phase !== "results" || !this.outcome) return;
    const { id, rank } = this.persist(this.outcome, initials);
    this.saved = { initials, rank, id };
    this.go("saved", now);
  }

  /** Skip the saved screen early. */
  dismiss(now: number): void {
    if (this.phase === "saved") this.go("attract", now);
  }

  input(now: number): void {
    this.lastInput = now;
  }

  pointerDown(x: number, y: number, now: number): Feedback | null {
    this.lastInput = now;
    if (this.phase !== "drill" || !this.drill) return null;
    const t = this.elapsed(now);
    if (t >= DRILL_MS) return null;
    const fb = this.drill.pointerDown(x, y, t);
    if (fb) this.emit({ type: "feedback", fb });
    return fb;
  }

  pointerMove(x: number, y: number, now: number): void {
    this.lastInput = now;
    if (this.phase === "drill" && this.drill) this.drill.pointerMove(x, y);
  }
}
