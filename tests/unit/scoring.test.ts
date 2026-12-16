import { describe, expect, it } from "vitest";
import { archetypeFor, clampScore, MAX_ALTITUDE, percentileAmong, tierFor, tierProgress, TIERS, toAltitude } from "../../src/core/scoring";

describe("scoring", () => {
  it("maps four perfect drills to the max altitude and Cloud Nine", () => {
    expect(toAltitude([1000, 1000, 1000, 1000])).toBe(MAX_ALTITUDE);
    expect(tierFor(MAX_ALTITUDE).name).toBe("Cloud Nine");
  });
  it("maps zero to the runway", () => {
    expect(toAltitude([0, 0, 0, 0])).toBe(0);
    expect(tierFor(0).name).toBe("Runway");
  });
  it("clamps bad scores instead of trusting them", () => {
    expect(clampScore(NaN)).toBe(0);
    expect(clampScore(5000)).toBe(1000);
    expect(clampScore(-3)).toBe(0);
    expect(toAltitude([5000, -1, NaN, 500])).toBe(3750);
  });
  it("tiers are strictly ascending and the floors are inclusive", () => {
    for (let i = 1; i < TIERS.length; i++) expect(TIERS[i]!.min).toBeGreaterThan(TIERS[i - 1]!.min);
    for (const t of TIERS) expect(tierFor(t.min).name).toBe(t.name);
    expect(tierFor(TIERS[2]!.min - 1).name).toBe(TIERS[1]!.name);
  });
  it("reports progress to the next tier", () => {
    const p = tierProgress(2750);
    expect(p.tier.name).toBe("Stratus");
    expect(p.next?.name).toBe("Cumulus");
    expect(p.progress).toBeCloseTo(0.5);
    expect(tierProgress(9999).next).toBeNull();
  });
  it("picks the strongest drill as playstyle, flat profiles are all-rounders", () => {
    expect(archetypeFor([900, 300, 300, 300])).toBe("flick");
    expect(archetypeFor([300, 300, 300, 800])).toBe("clutch");
    expect(archetypeFor([600, 650, 620, 700])).toBe("all");
    expect(archetypeFor([48, 0, 0, 0])).toBe("cadet");
  });
  it("percentile counts strictly lower runs", () => {
    expect(percentileAmong(5000, [])).toBe(100);
    expect(percentileAmong(5000, [1000, 2000, 6000, 7000])).toBe(50);
  });
});
