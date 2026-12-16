import { describe, expect, it } from "vitest";
import { cleanInitials, KEY, Leaderboard, MAX_ENTRIES, MemoryStorage } from "../../src/core/leaderboard";

const base = { tier: "Cumulus", archetype: "Entry", scores: [1, 2, 3, 4], day: "2027-01-05" };

describe("leaderboard", () => {
  it("ranks by altitude, earliest wins ties, per day", () => {
    const b = new Leaderboard(new MemoryStorage());
    b.add({ ...base, initials: "aaa", altitude: 4000, at: 1 });
    const second = b.add({ ...base, initials: "bbb", altitude: 4000, at: 2 });
    const top = b.add({ ...base, initials: "ccc", altitude: 9000, at: 3 });
    b.add({ ...base, initials: "ddd", altitude: 9999, at: 4, day: "2027-01-06" });
    expect(top.rank).toBe(1);
    expect(second.rank).toBe(2);
    expect(b.rankOf(second.entry)).toBe(3);
    expect(b.top("2027-01-05").map((e) => e.initials)).toEqual(["CCC", "AAA", "BBB"]);
    expect(b.best(1)[0]!.initials).toBe("DDD");
  });
  it("cleans initials", () => {
    expect(cleanInitials("a-b c!d")).toBe("ABC");
    expect(cleanInitials("")).toBe("???");
    expect(cleanInitials("<script>")).toBe("SCR");
  });
  it("survives corrupt storage", () => {
    const s = new MemoryStorage();
    s.setItem(KEY, "{not json");
    const b = new Leaderboard(s);
    expect(b.all()).toEqual([]);
    s.setItem(KEY, JSON.stringify([{ id: 1 }, { ...base, id: "x", initials: "<b>", altitude: 1, at: 1 }]));
    expect(b.all()).toEqual([]);
    b.add({ ...base, initials: "ok", altitude: 10, at: 5 });
    expect(b.all()).toHaveLength(1);
  });
  it("renames, clears a day and exports CSV", () => {
    const b = new Leaderboard(new MemoryStorage());
    const { entry } = b.add({ ...base, initials: "???", altitude: 5000, at: Date.UTC(2027, 0, 5) });
    b.add({ ...base, initials: "zz", altitude: 10, at: 2, day: "2027-01-04" });
    expect(b.rename(entry.id, "lok")!.initials).toBe("LOK");
    expect(b.toCSV().split("\n")[0]).toContain("altitude_m");
    expect(b.toCSV()).toContain("LOK,5000,Cumulus,Entry,1,2,3,4");
    expect(b.clearDay("2027-01-05")).toBe(1);
    expect(b.all()).toHaveLength(1);
  });
  it("caps storage by dropping the oldest runs", () => {
    const s = new MemoryStorage();
    const many = Array.from({ length: MAX_ENTRIES + 10 }, (_, i) => ({ ...base, id: "e" + i, initials: "AAA", altitude: i, at: i }));
    s.setItem(KEY, JSON.stringify(many));
    const b = new Leaderboard(s);
    b.add({ ...base, initials: "new", altitude: 1, at: 1e9 });
    const all = b.all();
    expect(all).toHaveLength(MAX_ENTRIES);
    expect(all.some((e) => e.initials === "NEW")).toBe(true);
    expect(all.some((e) => e.id === "e0")).toBe(false);
  });
});
