/**
 * Game window -> leaderboard window, same machine, no network.
 * BroadcastChannel for instant updates; the board also re-reads localStorage on the
 * `storage` event and on a slow timer, so a missed message can never leave it stale.
 */
import type { Entry } from "./core/leaderboard";
import type { Phase } from "./core/session";

export type LiveMsg =
  | { type: "entry"; entry: Entry; rank: number }
  | { type: "live"; phase: Phase; drill: number; altitude: number }
  | { type: "reset" }
  | { type: "settings" };

const NAME = "altitude-live";

export class Live {
  private readonly ch: BroadcastChannel | null;
  constructor() {
    this.ch = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(NAME);
  }
  send(msg: LiveMsg): void {
    this.ch?.postMessage(msg);
  }
  on(fn: (msg: LiveMsg) => void): void {
    if (this.ch) this.ch.onmessage = (e: MessageEvent<LiveMsg>) => fn(e.data);
  }
}

export interface Settings {
  event: string;
  sound: boolean;
  reducedMotion: boolean;
}

const SKEY = "altitude:v1:settings";
export const DEFAULT_SETTINGS: Settings = { event: "Booth", sound: true, reducedMotion: false };

export function loadSettings(store: Storage | null): Settings {
  try {
    const raw = store?.getItem(SKEY);
    const prefersReduced = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    const s = raw ? { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<Settings>) } : { ...DEFAULT_SETTINGS, reducedMotion: prefersReduced };
    s.event = String(s.event).slice(0, 40) || DEFAULT_SETTINGS.event;
    return s;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(store: Storage | null, s: Settings): void {
  try {
    store?.setItem(SKEY, JSON.stringify(s));
  } catch {
    /* private mode: settings just won't persist */
  }
}

/** localStorage, or null if the browser blocks it (the game still runs in memory). */
export function safeStorage(): Storage | null {
  try {
    const k = "__altitude_probe";
    localStorage.setItem(k, "1");
    localStorage.removeItem(k);
    return localStorage;
  } catch {
    return null;
  }
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
