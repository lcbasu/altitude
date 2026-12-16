/** Procedural sky: gradient that darkens as you climb, layered drifting clouds, stars near the top. */
import { mulberry32 } from "../core/rng";

interface Cloud {
  x: number;
  y: number;
  s: number;
  depth: number;
  puffs: { dx: number; dy: number; r: number }[];
}

const STOPS: [number, string, string][] = [
  // altitude share, top colour, bottom colour
  [0.0, "#3f82e0", "#bfe0ff"],
  [0.35, "#2a63c4", "#8cc2ff"],
  [0.65, "#173f9a", "#5f8fe8"],
  [0.85, "#0d2466", "#2f56b8"],
  [1.0, "#060f33", "#1b2f7a"],
];

function hex(c: string): [number, number, number] {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mix(a: string, b: string, t: number): string {
  const x = hex(a), y = hex(b);
  const m = x.map((v, i) => Math.round(v + (y[i]! - v) * t));
  return `rgb(${m[0]},${m[1]},${m[2]})`;
}

export function skyColors(h: number): [string, string] {
  const k = Math.min(1, Math.max(0, h));
  for (let i = 1; i < STOPS.length; i++) {
    const [b, bt, bb] = STOPS[i]!;
    const [a, at, ab] = STOPS[i - 1]!;
    if (k <= b) {
      const t = (k - a) / (b - a);
      return [mix(at, bt, t), mix(ab, bb, t)];
    }
  }
  return [STOPS[STOPS.length - 1]![1], STOPS[STOPS.length - 1]![2]];
}

export class Sky {
  private clouds: Cloud[] = [];
  private stars: { x: number; y: number; r: number; tw: number }[] = [];
  /** Vertical scroll in "screen heights"; grows as altitude rises so clouds rush past. */
  scroll = 0;

  constructor() {
    const rng = mulberry32(9);
    for (let i = 0; i < 26; i++) {
      const puffs = Array.from({ length: 4 + Math.floor(rng() * 4) }, (_, j) => ({
        dx: (j - 2.5) * (0.5 + rng() * 0.4),
        dy: (rng() - 0.5) * 0.5,
        r: 0.7 + rng() * 0.8,
      }));
      this.clouds.push({ x: rng(), y: rng() * 3, s: 0.018 + rng() * 0.034, depth: 0.25 + rng() * 0.75, puffs });
    }
    this.clouds.sort((a, b) => a.depth - b.depth);
    for (let i = 0; i < 140; i++) this.stars.push({ x: rng(), y: rng(), r: 0.4 + rng() * 1.3, tw: rng() * 6 });
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, height01: number, timeS: number, calm = false, cloudAlpha = 1): void {
    const [top, bottom] = skyColors(height01);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, top);
    g.addColorStop(1, bottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    const starA = Math.max(0, (height01 - 0.7) / 0.3);
    if (starA > 0) {
      for (const s of this.stars) {
        ctx.globalAlpha = starA * (0.55 + 0.45 * Math.sin(timeS * 1.7 + s.tw));
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * h * 0.8, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    const unit = Math.min(w, h);
    for (const c of this.clouds) {
      const drift = calm ? 0 : timeS * 0.006 * (0.4 + c.depth);
      const x = (((c.x + drift) % 1.2) + 1.2) % 1.2 - 0.1;
      // Clouds fall away as you climb: deeper (closer) clouds move faster.
      const yy = (((c.y + this.scroll * (0.6 + c.depth)) % 3) + 3) % 3 - 0.5;
      if (yy < -0.3 || yy > 1.3) continue;
      const cx = x * w;
      const cy = yy * h;
      const r = c.s * unit * (0.6 + c.depth);
      ctx.globalAlpha = cloudAlpha * (0.08 + 0.3 * c.depth) * (1 - starA * 0.6);
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      for (const p of c.puffs) {
        ctx.moveTo(cx + p.dx * r + p.r * r, cy + p.dy * r);
        ctx.arc(cx + p.dx * r, cy + p.dy * r, p.r * r, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
