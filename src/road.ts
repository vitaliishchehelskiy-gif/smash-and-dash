import { ROAD_HALF, T } from './config.ts';
import { clamp, lerp, type Rng } from './rng.ts';

export const STEP = 2;
export interface Frame { x: number; z: number; h: number; k: number }

/** Ось дороги. h — курс (растёт при повороте направо), k — кривизна (+ = направо). */
export class Road {
  private xs: number[] = []; private zs: number[] = []; private hs: number[] = []; private ks: number[] = [];
  private curves: { a: number; b: number; k: number }[] = [];
  private planned = 0; private lastSign = 0; private rng: Rng; /** горный серпантин: длинные крутые дуги почти без прямых */ readonly mountain: boolean;
  /** длина круга, м; 0 — дорога бесконечная */ lap = 0; /** полуширина асфальта */ half = ROAD_HALF;
  constructor(rng: Rng, mountain = false) {
    this.rng = rng; this.mountain = mountain;
    this.xs.push(0); this.zs.push(0); this.hs.push(0); this.ks.push(0);
    this.planned = mountain ? 160 : 300; // первый поворот приходится на 8–12-ю секунду, в горах раньше
  }
  private speedAt(s: number) { return lerp(T.speedStart, T.speedEnd, clamp(s / 4000, 0, 1)); }
  private planTo(s: number) {
    while (this.planned < s) {
      const a = this.planned, h = this.headingAfterPlan();
      if (this.mountain) { this.bend(a, h); continue; }
      let sign = this.lastSign ? -this.lastSign : this.rng() < 0.5 ? 1 : -1;
      if (Math.abs(h) > 0.35) sign = -Math.sign(h); // дорога не замыкается в кольцо
      const len = 170 + this.rng() * 150, k = 1 / (300 + this.rng() * 170);
      this.curves.push({ a, b: a + len, k: sign * k });
      this.lastSign = sign;
      this.planned = a + len + this.speedAt(a) * (6 + this.rng() * 9);
    }
  }
  /** Дуга серпантина: дорога уходит то влево, то вправо, но всегда вперёд, поэтому сама с собой не пересекается */
  private bend(a: number, h: number) {
    const sign = this.lastSign ? -this.lastSign : this.rng() < 0.5 ? 1 : -1, wide = this.rng() < 0.3, R = wide ? 150 + this.rng() * 50 : 88 + this.rng() * 52, to = sign * (0.55 + this.rng() * 0.45), len = (Math.abs(to - h) * R) / 0.75;
    this.curves.push({ a, b: a + len, k: sign / R }); this.lastSign = sign; this.planned = a + len + 25 + this.rng() * (this.rng() < 0.25 ? 150 : 50);
  }
  private headingAfterPlan() { return this.curves.reduce((h, c) => h + c.k * (c.b - c.a) * 0.75, 0); }
  curvature(s: number) {
    this.planTo(s + 10);
    for (let i = this.curves.length - 1; i >= 0; i--) {
      const c = this.curves[i];
      if (s >= c.b) return 0;
      if (s > c.a) { const r = (c.b - c.a) * 0.25, t = clamp(Math.min(s - c.a, c.b - s) / r, 0, 1); return c.k * t * t * (3 - 2 * t); }
    }
    return 0;
  }
  private extend(n: number) {
    while (this.xs.length <= n) {
      const i = this.xs.length - 1, k = this.curvature((i + 0.5) * STEP), h = this.hs[i] + k * STEP, m = (this.hs[i] + h) / 2;
      this.xs.push(this.xs[i] + Math.sin(m) * STEP); this.zs.push(this.zs[i] - Math.cos(m) * STEP);
      this.hs.push(h); this.ks.push(this.curvature((i + 1) * STEP));
    }
  }
  at(s: number, out: Frame = { x: 0, z: 0, h: 0, k: 0 }): Frame {
    if (s < 0) { out.x = 0; out.z = -s; out.h = 0; out.k = 0; return out; }
    const i = Math.floor(s / STEP), t = s / STEP - i;
    this.extend(i + 1);
    out.x = lerp(this.xs[i], this.xs[i + 1], t); out.z = lerp(this.zs[i], this.zs[i + 1], t);
    out.h = lerp(this.hs[i], this.hs[i + 1], t); out.k = lerp(this.ks[i], this.ks[i + 1], t);
    return out;
  }
  /** Ближайшее расстояние от точки до оси дороги рядом с участком s */
  near(x: number, z: number, s: number, span: number) { let m = 1e9; this.extend(Math.ceil((s + span) / STEP) + 1); for (let i = Math.max(0, Math.floor((s - span) / STEP)), n = Math.ceil(Math.max(0, s + span) / STEP); i <= n; i += 3) m = Math.min(m, (this.xs[i] - x) ** 2 + (this.zs[i] - z) ** 2); return Math.sqrt(m); }
  nextCurve(s: number) { this.planTo(s + 600); return this.curves.find((c) => c.b > s); }
}
