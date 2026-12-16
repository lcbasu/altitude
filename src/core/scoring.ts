/** Pure scoring: drill scores (0..1000 each) become an altitude, a tier and a playstyle. */

export type DrillId = "flick" | "track" | "read" | "clutch";
export const DRILL_ORDER: readonly DrillId[] = ["flick", "track", "read", "clutch"];

export const MAX_ALTITUDE = 10000;

export interface Tier {
  name: string;
  min: number;
  blurb: string;
}

/** Cloud layers from the ground up. Cloud Nine is the top. */
export const TIERS: readonly Tier[] = [
  { name: "Runway", min: 0, blurb: "Wheels up. Every pro starts here." },
  { name: "Stratus", min: 2000, blurb: "Off the ground and climbing." },
  { name: "Cumulus", min: 3500, blurb: "Solid lift. Real game sense." },
  { name: "Altocumulus", min: 5000, blurb: "Above the pack. Scrim-ready." },
  { name: "Cirrus", min: 6500, blurb: "Thin air. Ranked demon." },
  { name: "Jet Stream", min: 8000, blurb: "Pro-level hands." },
  { name: "Cloud Nine", min: 9200, blurb: "The top of the sky. Legendary." },
];

export function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

export function toAltitude(scores: readonly number[]): number {
  const total = scores.reduce((a, b) => a + clampScore(b), 0);
  return Math.round((total / (DRILL_ORDER.length * 1000)) * MAX_ALTITUDE);
}

export function clampScore(s: number): number {
  if (!Number.isFinite(s)) return 0;
  return Math.round(Math.min(1000, Math.max(0, s)));
}

export function tierFor(altitude: number): Tier {
  let t = TIERS[0]!;
  for (const tier of TIERS) if (altitude >= tier.min) t = tier;
  return t;
}

/** Progress (0..1) from the current tier floor to the next one. */
export function tierProgress(altitude: number): { tier: Tier; next: Tier | null; progress: number } {
  const tier = tierFor(altitude);
  const idx = TIERS.indexOf(tier);
  const next = TIERS[idx + 1] ?? null;
  const progress = next ? clamp01((altitude - tier.min) / (next.min - tier.min)) : 1;
  return { tier, next, progress };
}

export type Archetype = DrillId | "all" | "cadet";

export const ARCHETYPES: Record<Archetype, { name: string; line: string }> = {
  flick: { name: "Entry", line: "First in, first shot. Your flicks open rounds." },
  track: { name: "Tracker", line: "Glued to the target. Nothing slips your crosshair." },
  read: { name: "Playmaker", line: "You read the field and only fire when it counts." },
  clutch: { name: "Closer", line: "Ice in the veins. You time the moment perfectly." },
  all: { name: "All-Rounder", line: "No weak spot. Every drill, same level." },
  cadet: { name: "Cadet", line: "Every legend starts on the runway. One more flight?" },
};

/** Playstyle from the strongest drill; a flat profile is an All-Rounder; a very low run is a Cadet. */
export function archetypeFor(scores: readonly number[]): Archetype {
  const s = DRILL_ORDER.map((_, i) => clampScore(scores[i] ?? 0));
  const max = Math.max(...s);
  const min = Math.min(...s);
  if (max < 250) return "cadet";
  if (max - min < 120) return "all";
  return DRILL_ORDER[s.indexOf(max)]!;
}

/** Percentile of an altitude among today's runs, 0..100 ("higher than N% of players today"). */
export function percentileAmong(altitude: number, others: readonly number[]): number {
  if (others.length === 0) return 100;
  const below = others.filter((a) => a < altitude).length;
  return Math.round((below / others.length) * 100);
}
