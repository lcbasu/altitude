import type { DrillId } from "../core/scoring";

/** The arena is a fixed virtual space; the renderer letterboxes it onto any screen. */
export const ARENA_W = 1600;
export const ARENA_H = 900;
export const DRILL_MS = 15000;

export type EntityKind = "target" | "orb" | "enemy" | "ally" | "core";

/** What the renderer draws and the test bot reads. Arena coordinates. */
export interface Entity {
  id: number;
  kind: EntityKind;
  x: number;
  y: number;
  r: number;
  /** 0..1, how far through its life the entity is (for shrink/fade). */
  life: number;
  /** Clutch only: radius of the closing ring. */
  ring?: number;
  /** Track only: whether the pointer is on it. */
  on?: boolean;
}

export type Feedback =
  | { kind: "hit"; x: number; y: number; quality: number }
  | { kind: "miss"; x: number; y: number }
  | { kind: "wrong"; x: number; y: number }
  | { kind: "expire"; x: number; y: number };

export interface DrillResult {
  id: DrillId;
  score: number;
  /** Human-readable evidence for the results card. */
  stats: Record<string, number>;
  headline: string;
}

export interface Drill {
  readonly id: DrillId;
  readonly title: string;
  readonly skill: string;
  readonly hint: string;
  /** Advance the drill to time t (ms since drill start). Returns feedback events (expiries). */
  update(t: number): Feedback[];
  pointerDown(x: number, y: number, t: number): Feedback | null;
  pointerMove(x: number, y: number): void;
  entities(): Entity[];
  /** Live 0..1000 estimate for the HUD. */
  liveScore(): number;
  result(): DrillResult;
}
