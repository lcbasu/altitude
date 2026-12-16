/** Canvas renderer: sky, arena entities, hit particles and the in-drill HUD. */
import { MAX_ALTITUDE, TIERS } from "../core/scoring";
import { ARENA_H, ARENA_W, type Entity, type Feedback } from "../drills/drill";
import { Sky } from "./sky";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

interface Pop {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

export const COLORS = {
  target: "#ffffff",
  accent: "#ffb547",
  enemy: "#ff5a4e",
  ally: "#5ad1ff",
  good: "#7dffb0",
  ink: "#0b1a3a",
};

export interface Hud {
  title: string;
  hint: string;
  index: number;
  remaining01: number;
  altitude: number;
}

const MAX_PARTICLES = 400;

export class Scene {
  readonly sky = new Sky();
  private readonly ctx: CanvasRenderingContext2D;
  private dpr = 1;
  w = 0;
  h = 0;
  /** Arena -> screen transform. */
  scale = 1;
  ox = 0;
  oy = 0;
  private particles: Particle[] = [];
  private pops: Pop[] = [];
  reducedMotion = false;

  constructor(private canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("Canvas 2D is not available");
    this.ctx = ctx;
    this.resize();
  }

  resize(): void {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.canvas.style.width = this.w + "px";
    this.canvas.style.height = this.h + "px";
    this.scale = Math.min(this.w / ARENA_W, this.h / ARENA_H);
    this.ox = (this.w - ARENA_W * this.scale) / 2;
    this.oy = (this.h - ARENA_H * this.scale) / 2;
  }

  toArena(clientX: number, clientY: number): { x: number; y: number } {
    return { x: (clientX - this.ox) / this.scale, y: (clientY - this.oy) / this.scale };
  }

  toScreen(x: number, y: number): { x: number; y: number } {
    return { x: x * this.scale + this.ox, y: y * this.scale + this.oy };
  }

  feedback(fb: Feedback): void {
    const n = this.reducedMotion ? 6 : 22;
    const color = fb.kind === "hit" ? (fb.quality > 0.85 ? COLORS.accent : COLORS.good) : fb.kind === "wrong" ? COLORS.enemy : "rgba(255,255,255,0.7)";
    if (fb.kind === "hit" || fb.kind === "wrong") {
      for (let i = 0; i < n && this.particles.length < MAX_PARTICLES; i++) {
        const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
        const sp = 220 + Math.random() * 320;
        this.particles.push({ x: fb.x, y: fb.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, color });
      }
    }
    const text = fb.kind === "hit" ? (fb.quality > 0.85 ? "PERFECT" : "HIT") : fb.kind === "wrong" ? "NO!" : fb.kind === "expire" ? "MISSED" : "";
    if (text && this.pops.length < 12) this.pops.push({ x: fb.x, y: fb.y - 50, text, color, life: 1 });
  }

  clearEffects(): void {
    this.particles.length = 0;
    this.pops.length = 0;
  }

  frame(dtS: number, timeS: number, height01: number, entities: Entity[], hud: Hud | null): void {
    const c = this.ctx;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.sky.draw(c, this.w, this.h, height01, timeS, this.reducedMotion, hud ? 0.45 : 1);

    c.save();
    c.translate(this.ox, this.oy);
    c.scale(this.scale, this.scale);
    for (const e of entities) this.entity(e, timeS);
    this.effects(dtS);
    c.restore();

    if (hud) this.hud(hud);
  }

  private entity(e: Entity, timeS: number): void {
    const c = this.ctx;
    switch (e.kind) {
      case "target": {
        const pulse = 1 + 0.04 * Math.sin(timeS * 14);
        const r = e.r * pulse;
        glow(c, e.x, e.y, r * 1.9, "rgba(255,255,255,0.35)");
        ring(c, e.x, e.y, r, COLORS.target, 7);
        ring(c, e.x, e.y, r * 0.55, COLORS.accent, 6);
        dot(c, e.x, e.y, r * 0.18, COLORS.target);
        // Life arc: how long before it escapes.
        c.strokeStyle = "rgba(255,255,255,0.6)";
        c.lineWidth = 4;
        c.beginPath();
        c.arc(e.x, e.y, r + 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - e.life));
        c.stroke();
        break;
      }
      case "orb": {
        const col = e.on ? COLORS.accent : COLORS.ally;
        glow(c, e.x, e.y, e.r * 2.4, e.on ? "rgba(255,181,71,0.55)" : "rgba(90,209,255,0.45)");
        dot(c, e.x, e.y, e.r, col);
        dot(c, e.x - e.r * 0.3, e.y - e.r * 0.3, e.r * 0.3, "rgba(255,255,255,0.75)");
        ring(c, e.x, e.y, e.r + 8, "rgba(255,255,255,0.8)", 3);
        break;
      }
      case "enemy": {
        const s = e.r * (e.life < 0.12 ? e.life / 0.12 : 1);
        glow(c, e.x, e.y, s * 2, "rgba(255,90,78,0.45)");
        c.fillStyle = COLORS.enemy;
        c.beginPath();
        c.moveTo(e.x, e.y - s * 1.15);
        c.lineTo(e.x + s, e.y);
        c.lineTo(e.x, e.y + s * 1.15);
        c.lineTo(e.x - s, e.y);
        c.closePath();
        c.fill();
        c.strokeStyle = "#fff";
        c.lineWidth = 4;
        c.stroke();
        dot(c, e.x, e.y, s * 0.22, "#fff");
        break;
      }
      case "ally": {
        const s = e.r * (e.life < 0.12 ? e.life / 0.12 : 1);
        glow(c, e.x, e.y, s * 1.8, "rgba(90,209,255,0.35)");
        dot(c, e.x, e.y, s * 0.9, COLORS.ally);
        ring(c, e.x, e.y, s * 0.9, "#fff", 4);
        ring(c, e.x, e.y, s * 0.45, "#fff", 4);
        break;
      }
      case "core": {
        glow(c, e.x, e.y, e.r * 2.2, "rgba(255,255,255,0.35)");
        dot(c, e.x, e.y, e.r, "rgba(255,255,255,0.92)");
        ring(c, e.x, e.y, e.r, COLORS.accent, 5);
        const ringR = e.ring ?? 0;
        const close = Math.abs(ringR - e.r) < 18;
        ring(c, e.x, e.y, Math.max(1, ringR), close ? COLORS.good : COLORS.accent, close ? 10 : 6);
        break;
      }
    }
  }

  private effects(dtS: number): void {
    const c = this.ctx;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]!;
      p.life -= dtS * 1.8;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dtS;
      p.y += p.vy * dtS;
      p.vx *= 0.92;
      p.vy *= 0.92;
      c.globalAlpha = p.life;
      dot(c, p.x, p.y, 5 * p.life + 1, p.color);
    }
    c.globalAlpha = 1;
    c.textAlign = "center";
    c.font = "800 34px Inter, system-ui, sans-serif";
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const p = this.pops[i]!;
      p.life -= dtS * 1.6;
      if (p.life <= 0) {
        this.pops.splice(i, 1);
        continue;
      }
      p.y -= 50 * dtS;
      c.globalAlpha = Math.min(1, p.life * 1.5);
      c.shadowColor = "rgba(8,22,60,0.55)";
      c.shadowBlur = 12;
      c.fillStyle = p.color;
      c.fillText(p.text, p.x, p.y);
      c.shadowBlur = 0;
    }
    c.globalAlpha = 1;
  }

  private hud(h: Hud): void {
    const c = this.ctx;
    const pad = Math.max(16, this.w * 0.018);
    // Drill title + step dots.
    c.textAlign = "left";
    c.fillStyle = "#fff";
    c.font = `700 ${Math.round(Math.max(22, this.w * 0.022))}px Inter, system-ui, sans-serif`;
    c.fillText(`${h.index + 1}/4  ${h.title.toUpperCase()}`, pad, pad + 26);
    c.font = `500 ${Math.round(Math.max(15, this.w * 0.012))}px Inter, system-ui, sans-serif`;
    c.globalAlpha = 0.85;
    c.fillText(h.hint, pad, pad + 56);
    c.globalAlpha = 1;
    // Timer bar.
    const bw = Math.min(520, this.w * 0.36);
    const bx = (this.w - bw) / 2;
    c.fillStyle = "rgba(255,255,255,0.25)";
    roundRect(c, bx, pad + 6, bw, 12, 6);
    c.fill();
    c.fillStyle = h.remaining01 < 0.2 ? COLORS.enemy : "#fff";
    roundRect(c, bx, pad + 6, Math.max(12, bw * h.remaining01), 12, 6);
    c.fill();
    // Altimeter: live altitude with the tier ladder.
    const gx = this.w - pad - 14;
    const gt = pad + 30;
    const gh = this.h - gt - pad - 40;
    c.fillStyle = "rgba(255,255,255,0.2)";
    roundRect(c, gx - 7, gt, 14, gh, 7);
    c.fill();
    const k = Math.min(1, h.altitude / MAX_ALTITUDE);
    c.fillStyle = COLORS.accent;
    roundRect(c, gx - 7, gt + gh * (1 - k), 14, gh * k, 7);
    c.fill();
    c.textAlign = "right";
    c.font = `600 ${Math.round(Math.max(11, this.w * 0.0085))}px Inter, system-ui, sans-serif`;
    for (const t of TIERS) {
      if (t.min === 0) continue;
      const y = gt + gh * (1 - t.min / MAX_ALTITUDE);
      c.fillStyle = h.altitude >= t.min ? "#fff" : "rgba(255,255,255,0.55)";
      c.fillText(t.name, gx - 16, y + 4);
      c.fillRect(gx - 11, y, 22, 2);
    }
    c.font = `800 ${Math.round(Math.max(20, this.w * 0.019))}px Inter, system-ui, sans-serif`;
    c.fillStyle = "#fff";
    c.fillText(`${h.altitude.toLocaleString("en-US")} m`, gx + 8, this.h - pad);
  }
}

function dot(c: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string): void {
  c.fillStyle = fill;
  c.beginPath();
  c.arc(x, y, Math.max(0.5, r), 0, Math.PI * 2);
  c.fill();
}

function ring(c: CanvasRenderingContext2D, x: number, y: number, r: number, stroke: string, w: number): void {
  c.strokeStyle = stroke;
  c.lineWidth = w;
  c.beginPath();
  c.arc(x, y, Math.max(0.5, r), 0, Math.PI * 2);
  c.stroke();
}

function glow(c: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, "rgba(255,255,255,0)");
  c.fillStyle = g;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}
