// Обвес «Автобан» для Барона: двухъярусная губа со ступенькой, пороги с ребром, диффузор с плавниками и овальными окнами труб, спойлер на ножках.
import * as THREE from 'three';
import { DIM, done, ease, Field, floatWing, loft, mend, outline, panel, span, type Body, type Piece, type V } from './kit.ts';

type P2 = [number, number];
/** Точек вдоль контура больше: ступеньки получаются чёткими */
function dense(q: P2[], n: number): P2[] { const d = [0]; for (let i = 1; i < q.length; i++) d.push(d[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1])); return span(0, d[d.length - 1], n).map((t) => { let i = 1; while (i < d.length - 1 && d[i] < t) i++; const f = (t - d[i - 1]) / (d[i] - d[i - 1]); return [q[i - 1][0] + (q[i][0] - q[i - 1][0]) * f, q[i - 1][1] + (q[i][1] - q[i - 1][1]) * f]; }); }
const step = (a: number, b: number, x: number) => ease((x - a) / (b - a));

export function kit4(b: Body, spoiler: boolean): Piece[] {
  const d = DIM.car4, out: Piece[] = [], F = new Field(b.parts, (p, m) => !/^(steering|mirror|top|hood|trunk)/.test(p) && m !== 'glass' && m !== 'interior');
  const add = (part: string, list: THREE.BufferGeometry[], cr = 0.5) => out.push({ part, mat: 'skin', geo: done(list, cr) });
  /** Протягивает сечение вдоль контура бампера. sec: x и доля пути (0 — середина, 1 — колесо) → точки [наружу, высота] */
  const sweep = (s: 1 | -1, q: P2[], sec: (x: number, u: number) => P2[], from = -1, to = 9): THREE.BufferGeometry[] => {
    const n = q.length, nor = q.map((_, i): P2 => { const a = q[Math.max(0, i - 2)], c = q[Math.min(n - 1, i + 2)], dx = i ? c[0] - a[0] : 1, dz = i ? c[1] - a[1] : 0, l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l]; });
    const row = (i: number, m: number) => sec(q[i][0], i / (n - 1)).map(([o, y]): V => [m * Math.max(0, q[i][0] + nor[i][0] * o), y, s * (q[i][1] + nor[i][1] * o)]), use = q.map((_, i) => i).filter((i) => i / (n - 1) >= from && i / (n - 1) <= to);
    return from >= 0 ? [1, -1].map((m) => loft(use.map((i) => row(i, m)), true, true)) : [loft([...use.slice(1).reverse().map((i) => row(i, -1)), ...use.map((i) => row(i, 1))], true, true)];
  };
  /* ---------- перед ---------- */
  const fq = dense(outline(F, 1, d.front.at, b.hubs[0].z + b.hubs[0].R + 0.045), 110), front: THREE.BufferGeometry[] = [];
  const up = (u: number) => step(0.8, 1, u), low = (x: number) => 0.168 - 0.026 * step(0.4, 0.45, x); // к колесу губа поднимается, по краям от середины опущена ступенькой
  front.push(...sweep(1, fq, (_, u) => { const o = 0.03 * (1 - 0.5 * up(u)), y = 0.226 + 0.006 * up(u); return [[-0.1, y], [o - 0.006, y + 0.001], [o, y - 0.004], [o - 0.002, y - 0.011], [-0.1, y - 0.014]]; }));
  const reach = (x: number, u: number) => 0.05 + 0.03 * step(0.4, 0.45, x) - 0.036 * step(0.62, 1, u), ly = (x: number, u: number) => low(x) + 0.02 * up(u);
  front.push(...sweep(1, fq, (x, u) => { const o = reach(x, u), y = ly(x, u); return [[-0.13, y + 0.004], [o - 0.02, y + 0.004], [o - 0.003, y + 0.011], [o, y + 0.006], [o - 0.003, y - 0.009], [o - 0.014, y - 0.012], [-0.13, y - 0.01]]; }));
  front.push(...sweep(1, fq, (x, u) => [[-0.075, 0.222], [-0.055, 0.222], [-0.055, ly(x, u)], [-0.075, ly(x, u)]])); // тёмная стенка между ярусами
  front.push(...sweep(1, fq, (x, u) => { const o = reach(x, u), y = ly(x, u), h = 0.085 * step(0.74, 0.88, u) * (1 - 0.35 * step(0.92, 1, u)) + 0.004; return [[o - 0.009, y], [o - 0.007 + h * 0.12, y + h], [o - 0.001 + h * 0.12, y + h], [o, y]]; }, 0.72)); // загнутые вверх углы
  const at = (x: number) => { let i = 1; while (i < fq.length - 1 && fq[i][0] < x) i++; return fq[i][1]; };
  for (const x of [0.15, 0.3, 0.425]) for (const m of [-1, 1]) { const z = at(x), y = ly(x, 0.4), o = x > 0.42 ? 0.055 : 0.036; front.push(panel(m * x, x === 0.425 ? 0.016 : 0.008, [[z - 0.06, 0.218], [z + 0.018, 0.218], [z + o, y + 0.004], [z - 0.06, y]], 0.004)); }
  add('bumper_front', front);
  /* ---------- пороги ---------- */
  const side: THREE.BufferGeometry[] = [], z0 = b.hubs[0].z - b.hubs[0].R - 0.055, z1 = b.hubs[1].z + b.hubs[1].R + 0.055, N = 61, zs = span(z0, z1, N), Y = d.sill;
  const xb = mend(mend(zs.map((z) => { let v: number | null = null; for (const q of [0.01, 0.03, 0.05]) { const h = F.hit(0, 1, Y + q, z); if (h !== null && h > (v ?? 0.6)) v = h; } return v; }), 8), 8);
  for (const s of [-1, 1] as const) {
    const rail = (sec: (u: number) => P2[], a = 0, c = 1) => loft(zs.map((z, i) => ({ z, i, u: i / (N - 1) })).filter((q) => q.u >= a && q.u <= c).map(({ z, i, u }) => sec(u).map(([o, y]): V => [s * (xb[i] + o), y, z])), true, true);
    side.push(rail((u) => { const kick = step(0.13, 0.03, u) + step(0.87, 0.97, u), o = 0.034 + 0.024 * kick, y = Y - 0.004 - 0.008 * kick; return [[-0.12, y], [0.002, y + 0.004], [o - 0.004, y + 0.002], [o, y - 0.003], [o - 0.003, y - 0.013], [-0.12, y - 0.015]]; }));
    side.push(rail((u) => { const e = step(0.1, 0.2, u) * step(0.9, 0.8, u), o = 0.014 + 0.036 * e, y = Y + 0.004 + 0.044 * e; return [[-0.03, y + 0.006], [0.004, y + 0.006], [o - 0.003, y], [o, y - 0.004], [o - 0.003, y - 0.012], [0.006, y - 0.018 * e - 0.004], [-0.03, y - 0.018 * e - 0.004]]; }, 0.1, 0.9)); // ребро над нижней полкой
    side.push(rail((u) => { const e = step(0.1, 0.2, u) * step(0.9, 0.8, u); return [[-0.03, Y + 0.004 + 0.045 * e], [0.005, Y + 0.004 + 0.045 * e], [0.005, Y - 0.006], [-0.03, Y - 0.006]]; }, 0.1, 0.9));
  }
  add('body', side);
  /* ---------- зад ---------- */
  const back: THREE.BufferGeometry[] = [], XS = span(0, 0.88, 45), zr = mend(XS.map((x) => { const h = F.hit(2, -1, x, 0.465); return h === null ? null : -h; }), 3), Z = (x: number) => { const k = Math.min(43.999, Math.abs(x) / 0.02), i = Math.floor(k); return zr[i] + (zr[i + 1] - zr[i]) * (k - i); };
  // полка по верху диффузора
  back.push(loft(span(-0.53, 0.53, 41).map((x): V[] => { const z = Z(x), e = step(0.53, 0.44, Math.abs(x)), y = 0.44, o = 0.012 + 0.034 * e; return [[x, y + 0.012, -(z - 0.03)], [x, y + 0.012, -(z + 0.004)], [x, y + 0.007, -(z + o * 0.6)], [x, y + 0.013, -(z + o)], [x, y + 0.008, -(z + o + 0.004)], [x, y - 0.012, -(z + o - 0.004)], [x, y - 0.026, -(z - 0.03)]]; }), true, true));
  for (const x of [0, 0.165, -0.165, 0.33, -0.33]) { const z = -Z(x); back.push(panel(x, 0.016, [[z + 0.06, 0.43], [z - 0.03, 0.435], [z - 0.045, 0.4], [z - 0.043, 0.34], [z - 0.02, 0.27], [z + 0.03, 0.222], [z + 0.16, 0.208], [z + 0.22, 0.24], [z + 0.13, 0.28]], 0.02)); }
  // окна труб: широкая рамка с овальным вырезом, наружный нижний угол вытянут к колесу
  const M = 56, cx = 0.632, cy = 0.336;
  for (const m of [-1, 1]) {
    const ang = Array.from({ length: M }, (_, i) => (i / M) * Math.PI * 2), sq = (v: number, n: number) => Math.sign(v) * Math.abs(v) ** (2 / n);
    const Zf = (x: number) => Z(Math.min(x, 0.7)) - Math.max(0, x - 0.7) * 1.35; // наружу рамка уходит вдоль бампера
    const ring = (a: number, h: number, n: number, off: number, pull = 0): V[] => ang.map((t) => { const c = sq(Math.cos(t), n), s = sq(Math.sin(t), n), x = cx + c * a * (c > 0 ? 1 + pull * (0.55 - s * 0.45) : 1), y = cy + s * h * (s > 0 && c > 0 ? 1 - 0.3 * pull * c : 1); return [m * x, y, -(Math.max(Zf(x), Z(x)) + off)]; });
    back.push(loft([ring(0.15, 0.116, 5, -0.05, 0.45), ring(0.15, 0.116, 5, 0.012, 0.45), ring(0.143, 0.109, 5, 0.024, 0.42), ring(0.118, 0.084, 3, 0.026, 0.16), ring(0.112, 0.076, 2.4, 0.02, 0.04), ring(0.107, 0.071, 2.1, 0.004), ring(0.1, 0.066, 2, -0.05), ring(0.088, 0.055, 2, -0.07)], true, false, [0, 0, -1]));
    back.push(loft([ring(0.1, 0.066, 2, -0.12), ring(0.001, 0.001, 2, -0.12)], true, false, [0, 0, -1])); // тёмное дно, чтобы сквозь трубу не было видно дорогу
  }
  const rq = dense(outline(F, -1, d.rear.at, b.hubs[1].z - b.hubs[1].R - 0.045), 90), i0 = rq.findIndex((p) => p[0] > 0.74) / 89;
  back.push(...sweep(-1, rq, (_, u) => { const o = 0.034 - 0.012 * step(0.9, 1, u), y = 0.236; return [[-0.1, y], [o - 0.004, y + 0.003], [o, y - 0.002], [o - 0.003, y - 0.012], [-0.1, y - 0.014]]; }, i0));
  add('bumper_rear', back, 0.55);
  if (spoiler) out.push(...floatWing(b)); return out;
}
