// Обвес «Нюрбург» для Осы: бампер с угловатыми рамками, широкие арки с щелью за колесом, пороги с клином, четыре трубы, диффузор, крыло на крыше с загнутыми концами.
import * as THREE from 'three';
import { dense, done, Field, loft, mend, outline, panel, span, step, sweep, type Body, type P2, type Piece, type Skin, type V } from './kit.ts';

/** Концы труб обвеса */
export const TIPS3: V[] = [[0.557, 0.2, -2.09], [0.672, 0.2, -2.05]];
export function kit3(b: Body, spoiler: boolean, vent: boolean, pipes: boolean): Piece[] {
  const out: Piece[] = [], F = new Field(b.parts, (p, m) => !/^(steering|mirror|hood|trunk)/.test(p) && m !== 'glass' && m !== 'interior' && m !== 'exhaust'), P = new Field(b.parts, (p, m) => m === 'paint' && !/^(mirror|hood|trunk)/.test(p));
  const add = (part: string, mat: Skin, list: THREE.BufferGeometry[], cr = 0.5) => out.push({ part, mat, geo: done(list, cr) }), [hf, hr] = b.hubs;
  /** Точка на бампере: x, высота, насколько выступает наружу */
  const surf = (q: P2[], s: 1 | -1) => (x: number, y: number, o: number): V => {
    const a = Math.abs(x), i = Math.max(1, q.findIndex((p) => p[0] >= a)), k = (a - q[i - 1][0]) / Math.max(1e-6, q[i][0] - q[i - 1][0]), l = q[Math.max(0, i - 4)], r = q[Math.min(q.length - 1, i + 4)], dx = r[0] - l[0], dz = a < 0.03 ? 0 : r[1] - l[1], n = Math.hypot(dx, dz);
    return [(a - (dz / n) * o) * Math.sign(x || 1), y, s * (q[i - 1][1] + (q[i][1] - q[i - 1][1]) * k + (dx / n) * o)];
  };
  type Surf = ReturnType<typeof surf>; const flip = (p: P2[]) => p.map(([x, y]): P2 => [-x, y]);
  /** Рамка по многоугольнику: w — ширина, h — насколько торчит, back — глубина внутренней стенки */
  const frame = (S: Surf, p: P2[], w: number, h: number, back = 0) => {
    const c = p.reduce((a, q) => [a[0] + q[0] / p.length, a[1] + q[1] / p.length], [0, 0]), ring: [P2, P2][] = [];
    const wide = p.map((q, i): P2 => { const a = p[(i + p.length - 1) % p.length], e = p[(i + 1) % p.length], n = (u: P2, v: P2): P2 => { const l = Math.hypot(v[0] - u[0], v[1] - u[1]), m: P2 = [(v[1] - u[1]) / l, -(v[0] - u[0]) / l]; return m[0] * (q[0] - c[0]) + m[1] * (q[1] - c[1]) > 0 ? m : [-m[0], -m[1]]; }, m = n(a, q), k = n(q, e), t = w / (1 + m[0] * k[0] + m[1] * k[1]); return [q[0] + (m[0] + k[0]) * t, q[1] + (m[1] + k[1]) * t]; });
    p.forEach((q, i) => { const e = p[(i + 1) % p.length], a = wide[i], z = wide[(i + 1) % p.length]; for (const t of span(0, 1, 9).slice(0, 8)) ring.push([[q[0] + (e[0] - q[0]) * t, q[1] + (e[1] - q[1]) * t], [a[0] + (z[0] - a[0]) * t, a[1] + (z[1] - a[1]) * t]]); }); ring.push(ring[0]);
    const at = (i: P2, o: P2, k: number, u: number) => S(i[0] + (o[0] - i[0]) * k, i[1] + (o[1] - i[1]) * k, u); return loft(ring.map(([i, o]) => [at(i, o, 1, -0.03), at(i, o, 1, h * 0.45), at(i, o, 0.55, h), at(i, o, 0.12, h), at(i, o, 0, h - 0.006), at(i, o, 0, back)]));
  };
  /** Пластина по выпуклому многоугольнику, от o0 до o1 над бампером */
  const plate = (S: Surf, p: P2[], o0: number, o1: number) => {
    const xs = p.map((q) => q[0]), a = Math.min(...xs) + 1e-4, z = Math.max(...xs) - 1e-4;
    return loft(span(a, z, 25).map((x): V[] => { const ys = p.flatMap((q, i) => { const e = p[(i + 1) % p.length]; return (q[0] - x) * (e[0] - x) < 0 ? [q[1] + ((e[1] - q[1]) * (x - q[0])) / (e[0] - q[0])] : []; }), lo = Math.min(...ys), hi = Math.max(...ys); return [S(x, lo, o0), S(x, lo, o1), S(x, hi, o1), S(x, hi, o0)]; }), true, true);
  };
  /* ---------- перед ---------- */
  const fq = dense(outline(F, 1, [0.1, 0.42], hf.z + 0.36), 160), S = surf(fq, 1), paint: THREE.BufferGeometry[] = [], black: THREE.BufferGeometry[] = [], hole: THREE.BufferGeometry[] = [], net: THREE.BufferGeometry[] = [], lamp: THREE.BufferGeometry[] = [];
  const mid: P2[] = [[-0.32, 0.325], [0.32, 0.325], [0.405, 0.135], [-0.405, 0.135]], eye: P2[] = [[0.47, 0.35], [0.77, 0.415], [0.83, 0.3], [0.79, 0.135], [0.5, 0.135]];
  hole.push(plate(S, mid, -0.05, 0.006)); net.push(plate(S, [[-0.27, 0.3], [0.27, 0.3], [0.33, 0.15], [-0.33, 0.15]], 0, 0.011)); paint.push(frame(S, mid, 0.035, 0.05));
  for (const m of [1, -1]) {
    const f = (p: P2[]) => (m > 0 ? p : flip(p));
    hole.push(plate(S, f(eye), -0.05, 0.018)); net.push(plate(S, f([[0.53, 0.29], [0.73, 0.33], [0.75, 0.16], [0.53, 0.16]]), 0, 0.023)); paint.push(frame(S, f(eye), 0.03, 0.045));
    lamp.push(plate(S, f([[0.5, 0.315], [0.72, 0.363], [0.735, 0.344], [0.5, 0.295]]), 0, 0.04)); black.push(plate(S, f([[0.49, 0.345], [0.77, 0.405], [0.79, 0.345], [0.49, 0.285]]), 0, 0.028));
    for (const x of [0.3, 0.345]) black.push(plate(S, f([[x - 0.03, 0.318], [x - 0.012, 0.318], [x + 0.045, 0.14], [x + 0.027, 0.14]]), 0, 0.04)); // рёбра по краям решётки
    for (const p of [[[0.775, 0.4], [0.8, 0.4], [0.835, 0.29], [0.805, 0.29]], [[0.805, 0.291], [0.835, 0.291], [0.8, 0.14], [0.775, 0.14]]] as P2[][]) black.push(plate(S, f(p), 0, 0.052)); // чёрная кромка рамки
    paint.push(plate(S, f([[0.34, 0.36], [0.48, 0.36], [0.51, 0.13], [0.42, 0.13]]), -0.05, 0.012)); // перемычка поверх заводской решётки
  }
  hole.push(plate(S, [[-0.45, 0.545], [0.45, 0.545], [0.46, 0.47], [-0.46, 0.47]], -0.2, -0.066)); net.push(plate(S, [[-0.445, 0.54], [0.445, 0.54], [0.455, 0.475], [-0.455, 0.475]], -0.1, -0.058)); // верхняя решётка
  const lq = dense(outline(F, 1, [0.055, 0.085], hf.z + 0.36), 120);
  black.push(...sweep(1, lq, () => [[-0.12, 0.056], [0.012, 0.056], [0.026, 0.052], [0.028, 0.046], [0.024, 0.04], [-0.12, 0.04]]));
  paint.push(...sweep(1, lq, (_, u) => { const h = 0.1 * step(0.78, 0.95, u); return [[0.004, 0.045], [0.012, 0.05 + h], [0.019, 0.05 + h], [0.02, 0.045]]; }, 0.78));
  add('bumper_front', 'paint', paint, 0.45); add('bumper_front', 'skin', black); add('bumper_front', 'dark', hole); add('bumper_front', 'mesh', net); add('bumper_front', 'chrome', lamp);
  /* ---------- арки ---------- */
  const side: THREE.BufferGeometry[] = [], slot: THREE.BufferGeometry[] = [], N = 73, W = 0.1;
  for (const h of [hf, hr]) {
    const fr = h === hf, A = span(fr ? -0.13 : -0.12, fr ? 1.13 : 1.12, N).map((t) => t * Math.PI), [ez, ey] = fr ? [0.455, 0.405] : [0.475, 0.435], [iz, iy] = [0.372, 0.348], low = Math.max(0.06, h.y - 0.25);
    const at = (a: number, k: number): [number, number] => [h.z + Math.cos(a) * (iz + (ez - iz) * k), Math.max(low, h.y + Math.sin(a) * (iy + (ey - iy) * k) * (Math.sin(a) < 0 ? 1.6 : 1))];
    const base = (k: number) => mend(mend(A.map((a) => { const [z, y] = at(a, k), v = P.hit(0, 1, y, z); return v !== null && v > 0.66 ? v : null; }), 4), 3), x0 = base(1), x1 = base(0.72), xm = mend(x1.map((v, i) => Math.max(v, x0[i])), 12);
    for (const s of [-1, 1]) {
      side.push(loft(A.map((a, i): V[] => {
        const lift = fr ? 0.045 * step(1.9, 2.4, a) : 0, X = xm[i], p = (k: number, x: number): V => { const [z, y] = at(a, k); return [s * x, y, z]; };
        return [p(1, x0[i] - 0.015), p(1, x0[i] + 0.004 + lift), p(0.86, x0[i] * 0.6 + X * 0.4 + 0.012 + lift), p(0.5, X + W * 0.72), p(0.42, X + W * 0.82), p(0.08, X + W), p(0, X + W - 0.004), p(0, X + W - 0.022), p(-0.04, X - 0.03), p(0.3, X - 0.05)];
      }), true, true));
      if (fr) { const I = A.map((a, i) => ({ a, i })).filter((q) => q.a > 2.05); slot.push(loft(I.map(({ a, i }): V[] => { const w = 0.38 * step(2.05, 2.5, a), [z, y] = at(a, 0.96), [z2, y2] = at(a, 1 + w), v = P.hit(0, 1, y2, z2) ?? x0[i], x = Math.max(v, x0[i]); return [[s * (x + 0.012), y, z], [s * (x + 0.006), y2, z2], [s * (x - 0.03), y2, z2], [s * (x - 0.03), y, z]]; }), true, true)); }
    }
  }
  /* ---------- пороги ---------- */
  const zs = span(hf.z - 0.41, hr.z + 0.43, 61), sx = mend(zs.map((z) => { let v = 0.8; for (const y of [0.08, 0.12, 0.17]) v = Math.max(v, P.hit(0, 1, y, z) ?? 0); return v; }), 8);
  for (const s of [-1, 1]) {
    const rail = (sec: (u: number) => P2[]) => loft(zs.map((z, i) => sec(i / 60).map(([o, y]): V => [s * (sx[i] + o), y, z])), true, true);
    side.push(rail((u) => { const w = step(0.68, 0.98, u), T = 0.135 + 0.2 * Math.max(0, Math.min(1, (u - 0.7) / 0.26)), o = 0.03 + 0.022 * u + 0.035 * w; return [[-0.05, 0.062], [o - 0.02, 0.062], [o - 0.002, 0.075], [o, T - 0.035], [o - 0.008 - 0.012 * w, T - 0.004], [o - 0.02 - 0.016 * w, T], [-0.05, T - 0.01]]; }));
    slot.push(rail(() => [[-0.05, 0.062], [0.05, 0.062], [0.055, 0.056], [0.05, 0.048], [-0.05, 0.048]])); slot.push(rail(() => [[-0.05, 0.16], [0.006, 0.156], [0.008, 0.14], [-0.05, 0.135]]));
  }
  add('body', 'paint', side, 0.42); add('body', 'skin', slot);
  /* ---------- зад ---------- */
  const rq = dense(outline(F, -1, [0.25, 0.5], hr.z - 0.4), 160), R = surf(rq, -1), U = surf(dense(outline(F, -1, [0.335, 0.5], hr.z - 0.36), 160), -1) /* верх бампера, без нижней губы */, rp: THREE.BufferGeometry[] = [], rb: THREE.BufferGeometry[] = [], rh: THREE.BufferGeometry[] = [], rn: THREE.BufferGeometry[] = [], tips: THREE.BufferGeometry[] = [], red: THREE.BufferGeometry[] = [], cut = Math.max(0, rq.findIndex((p) => p[0] > 0.45)) / (rq.length - 1);
  rb.push(...sweep(-1, rq, () => [[-0.12, 0.29], [0.004, 0.29], [0.012, 0.284], [0.0, 0.17], [-0.03, 0.08], [-0.06, 0.066], [-0.12, 0.066]], -1, cut + 0.01));
  rp.push(...sweep(-1, rq, (_, u) => { const e = step(1, 0.85, u); return [[-0.12, 0.3], [0.004, 0.3], [0.01 + 0.012 * e, 0.285], [0.01 + 0.014 * e, 0.12], [0.004, 0.075], [-0.12, 0.075]]; }, cut));
  rp.push(...sweep(-1, rq, () => [[-0.05, 0.312], [0.004, 0.312], [0.03, 0.298], [0.032, 0.288], [0.0, 0.284], [-0.05, 0.284]]));
  for (const m of [1, -1]) {
    const f = (p: P2[]) => (m > 0 ? p : flip(p)), pan: P2[] = [[0.055, 0.262], [0.38, 0.262], [0.42, 0.115], [0.055, 0.115]], oval: P2[] = [[0.5, 0.225], [0.525, 0.262], [0.7, 0.262], [0.735, 0.225], [0.735, 0.175], [0.7, 0.138], [0.525, 0.138], [0.5, 0.175]], duct: P2[] = [[0.7, 0.5], [0.805, 0.52], [0.79, 0.37], [0.735, 0.345]];
    rn.push(plate(R, f(pan), -0.05, 0.03)); rb.push(frame(R, f(pan), 0.018, 0.052, 0.02)); rh.push(plate(R, f(oval), -0.03, 0.026)); rb.push(frame(R, f(oval), 0.016, 0.046, 0.02));
    rh.push(plate(U, f(duct), -0.03, 0.006)); rp.push(frame(U, f(duct), 0.016, 0.018)); for (const y of [0.4, 0.44, 0.48]) rb.push(plate(U, f([[0.725, y], [0.8, y + 0.012], [0.8, y + 0.004], [0.725, y - 0.008]]), 0, 0.014));
    red.push(plate(U, f([[0.45, 0.345], [0.64, 0.352], [0.655, 0.33], [0.45, 0.325]]), -0.02, 0.008));
    for (const [x, lo] of [[0.024, 0.05], [0.462, 0.036]]) { if (x < 0.1 && /center|trio/.test(b.pipe ?? '')) continue; /* средние рёбра уступают место трубам по центру */ const z = R(x, 0.2, 0)[2]; rb.push(panel(m * x, 0.016, [[z + 0.05, 0.285], [z - 0.045, 0.28], [z - 0.06, 0.25], [z - 0.045, lo + 0.03], [z - 0.02, lo], [z + 0.25, lo], [z + 0.3, 0.1]], 0.014)); }
    if (pipes) for (const [x, y, z] of TIPS3) { const r = 0.047, pts: P2[] = [[r * 0.82, 0.14], [r * 0.82, 0.012], [r * 0.88, 0.002], [r * 0.96, 0], [r, 0.006], [r, 0.14]]; tips.push(new THREE.LatheGeometry(pts.map(([a, c]) => new THREE.Vector2(a, c)), 36).rotateX(Math.PI / 2).translate(m * x, y, z)); rh.push(new THREE.CircleGeometry(r * 0.83, 28).rotateY(Math.PI).translate(m * x, y, z + 0.075)); }
  }
  add('bumper_rear', 'paint', rp, 0.45); add('bumper_rear', 'skin', rb); add('bumper_rear', 'dark', rh); add('bumper_rear', 'carbon', rn); add('bumper_rear', 'belt', red); if (tips.length) add('bumper_rear', 'chrome', tips, 0.7);
  /* ---------- крыло ---------- */
  if (spoiler) {
    const c = new THREE.CatmullRomCurve3([[0, 1.262], [0.3, 1.258], [0.5, 1.242], [0.62, 1.205], [0.685, 1.145], [0.715, 1.075], [0.735, 1.01]].map(([x, y]) => new THREE.Vector3(x, y, 0))), half = span(0, 1, 41).map((t) => { const p = c.getPointAt(t), g = c.getTangentAt(t); return { t, x: p.x, y: p.y, nx: t ? -g.y : 0, ny: t ? g.x : 1 }; });
    const all = [...half.slice(1).reverse().map((q) => ({ ...q, x: -q.x, nx: -q.nx })), ...half], foil: P2[] = [[0, 0], [0.05, 0.4], [0.25, 0.5], [0.6, 0.38], [1, 0.05], [1, -0.05], [0.6, -0.3], [0.25, -0.4], [0.05, -0.3]], wing: THREE.BufferGeometry[] = [];
    wing.push(loft(all.map((q): V[] => { const e = step(0.55, 1, q.t), lead = -1.62 + 0.06 * e, trail = -1.95 + 0.03 * e, th = 0.036 - 0.018 * e; return foil.map(([u, v]) => { const k = 0.045 * u * u * (1 - e); return [q.x + q.nx * (v * th + k), q.y + q.ny * (v * th + k), lead + (trail - lead) * u]; }); }), true, true));
    for (const x of [-0.36, 0.36]) wing.push(panel(x, 0.016, [[-1.52, 1.08], [-1.66, 1.252], [-1.84, 1.26], [-1.74, 1.17], [-1.66, 1.08]], 0.02)); add('trunk', 'skin', wing, 0.7);
  }
  if (vent) { // чёрная накладка на капоте
    const H = new Field(b.parts, (p, m) => p === 'hood' && m === 'paint'), nx = 33, cv: THREE.BufferGeometry[] = [];
    /** Верхняя огибающая ряда: накладка ложится поверх заводских выштамповок, не проваливаясь в них */
    const over = (xs: number[], ys: number[]) => { const h: P2[] = []; xs.forEach((x, i) => { const c: P2 = [x, ys[i]]; while (h.length > 1) { const [a, m] = [h[h.length - 2], h[h.length - 1]]; if ((m[0] - a[0]) * (c[1] - a[1]) - (m[1] - a[1]) * (c[0] - a[0]) >= 0) h.pop(); else break; } h.push(c); }); return xs.map((x) => { const i = Math.max(1, h.findIndex((q) => q[0] >= x - 1e-9)), [a, m] = [h[i - 1], h[i]]; return a[1] + ((m[1] - a[1]) * (x - a[0])) / (m[0] - a[0]); }); };
    const zz = span(1.14, 1.6, 17), rows = zz.map((z, i) => { const w = 0.5 - 0.08 * (i / 16), xs = span(-w, w, nx), at = xs.map((x) => z - 0.05 * (x / w) ** 2); return { xs, at, ys: over(xs, mend(xs.map((x, k) => H.hit(1, 1, x, at[k])), 0)) }; });
    for (let k = 0; k < nx; k++) { const y = over(zz, rows.map((q) => q.ys[k])); rows.forEach((q, i) => (q.ys[k] = y[i])); }
    for (const { ys } of rows) for (let k = 0; k < nx / 2; k++) ys[k] = ys[nx - 1 - k] = Math.max(ys[k], ys[nx - 1 - k]); // слева и справа одинаково
    cv.push(loft(rows.map(({ xs, at, ys }) => [...xs.map((x, k): V => [x, ys[k] + (k && k < nx - 1 ? 0.007 : 0.002), at[k]]), ...[...xs].reverse().map((x, k): V => [x, ys[nx - 1 - k] - 0.02, at[nx - 1 - k]])]), true, true)); add('hood', 'skin', cv, 0.6);
  }
  return out;
}
