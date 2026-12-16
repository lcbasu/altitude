import { describe, expect, it } from "vitest";
import { DRILL_MS } from "../../src/drills/drill";
import { Session, TIMING, type Phase } from "../../src/core/session";

function make() {
  const saved: string[] = [];
  const s = new Session(() => "2027-01-05", () => "test", (o, initials) => {
    saved.push(`${initials}:${o.altitude}`);
    return { id: "id" + saved.length, rank: saved.length };
  });
  const phases: Phase[] = [];
  s.on((e) => e.type === "phase" && phases.push(e.phase));
  return { s, saved, phases };
}

function run(s: Session, from: number, to: number) {
  for (let t = from; t <= to; t += 16) s.tick(t);
  return to;
}

describe("session loop", () => {
  it("plays start -> 4 drills -> results -> saved -> attract", () => {
    const { s, saved, phases } = make();
    s.start(0);
    let now = run(s, 0, TIMING.introMs + 4 * DRILL_MS + 3 * TIMING.interludeMs + 200);
    expect(s.phase).toBe("results");
    expect(s.results).toHaveLength(4);
    expect(s.outcome!.altitude).toBe(0); // nobody played
    s.submit("LOK", now);
    expect(saved).toEqual(["LOK:0"]);
    expect(s.phase).toBe("saved");
    now = run(s, now, now + TIMING.savedMs + 50);
    expect(s.phase).toBe("attract");
    expect(phases).toEqual(["intro", "drill", "interlude", "drill", "interlude", "drill", "interlude", "drill", "results", "saved", "attract"]);
  });
  it("auto-saves as ??? when the player walks away", () => {
    const { s, saved } = make();
    s.start(0);
    const end = TIMING.introMs + 4 * DRILL_MS + 3 * TIMING.interludeMs + 200;
    run(s, 0, end);
    run(s, end, end + TIMING.resultsIdleMs + 50);
    expect(saved).toEqual(["???:0"]);
    expect(s.phase).toBe("saved");
  });
  it("input on the results screen holds the idle timer", () => {
    const { s, saved } = make();
    s.start(0);
    let now = run(s, 0, TIMING.introMs + 4 * DRILL_MS + 3 * TIMING.interludeMs + 200);
    for (let i = 0; i < 5; i++) {
      now = run(s, now, now + TIMING.resultsIdleMs - 1000);
      s.input(now);
    }
    expect(saved).toHaveLength(0);
  });
  it("resets cleanly between players: no state leaks into the next run", () => {
    const { s } = make();
    s.start(0);
    let now = run(s, 0, TIMING.introMs + 100);
    expect(s.phase).toBe("drill");
    s.abort(now);
    expect(s.phase).toBe("attract");
    expect(s.results).toHaveLength(0);
    s.start(now);
    now = run(s, now, now + TIMING.introMs + 100);
    expect(s.drillIndex).toBe(0);
    expect(s.saved).toBeNull();
  });
  it("routes clicks to the drill only during a drill", () => {
    const { s } = make();
    expect(s.pointerDown(10, 10, 0)).toBeNull();
    s.start(0);
    run(s, 0, TIMING.introMs + 50);
    expect(s.pointerDown(10, 10, TIMING.introMs + 60)).not.toBeNull();
  });
});
