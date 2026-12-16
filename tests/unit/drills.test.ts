import { describe, expect, it } from "vitest";
import { ClutchDrill, CLUTCH, roundQuality } from "../../src/drills/clutch";
import { ARENA_H, ARENA_W, DRILL_MS, type Drill } from "../../src/drills/drill";
import { FLICK, FlickDrill, flickQuality } from "../../src/drills/flick";
import { ReadDrill } from "../../src/drills/read";
import { TrackDrill } from "../../src/drills/track";

/** Runs a drill with a bot: reacts after `rt` ms, frame step 16 ms. */
function playFlick(d: FlickDrill, rt: number) {
  let seenAt = new Map<number, number>();
  for (let t = 0; t <= DRILL_MS; t += 16) {
    d.update(t);
    for (const e of d.entities()) {
      if (!seenAt.has(e.id)) seenAt.set(e.id, t);
      if (t - seenAt.get(e.id)! >= rt) d.pointerDown(e.x, e.y, t);
    }
  }
  return d.result();
}

describe("flick", () => {
  it("is the same course for the same seed", () => {
    expect(playFlick(new FlickDrill(1), 250)).toEqual(playFlick(new FlickDrill(1), 250));
  });
  it("rewards faster reactions", () => {
    const fast = playFlick(new FlickDrill(9), 220);
    const slow = playFlick(new FlickDrill(9), 650);
    expect(fast.score).toBeGreaterThan(slow.score);
    expect(fast.stats.hits).toBeGreaterThan(slow.stats.hits!);
    expect(fast.score).toBeGreaterThan(850);
  });
  it("punishes spam clicking and pre-clicks", () => {
    const d = new FlickDrill(3);
    for (let t = 0; t < DRILL_MS; t += 30) d.pointerDown(5, 5, t);
    expect(d.result().score).toBe(0);
    expect(d.result().stats.hits).toBe(0);
  });
  it("expires ignored targets and keeps targets inside the arena", () => {
    const d = new FlickDrill(4);
    for (let t = 0; t <= DRILL_MS; t += 16) {
      d.update(t);
      for (const e of d.entities()) {
        expect(e.x - e.r).toBeGreaterThan(0);
        expect(e.x + e.r).toBeLessThan(ARENA_W);
        expect(e.y + e.r).toBeLessThan(ARENA_H);
      }
    }
    expect(d.result().stats.timeouts).toBeGreaterThan(5);
  });
  it("quality falls with reaction time", () => {
    expect(flickQuality(150)).toBe(1);
    expect(flickQuality(1000)).toBeCloseTo(0.2);
    expect(flickQuality(600)).toBeLessThan(flickQuality(300));
    expect(FLICK.radius).toBeGreaterThan(30);
  });
});

describe("track", () => {
  it("scores near-max for perfect tracking and zero for no input", () => {
    const d = new TrackDrill(5);
    for (let t = 0; t <= DRILL_MS; t += 16) {
      const p = d.at(t);
      d.pointerMove(p.x, p.y);
      d.update(t);
    }
    expect(d.result().stats.onTargetPct).toBeGreaterThan(97);
    expect(d.result().score).toBe(1000);
    const idle = new TrackDrill(5);
    idle.update(DRILL_MS);
    expect(idle.result().score).toBe(0);
  });
  it("a single long frame cannot award a streak the orb did not allow", () => {
    const d = new TrackDrill(6);
    const p = d.at(0);
    d.pointerMove(p.x, p.y);
    d.update(DRILL_MS); // one giant frame, pointer parked
    expect(d.result().stats.onTargetPct).toBeLessThan(30);
  });
  it("orb stays inside the arena", () => {
    const d = new TrackDrill(8);
    for (let t = 0; t <= DRILL_MS; t += 50) {
      const p = d.at(t);
      expect(p.x).toBeGreaterThan(0);
      expect(p.x).toBeLessThan(ARENA_W);
      expect(p.y).toBeGreaterThan(0);
      expect(p.y).toBeLessThan(ARENA_H);
    }
  });
});

describe("read", () => {
  function play(d: ReadDrill, clickAllies: boolean) {
    for (let t = 0; t <= DRILL_MS; t += 16) {
      d.update(t);
      for (const e of d.entities()) if (e.life > 0.3 && (e.kind === "enemy" || clickAllies)) d.pointerDown(e.x, e.y, t);
    }
    return d.result();
  }
  it("rewards discipline and punishes friendly fire", () => {
    const good = play(new ReadDrill(11), false);
    const trigger = play(new ReadDrill(11), true);
    expect(good.stats.friendlyFire).toBe(0);
    expect(good.stats.hits).toBe(good.stats.threats);
    expect(good.score).toBeGreaterThan(800);
    expect(trigger.score).toBeLessThan(good.score / 2);
  });
  it("has both kinds and a fixed schedule", () => {
    const d = new ReadDrill(12);
    expect(d.schedule.some((s) => s.kind === "ally")).toBe(true);
    expect(d.enemies()).toBeGreaterThan(10);
    expect(new ReadDrill(12).schedule.map((s) => s.at)).toEqual(d.schedule.map((s) => s.at));
  });
  it("counts expired threats as missed", () => {
    const d = new ReadDrill(13);
    d.update(DRILL_MS);
    expect(d.result().stats.missed).toBe(d.enemies());
    expect(d.result().score).toBe(0);
  });
});

describe("clutch", () => {
  it("perfect timing scores 1000, a fixed number of rounds for everyone", () => {
    const d = new ClutchDrill(21);
    for (const r of d.rounds) d.pointerDown(r.x, r.y, r.ideal);
    expect(d.result().score).toBe(1000);
    expect(d.result().stats.perfect).toBe(d.rounds.length);
    expect(d.rounds.length).toBeGreaterThanOrEqual(7);
  });
  it("only the first click per round counts", () => {
    const d = new ClutchDrill(22);
    const r = d.rounds[0]!;
    d.pointerDown(r.x, r.y, r.ideal + 150);
    d.pointerDown(r.x, r.y, r.ideal);
    expect(r.errMs).toBe(150);
  });
  it("ring meets the core edge exactly at the ideal moment", () => {
    const d = new ClutchDrill(23);
    const r = d.rounds[2]!;
    expect(d.ringAt(r, r.ideal)).toBeCloseTo(CLUTCH.coreR, 5);
    expect(roundQuality(CLUTCH.zeroAtMs)).toBe(0);
    expect(roundQuality(0)).toBe(1);
  });
});

describe("every drill", () => {
  it("never reports a score outside 0..1000", () => {
    const ds: Drill[] = [new FlickDrill(1), new TrackDrill(1), new ReadDrill(1), new ClutchDrill(1)];
    for (const d of ds) {
      for (let t = 0; t <= DRILL_MS; t += 37) {
        d.update(t);
        d.pointerMove((t * 7) % ARENA_W, (t * 3) % ARENA_H);
        if (t % 111 === 0) d.pointerDown((t * 7) % ARENA_W, (t * 3) % ARENA_H, t);
        const s = d.liveScore();
        expect(s).toBeGreaterThanOrEqual(0);
        expect(s).toBeLessThanOrEqual(1000);
      }
      const r = d.result();
      expect(r.score).toBeGreaterThanOrEqual(0);
      expect(r.score).toBeLessThanOrEqual(1000);
      expect(r.headline.length).toBeGreaterThan(0);
    }
  });
});
