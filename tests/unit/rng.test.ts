import { describe, expect, it } from "vitest";
import { courseSeed, dayKey, hashString, mulberry32 } from "../../src/core/rng";

describe("rng", () => {
  it("is deterministic per seed and in [0,1)", () => {
    const a = mulberry32(42), b = mulberry32(42);
    for (let i = 0; i < 1000; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });
  it("has a roughly uniform mean", () => {
    const r = mulberry32(7);
    let s = 0;
    for (let i = 0; i < 20000; i++) s += r();
    expect(s / 20000).toBeGreaterThan(0.48);
    expect(s / 20000).toBeLessThan(0.52);
  });
  it("gives every drill its own seed and changes daily", () => {
    expect(courseSeed("2027-01-05", "booth", "flick")).not.toBe(courseSeed("2027-01-05", "booth", "track"));
    expect(courseSeed("2027-01-05", "booth", "flick")).not.toBe(courseSeed("2027-01-06", "booth", "flick"));
    expect(hashString("abc")).toBe(hashString("abc"));
  });
  it("formats local days", () => {
    expect(dayKey(new Date(2027, 0, 5, 23, 59))).toBe("2027-01-05");
  });
});
