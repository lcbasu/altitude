/** Synthesised sound effects (WebAudio). No audio files, nothing licensed, works offline. */

export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  enabled = true;

  /** Browsers only allow audio after a user gesture; call on the first click. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return;
    }
    try {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.32;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  private tone(freq: number, dur: number, type: OscillatorType = "sine", gain = 1, slideTo?: number, delay = 0): void {
    if (!this.enabled || !this.ctx || !this.master) return;
    const t0 = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(this.master);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  hit(quality: number): void {
    this.tone(660 + 440 * quality, 0.09, "triangle", 0.8, 1300 + 500 * quality);
  }
  miss(): void {
    this.tone(180, 0.08, "sine", 0.35, 120);
  }
  wrong(): void {
    this.tone(150, 0.22, "sawtooth", 0.35, 90);
  }
  tick(final = false): void {
    this.tone(final ? 1046 : 784, final ? 0.25 : 0.08, "square", 0.25);
  }
  climb(): void {
    [392, 494, 587, 784].forEach((f, i) => this.tone(f, 0.5, "triangle", 0.4, f * 1.5, i * 0.09));
  }
  fanfare(): void {
    [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.35, "triangle", 0.5, undefined, i * 0.11));
  }
}
