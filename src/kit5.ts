// Обвес «Ле-Ман» для Кометы: плоский сплиттер с клыками, жабры на передних крыльях, двойные пороги, крылышки над задними колёсами, диффузор с красными рёбрами, гоночное крыло.
import * as THREE from 'three';
import { bolt, box, dense, DIM, done, Field, loft, mend, outline, panel, span, step, sweep, type Body, type P2, type Piece, type Skin, type V } from './kit.ts';
import { RACE, race } from './aero.ts';

export function kit5(b: Body, spoiler: boolean): Piece[] {
  const d = DIM.car5, out: Piece[] = [], F = new Field(b.parts, (p, m) => !/^(steering|mirror|top|hood|trunk)/.test(p) && m !== 'glass' && m !== 'interior'), P = new Field(b.parts, (p, m) => m === 'paint' && !/^(mirror|top)/.test(p));
  const add = (part: string, mat: Skin, list: THREE.BufferGeometry[], cr = 0.5) => out.push({ part, mat, geo: done(list, cr) }), [hf, hr] = b.hubs;
  /* ---------- перед ---------- */
  const fq = dense(outline(F, 1, d.front.at, hf.z + hf.R + 0.05), 120), at = (q: P2[], x: number) => q[Math.max(1, q.findIndex((p) => p[0] >= x))][1], front: THREE.BufferGeometry[] = [], red: THREE.BufferGeometry[] = [], steel: THREE.BufferGeometry[] = [];
  const reach = (x: number, u: number) => 0.055 + 0.05 * step(0.42, 0.47, x) - 0.045 * step(0.72, 1, u), Y = 0.118; // середина короче, боковые лопасти выдвинуты
  front.push(...sweep(1, fq, (x, u) => { const o = reach(x, u); return [[-0.14, Y + 0.006], [o - 0.02, Y + 0.006], [o - 0.002, Y + 0.01], [o, Y + 0.006], [o - 0.002, Y - 0.005], [-0.14, Y - 0.005]]; }));
  front.push(...sweep(1, fq, () => [[-0.07, 0.19], [0.004, 0.19], [0.006, 0.182], [-0.006, Y], [-0.07, Y]])); // подбородок под бампером
  const cut = fq.findIndex((p) => p[0] > 0.44) / 119; red.push(...sweep(1, fq, (x, u) => { const o = reach(x, u) + 0.004; return [[o - 0.05, Y - 0.005], [o, Y - 0.005], [o + 0.001, Y - 0.008], [o - 0.002, Y - 0.013], [o - 0.05, Y - 0.013]]; }, cut));
  for (const m of [-1, 1]) { const z = at(fq, 0.44); front.push(panel(m * 0.44, 0.02, [[z - 0.06, 0.185], [z + 0.012, 0.185], [z + 0.098, Y + 0.022], [z + 0.1, Y], [z - 0.06, Y]], 0.006)); steel.push(...bolt([m * 0.44, Y + 0.026, z + 0.07], [0, 1, 0.2], 0.007)); }
  // вертикальные пластины по углам и по два клыка с каждой стороны
  front.push(...sweep(1, fq, (x, u) => { const o = reach(x, u), h = 0.16 * step(0.76, 0.93, u); return [[o - 0.012, Y], [o - 0.01 + h * 0.1, Y + 0.008 + h], [o - 0.004 + h * 0.1, Y + 0.008 + h], [o - 0.004, Y]]; }, 0.76));
  const cq = dense(outline(F, 1, [0.34, 0.5], hf.z + hf.R + 0.055), 90);
  for (const [y0, w, from] of [[0.285, 0.075, 0.74], [0.4, 0.06, 0.79]]) front.push(...sweep(1, cq, (_, u) => { const t = (u - from) / (1 - from), o = 0.012 + w * step(0, 0.55, t), y = y0 + 0.075 * t * t; return [[-0.05, y + 0.004], [o - 0.008, y + 0.004], [o - 0.002, y + 0.016], [o + 0.002, y + 0.014], [o, y - 0.003], [-0.05, y - 0.006]]; }, from));
  add('bumper_front', 'skin', front); add('bumper_front', 'belt', red); add('bumper_front', 'steel', steel);
  /* ---------- жабры на передних крыльях ---------- */
  const gills: THREE.BufferGeometry[] = [], pit: THREE.BufferGeometry[] = [], zf = hf.z + 0.33, zb = hf.z - 0.27, T = span(0, 1, 31);
  const cx = (t: number) => 0.735 + 0.065 * Math.sin(t * Math.PI * 0.62), hw = (t: number) => 0.026 + 0.042 * Math.sin(Math.PI * Math.min(1, Math.max(0, t)) ** 0.85), z = (t: number) => zf + (zb - zf) * t;
  const K = span(-1, 1, 9), H = T.map((t) => mend(K.map((k) => P.hit(1, 1, cx(t) + hw(t) * k * 1.25, z(t))), 1)), col = K.map((_, j) => mend(H.map((r) => r[j]), 3)), top = (t: number, k: number) => { const i = Math.min(29.999, Math.max(0, t * 30)), a = Math.floor(i), j = Math.min(7.999, Math.max(0, (k / 1.25 + 1) * 4)), c = Math.floor(j), v = (q: number) => col[q][a] + (col[q][a + 1] - col[q][a]) * (i - a); return v(c) + (v(c + 1) - v(c)) * (j - c); };
  for (const s of [-1, 1]) {
    const pt = (t: number, k: number, h: number): V => [s * (cx(t) + hw(t) * k), top(t, k) + h, z(t)];
    pit.push(loft(T.map((t) => span(-1, 1, 7).map((k) => pt(t, k, 0.004)))));
    for (const e of [-1, 1]) gills.push(loft(T.map((t): V[] => [pt(t, e * 1.2, -0.01), pt(t, e * 1.18, 0.008), pt(t, e * 1.02, 0.016), pt(t, e * 0.9, 0.012), pt(t, e * 0.88, 0)]), true, true)); // рамка
    for (const m of [0, 1]) gills.push(loft(span(-1.2, 1.2, 9).map((k): V[] => ([[-0.02, -0.01], [-0.018, 0.008], [0.008, 0.016], [0.035, 0.012], [0.04, 0]] as P2[]).map(([t, h]) => pt(m ? 1 - t : t, k, h))), true, true)); // торцы рамки
    for (const t0 of span(0.14, 0.84, 6)) { const L = 0.105, row = (dt: number, h: number) => span(-0.97, 0.97, 7).map((k) => pt(Math.min(1, t0 + dt), k, h)); gills.push(loft([row(0, 0.002), row(L * 0.45, 0.012), row(L * 0.95, 0.021), row(L, 0.0195), row(L * 0.93, 0.015)])); } // козырьки, открытые назад
  }
  /* ---------- пороги ---------- */
  const N = 61, zs = span(hf.z - hf.R - 0.055, hr.z + hr.R + 0.055, N), side: THREE.BufferGeometry[] = [], line: THREE.BufferGeometry[] = [], xb = mend(mend(zs.map((q) => { let v: number | null = null; for (const y of [0.18, 0.2, 0.22, 0.25]) { const h = F.hit(0, 1, y, q); if (h !== null && h > (v ?? 0.6)) v = h; } return v; }), 8), 8), S = 0.15;
  for (const s of [-1, 1]) {
    const rail = (sec: (u: number) => P2[], a = 0, c = 1) => loft(zs.map((q, i) => ({ q, i, u: i / (N - 1) })).filter((r) => r.u >= a && r.u <= c).map(({ q, i, u }) => sec(u).map(([o, y]): V => [s * (xb[i] + o), y, q])), true, true);
    side.push(rail((u) => { const k = step(0.12, 0, u) + step(0.86, 1, u), o = 0.052 + 0.012 * k; return [[-0.1, S + 0.004], [o - 0.006, S + 0.004], [o - 0.001, S + 0.012 + 0.05 * k * k], [o + 0.003, S + 0.011 + 0.05 * k * k], [o, S - 0.007], [-0.1, S - 0.009]]; }));
    side.push(rail((u) => { const e = step(0.03, 0.14, u) * step(0.97, 0.86, u), o = 0.01 + 0.026 * e, y = S + 0.03 + 0.024 * e; return [[-0.04, y + 0.01], [0.004, y + 0.01], [o - 0.002, y], [o, y - 0.004], [o - 0.003, y - 0.01], [0.004, y - 0.014], [-0.04, y - 0.014]]; }, 0.03, 0.97));
    side.push(rail(() => [[-0.04, S + 0.05], [0.004, S + 0.05], [0.004, S], [-0.04, S]], 0.03, 0.97));
    line.push(rail(() => [[0.0, S - 0.007], [0.054, S - 0.006], [0.056, S - 0.009], [0.053, S - 0.014], [0.0, S - 0.015]], 0.3, 0.9));
  }
  /* ---------- крылышки над задними колёсами ---------- */
  const wz = span(-0.93, -2.02, 41), wy = (t: number) => 0.8 + 0.04 * step(0, 0.5, t) + 0.028 * step(0.6, 1, t), wx = mend(mend(wz.map((q, i) => (q < -1.82 ? null : P.hit(0, 1, wy(i / 40), q))), 4), 4);
  for (const s of [-1, 1]) side.push(loft(wz.map((q, i): V[] => { const t = i / 40, y = wy(t), body = wx[i] - 0.1 * step(-1.78, -2.02, q), x0 = body - 0.03, x1 = Math.max(body, wx[i]) + 0.004 + 0.085 * step(0, 0.7, t) - 0.02 * step(0.9, 1, t), th = 0.006 + 0.007 * step(0, 0.4, t); return [[s * x0, y + th, q], [s * (x1 - 0.012), y + th * 0.7 + 0.004, q], [s * x1, y + th * 0.5 + 0.012 * t, q], [s * (x1 + 0.002), y - 0.002, q], [s * (x1 - 0.01), y - th, q], [s * x0, y - th, q]]; }), true, true));
  add('body', 'skin', [...gills, ...side]); add('body', 'dark', pit); add('body', 'belt', line);
  /* ---------- зад ---------- */
  const back: THREE.BufferGeometry[] = [], edge: THREE.BufferGeometry[] = [], frame: THREE.BufferGeometry[] = [], zr = (x: number) => -2.19 + 0.09 * (x / 0.55) ** 2;
  for (const x of [-0.435, -0.175, 0.175, 0.435]) { const q = zr(x);
    back.push(panel(x, 0.011, [[q + 0.1, 0.385], [q - 0.025, 0.385], [q - 0.055, 0.35], [q - 0.06, 0.2], [q - 0.04, 0.115], [q + 0.3, 0.115], [q + 0.42, 0.15], [q + 0.2, 0.3]], 0.014));
    edge.push(panel(x, 0.014, [[q - 0.022, 0.389], [q - 0.028, 0.389], [q - 0.062, 0.352], [q - 0.067, 0.2], [q - 0.045, 0.111], [q - 0.036, 0.111], [q - 0.055, 0.2], [q - 0.05, 0.348]], 0.002)); }
  back.push(loft(span(-0.5, 0.5, 21).map((x): V[] => { const q = zr(x), e = step(0.5, 0.45, Math.abs(x)); return [[x, 0.335, q + 0.08], [x, 0.337, q - 0.01], [x, 0.345, q - 0.012 - 0.026 * e], [x, 0.339, q - 0.014 - 0.028 * e], [x, 0.325, q - 0.01], [x, 0.322, q + 0.08]]; }), true, true)); // полка между рёбрами
  back.push(loft(span(-0.5, 0.5, 21).map((x): V[] => { const q = zr(x); return [[x, 0.21, q - 0.01], [x, 0.198, q - 0.014], [x, 0.14, q + 0.3], [x, 0.15, q + 0.3]]; }), true, true)); // дно
  frame.push(loft(span(-0.5, 0.5, 11).map((x): V[] => { const q = zr(x) + 0.075; return [[x, 0.39, q], [x, 0.18, q + 0.02], [x, 0.18, q + 0.04], [x, 0.39, q + 0.02]]; }), true, true)); // тёмная стенка за рёбрами
  frame.push(panel(0, 0.09, [[-2.14, 0.325], [-2.212, 0.325], [-2.212, 0.205], [-2.14, 0.205]], 0.008)); const rain: THREE.BufferGeometry[] = []; for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) rain.push(box([-0.0325 + j * 0.0175, 0.217 + i * 0.0145, -2.216], [-0.0205 + j * 0.0175, 0.226 + i * 0.0145, -2.21])); // стоп-сигнал из точек
  const rq = dense(outline(F, -1, d.rear.at, hr.z - hr.R - 0.05), 90), c5 = rq.findIndex((p) => p[0] > 0.52) / 89;
  back.push(...sweep(-1, rq, (_, u) => { const o = 0.045 - 0.02 * step(0.85, 1, u), h = 0.03 * step(0.8, 1, u), y = 0.19; return [[-0.1, y], [o - 0.006, y + 0.002], [o - 0.002, y + 0.01 + h], [o + 0.002, y + 0.008 + h], [o, y - 0.008], [-0.1, y - 0.012]]; }, c5));
  add('bumper_rear', 'skin', back, 0.55); add('bumper_rear', 'belt', [...edge, ...rain]); add('bumper_rear', 'dark', frame);
  if (spoiler) out.push(...race(b, RACE['car5:max'])); return out;
}
