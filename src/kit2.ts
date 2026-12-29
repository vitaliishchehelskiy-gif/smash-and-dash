// Обвес «Дрифт» для Кирпича: широкие крылья, наклонная юбка со сплиттером, двойные пороги, диффузор, высокое крыло, жалюзи на заднем стекле.
import * as THREE from 'three';
import { dense, DIM, done, Field, loft, mend, outline, panel, span, step, sweep, type Body, type P2, type Piece, type Skin, type V } from './kit.ts';

export function kit2(b: Body, spoiler: boolean): Piece[] {
  const d = DIM.car2, out: Piece[] = [], F = new Field(b.parts, (p, m) => !/^(steering|mirror|hood|trunk)/.test(p) && m !== 'glass' && m !== 'interior'), P = new Field(b.parts, (p, m) => m === 'paint' && !/^mirror/.test(p));
  const add = (part: string, mat: Skin, list: THREE.BufferGeometry[], cr = 0.5) => out.push({ part, mat, geo: done(list, cr) });
  const [hf, hr] = b.hubs, W = 0.095, G = 0.36, skin: THREE.BufferGeometry[] = [], dark: THREE.BufferGeometry[] = [], red: THREE.BufferGeometry[] = [], lamp: THREE.BufferGeometry[] = [];
  /* ---------- крылья ---------- */
  /** Панель от арки до границ z0…z1, y0…y1; bulge — насколько выступает над кузовом, 0…1 */
  const fender = (h: Body['hubs'][0], z0: number, z1: number, y0: number, top: (z: number) => number, bulge: (z: number, y: number) => number) => {
    const zs = span(z0, z1, 61), bot = 0.6, us = span(0, 1, 7), hi = (z: number) => top(z) - 0.004;
    /** Замеры кузова на семи высотах; над колесом, где арка вырезана, берутся соседние сечения */
    const raw = us.map((u) => mend(mend(zs.map((z) => { const y = bot + (hi(z) - bot) * u, v = P.hit(0, 1, y, z); return v !== null && v > 0.6 && !(Math.abs(z - h.z) < G + 0.03 && y < 0.68) ? v : null; }), 6), 4));
    /** В каждом сечении по замерам проведена плавная дуга, поэтому на панели нет складок. Ниже 0.6 стенка отвесная */
    const arcs = zs.map((_, i) => {
      const M = new THREE.Matrix3(), a = [0, 0, 0, 0, 0, 0, 0, 0, 0], r = [0, 0, 0];
      us.forEach((u, k) => { const f = [1, u, u * u], w = k === 6 ? 5 : 1; for (let m = 0; m < 3; m++) { r[m] += w * f[m] * raw[k][i]; for (let n = 0; n < 3; n++) a[m * 3 + n] += w * f[m] * f[n]; } });
      const c = new THREE.Vector3(...(r as V)).applyMatrix3(M.set(...(a as Parameters<THREE.Matrix3['set']>)).invert()); return [c.x, c.x + c.y / 2 + c.z / 4, c.x + c.y + c.z];
    }), g = [0, 1, 2].map((k) => arcs.map((q) => q[k]));
    const base = (z: number, y: number) => { const f = Math.min(59.999, Math.max(0, ((z - z0) / (z1 - z0)) * 60)), i = Math.floor(f), [p, q, r] = g.map((l) => l[i] + (l[i + 1] - l[i]) * (f - i)), t = y - bot, w = 0.05, u = Math.min(1, (t < -w ? 0 : t < w ? (t + w) ** 2 / (4 * w) : t) / (top(z) - bot)); return p * (1 - u) * (1 - 2 * u) + 4 * q * u * (1 - u) + r * u * (2 * u - 1); };
    const X = (z: number, y: number) => base(z, y) + 0.003 + W * bulge(z, y);
    const y1 = top(z1), y2 = top(z0), a0 = Math.asin((y0 - h.y) / G), A = [[z1, y0], [z1, y1], [z0, y2], [z0, y0]].map(([z, y]) => Math.atan2(y - h.y, z - h.z)); if (A[3] < 0) A[3] += Math.PI * 2;
    const as = [a0, ...[A[1], A[2]], Math.PI - a0].flatMap((v, i, l) => (i ? span(0, 1, i === 2 ? 61 : 35).slice(1).map((t) => l[i - 1] + (v - l[i - 1]) * (i === 1 ? 1 - (1 - t) ** 1.7 : i === 3 ? t ** 1.7 : t - Math.sin(t * Math.PI * 2) * 0.09)) : [v])); // к углам панели лучи гуще, иначе на перегибе видны складки
    const edge = (a: number): P2 => { const c = Math.cos(a), s = Math.sin(a), side = Math.min(c > 0 ? (z1 - h.z) / c : 9, c < 0 ? (z0 - h.z) / c : 9); let t = side; if (s > 0) for (let k = 0; k < 12; k++) t = Math.min(side, (top(Math.min(z1, Math.max(z0, h.z + c * t))) - h.y) / s); return [h.z + c * t, Math.max(y0, h.y + s * t)]; };
    const V = [0, 0.02, 0.06, 0.12, 0.2, 0.28, 0.36, 0.44, 0.52, 0.6, 0.68, 0.76, 0.84, 0.9, 0.95, 0.98, 1];
    for (const s of [-1, 1]) skin.push(loft(as.map((a): V[] => {
      const c = Math.cos(a), q = Math.sin(a), at = (r: number): P2 => [h.z + c * r, Math.max(y0, h.y + q * r)], [ez, ey] = edge(a), [iz, iy] = at(G), x0 = X(iz, iy);
      return [[s * (x0 - 0.13), iy, iz], [s * (x0 - 0.012), iy, iz], [s * (x0 - 0.003), ...at(G + 0.001).reverse() as P2], ...V.slice(1).map((v): V => { const z = iz + (ez - iz) * v, y = iy + (ey - iy) * v; return [s * X(z, y), y, z]; }), [s * (base(ez, ey) - 0.04), ey, ez]];
    }), false, false, [s, 0, 0]));
    return X;
  };
  const Yf = (z: number) => 0.82 - 0.088 * step(1.45, 1.93, z); // верх крыла опускается к фарам вместе с капотом
  const Xf = fender(hf, 0.925, 1.965, 0.2, Yf, (z, y) => step(Yf(z) + 0.005, Yf(z) - 0.12, y) * (0.5 * step(1.975, 1.915, z) + 0.5 * step(1.95, 1.72, z)) * (0.72 + 0.28 * step(0.93, 1.08, z)));
  const Xr = fender(hr, -2.04, -0.335, 0.2, () => 0.855, (z, y) => step(0.86, 0.71, y) * (0.65 * step(-2.045, -1.97, z) + 0.35 * step(-1.99, -1.55, z)) * step(-0.33, -0.5, z));
  /** Ряд прорезей в крыле: тёмные щели, в каждой светлая или красная полоска */
  const slots = (X: (z: number, y: number) => number, za: number, zb: number, ys: number[], list: THREE.BufferGeometry[]) => {
    for (const s of [-1, 1]) for (const y of ys) { const Z = span(za, zb, 7), row = (dy: number, o: number) => Z.map((z, i): V => { const k = i === 0 || i === 6 ? 0.6 : 1; return [s * (X(z, y + dy * k) + o), y + dy * k, z]; });
      dark.push(loft([row(-0.017, -0.004), row(-0.016, 0.0025), row(0, 0.0025), row(0.016, 0.0025), row(0.017, -0.004)], false, false, [s, 0, 0])); list.push(loft([row(-0.011, 0.002), row(-0.0105, 0.007), row(-0.004, 0.007), row(-0.0035, 0.002)], false, false, [s, 0, 0])); }
  };
  slots(Xf, 0.945, 1.01, [0.42, 0.485, 0.55, 0.615], red); slots(Xr, -1.95, -1.86, [0.62, 0.68, 0.74], red); slots(Xf, 1.9, 1.835, [0.57, 0.615, 0.66], lamp);
  /* ---------- перед ---------- */
  const wide = (q: P2[], k: number) => q.map(([x, z], i): P2 => [x + k * step(0.62, 1, i / (q.length - 1)), z]);
  const fq = wide(dense(outline(F, 1, d.front.at, hf.z + G + 0.005), 90), 0.1);
  const front = sweep(1, fq, (_, u) => { const o = 0.115 - 0.07 * step(0.72, 1, u); return [[-0.1, 0.335], [0.004, 0.338], [0.012, 0.332], [o - 0.002, 0.152], [o - 0.006, 0.14], [-0.12, 0.14]]; }); // наклонная юбка
  const lip = sweep(1, fq, (_, u) => { const o = 0.15 - 0.07 * step(0.72, 1, u); return [[-0.13, 0.141], [o - 0.006, 0.141], [o, 0.136], [o, 0.12], [o - 0.006, 0.114], [-0.13, 0.114]]; });
  add('bumper_front', 'paint', front); add('bumper_front', 'skin', lip);
  /* ---------- пороги ---------- */
  const N = 41, zs = span(hf.z - G + 0.02, hr.z + G - 0.02, N), sill: THREE.BufferGeometry[] = [], rails: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const rail = (sec: (u: number) => P2[]) => loft(zs.map((z, i) => sec(i / (N - 1)).map(([x, y]): V => [s * x, y, z])), true, true);
    sill.push(rail(() => [[0.7, 0.37], [0.785, 0.37], [0.792, 0.362], [0.835, 0.262], [0.838, 0.24], [0.83, 0.205], [0.7, 0.205]]));
    rails.push(rail(() => [[0.7, 0.212], [0.868, 0.212], [0.873, 0.218], [0.878, 0.216], [0.878, 0.199], [0.7, 0.197]]));
    rails.push(rail((u) => { const e = 0.03 * (step(0.14, 0, u) + step(0.86, 1, u)), y = 0.156; return [[0.7, y + 0.012], [0.9 - e * 0.3, y + 0.012], [0.906 - e * 0.3, y + 0.02 + e], [0.912 - e * 0.3, y + 0.018 + e], [0.912 - e * 0.3, y - 0.002], [0.7, y - 0.006]]; }));
    rails.push(rail(() => [[0.74, 0.21], [0.805, 0.21], [0.805, 0.15], [0.74, 0.15]]));
  }
  add('body', 'paint', sill);
  /* ---------- зад ---------- */
  const rq = wide(dense(outline(F, -1, [0.46, 0.5], hr.z - G - 0.005), 90), 0.09), cut = rq.findIndex((p) => p[0] > 0.6) / 89;
  const low = (o: number, y: number): P2 => [o - 0.02 - 0.07 * step(0.44, 0.14, y), y]; // к низу уходит под машину
  add('bumper_rear', 'paint', [...sweep(-1, rq, () => [[-0.13, 0.435], [0.002, 0.435], [0.007, 0.425], [0.006, 0.33], [0.002, 0.2], [-0.006, 0.19], [-0.15, 0.19]], cut), ...sweep(-1, rq, () => [[-0.06, 0.55], [0.004, 0.548], [0.014, 0.538], [0.016, 0.47], [0.006, 0.43], [-0.06, 0.43]])]);
  const back = sweep(-1, rq, () => [low(0, 0.436), low(-0.002, 0.36), low(0, 0.27), low(0, 0.19), [-0.3, 0.18], [-0.3, 0.436]], -1, cut + 0.03);
  const zr = (x: number) => -rq[Math.max(1, rq.findIndex((p) => p[0] >= Math.abs(x)))][1];
  for (const x of [-0.52, -0.26, 0, 0.26, 0.52]) { const z = zr(x); back.push(panel(x, 0.022, [[z + 0.1, 0.432], [z - 0.006, 0.432], [z - 0.014, 0.4], [z - 0.006, 0.24], [z + 0.008, 0.18], [z + 0.2, 0.18], [z + 0.2, 0.22]], 0.012)); }
  back.push(...sweep(-1, rq, () => [[-0.14, 0.2], [0.012, 0.194], [0.016, 0.188], [0.012, 0.178], [-0.14, 0.176]], cut));
  const gap = !!b.pipe && b.pipe !== 'flank'; // под купленную трубу полка между рёбрами прерывается
  for (const [l, r] of gap ? [[-0.58, 0.26], [0.52, 0.58]] : [[-0.58, 0.58]]) back.push(loft([[l, 0.31], [r, 0.31]].map(([x, y]) => { const z = zr(x); return [[x, y, z + 0.1], [x, y, z + 0.012], [x, y - 0.014, z + 0.014], [x, y - 0.014, z + 0.1]] as V[]; }), true, true));
  add('bumper_rear', 'skin', back);
  /* ---------- жалюзи заднего стекла ---------- */
  const win = (t: number): { y: number; z: number; w: number } => ({ z: -1.475 + 0.43 * t, y: 0.985 + 0.355 * t, w: 0.615 - 0.095 * t }), blinds: THREE.BufferGeometry[] = [];
  for (const t of span(0.1, 0.96, 7)) { const { y, z, w } = win(t), X = span(-w, w, 9), bow = (x: number) => -0.022 * (x / w) ** 2;
    blinds.push(loft(X.map((x): V[] => { const o = bow(x); return [[x, y + 0.03 + o, z + 0.012], [x, y + 0.036 + o, z + 0.006], [x, y + 0.014 + o, z - 0.07], [x, y + 0.008 + o, z - 0.07]]; }), true, true)); }
  for (const s of [-1, 0, 1]) blinds.push(loft(span(-0.02, 1.03, 9).map((t): V[] => { const { y, z, w } = win(t), x = s * (w + 0.002), h = s ? 0.018 : 0.009, o = s ? -0.022 : 0; return [[x - h, y + o - 0.004, z], [x - h, y + 0.03 + o, z - 0.012], [x + h, y + 0.03 + o, z - 0.012], [x + h, y + o - 0.004, z]]; }), true, true));
  add('body', 'skin', [...rails, ...blinds]); add('body', 'paint', skin, 0.7); add('body', 'satin', dark); add('body', 'belt', red); add('body', 'steel', lamp);
  if (spoiler) out.push(...tall(b)); return out;
}

/** Высокое крыло: боковины вырастают из крышки багажника, сверху широкая полка с чёрной кромкой, под ней вторая планка */
function tall(b: Body): Piece[] {
  const F = new Field(b.parts, (p, m) => (p === 'trunk' || p === 'body') && m === 'paint'), Y = (x: number, z: number) => F.hit(1, 1, x, z) ?? 0.89, w = 0.665, top = 1.095, R = 0.05, base = 0.85, path: { x: number; y: number; n: P2 }[] = [];
  for (const y of span(base, top - R, 8)) path.push({ x: w - 0.03 * ((y - base) / (top - base)), y, n: [1, 0] }); const xe = path[7].x;
  for (const a of span(0, Math.PI / 2, 9).slice(1)) path.push({ x: xe - R + Math.cos(a) * R, y: top - R + Math.sin(a) * R, n: [Math.cos(a), Math.sin(a)] }); for (const x of span(xe - R, 0, 10).slice(1)) path.push({ x, y: top, n: [0, 1] });
  const full = [...path, ...path.slice(0, -1).reverse().map((p) => ({ x: -p.x, y: p.y, n: [-p.n[0], p.n[1]] as P2 }))];
  /** Передний и задний край на высоте y: боковина сужается кверху и отклонена назад */
  const ends = (y: number): P2 => { const t = Math.max(0, Math.min(1, (y - 0.89) / (top - 0.89))); return [-1.72 - 0.17 * t, -2.055 - 0.035 * t]; };
  const sec = (c: number, th: number): P2[] => [...span(0, 1, 11).map((q): P2 => [-q * c, th * Math.sqrt(q) * (1 - q) * 2.4 + 0.002]), ...span(1, 0, 11).slice(0, 10).map((q): P2 => [-q * c, -th * Math.sqrt(q) * (1 - q) * 0.9 - 0.002])];
  const shell = loft(full.map((p): V[] => { const [zf, zb] = ends(p.y); return sec(zf - zb, 0.018).map(([q, v]) => [p.x + p.n[0] * v, p.y + p.n[1] * (v - q * 0.12 - 0.012), zf + q]); }), true, true);
  const plank = (y: number, z: number, c: number) => loft(span(-0.65, 0.65, 15).map((x): V[] => sec(c, 0.012).map(([q, v]) => [x, y + v - q * 0.1, z + q])), true, true);
  const lip = loft(span(-w + 0.032, w - 0.032, 31).map((x): V[] => { const e = step(0.5, 0.64, Math.abs(x)), y = top + 0.006 - 0.035 * step(0.605, 0.635, Math.abs(x)) , z = -2.088, h = 0.034 + 0.05 * step(0.605, 0.635, Math.abs(x)); return [[x, y - 0.006, z + 0.004], [x, y + h, z - 0.026 - 0.01 * e], [x, y + h, z - 0.031 - 0.01 * e], [x, y - 0.01, z - 0.004]]; }), true, true);
  const edge = loft(span(-0.64, 0.64, 25).map((x): V[] => { const y = Y(x, -2.03); return [[x, y - 0.01, -1.98], [x, y + 0.008, -2.0], [x, y + 0.024, -2.075], [x, y + 0.018, -2.08], [x, y - 0.012, -2.07]]; }), true, true);
  return [{ part: 'trunk', mat: 'paint', geo: done([shell, plank(0.995, -1.915, 0.14)], 0.6) }, { part: 'trunk', mat: 'skin', geo: done([lip, edge], 0.5) }];
}
