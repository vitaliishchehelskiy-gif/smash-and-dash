// Обвес «Дайтона» для Громилы: накладные арки на болтах, компрессор сквозь капот, высокое крыло-арка, губа с рёбрами, диффузор.
import * as THREE from 'three';
import { bolt, dense, DIM, done, Field, loft, mend, outline, panel, span, step, sweep, type Body, type P2, type Piece, type Skin, type V } from './kit.ts';
import { hood } from './hoods.ts';

export function kit1(b: Body, spoiler: boolean, blower: boolean): Piece[] {
  const d = DIM.car1, out: Piece[] = [], F = new Field(b.parts, (p, m) => !/^(steering|mirror|hood|trunk)/.test(p) && m !== 'glass' && m !== 'interior'), P = new Field(b.parts, (p, m) => m === 'paint' && !/^(mirror|hood)/.test(p));
  const add = (part: string, mat: Skin, list: THREE.BufferGeometry[], cr = 0.5) => out.push({ part, mat, geo: done(list, cr) }), [hf, hr] = b.hubs;
  /* ---------- накладные арки ---------- */
  const side: THREE.BufferGeometry[] = [], bolts: THREE.BufferGeometry[] = [], W = 0.075, N = 73;
  for (const h of [hf, hr]) {
    const A = span(-0.02, 1.02, N).map((t) => t * Math.PI), end = (a: number) => 1 - Math.sin(Math.min(Math.PI, Math.max(0, a))); // 0 сверху, 1 у порога
    const ro = (a: number) => 0.475 + 0.055 * end(a) ** 1.5;
    const at = (a: number, r: number): [number, number] => [h.z + Math.cos(a) * r, h.y + Math.sin(a) * r], X = (r: (a: number) => number) => mend(mend(A.map((a) => { const [z, y] = at(a, r(a)), v = P.hit(0, 1, Math.max(0.4, y), z); return v !== null && v > 0.75 ? v : null; }), 3), 3);
    const xo = X(ro), xi = X((a) => ro(a) - 0.035);
    for (const s of [-1, 1]) {
      side.push(loft(A.map((a, i): V[] => {
        const [e, f] = [0.388, 0.356], lip = f - 0.032 * step(0.45, 0.95, Math.sin(a)) /* отворот закрывает кромку заводской арки */, R = ro(a), inner: [number, number] = [h.z + Math.cos(a) * e, h.y + Math.sin(a) * f], outer = at(a, R), w = W * (0.55 + 0.45 * step(1, 0.55, end(a)));
        const p = (k: number, x: number): V => [s * x, inner[1] + (outer[1] - inner[1]) * k, inner[0] + (outer[0] - inner[0]) * k], x0 = xo[i], x1 = xi[i];
        return [p(1, x0 - 0.012), p(1, x0 + 0.006), p(0.96, x0 + 0.01), p(0.64, x1 + 0.012), p(0.52, x1 + 0.02), p(0.36, x1 + w * 0.62), p(0.18, x1 + w * 0.93), p(0.04, x1 + w), p(0, x1 + w - 0.003), p(0.01, x1 + w - 0.014), p(0, x1 + w - 0.02), [s * (x1 + 0.006), h.y + Math.sin(a) * lip, h.z + Math.cos(a) * e], [s * (x1 - 0.03), h.y + Math.sin(a) * lip, h.z + Math.cos(a) * e], p(0, x1 - 0.045), p(0.3, x1 - 0.045)];
      }), true, true));
      for (let k = 0; k < 9; k++) { const i = Math.round(3 + (k * (N - 7)) / 8), a = A[i], R = ro(a) - 0.022, [z, y] = at(a, R), g = (xi[i] + 0.002 - xo[i]) / 0.045; bolts.push(...bolt([s * ((xo[i] + xi[i]) / 2 + 0.0125), y, z], [s, g * Math.sin(a), g * Math.cos(a)], 0.0065)); }
    }
  }
  /* ---------- пороги между арками ---------- */
  const zs = span(hf.z - 0.44, hr.z + 0.44, 41), xs = mend(zs.map((z) => P.hit(0, 1, 0.33, z)), 6);
  for (const s of [-1, 1]) side.push(loft(zs.map((z, i): V[] => { const x = xs[i], o = 0.045; return [[s * (x - 0.06), 0.27, z], [s * (x + 0.004), 0.335, z], [s * (x + 0.012), 0.33, z], [s * (x + o - 0.004), 0.268, z], [s * (x + o), 0.26, z], [s * (x + o - 0.004), 0.25, z], [s * (x - 0.06), 0.25, z]]; }), true, true));
  add('body', 'skin', side); add('body', 'steel', bolts, 0.6);
  /* ---------- губа с рёбрами ---------- */
  const front: THREE.BufferGeometry[] = [], fq = dense(outline(F, 1, d.front.at, hf.z + 0.5), 110), nose = (x: number) => fq[Math.max(1, fq.findIndex((p) => p[0] >= x))][1];
  front.push(...sweep(1, fq, (_, u) => { const k = 1 - 0.6 * step(0.75, 1, u); return [[-0.12, 0.35], [0.004, 0.375], [0.008, 0.365], [0.02 * k, 0.3], [0.075 * k, 0.268], [0.08 * k, 0.26], [0.072 * k, 0.252], [-0.12, 0.262]]; }));
  for (const x of [-0.42, 0, 0.42]) { const z = nose(Math.abs(x)); front.push(panel(x, 0.03, [[z + 0.05, 0.475], [z + 0.09, 0.47], [z + 0.082, 0.41], [z + 0.083, 0.33], [z + 0.105, 0.268], [z + 0.1, 0.25], [z + 0.02, 0.25], [z + 0.035, 0.4]], 0.014)); }
  add('bumper_front', 'skin', front);
  /* ---------- диффузор ---------- */
  const back: THREE.BufferGeometry[] = [], rq = dense(outline(F, -1, d.rear.at, hr.z - 0.5), 90), tail = -2.5;
  back.push(...sweep(-1, rq, (_, u) => { const k = 1 - 0.5 * step(0.7, 1, u); return [[-0.1, 0.44], [0.004, 0.452], [0.01, 0.446], [0.018 * k, 0.42], [0.04 * k, 0.41], [0.041 * k, 0.402], [0.03 * k, 0.396], [-0.1, 0.4]] as P2[]; }));
  back.push(loft(span(-0.4, 0.4, 9).map((x): V[] => [[x, 0.395, tail], [x, 0.383, tail - 0.01], [x, 0.29, tail + 0.42], [x, 0.302, tail + 0.42]]), true, true));
  for (const x of [-0.33, -0.12, 0.12, 0.33]) back.push(panel(x, 0.014, [[tail + 0.02, 0.42], [tail - 0.075, 0.42], [tail - 0.095, 0.39], [tail - 0.07, 0.27], [tail - 0.02, 0.235], [tail + 0.4, 0.25], [tail + 0.42, 0.3]], 0.012));
  add('bumper_rear', 'skin', back, 0.55);
  /* ---------- крыло-арка ---------- */
  if (spoiler) {
    const wx = 0.775, y0 = 0.87, y1 = 1.5, r = 0.075, path: [number, number, number, number][] = []; // x, y, нормаль наружу
    for (const t of span(0, 1, 15)) path.push([wx - 0.02 * t, y0 + (y1 - r - y0) * t, 1, 0]);
    for (const a of span(0, Math.PI / 2, 9).slice(1)) path.push([wx - 0.02 - r + r * Math.cos(a), y1 - r + r * Math.sin(a), Math.cos(a), Math.sin(a)]);
    for (const x of span(wx - 0.02 - r, 0, 8).slice(1)) path.push([x, y1, 0, 1]);
    const all = [...path, ...path.slice(0, -1).reverse().map(([x, y, a, c]) => [-x, y, -a, c] as [number, number, number, number])], foil: P2[] = [[0, 0], [0.04, 0.42], [0.2, 0.5], [0.55, 0.42], [1, 0.06], [1, -0.06], [0.55, -0.42], [0.2, -0.5], [0.04, -0.42]];
    add('trunk', 'skin', [loft(all.map(([x, y, a, c]): V[] => { const t = Math.min(1, (y - y0) / (y1 - y0)), lead = -1.98 - 0.29 * t ** 0.85, trail = -2.44 - 0.09 * t, th = 0.05 - 0.02 * t; return foil.map(([u, v]) => [x + a * v * th, y + c * v * th, lead + (trail - lead) * u]); }), true, true)], 0.7);
  }
  if (blower) out.push(...hood(b, 'blower')); return out;
}
