import { Road, type Frame } from './road.ts';
import { lerp, makeRng, type Rng } from './rng.ts';

/** Ось дрифт-трассы: точки x, z через ~7,5 м, по ходу движения. Первая — место старта на прямой, машина едет к −z */
const LINE = [0,0, 0,-7.40, 0,-14.80, 0,-22.20, 0,-29.60, 0,-37, 0,-44.39, -0.01,-51.79, -0.01,-59.19, 0.02,-66.59, 0.04,-73.99, 0.02,-81.39, -0.08,-88.79, -0.15,-96.19, 0.06,-103.58, 0.92,-110.93, 2.77,-118.09, 5.79,-124.83, 9.95,-130.95, 15.09,-136.26, 21.05,-140.62, 27.72,-143.81, 34.91,-145.49, 42.29,-145.22, 49.17,-142.60, 54.59,-137.61, 57.63,-130.90, 57.91,-123.54, 55.76,-116.48, 52.11,-110.05, 47.89,-103.97, 43.77,-97.83, 40.14,-91.38, 37.20,-84.60, 35.02,-77.53, 33.53,-70.28, 32.61,-62.94, 32.09,-55.56, 31.82,-48.17, 31.64,-40.77, 31.45,-33.37, 31.22,-25.98, 31.15,-18.58, 31.89,-11.23, 34.74,-4.44, 40.30,0.36, 47.46,2.03, 54.56,0.15, 59.98,-4.83, 62.59,-11.71, 63.18,-19.08, 63.38,-26.47, 63.43,-33.87, 63.55,-41.27, 64.38,-48.62, 66.80,-55.59, 71.21,-61.50, 77.06,-66.01, 83.58,-69.50, 90.19,-72.82, 96.36,-76.89, 101.34,-82.34, 104.35,-89.07, 105.07,-96.41, 103.97,-103.72, 101.93,-110.83, 99.88,-117.94, 98.79,-125.25, 99.61,-132.58, 102.89,-139.17, 108.45,-144, 115.42,-146.39, 122.79,-146.15, 129.62,-143.39, 135.18,-138.55, 139.14,-132.31, 141.68,-125.37, 143.25,-118.14, 144.22,-110.81, 144.81,-103.43, 145.14,-96.04, 145.33,-88.65, 145.48,-81.25, 145.61,-73.85, 145.64,-66.45, 145.29,-59.06, 143.94,-51.80, 140.79,-45.13, 135.33,-40.20, 128.26,-38.17, 120.88,-38.50, 113.53,-39.37, 106.17,-38.89, 99.52,-35.74, 94.85,-30.06, 92.57,-23.04, 91.98,-15.67, 92.58,-8.31, 95.30,-1.46, 100.59,3.64, 107.59,5.89, 114.96,5.45, 122.17,3.79, 129.49,2.76, 136.70,4.20, 142.50,8.71, 145.80,15.29, 146.69,22.62, 145.81,29.95, 143.64,37.02, 140.57,43.75, 136.78,50.11, 132.02,55.75, 125.87,59.82, 118.64,61.14, 111.52,59.27, 105.44,55.09, 100.19,49.87, 94.85,44.76, 88.42,41.16, 81.09,40.68, 74.37,43.61, 69.76,49.32, 68.29,56.51, 70.05,63.67, 73.32,70.30, 75.89,77.22, 75.83,84.58, 72.51,91.13, 66.66,95.59, 59.58,97.68, 52.21,98.21, 44.81,98.15, 37.41,98.08, 30.01,98.12, 22.62,97.86, 15.34,96.56, 8.67,93.41, 3.57,88.11, 0.71,81.31, -0.28,73.99, -0.34,66.59, -0.17,59.19, -0.05,51.79, 0,44.39, 0.01,37, 0.01,29.60, 0,22.20, 0,14.80, 0,7.40];
export const HALF = 13; // полуширина асфальта, м
/** Клетчатая линия старта и стартовые места: [метры от начала круга, вбок от оси] */
export const START = 81.6;
export const GRID = [[0, 5.5], [14, -5.5], [28.5, 5.5], [43, -5.5], [59, 5.5], [72, -5.5]];

/** Замкнутая трасса. Отметка s растёт и дальше первого круга, курс h тоже не сбрасывается */
export class Circuit extends Road {
  private n = 0; private step = 0; private px: number[] = []; private pz: number[] = []; private ph: number[] = []; private pk: number[] = [];
  constructor() {
    super(makeRng(1)); this.half = HALF;
    // Замкнутая кривая через точки: каждый участок — дуга Эрмита с касательной по соседям
    const m = LINE.length / 2, P = (i: number, a: number) => LINE[(((i % m) + m) % m) * 2 + a], fine: number[][] = [];
    for (let i = 0; i < m; i++) for (let j = 0; j < 24; j++) { const t = j / 24, q = [0, 1].map((a) => { const p0 = P(i - 1, a), p1 = P(i, a), p2 = P(i + 1, a), p3 = P(i + 2, a); return p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0))); }); fine.push(q); }
    const len = [0]; for (let i = 0; i < fine.length; i++) { const a = fine[i], b = fine[(i + 1) % fine.length]; len.push(len[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    this.lap = len[fine.length]; this.n = Math.round(this.lap); this.step = this.lap / this.n;
    for (let i = 0, j = 0; i < this.n; i++) { const s = i * this.step; while (len[j + 1] < s) j++; const t = (s - len[j]) / (len[j + 1] - len[j]), a = fine[j], b = fine[(j + 1) % fine.length]; this.px.push(lerp(a[0], b[0], t)); this.pz.push(lerp(a[1], b[1], t)); }
    const w = (i: number) => (i + this.n) % this.n; let h = 0;
    for (let i = 0; i < this.n; i++) { const a = w(i - 1), b = w(i + 1), g = Math.atan2(this.px[b] - this.px[a], -(this.pz[b] - this.pz[a])); h += Math.atan2(Math.sin(g - h), Math.cos(g - h)); this.ph.push(h); }
    const turn = Math.PI * 2, raw = this.ph.map((_, i) => ((i + 1 < this.n ? this.ph[i + 1] : this.ph[0] + turn) - (i ? this.ph[i - 1] : this.ph[this.n - 1] - turn)) / (2 * this.step));
    this.pk = raw.map((_, i) => { let k = 0; for (let j = -3; j <= 3; j++) k += raw[w(i + j)]; return k / 7; });
  }
  override at(s: number, out: Frame = { x: 0, z: 0, h: 0, k: 0 }): Frame {
    const l = Math.floor(s / this.lap), q = (s - l * this.lap) / this.step, i = Math.min(this.n - 1, Math.floor(q)), t = q - i, j = i + 1 < this.n ? i + 1 : 0, turn = Math.PI * 2;
    out.x = lerp(this.px[i], this.px[j], t); out.z = lerp(this.pz[i], this.pz[j], t); out.h = lerp(this.ph[i], this.ph[j] + (j ? 0 : turn), t) + l * turn; out.k = lerp(this.pk[i], this.pk[j], t); return out;
  }
  override curvature(s: number) { return this.at(s).k; }
  /** Расстояние от точки до оси по всему кругу */
  override near(x: number, z: number) { let m = 1e9; for (let i = 0; i < this.n; i += 2) m = Math.min(m, (this.px[i] - x) ** 2 + (this.pz[i] - z) ** 2); return Math.sqrt(m); }
  /** Ближайший впереди крутой поворот */
  override nextCurve(s: number) {
    const on = (q: number) => Math.abs(this.at(q).k) > 0.02; let a = s; if (on(a)) while (on(a - 2)) a -= 2; else while (!on(a)) a += 2;
    let b = a; const g = Math.sign(this.at(a).k); while (on(b) && Math.sign(this.at(b).k) === g) b += 2; return { a, b, k: this.at((a + b) / 2).k };
  }
}
/** Дорога для карты: 0 — город, 1 — за городом, 2 — серпантин, 3 — дрифт-трасса */
export const makeRoad = (rng: Rng, map: number) => (map === 3 ? new Circuit() : new Road(rng, map === 2));
