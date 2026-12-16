/** Local, offline leaderboard. Lives in localStorage so a booth works with no Wi-Fi. */

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface Entry {
  id: string;
  initials: string;
  altitude: number;
  tier: string;
  archetype: string;
  scores: number[];
  day: string;
  at: number;
}

export const KEY = "altitude:v1:entries";
export const MAX_ENTRIES = 5000;
const INITIALS = /^[A-Z0-9?]{1,3}$/;

export function cleanInitials(raw: string): string {
  const s = raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3);
  return s.length ? s : "???";
}

/** Higher altitude first; on a tie, whoever got there first. */
export function compare(a: Entry, b: Entry): number {
  return b.altitude - a.altitude || a.at - b.at;
}

export class Leaderboard {
  constructor(private store: StorageLike) {}

  all(): Entry[] {
    try {
      const raw = this.store.getItem(KEY);
      if (!raw) return [];
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(isEntry);
    } catch {
      // Corrupt storage must never take the booth down.
      return [];
    }
  }

  private save(entries: Entry[]): void {
    let list = entries;
    if (list.length > MAX_ENTRIES) list = [...list].sort((a, b) => b.at - a.at).slice(0, MAX_ENTRIES);
    try {
      this.store.setItem(KEY, JSON.stringify(list));
    } catch {
      // Quota: drop the oldest half and retry once.
      const half = [...list].sort((a, b) => b.at - a.at).slice(0, Math.floor(list.length / 2));
      this.store.setItem(KEY, JSON.stringify(half));
    }
  }

  add(e: Omit<Entry, "id" | "initials"> & { initials: string; id?: string }): { entry: Entry; rank: number } {
    const entry: Entry = { ...e, id: e.id ?? `${e.at.toString(36)}-${Math.random().toString(36).slice(2, 8)}`, initials: cleanInitials(e.initials) };
    const list = this.all();
    list.push(entry);
    this.save(list);
    return { entry, rank: this.rankOf(entry) };
  }

  rename(id: string, initials: string): Entry | null {
    const list = this.all();
    const e = list.find((x) => x.id === id);
    if (!e) return null;
    e.initials = cleanInitials(initials);
    this.save(list);
    return e;
  }

  day(day: string): Entry[] {
    return this.all().filter((e) => e.day === day).sort(compare);
  }

  top(day: string, n = 10): Entry[] {
    return this.day(day).slice(0, n);
  }

  best(n = 3): Entry[] {
    return this.all().sort(compare).slice(0, n);
  }

  /** 1-based rank among the entry's own day. */
  rankOf(entry: Entry): number {
    return this.day(entry.day).findIndex((e) => e.id === entry.id) + 1;
  }

  clearDay(day: string): number {
    const list = this.all();
    const keep = list.filter((e) => e.day !== day);
    this.save(keep);
    return list.length - keep.length;
  }

  toCSV(): string {
    const head = "day,time,initials,altitude_m,tier,playstyle,flick,track,read,clutch";
    const rows = this.all()
      .sort((a, b) => a.at - b.at)
      .map((e) => [e.day, new Date(e.at).toISOString(), e.initials, e.altitude, e.tier, e.archetype, ...e.scores].join(","));
    return [head, ...rows].join("\n") + "\n";
  }
}

function isEntry(x: unknown): x is Entry {
  if (!x || typeof x !== "object") return false;
  const e = x as Record<string, unknown>;
  return (
    typeof e.id === "string" &&
    typeof e.initials === "string" &&
    INITIALS.test(e.initials) &&
    typeof e.altitude === "number" &&
    Number.isFinite(e.altitude) &&
    typeof e.day === "string" &&
    typeof e.at === "number" &&
    Array.isArray(e.scores)
  );
}

/** In-memory storage for tests and for browsers that block localStorage. */
export class MemoryStorage implements StorageLike {
  private m = new Map<string, string>();
  getItem(k: string): string | null {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.m.set(k, v);
  }
  removeItem(k: string): void {
    this.m.delete(k);
  }
}
