// Накладные детали: спойлеры, капоты, обвес, выхлоп. Каждая строится по замерам самого кузова, поэтому прилегает к нему.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
export type V = [number, number, number];
/** paint — всегда в цвет кузова, skin — выбранная отделка */
export type Skin = 'paint' | 'skin' | 'dark' | 'chrome' | 'steel' | 'titan' | 'belt' | 'carbon' | 'mesh' | 'satin';
export interface Piece { part: string; geo: THREE.BufferGeometry; mat: Skin }

/** Замеры кузова: лучи вдоль осей по треугольникам выбранных деталей, в осях машины */
export class Field {
  private t: Float32Array; private bins: (Map<number, number[]> | undefined)[] = [];
  /** Треугольники по клеткам 10 см: луч проверяет только свою клетку */
  private near(ax: number, u: number, w: number, a: number, b: number) {
    let m = this.bins[ax]; const t = this.t, c = (v: number) => Math.floor(v * 10) + 64;
    if (!m) { this.bins[ax] = m = new Map(); for (let i = 0; i < t.length; i += 9) { const U = [t[i + u], t[i + 3 + u], t[i + 6 + u]], W = [t[i + w], t[i + 3 + w], t[i + 6 + w]]; for (let p = c(Math.min(...U)); p <= c(Math.max(...U)); p++) for (let q = c(Math.min(...W)); q <= c(Math.max(...W)); q++) { const k = p * 128 + q, l = m.get(k); if (l) l.push(i); else m.set(k, [i]); } } }
    return m.get(c(a) * 128 + c(b)) ?? [];
  }
  constructor(parts: Map<string, THREE.Object3D>, want: (part: string, mat: string) => boolean) {
    const out: number[] = [], v = new THREE.Vector3(), M = new THREE.Matrix4();
    const walk = (o: THREE.Object3D, m: THREE.Matrix4, part: string) => {
      o.updateMatrix(); const w = m.clone().multiply(o.matrix), q = o as THREE.Mesh; if (o.userData.tuned || o.name === 'plate') return;
      if (q.isMesh && q.visible && want(part, (q.material as THREE.Material).name)) { const p = q.geometry.attributes.position, ix = q.geometry.index, n = ix ? ix.count : p.count; for (let i = 0; i < n; i++) { v.fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(w); out.push(v.x, v.y, v.z); } }
      for (const c of o.children) walk(c, w, part);
    };
    for (const [n, o] of parts) walk(o, M, n); this.t = new Float32Array(out);
  }
  /** Самая дальняя точка вдоль оси ax (sign — с какой стороны смотрим) при заданных двух других координатах; max — не дальше этого */
  hit(ax: 0 | 1 | 2, sign: 1 | -1, a: number, b: number, lo = -9, hi = 9): number | null {
    const t = this.t, u = ax === 0 ? 1 : 0, w = ax === 2 ? 1 : 2; let best: number | null = null;
    for (const i of this.near(ax, u, w, a, b)) {
      const x1 = t[i + u] - a, y1 = t[i + w] - b, x2 = t[i + 3 + u] - a, y2 = t[i + 3 + w] - b, x3 = t[i + 6 + u] - a, y3 = t[i + 6 + w] - b;
      if ((x1 > 0 && x2 > 0 && x3 > 0) || (x1 < 0 && x2 < 0 && x3 < 0) || (y1 > 0 && y2 > 0 && y3 > 0) || (y1 < 0 && y2 < 0 && y3 < 0)) continue;
      const A = x2 * y3 - x3 * y2, B = x3 * y1 - x1 * y3, C = x1 * y2 - x2 * y1, s = A + B + C; if (Math.abs(s) < 1e-12 || A * s < 0 || B * s < 0 || C * s < 0) continue;
      const d = (A * t[i + ax] + B * t[i + 3 + ax] + C * t[i + 6 + ax]) / s; if (d < lo || d > hi) continue;
      if (best === null || d * sign > best * sign) best = d;
    }
    return best;
  }
}
/** Заполняет промахи соседними значениями и сглаживает */
export function mend(a: (number | null)[], smooth = 1): number[] {
  const r = a.map((v, i) => { if (v !== null) return v; for (let k = 1; k < a.length; k++) { const l = a[i - k], h = a[i + k]; if (l != null && h != null) return (l + h) / 2; if (l != null) return l; if (h != null) return h; } return 0; });
  for (let k = 0; k < smooth; k++) { const q = r.slice(); for (let i = 1; i < r.length - 1; i++) r[i] = (q[i - 1] + q[i] * 2 + q[i + 1]) / 4; }
  return r;
}
/** Гладкая поверхность по замерам (наименьшие квадраты): деталь не повторяет мелкие неровности кузова */
function fit(rows: number[][], v: number[]): (r: number[]) => number {
  const n = rows[0].length, A = Array.from({ length: n }, (_, i) => [...Array.from({ length: n }, (_, j) => rows.reduce((q, r) => q + r[i] * r[j], i === j ? 1e-9 : 0)), rows.reduce((q, r, k) => q + r[i] * v[k], 0)]);
  for (let i = 0; i < n; i++) { let p = i; for (let k = i + 1; k < n; k++) if (Math.abs(A[k][i]) > Math.abs(A[p][i])) p = k; [A[i], A[p]] = [A[p], A[i]]; for (let k = 0; k < n; k++) if (k !== i) { const q = A[k][i] / A[i][i]; for (let j = i; j <= n; j++) A[k][j] -= q * A[i][j]; } }
  const c = A.map((r, i) => r[n] / r[i]); return (r) => r.reduce((q, x, i) => q + x * c[i], 0);
}
/** Ровная симметричная линия поперёк машины */
export function even(xs: number[], a: (number | null)[]) { const k = xs.map((x, i) => [x, a[i]] as const).filter((p): p is readonly [number, number] => p[1] !== null), B = (x: number) => [1, x * x, x ** 4], q = fit(k.map((p) => B(p[0])), k.map((p) => p[1])); return (x: number) => q(B(x)); }
export const ease = (q: number) => { const e = Math.min(1, Math.max(0, q)); return e * e * (3 - 2 * e); };
export const span = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
/** Поверхность по рядам точек; ring — ряды замкнуты, caps — закрыть торцы */
export function loft(rows: V[][], ring = false, caps = false, out: V = [0, 1, 0]) {
  const m = rows[0].length, pos: number[] = [], ix: number[] = []; rows.forEach((r) => r.forEach((p) => pos.push(...p)));
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < (ring ? m : m - 1); j++) { const a = i * m + j, b = i * m + ((j + 1) % m); ix.push(a, a + m, b, b, a + m, b + m); }
  if (caps) for (const i of [0, rows.length - 1]) for (let j = 1; j < m - 1; j++) ix.push(i * m, i * m + (i ? j + 1 : j), i * m + (i ? j : j + 1));
  // Лицом наружу: у закрытой формы — по знаку объёма, у открытой — по направлению out
  let k = 0; const P = (i: number) => new THREE.Vector3().fromArray(pos, i * 3), c = P(0), o = new THREE.Vector3(...out);
  for (let i = 0; i < ix.length; i += 3) { const a = P(ix[i]).sub(c), b = P(ix[i + 1]).sub(c), d = P(ix[i + 2]).sub(c); k += caps ? a.dot(b.cross(d)) : b.sub(a).cross(d.sub(a)).dot(o); }
  if (k < 0) for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); return g;
}
export const box = (a: V, b: V) => new THREE.BoxGeometry(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), Math.abs(b[2] - a[2])).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
/** Пластина: контур в плоскости (z, y), толщина по x */
const slab = (x: number, th: number, pts: [number, number][]) => { const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(-z, y))); return new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: false }).rotateY(Math.PI / 2).translate(x - th / 2, 0, 0); };
/** Пластина со скруглёнными углами, фаской и вырезами */
export function panel(x: number, th: number, pts: [number, number][], r = 0.012, holes: [number, number][][] = []) {
  const draw = <T extends THREE.Path>(p: T, l: [number, number][], rad: number) => { const q = l.map(([z, y]) => new THREE.Vector2(-z, y)), n = q.length; q.forEach((c, i) => { const a = q[(i + n - 1) % n], b = q[(i + 1) % n], k = (v: THREE.Vector2) => c.clone().lerp(v, Math.min(0.5, rad / Math.max(1e-6, c.distanceTo(v)))), A = k(a), B = k(b); if (i) p.lineTo(A.x, A.y); else p.moveTo(A.x, A.y); p.quadraticCurveTo(c.x, c.y, B.x, B.y); }); p.closePath(); return p; };
  const s = draw(new THREE.Shape(), pts, r), e = 0.0018; s.holes.push(...holes.map((h) => draw(new THREE.Path(), h, 0.006)));
  return new THREE.ExtrudeGeometry(s, { depth: th - 2 * e, bevelEnabled: true, bevelSize: e, bevelThickness: e, bevelOffset: -e, bevelSegments: 1, curveSegments: 5 }).rotateY(Math.PI / 2).translate(x - th / 2 + e, 0, 0);
}
/** Болт с шайбой: место, куда смотрит, радиус */
export function bolt(p: V, n: V, r = 0.007) {
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...n).normalize());
  return [new THREE.CylinderGeometry(r * 1.5, r * 1.5, r * 0.5, 14), new THREE.CylinderGeometry(r * 0.9, r, r * 1.1, 6).translate(0, r * 0.6, 0)].map((g) => g.applyQuaternion(q).translate(...p));
}
export function done(list: THREE.BufferGeometry[], crease = 0.6) {
  const g = mergeGeometries(list.map((q) => { const c = q.index ? q.toNonIndexed() : q; for (const k of Object.keys(c.attributes)) if (k !== 'position') c.deleteAttribute(k); return c; })), r = toCreasedNormals(g, crease);
  r.setAttribute('cp', r.attributes.position.clone()); r.setAttribute('cn', r.attributes.normal.clone()); return r;
}

/* ---------- замеры по машинам ---------- */
type Edge = { y: number; top: number; at: [number, number]; from?: number };
interface Dim { /** кромка багажника: откуда и докуда искать, полуширина */ deck: [number, number, number]; /** губа и задняя юбка: низ, верх, на каких высотах снимать контур бампера; from — юбка только по углам, начиная с этой ширины */ front: Edge; rear: Edge; /** низ порога */ sill: number; /** трубы: x, y, z конца */ pipe: V; hood: [number, number, number] /* полуширина, перед, зад */ }
export const DIM: Record<string, Dim> = {
  car1: { deck: [-2.2, -2.64, 0.66], front: { y: 0.3, top: 0.41, at: [0.385, 0.415] }, rear: { y: 0.375, top: 0.455, at: [0.435, 0.465] }, sill: 0.24, pipe: [0.5, 0.35, -2.56], hood: [0.56, 2.45, 1.2] },
  car2: { deck: [-1.75, -2.14, 0.64], front: { y: 0.2, top: 0.29, at: [0.27, 0.35] }, rear: { y: 0.31, top: 0.385, at: [0.37, 0.4] }, sill: 0.24, pipe: [0.32, 0.25, -2.16], hood: [0.56, 1.98, 0.9] },
  car3: { deck: [-1.15, -1.75, 0.54], front: { y: 0.066, top: 0.1, at: [0.07, 0.1] }, rear: { y: 0.055, top: 0.12, at: [0.09, 0.14], from: 0.6 }, sill: 0.075, pipe: [0.27, 0.19, -2.2], hood: [0.6, 1.8, 0.95] },
  car4: { deck: [-2.02, -2.4, 0.56], front: { y: 0.17, top: 0.23, at: [0.215, 0.27] }, rear: { y: 0.225, top: 0.27, at: [0.255, 0.285] }, sill: 0.2, pipe: [0.64, 0.33, -2.4], hood: [0.62, 2.1, 1.05] },
  car5: { deck: [-1.55, -2.12, 0.74], front: { y: 0.14, top: 0.2, at: [0.185, 0.22] }, rear: { y: 0.205, top: 0.25, at: [0.235, 0.275] }, sill: 0.2, pipe: [0.68, 0.33, -2.17], hood: [0.56, 1.95, 1.0] },
};
export interface Body { id: string; parts: Map<string, THREE.Object3D>; hubs: { x: number; y: number; z: number; R: number }[] }

export function wing(b: Body, kind: string): Piece[] {
  const d = DIM[b.id], [z0, z1] = d.deck, F = new Field(b.parts, (p, m) => (p === 'trunk' || p === 'body' || p === 'top') && m === 'paint'), n = 25, out: Piece[] = [], g: THREE.BufferGeometry[] = [], dark: THREE.BufferGeometry[] = [], steel: THREE.BufferGeometry[] = [];
  const yAt = (x: number, z: number) => { const a = F.hit(1, 1, x, z), c = F.hit(1, 1, -x, z); return a === null ? c : c === null ? a : Math.max(a, c); }, ref = yAt(0, z0) ?? 1;
  const low = kind === 'lip' || kind === 'duck', w = (() => { let q = d.deck[2] * (low ? { car4: 0.86, car5: 0.8 }[b.id] ?? 1 : 1); const zq = z0 + (z1 - z0) * 0.55, c = yAt(0, zq); while (c !== null && q > 0.4 && (yAt(q, zq) ?? -9) < c - 0.04) q -= 0.01; return q; })(), xs = span(-w, w, n);
  // Задняя кромка: последняя точка, где крышка ещё не ушла вниз
  const edge = xs.map((x) => { let last: number | null = null; for (let z = z0; z >= z1; z -= 0.01) { const y = yAt(x, z); if (y !== null && y > ref - 0.13) last = z; } return last; }), eZ = even(xs, edge), ez = xs.map(eZ), eY = even(xs, xs.map((x, i) => yAt(x, ez[i] + 0.02))), ey = xs.map(eY);
  if (kind === 'lip' || kind === 'duck') {
    // Плавный подъём от крышки к задней кромке, к краям ниже; передняя кромка ровная, низ утоплен в крышку
    const H = kind === 'lip' ? 0.036 : 0.09, D = kind === 'lip' ? 0.1 : 0.2, U = [1, 0.8, 0.6, 0.4, 0.2, 0.05], X = span(-Math.PI / 2, Math.PI / 2, 41).map((a) => Math.sin(a) * w), k = X.map((x) => Math.sqrt(Math.max(0, 1 - Math.max(0, (Math.abs(x / w) - 0.8) / 0.2) ** 2))); // высота одна по всей ширине, края закруглены
    const at = U.map((u) => { const q = even(xs, xs.map((x, i) => yAt(x, ez[i] + D * u))); return X.map(q); });
    g.push(loft(X.map((x, i): V[] => { const h = 0.006 + (H - 0.006) * k[i], ey = X.map(eY), ez = X.map(eZ), back = ez[i] - 0.004 - h * 0.35; return [[x, at[0][i] - 0.03, ez[i] + D], ...U.map((u, m): V => [x, at[m][i] + 0.005 + (h - 0.005) * (1 - u) ** 1.7, ez[i] + D * u]), [x, ey[i] + h, back], [x, ey[i] + h - 0.008, back - 0.002], [x, ey[i] - 0.004, ez[i] + 0.004], [x, ey[i] - 0.03, ez[i] + 0.035]]; }), true, true));
    // карбоновая накладка по задней кромке
    const bar = X.map((x, i) => ({ x, i })).filter((p) => Math.abs(p.x) < w * 0.975), hy = (i: number) => 0.006 + (H - 0.006) * k[i], zb = (i: number) => eZ(X[i]) - 0.004 - hy(i) * 0.35, yb = (i: number) => eY(X[i]) + hy(i);
    dark.push(loft(bar.map(({ x, i }): V[] => { const y = yb(i), z = zb(i); return [[x, y - 0.012, z + 0.03], [x, y + 0.004, z + 0.018], [x, y + 0.009, z - 0.004], [x, y + 0.006, z - 0.007], [x, y - 0.012, z - 0.003]]; }), true, true));
    return [{ part: 'trunk', geo: done(g, 0.7), mat: 'skin' }, { part: 'trunk', geo: done(dark, 0.7), mat: 'carbon' }];
  }
  /** Профиль крыла: сначала верх от носка к хвосту, потом низ; выгнут вниз, как у гоночных */
  const foil = (c: number, th: number, a: number): [number, number][] => { const p: [number, number][] = [], M = 14; for (const s of [1, -1]) for (let i = 0; i <= M; i++) { if (s < 0 && (i === 0 || i === M)) continue; const j = s > 0 ? i / M : 1 - i / M, q = (1 - Math.cos(j * Math.PI)) / 2, t = (th / c) * 5 * (0.2969 * Math.sqrt(q) - 0.126 * q - 0.3516 * q * q + 0.2843 * q ** 3 - 0.1 * q ** 4) + 0.004, y = c * (t * s - 0.07 * Math.sin(q * Math.PI)), z = -(q - 0.35) * c; p.push([z * Math.cos(a) + y * Math.sin(a), y * Math.cos(a) - z * Math.sin(a)]); } return p; };
  if (kind === 'float') { // тонкое крыло над кромкой багажника: концы опущены, середина на двух ножках
    const W = w * 1.02, X = span(-W, W, 45), f = foil(0.165, 0.017, 0.1), h = (x: number) => 0.024 + 0.042 * ease((1 - Math.abs(x) / W) / 0.3), z = (x: number) => eZ(x) + 0.028;
    g.push(loft(X.map((x): V[] => f.map(([q, v]) => [x, eY(x) + h(x) + v, z(x) + q])), true, true));
    g.push(loft(span(-w * 0.97, w * 0.97, 41).map((x): V[] => { const y = eY(x), e = eZ(x), at = (o: number) => yAt(x, e + o) ?? y; return [[x, at(0.11) - 0.01, e + 0.11], [x, at(0.1) + 0.005, e + 0.1], [x, at(0.05) + 0.007, e + 0.05], [x, y + 0.012, e - 0.004], [x, y + 0.002, e - 0.008], [x, y - 0.015, e + 0.01]]; }), true, true));
    for (const x of [-0.46, 0.46].map((k) => k * w)) { const y = eY(x), q = z(x); g.push(panel(x, 0.014, [[q + 0.045, y - 0.004], [q + 0.03, y + h(x) + 0.001], [q - 0.03, y + h(x) - 0.006], [q - 0.02, y - 0.004]], 0.004)); }
    return [{ part: 'trunk', geo: done(g, 0.6), mat: 'skin' }];
  }
  const cz = ez[(n - 1) / 2], cy = ey[(n - 1) / 2], deck = (x: number) => { const i = Math.min(n - 1, Math.max(0, Math.round(((x + w) / (2 * w)) * (n - 1)))); return { y: ey[i], z: ez[i] }; };
  if (kind === 'arch') { // крыло одной дугой, концы стоят на крышке
    const W = w * 0.93, top = cy + 0.13, R = 0.06, end = deck(W), ze = end.z + 0.135, zm = cz + 0.1, path: { x: number; y: number; n: [number, number] }[] = [];
    for (const y of span(end.y + 0.02, top - R, 6)) path.push({ x: W, y, n: [1, 0] }); for (const a of span(0, Math.PI / 2, 11).slice(1)) path.push({ x: W - R + Math.cos(a) * R, y: top - R + Math.sin(a) * R, n: [Math.cos(a), Math.sin(a)] }); for (const x of span(W - R, 0, 12).slice(1)) path.push({ x, y: top, n: [0, 1] });
    const full = [...path, ...path.slice(0, -1).reverse().map((p) => ({ x: -p.x, y: p.y, n: [-p.n[0], p.n[1]] as [number, number] }))], c = 0.15, a = foil(c, 0.026, 0);
    const legs = [{ ...full[0], y: -9 }, ...full, { ...full[full.length - 1], y: -9 }]; g.push(loft(legs.map((p): V[] => { const k = Math.min(1, Math.abs(p.x) / W) ** 2, z = zm + (ze - zm) * k; return a.map(([q, v]) => [p.x + p.n[0] * v, p.y < 0 ? (yAt(p.x + p.n[0] * v, z + q) ?? end.y) - 0.012 : p.y + p.n[1] * (v - q * 0.1), z + q] as V); }), true, true));
    // дополнительный стоп-сигнал в хвосте дуги
    const [q, v] = a[14], red = box([-0.17, top + v - q * 0.1 - 0.004, zm + q - 0.003], [0.17, top + v - q * 0.1 + 0.005, zm + q + 0.012]);
    return [{ part: 'trunk', geo: done(g, 0.7), mat: 'skin' }, { part: 'trunk', geo: done([red]), mat: 'belt' }];
  }
  const big = kind === 'double', max = kind === 'gtr' /* большое крыло из обвеса «Ле-Ман» */, H = max ? 0.34 : (big ? 0.33 : 0.27) * (b.id === 'car3' ? 0.7 : 1), W = max ? 0.9 : Math.max(0.72, w * 1.02), zc = cz + (max ? -0.07 : 0.02), c = max ? 0.31 : 0.27;
  const plane = (y: number, ch: number, a: number, z: number) => { const f = foil(ch, 0.032, a); g.push(loft(span(-W, W, 25).map((x): V[] => { return f.map(([q, v]) => [x, y + v, z + q] as V); }), true, true)); };
  /** Высота поверхности крыла в точке at: s 1 — верх, -1 — низ */
  const face = (y: number, ch: number, a: number, z: number, at: number, s: number) => { const f = foil(ch, 0.032, a), l = s > 0 ? f.slice(0, 15) : [f[0], ...f.slice(15).reverse(), f[14]]; for (let i = 1; i < l.length; i++) { const [z1, y1] = l[i - 1], [z2, y2] = l[i], q = (at - z - z1) / (z2 - z1); if (q >= 0 && q <= 1) return y + y1 + (y2 - y1) * q; } return y; };
  /** Закрылок-гребешок по хвосту крыла */
  const gurney = (y: number, ch: number, a: number, z: number) => { const [q, v] = foil(ch, 0.032, a)[14]; dark.push(box([-W + 0.006, y + v - 0.004, z + q - 0.002], [W - 0.006, y + v + 0.014, z + q + 0.002])); };
  const yT = cy + H, yL = cy + H * 0.5; plane(yT, c, 0.16, zc); gurney(yT, c, 0.16, zc); if (big) plane(yL, c * 0.72, 0.1, zc + 0.03);
  for (const s of [-1, 1]) {
    // боковина: скруглённая пластина с прорезями и болтами
    const x = s * (W + 0.004), top = yT + 0.04, lo = yT - (big ? H * 0.5 + 0.075 : max ? 0.15 : 0.095), slots = (big ? [0, 1, 2, 3] : [0, 1, 2]).map((i): [number, number][] => { const z = zc - 0.085 - i * 0.026, y = yT - (big ? 0.03 : 0.022); return [[z, y], [z - 0.011, y], [z - 0.002, y - 0.036], [z + 0.009, y - 0.036]]; });
    dark.push(panel(x, 0.009, [[zc + 0.125, yT - 0.012], [zc + 0.075, top - 0.006], [zc - 0.19, top + 0.024], [zc - 0.215, top + 0.02], [zc - 0.205, yT - 0.02], [zc - 0.15, lo + 0.014], [zc - 0.05, lo], [zc + 0.1, lo + 0.004], [zc + 0.13, lo + 0.03]], 0.02, slots));
    for (const [y, z] of [[yT + 0.004, zc + 0.05], [yT - 0.018, zc - 0.03], ...(big ? [[yL, zc + 0.05], [yL - 0.008, zc - 0.02]] : [])]) steel.push(...bolt([x + s * 0.0045, y, z], [s, 0, 0], 0.006));
    // стойка: у одиночного крыла держит сверху «лебединой шеей», у двойного подпирает снизу
    const px = s * w * (big ? 0.42 : 0.55), k = deck(px), a = k.z + 0.05, e = k.z + 0.215, pts = span(px - 0.036, px + 0.036, 5).flatMap((x) => span(a - 0.012, e + 0.012, 9).map((z) => [x, z, yAt(x, z) ?? k.y])), B = (x: number, z: number) => [1, x - px, z - k.z, (z - k.z) ** 2], pf = fit(pts.map(([x, z]) => B(x, z)), pts.map((p) => p[2])), rise = Math.min(0.008, Math.max(...pts.map(([x, z, v]) => v - pf(B(x, z))))), YY = (x: number, z: number) => pf(B(x, z)) + rise, Y = (z: number) => YY(px, z), up = (z: number) => face(yT, c, 0.16, zc, z, 1);
    if (big) { const un = (z: number) => face(yL, c * 0.72, 0.1, zc + 0.03, z, -1) + 0.003, t2 = (z: number) => face(yT, c, 0.16, zc, z, -1) + 0.003, o2 = (z: number) => face(yL, c * 0.72, 0.1, zc + 0.03, z, 1) - 0.003;
      dark.push(panel(px, 0.012, [[e, Y(e) - 0.008], [zc + 0.09, un(zc + 0.09)], [zc - 0.05, un(zc - 0.05)], [a, Y(a) - 0.008]], 0.006, [[[(e + a) / 2 + 0.035, k.y + 0.035], [zc + 0.045, un(zc) - 0.022], [zc - 0.015, un(zc) - 0.022], [(e + a) / 2 - 0.04, k.y + 0.035]]]), panel(px, 0.012, [[zc + 0.075, o2(zc + 0.075)], [zc + 0.05, t2(zc + 0.05)], [zc - 0.06, t2(zc - 0.06)], [zc - 0.045, o2(zc - 0.045)]], 0.004));
    } else { const n = zc + 0.095, hi = up(zc + 0.05);
      dark.push(panel(px, 0.012, [[e, Y(e) - 0.008], [n + 0.06, yT - H * 0.35], [n + 0.055, hi + 0.012], [n + 0.005, hi + 0.045], [zc - 0.07, up(zc - 0.07) + 0.026], [zc - 0.08, up(zc - 0.08) - 0.003], [zc - 0.01, up(zc - 0.01) - 0.003], [zc + 0.055, hi - 0.002], [n + 0.014, hi + 0.004], [n + 0.018, yT - 0.012], [n - 0.03, yT - H * 0.5], [a, Y(a) - 0.008]], 0.016, [[[(e + a) / 2 + 0.03, k.y + 0.04], [n + 0.02, yT - H * 0.5], [n - 0.008, yT - H * 0.5], [(e + a) / 2 - 0.035, k.y + 0.04]]])); for (const z of [zc - 0.055, zc + 0.02]) for (const q of [-1, 1]) steel.push(...bolt([px + q * 0.006, up(z) + 0.012, z], [q, 0, 0], 0.005)); }
    // опорная площадка по форме крышки, четыре болта
    const foot = span(a - 0.012, e + 0.012, 9), wide = 0.034; dark.push(loft(foot.map((z, i): V[] => { const q = i === 0 || i === 8 ? 0.022 : wide, P = (o: number, h: number): V => [px + o, YY(px + o, z) + h, z]; return [P(-q, -0.014), P(-q, 0.003), P(-q + 0.004, 0.006), P(q - 0.004, 0.006), P(q, 0.003), P(q, -0.014)]; }), true, true));
    for (const z of [a + 0.012, e - 0.012]) for (const q of [-1, 1]) steel.push(...bolt([px + q * 0.021, YY(px + q * 0.021, z) + 0.007, z], [0, 1, 0], 0.0065));
  }
  out.push({ part: 'trunk', geo: done(g, 0.7), mat: 'skin' }, { part: 'trunk', geo: done(dark, 0.5), mat: 'carbon' }, { part: 'trunk', geo: done(steel), mat: 'steel' }); return out;
}

export function hood(b: Body, kind: string): Piece[] {
  const d = DIM[b.id], [hw, zf, zb] = d.hood, F = new Field(b.parts, (p, m) => p === 'hood' && m === 'paint'), L = zf - zb, skin: THREE.BufferGeometry[] = [], dark: THREE.BufferGeometry[] = [], net: THREE.BufferGeometry[] = [], steel: THREE.BufferGeometry[] = [], y = (x: number, z: number) => { for (const [i, j] of [[0, 0], [0, -0.012], [0.012, 0], [0, -0.03], [-0.03, 0], [0, -0.06], [0, -0.1], [0, 0.05]]) { const a = F.hit(1, 1, x + i, z + j), c = F.hit(1, 1, -x - i, z + j); if (a !== null || c !== null) return Math.max(a ?? -9, c ?? -9); } return null; }; // щель между панелями — берём высоту рядом
  const o3 = b.id === 'car3'; // у Осы на капоте свои воздухозаборники: накладка закрывает их целиком или встаёт между ними
  /** Выровненный капот под деталью: S — гладкая высота, приподнятая над самым высоким местом */
  const base = (x0: number, x1: number, z0: number, z1: number) => { const B = (x: number, z: number) => x0 * x1 > 0 ? [1, Math.abs(x), x * x, z, z * z, Math.abs(x) * z] : [1, x * x, x ** 4, z, z * z, x * x * z], P: [number, number, number][] = []; for (const x of span(x0, x1, 11)) for (const z of span(z0, z1, 15)) { const v = y(x, z); if (v !== null) P.push([x, z, v]); } const q = fit(P.map((p) => B(p[0], p[1])), P.map((p) => p[2])), up = Math.min(o3 ? (kind === 'vents' ? 0.045 : 0.02) : 0.01, Math.max(...P.map((p) => p[2] - q(B(p[0], p[1]))))); return (x: number, z: number) => q(B(x, z)) + up; };
  /** Выступ с проёмом: open 1 — вперёд, -1 — назад; контур ровный, стенки уходят в капот */
  const bump = (x0: number, x1: number, z0: number, z1: number, H: number, open: number) => {
    const off = (z: number) => [x0, (x0 + x1) / 2, x1].some((x) => y(x, z) === null); for (let k = 0; k < 30 && off(z0); k++) z0 -= 0.02; for (let k = 0; k < 30 && off(z1); k++) z1 += 0.02; // не выходим за край капота
    const S = base(x0, x1, z0, z1), cx = (x0 + x1) / 2, hx = (x1 - x0) / 2, E = 0.006, nz = 25, T = span(0, Math.PI, 25), P: V[][] = [];
    for (let i = 0; i < nz; i++) { const l = i / (nz - 1), q = open > 0 ? Math.sin((l * Math.PI) / 2) : 1 - Math.cos((l * Math.PI) / 2), c0 = Math.min(1, (open > 0 ? 1 - q : q) / 0.1), z = z0 + (z1 - z0) * q, t = open > 0 ? 1 - ease((q - 0.25) / 0.75) : ease(q / 0.85), W = hx * (0.8 + 0.2 * (open > 0 ? 1 - q : q)) * (0.78 + 0.22 * Math.sqrt(1 - (1 - c0) ** 2)); const r = T.map((a): V => { const x = cx - Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.6 * W; return [x, S(x, z) + E + (H - E) * t * Math.sin(a) ** 0.6, z]; }); const A = r[0], C = r[r.length - 1]; P.push([[A[0], A[1] - 0.035, z], ...r, [C[0], C[1] - 0.035, z]]); }
    const e = open > 0 ? 0 : nz - 1, sh = P[nz - 1 - e], O = P[e], dz = -open * 0.07, up = (r: V[]) => r.slice(1, -1); skin.push(loft(P), loft([up(sh), up(sh).map(([x, v, z]): V => [x, Math.min(v, S(x, z)) - 0.035, z])], false, false, [0, 0, -open]));
    const I = up(O).map(([x, v, z]): V => [cx + (x - cx) * (1 - 0.02 / hx), Math.max(S(x, z) - 0.004, v - 0.014), z]), deep = I.map(([x, v, z]): V => [cx + (x - cx) * 0.96, v - S(x, z) + S(x, z + dz) - 0.006, z + dz]), floor = I.map(([x, , z]): V => [x, S(x, z) + 0.002, z]);
    const lipR = up(O).map(([x, v, z]): V[] => { const c0 = [x, v - 0.005, z]; return span(0, Math.PI * 1.75, 8).map((a): V => [c0[0], c0[1] + Math.cos(a) * 0.0075, c0[2] + Math.sin(a) * 0.0075 * open]); }); skin.push(loft([up(O), I], false, false, [0, 0, open]), loft(lipR, true, true)); dark.push(loft([I, deep], false, false, [0, -1, 0]), loft([deep, deep.map(([x, , z]): V => [x, S(x, z) - 0.004, z])], false, false, [0, 0, open])); const mid = I.map(([x, v, z]): V => [cx + (x - cx) * 0.985, v - S(x, z) + S(x, z + dz * 0.35), z + dz * 0.35]); net.push(loft([mid, mid.map(([x, , z]): V => [x, S(x, z) - 0.004, z])], false, false, [0, 0, open])); dark.push(loft([floor, floor.map(([x, v, z]): V => [x, v, z + dz])]));
  };
  // замки капота: шайба, штырь и чека
  if (!o3 && kind !== 'blower') for (const s of [-1, 1]) { const x = s * hw * 0.86, z = zf - L * 0.14, v = y(x, z); if (v !== null) { dark.push(new THREE.CylinderGeometry(0.024, 0.026, 0.006, 24).translate(x, v + 0.002, z)); steel.push(new THREE.CylinderGeometry(0.017, 0.017, 0.004, 20).translate(x, v + 0.006, z), new THREE.CylinderGeometry(0.005, 0.005, 0.03, 10).translate(x, v + 0.018, z), new THREE.TorusGeometry(0.009, 0.0016, 6, 16).rotateY(Math.PI / 2).translate(x, v + 0.022, z), new THREE.CylinderGeometry(0.0016, 0.0016, 0.03, 6).rotateZ(Math.PI / 2).translate(x, v + 0.015, z)); } }
  if (kind === 'carbon') return steel.length ? [{ part: 'hood', geo: done(dark), mat: 'dark' }, { part: 'hood', geo: done(steel), mat: 'steel' }] : [];
  if (kind === 'scoop') if (o3) bump(-0.105, 0.105, 1.6, 1.1, 0.06, 1); else bump(-hw * 0.42, hw * 0.42, zf - L * 0.3, zb + L * 0.12, 0.075, 1);
  if (kind === 'twin') for (const s of [-1, 1]) if (o3) bump(s * 0.3 - 0.2, s * 0.3 + 0.2, 1.71, 1.13, 0.055, 1); else bump(s * hw * 0.5 - 0.115, s * hw * 0.5 + 0.115, zf - L * 0.3, zb + L * 0.28, 0.055, 1);
  if (kind === 'cowl') if (o3) bump(-0.52, 0.52, 1.74, zb + 0.05, 0.06, -1); else bump(-hw * 0.55, hw * 0.55, zf - L * 0.2, zb + 0.05, 0.065, -1);
  if (kind === 'vents') for (const s of [-1, 1]) { // ряд наклонных прорезей в чёрных рамках
    const cx = s * (o3 ? 0.3 : hw * 0.54), W = o3 ? 0.19 : 0.125, D = 0.2, zc = o3 ? 1.53 : zf - L * 0.35 - D, S = base(cx - W - 0.02, cx + W + 0.02, zc + D + 0.02, zc - D - 0.02), n = 5;
    /** Скруглённая рамка: все точки одной петли */
    const loop = (o: number, h: number): V[] => { const r = 0.03 + o, a = W + o, c = D + o, p: [number, number][] = []; for (const [i, sx, sz] of [[0, 1, 1], [1, -1, 1], [2, -1, -1], [3, 1, -1]]) { for (const t of span(0, Math.PI / 2, 6)) p.push([sx * (a - r) + Math.cos(t + (i * Math.PI) / 2) * r, sz * (c - r) + Math.sin(t + (i * Math.PI) / 2) * r]); const [x, z] = p[p.length - 1], [X, Z] = [[-(a - r), c], [-a, -(c - r)], [a - r, -c], [a, c - r]][i]; for (const t of [0.2, 0.4, 0.6, 0.8]) p.push([x + (X - x) * t, z + (Z - z) * t]); } return p.map(([x, z]) => [cx + x, S(cx + x, zc + z) + h, zc + z]); };
    skin.push(loft([loop(0.014, -0.05), loop(0.014, 0.008), loop(0.011, 0.011), loop(0.002, 0.011), loop(0, 0.009), loop(0, 0.001)], true));
    net.push(loft(span(zc + D, zc - D, 13).map((z) => span(cx - W, cx + W, 9).map((x): V => [x, S(x, z) + 0.001, z]))));
    const step = (2 * D - 0.02) / n; for (let i = 0; i < n; i++) { const a = zc + D - 0.012 - step * i, w2 = W - 0.002, row = (z: number, h: number) => span(cx - w2, cx + w2, 9).map((x): V => [x, S(x, z) + h, z]); skin.push(loft([row(a, 0.002), row(a - step * 0.62, 0.0095), row(a - step * 0.66, 0.008), row(a - step * 0.62, 0.004)])); }
    for (const i of [-1, 1]) for (const j of [-1, 1]) { const x = cx + i * (W + 0.0065), z = zc + j * D * 0.62; steel.push(...bolt([x, S(x, z) + 0.0105, z], [0, 1, 0], 0.0045)); }
  }
  if (kind === 'blower') {
    const z = zb + L * 0.52, S = base(-0.2, 0.2, z + 0.28, z - 0.28), yb = S(0, z) + 0.004, ch: THREE.BufferGeometry[] = [], belt: THREE.BufferGeometry[] = [];
    const oval = (hx: number, hy: number, cyy: number, zz: number, n = 40, p = 0.55): V[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a); return [Math.sign(c) * Math.abs(c) ** p * hx, cyy + Math.sign(q) * Math.abs(q) ** p * hy, zz]; });
    const flat = (hx: number, hz: number, h: number, n = 48): V[] => oval(hx, hz, 0, 0, n, 0.35).map(([x, v]): V => [x, S(x, z + v) + h, z + v]);
    dark.push(loft([flat(0.19, 0.27, -0.03), flat(0.19, 0.27, 0.008), flat(0.183, 0.263, 0.013), flat(0.16, 0.24, 0.013), flat(0.155, 0.235, 0.002)], true)); net.push(loft([flat(0.157, 0.237, 0.003), flat(0.01, 0.01, 0.003)], true)); // резиновый ворот и сетка вокруг мотора
    const block = (hx: number, y0: number, y1: number, za: number, zz: number, e = 0.006): THREE.BufferGeometry => { const r = (h: number, o: number): V[] => oval(hx - o, (za - zz) / 2 - o, 0, 0, 40, 0.25).map(([x, v]): V => [x, h, (za + zz) / 2 + v]); return loft([r(y0, 0), r(y1 - e, 0), r(y1, e)], true, true); };
    steel.push(block(0.115, yb - 0.08, yb + 0.04, z + 0.19, z - 0.21), block(0.135, yb + 0.04, yb + 0.05, z + 0.2, z - 0.22, 0.002)); // коллектор и фланец
    // корпус нагнетателя с рёбрами
    const cv = yb + 0.118, R = (zz: number, o: number, rib: number): V[] => Array.from({ length: 96 }, (_, i) => { const a = (i / 96) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), k = q > 0.12 && i % 6 < 2 ? rib : 0; return [Math.sign(c) * Math.abs(c) ** 0.7 * (0.128 + k - o), cv + Math.sign(q) * Math.abs(q) ** 0.7 * (0.068 + k - o), zz]; });
    ch.push(loft([R(z + 0.165, 0.004, 0), R(z + 0.155, 0, 0.009), R(z - 0.185, 0, 0.009), R(z - 0.195, 0.004, 0)], true, true));
    for (const [a, c] of [[z + 0.165, z + 0.183], [z - 0.195, z - 0.21]]) { steel.push(loft([oval(0.14, 0.079, cv, a, 48, 0.7), oval(0.14, 0.079, cv, c - Math.sign(c - a) * 0.003, 48, 0.7), oval(0.137, 0.076, cv, c, 48, 0.7)], true, true)); for (let i = 0; i < 10; i++) { const p = oval(0.13, 0.069, cv, c, 10, 0.7)[i]; ch.push(...bolt(p, [0, 0, Math.sign(c - a)], 0.0055)); } }
    // шкивы, зубчатый ремень
    const wheel = (x: number, v: number, r: number, zz: number) => { ch.push(new THREE.LatheGeometry([[0.012, 0.026], [0.016, 0.03], [r * 0.45, 0.026], [r * 0.55, 0.014], [r * 0.84, 0.014], [r * 0.9, 0.028], [r, 0.028], [r, 0.024], [r * 0.95, 0.022], [r * 0.95, -0.022], [r, -0.024], [r, -0.028], [0.01, -0.028]].map(([a, c]) => new THREE.Vector2(a, c)), 36).rotateX(Math.PI / 2).translate(x, v, zz)); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; dark.push(new THREE.CylinderGeometry(r * 0.12, r * 0.12, 0.002, 12).rotateX(Math.PI / 2).translate(x + Math.cos(a) * r * 0.7, v + Math.sin(a) * r * 0.7, zz + 0.0155)); } ch.push(...bolt([x, v, zz + 0.03], [0, 0, 1], 0.008)); };
    const pz = z + 0.215, u1 = { v: cv + 0.004, r: 0.058 }, u2 = { v: yb - 0.004, r: 0.046 }; wheel(0, u1.v, u1.r, pz); wheel(0, u2.v, u2.r, pz); steel.push(new THREE.CylinderGeometry(0.018, 0.022, 0.05, 20).rotateX(Math.PI / 2).translate(0, u1.v, pz - 0.03));
    const tilt = Math.asin((u1.r - u2.r) / (u1.v - u2.v)), loop: [number, number, number, number][] = []; for (let i = 0; i <= 60; i++) { const a = -tilt + (i / 60) * (Math.PI + 2 * tilt); loop.push([Math.cos(a) * u1.r, u1.v + Math.sin(a) * u1.r, Math.cos(a), Math.sin(a)]); } for (let i = 1; i < 14; i++) { const q = i / 14, a = Math.PI + tilt; loop.push([Math.cos(a) * (u1.r + (u2.r - u1.r) * q), u1.v + Math.sin(a) * u1.r + (u2.v + Math.sin(a) * u2.r - u1.v - Math.sin(a) * u1.r) * q, Math.cos(a), Math.sin(a)]); } for (let i = 0; i <= 40; i++) { const a = Math.PI + tilt + (i / 40) * (Math.PI - 2 * tilt); loop.push([Math.cos(a) * u2.r, u2.v + Math.sin(a) * u2.r, Math.cos(a), Math.sin(a)]); } for (let i = 1; i < 14; i++) { const q = i / 14, a = -tilt; loop.push([Math.cos(a) * (u2.r + (u1.r - u2.r) * q), u2.v + Math.sin(a) * u2.r + (u1.v + Math.sin(a) * u1.r - u2.v - Math.sin(a) * u2.r) * q, Math.cos(a), Math.sin(a)]); }
    const rung = (o: number, zz: number): V[] => loop.map(([x, v, nx, ny], i) => { const k = o + (o > 0.003 && i % 2 ? -0.0025 : 0); return [x + nx * k, v + ny * k, zz]; }); dark.push(loft([rung(0, pz - 0.02), rung(0.006, pz - 0.02), rung(0.006, pz + 0.02), rung(0, pz + 0.02)], true));
    // карбюраторы и ковш с тремя заслонками
    const t = cv + 0.07; steel.push(block(0.085, t - 0.006, t + 0.03, z + 0.09, z - 0.13)); for (const q of [-0.07, 0.03]) for (const s of [-1, 1]) { ch.push(new THREE.CylinderGeometry(0.017, 0.017, 0.03, 16).rotateZ(Math.PI / 2).translate(s * 0.092, t + 0.012, z + q)); belt.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.106, t + 0.012, z + q], [0.135, t + 0.006, z + q - 0.01], [0.142, t - 0.04, z + q - 0.03], [0.13, yb + 0.05, z + q - 0.04]].map(([a, v, e]) => new THREE.Vector3(a * s, v, e))), 20, 0.005, 8)); }
    const b0 = t + 0.028, sc = (k: number, hx: number, h: number, o = 0) => oval(hx - o, h / 2 - o, b0 + h / 2, k, 44, 0.45), body = [[-0.165, 0.055, 0.03], [-0.16, 0.075, 0.042], [-0.13, 0.095, 0.06], [-0.06, 0.112, 0.08], [0.04, 0.124, 0.092], [0.11, 0.132, 0.098], [0.13, 0.136, 0.102]].map(([k, hx, h]) => sc(z + k, hx, h));
    skin.push(loft([...body, sc(z + 0.137, 0.135, 0.101, 0.002), sc(z + 0.137, 0.135, 0.101, 0.008), sc(z + 0.1, 0.132, 0.098, 0.011), sc(z + 0.07, 0.128, 0.094, 0.011)], true)); skin.push(loft([sc(z - 0.165, 0.055, 0.03), sc(z - 0.165, 0.002, 0.03, 0)], true));
    const inn = sc(z + 0.085, 0.13, 0.096, 0.01); dark.push(loft([inn, inn.map((): V => [0, b0 + 0.048, z + 0.085])], true));
    for (const q of [-0.077, 0, 0.077]) { ch.push(new THREE.TorusGeometry(0.0335, 0.0035, 8, 28).translate(q, b0 + 0.049, z + 0.092)); belt.push(new THREE.CylinderGeometry(0.032, 0.032, 0.004, 26).rotateX(Math.PI / 2 - 0.12).translate(q, b0 + 0.049, z + 0.092)); ch.push(...bolt([q - 0.012, b0 + 0.049, z + 0.0945], [0, 0, 1], 0.003), ...bolt([q + 0.012, b0 + 0.049, z + 0.0945], [0, 0, 1], 0.003)); } ch.push(new THREE.CylinderGeometry(0.003, 0.003, 0.23, 8).rotateZ(Math.PI / 2).translate(0, b0 + 0.049, z + 0.0965));
    return [{ part: 'hood', geo: done(skin, 0.7), mat: 'skin' }, { part: 'hood', geo: done(dark), mat: 'dark' }, { part: 'hood', geo: done(ch, 0.6), mat: 'chrome' }, { part: 'hood', geo: done(belt, 0.8), mat: 'belt' }, { part: 'hood', geo: done(steel, 0.6), mat: 'steel' }, { part: 'hood', geo: done(net), mat: 'mesh' }];
  }
  return [{ part: 'hood', geo: done(skin, 0.75), mat: 'skin' }, ...(dark.length ? [{ part: 'hood', geo: done(dark), mat: 'dark' as Skin }] : []), { part: 'hood', geo: done(net), mat: 'mesh' }, ...(steel.length ? [{ part: 'hood', geo: done(steel), mat: 'steel' as Skin }] : [])];
}

/** Контур бампера сверху: от середины до арки колеса, ровными шагами; вторая сторона — точное зеркало */
export function outline(F: Field, s: 1 | -1, at: [number, number], end: number): [number, number][] {
  const ys = span(at[0], at[1], 4), top = (ax: 0 | 1 | 2, dir: 1 | -1, a: (y: number) => [number, number]) => { let v: number | null = null; for (const y of ys) { const h = F.hit(ax, dir, ...a(y)); if (h !== null && (v === null || h * dir > v * dir)) v = h; } return v; };
  const p: [number, number][] = []; let miss = 0;
  for (let x = 0; x < 1.02; x += 0.02) { const z = top(2, s, (y) => [x, y]); if (z === null || z * s < end * s) { if (++miss > 2 && x > 0.68) break; continue; } miss = 0; const l = p[p.length - 1]; if (l && l[1] - Math.abs(z) > (x - l[0]) * 1.5) break; p.push([x, Math.abs(z)]); }
  const side: [number, number][] = []; for (let z = Math.abs(end); z < p[p.length - 1][1] - 0.02; z += 0.02) { const x = top(0, 1, (y) => [y, z * s]); if (x !== null && x > p[p.length - 1][0] - 0.02) side.push([x, z]); }
  p.push(...side.reverse());
  // Выпуклая огибающая: выемки и клыки бампера не дают волны, линия одна плавная
  const all = [...p.slice(1).reverse().map(([x, z]): [number, number] => [-x, z]), ...p], hull: [number, number][] = []; for (const c of all) { while (hull.length > 1) { const [a, m] = [hull[hull.length - 2], hull[hull.length - 1]]; if ((m[0] - a[0]) * (c[1] - a[1]) - (m[1] - a[1]) * (c[0] - a[0]) >= 0) hull.pop(); else break; } hull.push(c); }
  const right = hull.filter((v) => v[0] > 0.001), z0 = hull.find((v) => Math.abs(v[0]) <= 0.001)?.[1] ?? right[0][1];
  let q: [number, number][] = [[0, z0], ...right]; const len = (l: [number, number][]) => { const d = [0]; for (let i = 1; i < l.length; i++) d.push(d[i - 1] + Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1])); return d; };
  for (let k = 0; k < 8; k++) { // равный шаг и сглаживание
    const d = len(q), n = 36; q = span(0, d[d.length - 1], n).map((t): [number, number] => { let i = 1; while (i < d.length - 1 && d[i] < t) i++; const f = (t - d[i - 1]) / (d[i] - d[i - 1] || 1); return [q[i - 1][0] + (q[i][0] - q[i - 1][0]) * f, q[i - 1][1] + (q[i][1] - q[i - 1][1]) * f]; });
    q = q.map((v, i): [number, number] => i === n - 1 ? v : i === 0 ? [0, (q[0][1] + q[1][1]) / 2] : [(q[i - 1][0] + v[0] * 2 + q[i + 1][0]) / 4, (q[i - 1][1] + v[1] * 2 + q[i + 1][1]) / 4]);
  }
  return q;
}
export function kit(b: Body, kind: string): Piece[] {
  const d = DIM[b.id], out: Piece[] = [], race = kind === 'race', wide = kind === 'wide', F = new Field(b.parts, (p, m) => !/^(steering|mirror|top|hood|trunk)/.test(p) && m !== 'glass' && m !== 'interior');
  const add = (part: string, mat: Skin, list: THREE.BufferGeometry[], cr = 0.6) => { if (list.length) out.push({ part, mat, geo: done(list, cr) }); };
  /** Полоса вдоль контура бампера; sec — сечение: [наружу от бампера, высота], низ всегда горизонтальный */
  const ribbon = (s: 1 | -1, q: [number, number][], from: number, sec: (t: number) => [number, number][]) => {
    const n = q.length, nor = q.map((_, i) => { const a = q[Math.max(0, i - 1)], c = q[Math.min(n - 1, i + 1)], dx = i ? c[0] - a[0] : 1, dz = i ? c[1] - a[1] : 0, l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l]; }); // наружу: вперёд и вбок
    const row = (i: number, m: number): V[] => { const e = Math.min(1, (n - 1 - i) / 7), t = e * e * (3 - 2 * e); return sec(t).map(([o, y]) => [m * Math.max(0, q[i][0] + nor[i][0] * o), y, s * (q[i][1] + nor[i][1] * o)] as V); };
    const all = q.map((_, i) => i), use = all.filter((i) => q[i][0] >= from);
    return from ? [1, -1].map((m) => loft(use.map((i) => row(i, m)), true, true)) : [loft([...all.slice(1).reverse().map((i) => row(i, -1)), ...all.map((i) => row(i, 1))], true, true)];
  };
  const skirt = (s: 1 | -1, e: Edge, end: number, over: number) => { const q = outline(F, s, e.at, end), Y = e.y; return { q, geo: ribbon(s, q, e.from ?? 0, (t) => { const o = 0.008 + (over - 0.008) * t; return [[-0.11, e.top + 0.002], [0.004, e.top + 0.002], [0.008, e.top - 0.002], [0.008 + (o - 0.008) * 0.35, Y + (e.top - Y) * 0.45], [o, Y + 0.012], [o - 0.002, Y + 0.003], [o - 0.008, Y], [-0.13, Y]]; }) }; };
  const plate = (s: 1 | -1, q: [number, number][], from: number, y: number, over: number) => ribbon(s, q, from, (t) => { const o = 0.012 + (over - 0.012) * t; return [[-0.12, y], [o - 0.003, y], [o, y - 0.005], [o - 0.003, y - 0.011], [-0.12, y - 0.011]]; });
  const fz = b.hubs[0].z + b.hubs[0].R + (wide ? 0.065 : 0.075), bz = b.hubs[1].z - b.hubs[1].R - (wide ? 0.065 : 0.075), f = skirt(1, d.front, fz, 0.026);
  const own = !!d.rear.from; // у Осы губа заводская: под неё идёт только тёмная пластина
  if (!own) add('bumper_front', 'skin', f.geo); const over = race ? 0.085 : wide ? 0.055 : kind === 'sport' ? 0.045 : 0.034, sy = d.front.y + 0.002, blade = plate(1, f.q, 0, sy, over), bolts: THREE.BufferGeometry[] = [];
  /** Точка контура бампера на расстоянии o наружу; u — место вдоль контура 0…1 */
  const along = (q: [number, number][], u: number, o: number): [number, number] => { const i = Math.round(u * (q.length - 1)), a = q[Math.max(0, i - 1)], c = q[Math.min(q.length - 1, i + 1)], dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz) || 1; return [q[i][0] - (dz / l) * o, q[i][1] + (dx / l) * o]; };
  for (const u of kind === 'lip' ? [] : [0.12, 0.27, 0.42, 0.57]) for (const m of [-1, 1]) { const [x, z] = along(f.q, u, over * 0.72); bolts.push(...bolt([m * x, sy, z], [0, 1, 0], 0.005)); }
  if (race) for (const m of [-1, 1]) { // боковой гребень на углу сплиттера и тяга к бамперу
    const [x, z] = along(f.q, 0.74, 0.05); blade.push(panel(m * x, 0.007, [[z + 0.03, sy - 0.006], [z + 0.012, sy + 0.036], [z - 0.13, sy + 0.062], [z - 0.15, sy - 0.006]], 0.014));
    const rx = Math.min(0.42, f.q[f.q.length - 1][0] * 0.5), [, ez] = along(f.q, f.q.findIndex((p) => p[0] >= rx) / (f.q.length - 1), over * 0.75), ty = d.front.top + 0.075, tz = [0, 0.012, -0.012].map((k) => F.hit(2, 1, rx, ty + k)).find((v) => v !== null);
    if (tz != null && ez - tz < 0.3) { const A = new THREE.Vector3(m * rx, sy + 0.012, ez), B = new THREE.Vector3(m * rx, ty, tz), D = B.clone().sub(A), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.clone().normalize()), rod = (r: number, l: number, t: number) => new THREE.CylinderGeometry(r, r, l, 12).applyQuaternion(q).translate(...A.clone().addScaledVector(D, t).toArray()); bolts.push(rod(0.0042, D.length(), 0.5), rod(0.0075, 0.03, 0.16), rod(0.0075, 0.03, 0.84), ...bolt([m * rx, sy, ez], [0, 1, 0], 0.0085), new THREE.CylinderGeometry(0.011, 0.011, 0.012, 16).rotateX(Math.PI / 2).translate(m * rx, ty, tz + 0.002)); }
  }
  add('bumper_front', 'carbon', blade); if (bolts.length) add('bumper_front', 'steel', bolts); if (kind === 'lip') return out;
  // пороги: прямая полка от арки до арки
  const side: THREE.BufferGeometry[] = [], sd: THREE.BufferGeometry[] = [], sb: THREE.BufferGeometry[] = [], z0 = b.hubs[0].z - b.hubs[0].R - 0.07, z1 = b.hubs[1].z + b.hubs[1].R + 0.07, zs = span(z0, z1, 33), Y = d.sill;
  const raw = mend(zs.map((z) => { let v: number | null = null; for (const q of [0.02, 0.05, 0.08, 0.11]) { const h = F.hit(0, 1, Y + q, z); if (h !== null && h > (v ?? 0.5)) v = h; } return v; }), 1), xb = mend(raw, 14).map((x, i) => Math.max(x, raw[i]) + 0.002);
  for (const s of [-1, 1] as const) {
    const shelf = (sec: (k: number) => [number, number][]) => loft(zs.map((z, i): V[] => { const e = Math.min(1, i / 3, (32 - i) / 3), k = e * e * (3 - 2 * e); return sec(k).map(([o, y]) => [s * (xb[i] + o), y, z] as V); }), true, true);
    side.push(shelf((k) => { const o = 0.012 + 0.018 * k; return [[-0.08, Y + 0.092], [0.004, Y + 0.092], [0.008, Y + 0.088], [0.008 + (o - 0.008) * 0.4, Y + 0.04], [o, Y + 0.014], [o - 0.002, Y + 0.004], [o - 0.008, Y], [-0.12, Y]]; }));
    sd.push(shelf((k) => { const o = 0.014 + (race ? 0.055 : 0.032) * k; return [[-0.1, Y + 0.002], [o - 0.003, Y + 0.002], [o, Y - 0.003], [o - 0.003, Y - 0.009], [-0.1, Y - 0.009]]; }));
    if (race) { const x = s * (xb[26] + 0.05), z = zs[29]; sd.push(panel(x, 0.007, [[z + 0.17, Y - 0.006], [z + 0.13, Y + 0.012], [z + 0.02, Y + 0.085], [z - 0.012, Y + 0.09], [z - 0.02, Y - 0.006]], 0.014)); }
    for (let i = 5; i < 28; i += 7) sb.push(...bolt([s * (xb[i] + (race ? 0.05 : 0.036)), Y + 0.002, zs[i]], [0, 1, 0], 0.0048));
  }
  add('body', 'skin', side); add('body', 'carbon', sd); add('body', 'steel', sb);
  // зад: юбка по кромке бампера, под ней тёмная панель с ровным рядом рёбер
  const r = skirt(-1, d.rear, bz, 0.018), back: THREE.BufferGeometry[] = [], Yr = d.rear.from ? 0.115 : d.rear.y, zAt = (x: number) => { let i = 1; while (i < r.q.length - 1 && r.q[i][0] < x) i++; const [a, c] = [r.q[i - 1], r.q[i]]; return a[1] + ((c[1] - a[1]) * (x - a[0])) / (c[0] - a[0] || 1); };
  if (!d.rear.from) add('bumper_rear', 'skin', r.geo);
  const under = d.pipe[1] < d.rear.y, half = d.rear.from ? 0.16 : under ? d.pipe[0] - 0.12 : race ? 0.48 : 0.36, m = d.rear.from || half < 0.25 ? 3 : under ? 5 : race ? 6 : 5, H = race ? 0.075 : 0.055, zr = Math.min(...[0, half / 2, half].map(zAt)) - (d.rear.from ? 0.02 : 0);
  const own3 = !!d.rear.from, T = own3 ? 0 : H * 0.8, zb = -zr - (race ? 0.02 : 0.004), floor = (z: number) => Yr - T * ease((z - zb) / 0.34);
  if (!own3) { // тоннель: поднимается к заднему краю, снизу видны рёбра
    const X = span(-half - 0.035, half + 0.035, 5); back.push(loft([...span(zb, zb + 0.36, 13).map((z) => ({ z, h: 0 })), { z: zb + 0.36, h: 0.012 }, ...span(zb + 0.36, zb, 13).map((z) => ({ z, h: 0.008 })), { z: zb - 0.004, h: 0.004 }, { z: zb, h: 0 }].map(({ z, h }) => X.map((x): V => [x, floor(z) + h, z])), false, false, [0, -1, 0]));
    if (race) for (const l of [1, -1]) back.push(...plate(-1, r.q, 0.5, Yr + 0.002, 0.05).slice(l > 0 ? 0 : 1, l > 0 ? 1 : 2));
  }
  for (const x of span(-half, half, m)) { const e = Math.abs(x) > half - 0.01 && !own3, lo = Yr - H - (e ? 0.006 : 0); back.push(own3 ? slab(x, 0.009, [[-zr + 0.33, Yr], [zb, Yr], [zb, Yr - H * 0.55], [-zr + 0.03, Yr - H], [-zr + 0.24, Yr - H]]) : panel(x, e ? 0.011 : 0.007, [[zb + 0.34, Yr - T + 0.004], [zb + 0.17, floor(zb + 0.17) + 0.004], [zb + 0.006, Yr + 0.004], [zb - (e ? 0.016 : 0.004), Yr - 0.012], [zb + 0.012, lo + 0.014], [zb + 0.05, lo], [zb + 0.33, lo]], 0.012)); }
  add('bumper_rear', 'carbon', back);
  if (race && !own3 && !under) { // гоночный фонарь между центральными рёбрами
    const y = Yr - 0.026, z = zb - 0.004; add('bumper_rear', 'dark', [box([-0.034, y - 0.02, z - 0.006], [0.034, y + 0.03, z + 0.05])]); add('bumper_rear', 'belt', [box([-0.028, y - 0.014, z - 0.009], [0.028, y + 0.016, z])]);
  }
  if (wide) { // расширители арок: кромка идёт по крылу и не заходит на капот, наружный край плоский
    const fl: THREE.BufferGeometry[] = [], seal: THREE.BufferGeometry[] = [], riv: THREE.BufferGeometry[] = [], N = 45;
    for (const h of b.hubs) {
      const R = h.R, front = h === b.hubs[0], G = R + 0.045, low = front ? [d.rear.from ? 0.14 : d.front.y, Y] : [Y, d.rear.from ? 0.14 : d.rear.y], ang = (v: number) => Math.asin(Math.max(-0.62, Math.min(0.2, (v - h.y) / G))), as = span(ang(low[0]), Math.PI - ang(low[1]), N), X = (a: number, r: number) => { const v = F.hit(0, 1, h.y + Math.sin(a) * r, h.z + Math.cos(a) * r); return v !== null && v > 0.55 ? v : null; };
      const far = as.map((a) => { let best = 0, ok = G + 0.055; for (let r = G; r <= G + 0.08; r += 0.005) { const x = X(a, r); if (x === null) continue; if (x > best) best = x; if (x < best - 0.022) break; ok = r; } return ok; });
      const B = Math.max(0.055, Math.min(0.08, Math.min(...far.slice(5, -5)) - G)); // ширина кромки одинаковая по всей арке
      const at = (k: number) => mend(as.map((a) => X(a, G + B * k)), 6), xo = at(1), xm = at(0.6), xi = at(0.2), top = as.map((_, i) => Math.max(xo[i], xm[i], xi[i])), hi = Math.max(...top), lip = mend(top.map((x) => x * 0.5 + hi * 0.5 + 0.03), 8);
      for (const s of [-1, 1] as const) fl.push(loft(as.map((a, i): V[] => { const c = Math.cos(a), q = Math.sin(a), floor = c > 0 ? low[0] : low[1], P = (k: number, x: number): V => [s * x, Math.max(floor, h.y + q * (G + B * k)), h.z + c * (G + B * k)], A = Math.max(xo[i], xm[i] - 0.004), L = lip[i]; return [P(1, A - 0.05), P(1, A + 0.004), P(0.96, A + 0.008), P(0.6, A + 0.008 + (L - A - 0.008) * 0.62), P(0.28, L - 0.003), P(0.1, L), P(0.02, L - 0.003), P(0, L - 0.01), P(0, L - 0.09)]; }), true, true, [s, 0, 0]));
      for (const s of [-1, 1] as const) {
        if (!own3) seal.push(loft(as.map((a, i): V[] => { const c = Math.cos(a), q = Math.sin(a), fl0 = c > 0 ? low[0] : low[1], A = Math.max(xo[i], xm[i] - 0.004); return [[1.0, -0.04], [0.985, 0.006], [1.015, 0.007], [1.045, 0.004], [1.055, -0.04]].map(([k, o]): V => [s * (A + o), Math.max(fl0, h.y + q * (G + B * k)), h.z + c * (G + B * k)]); }), true, true, [s, 0, 0]));
        for (let i = 4; i < N - 3; i += 4) { const a = as[i], c = Math.cos(a), q = Math.sin(a), A = Math.max(xo[i], xm[i] - 0.004), L = lip[i], k = 0.8, t = (0.96 - k) / 0.36, x = A + 0.008 + (L - A - 0.008) * 0.62 * t, sl = ((L - A - 0.008) * 0.62) / (0.36 * B); if (h.y + q * (G + B * k) > (c > 0 ? low[0] : low[1]) + 0.02) riv.push(...bolt([s * x, h.y + q * (G + B * k), h.z + c * (G + B * k)], [s, q * sl, c * sl], 0.0062)); }
      }
    }
    add('body', 'skin', fl, 0.9); add('body', 'dark', seal, 0.9); add('body', 'steel', riv);
  }
  return out;
}

export type P2 = [number, number];
/** Точек вдоль контура больше: ступеньки получаются чёткими */
export function dense(q: P2[], n: number): P2[] { const d = [0]; for (let i = 1; i < q.length; i++) d.push(d[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1])); return span(0, d[d.length - 1], n).map((t) => { let i = 1; while (i < d.length - 1 && d[i] < t) i++; const f = (t - d[i - 1]) / (d[i] - d[i - 1]); return [q[i - 1][0] + (q[i][0] - q[i - 1][0]) * f, q[i - 1][1] + (q[i][1] - q[i - 1][1]) * f]; }); }
export const step = (a: number, b: number, x: number) => ease((x - a) / (b - a));

/** Протягивает сечение вдоль контура бампера. sec: x и доля пути (0 — середина, 1 — колесо) → точки [наружу, высота] */
export const sweep = (s: 1 | -1, q: P2[], sec: (x: number, u: number) => P2[], from = -1, to = 9): THREE.BufferGeometry[] => {
  const n = q.length, nor = q.map((_, i): P2 => { const a = q[Math.max(0, i - 2)], c = q[Math.min(n - 1, i + 2)], dx = i ? c[0] - a[0] : 1, dz = i ? c[1] - a[1] : 0, l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l]; });
  const row = (i: number, m: number) => sec(q[i][0], i / (n - 1)).map(([o, y]): V => [m * Math.max(0, q[i][0] + nor[i][0] * o), y, s * (q[i][1] + nor[i][1] * o)]), use = q.map((_, i) => i).filter((i) => i / (n - 1) >= from && i / (n - 1) <= to);
  return from >= 0 ? [1, -1].map((m) => loft(use.map((i) => row(i, m)), true, true)) : [loft([...use.slice(1).reverse().map((i) => row(i, -1)), ...use.map((i) => row(i, 1))], true, true)];
};

export const floatWing = (b: Body) => wing(b, 'float');

/** Где стоят трубы: для пламени и для выхлопа */
export const tipsOf = (id: string, kind: string): V[] => { const [x, y, z] = DIM[id].pipe; return kind === 'side' ? [[0.95, 0.2, -0.78], [-0.95, 0.2, -0.78]] : kind === 'center' ? [[0.075, y, z - 0.05], [-0.075, y, z - 0.05]] : id === 'car2' && !kind ? [[x, y, z]] : [[x, y, z - (kind ? 0.04 : 0)], [-x, y, z - (kind ? 0.04 : 0)]]; };
export function pipe(b: Body, kind: string): Piece[] {
  const d = DIM[b.id], [px, y, z] = d.pipe, body: THREE.BufferGeometry[] = [], dark: THREE.BufferGeometry[] = [], steel: THREE.BufferGeometry[] = [], net: THREE.BufferGeometry[] = [], mat: Skin = kind === 'black' ? 'carbon' : kind === 'titan' ? 'titan' : 'chrome';
  const lathe = (p: [number, number][], n = 40) => new THREE.LatheGeometry(p.map(([a, c]) => new THREE.Vector2(a, c)), n).rotateX(Math.PI / 2);
  /** Насадка вдоль +z от среза: наружная гильза с завальцованным краем, внутри дырчатая труба, сзади шов, хомут и подводящая труба */
  const parts = (r: number, l: number, feed: number) => {
    const e = Math.min(0.009, r * 0.13), ri = r * 0.74;
    const rim: [number, number][] = span(0, Math.PI, 9).map((a) => [r - e / 2 + (Math.cos(a) * e) / 2, e / 2 - (Math.sin(a) * e) / 2]);
    return { sleeve: lathe([[r * 0.62, l], [r * 0.7, l * 0.93], [r * 0.9, l * 0.82], [r, l * 0.72], [r, e], ...(kind === 'black' ? [] : rim.slice(1))]), rim: lathe([[r + 0.0012, 0.013], ...rim.map(([a, c]): [number, number] => [a + (a > r - e / 2 ? 0.0012 : 0), c - 0.001]), [r - e, 0.02], [ri + 0.004, 0.03], [ri, 0.034], [ri - 0.003, 0.03]]), core: lathe([[ri - 0.003, 0.03], [ri - 0.003, l * 0.85]], 32), end: new THREE.CircleGeometry(ri, 28).rotateY(Math.PI).translate(0, 0, l * 0.8),
      weld: [new THREE.TorusGeometry(r * 0.63, 0.0035, 8, 32).translate(0, 0, l), lathe([[r * 0.56, l - 0.004], [r * 0.56, l + feed]], 24), lathe([[r * 0.6, l + 0.03], [r * 0.64, l + 0.032], [r * 0.64, l + 0.052], [r * 0.6, l + 0.054]], 28), ...bolt([0, r * 0.64 + 0.004, l + 0.042], [0, 1, 0], 0.006)] };
  };
  const tip = (x: number, yy: number, zz: number, r: number, l = 0.2) => { const p = parts(r, l, 0.16), mv = (g: THREE.BufferGeometry) => g.translate(x, yy, zz); body.push(mv(p.sleeve)); steel.push(mv(p.rim), ...p.weld.map(mv)); net.push(mv(p.core)); dark.push(mv(p.end)); };
  if (kind === 'side') {
    const F = new Field(b.parts, (p, m) => (p === 'body' || p.startsWith('door')) && m !== 'glass' && m !== 'interior'), z0 = b.hubs[0].z - b.hubs[0].R - 0.06, z1 = b.hubs[1].z + b.hubs[1].R + 0.1, yy = Math.max(0.105, d.sill - 0.02);
    for (const s of [-1, 1] as const) {
      const xs = [0.2, 0.4, 0.6, 0.8].map((q) => Math.abs(F.hit(0, s, d.sill + 0.07, z0 + (z1 - z0) * q) ?? 0.8)), x = Math.max(...xs) + 0.045, c = new THREE.CatmullRomCurve3([[x - 0.16, yy + 0.05, z0], [x - 0.04, yy + 0.012, z0 - 0.09], [x, yy, z0 - 0.2], [x, yy, z1 + 0.22], [x + 0.012, yy, z1 + 0.09], [x + 0.055, yy, z1]].map(([a, q, e]) => new THREE.Vector3(a * s, q, e)));
      body.push(new THREE.TubeGeometry(c, 64, 0.042, 24)); const t = c.getTangent(1), e = c.getPoint(1), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), t.clone().negate()), p = parts(0.056, 0.09, 0.0), mv = (g: THREE.BufferGeometry) => g.applyQuaternion(q).translate(e.x + t.x * 0.05, e.y + t.y * 0.05, e.z + t.z * 0.05);
      body.push(mv(p.sleeve)); steel.push(mv(p.rim), mv(p.weld[0])); net.push(mv(p.core)); dark.push(mv(p.end));
      // теплозащитный экран с прорезями и хомутами
      const za = z0 - 0.26, zz = z1 + 0.3, R = 0.052, arc = span(-0.75, 1.45, 15), pt = (a: number, o: number, k: number): V => [s * (x + Math.cos(a) * o), yy + Math.sin(a) * o, k];
      steel.push(loft([...[[za, R - 0.006], [za - 0.006, R], [zz + 0.006, R], [zz, R - 0.006]].map(([k, o]) => arc.map((a) => pt(a, o, k)))], false, false, [s, 0, 0])); for (const a of [arc[0], arc[14]]) steel.push(loft([[za, zz].map((k) => pt(a, R, k)), [za, zz].map((k) => pt(a, R - 0.008, k))], false, false, [0, a > 0 ? 1 : -1, 0]));
      const ns = Math.round((za - zz - 0.1) / 0.062); for (let i = 0; i <= ns; i++) for (const a of [-0.12, 0.52]) { const k = za - 0.05 - (i / ns) * (za - zz - 0.1), row = (o: number, w: number, l: number) => Array.from({ length: 16 }, (_, j): V => { const v = (j / 16) * Math.PI * 2, u = Math.cos(v), n = Math.sin(v); return pt(a + (Math.sign(n) * Math.abs(n) ** 0.7 * w) / R, R + o, k + Math.sign(u) * Math.abs(u) ** 0.7 * l); }); dark.push(loft([row(0.0008, 0.0065, 0.021), row(0.0009, 0.0001, 0.0001)], true, false, [s, 0, 0])); }
      for (const k of [za - 0.022, (za + zz) / 2, zz + 0.022]) { body.push(lathe([[R + 0.0005, -0.007], [R + 0.004, -0.006], [R + 0.004, 0.006], [R + 0.0005, 0.007]], 32).translate(s * x, yy, k)); const a = 0.2; steel.push(...bolt(pt(a, R + 0.004, k), [s * Math.cos(a), Math.sin(a), 0], 0.0055)); }
    }
    return [{ part: 'body', geo: done(body, 0.8), mat: 'chrome' }, { part: 'body', geo: done(steel, 0.7), mat: 'steel' }, { part: 'body', geo: done(net, 0.8), mat: 'mesh' }, { part: 'body', geo: done(dark, 0.8), mat: 'dark' }];
  }
  if (kind === 'center') for (const s of [-1, 1]) tip(s * 0.075, y, z - 0.05, 0.062);
  else for (const s of [-1, 1]) if (kind === 'twin' || kind === 'black') { tip(s * (px - 0.052), y, z - 0.03, 0.047); tip(s * (px + 0.052), y, z - 0.045, 0.047); } else tip(s * px, y, z - 0.04, kind === 'titan' ? 0.07 : 0.076);
  const g = done(body, 0.7);
  if (mat === 'titan') { const p = g.attributes.position, c: number[] = [], k = [[0, 0.16, 0.24, 0.5], [0.035, 0.36, 0.22, 0.42], [0.07, 0.6, 0.38, 0.18], [0.12, 0.5, 0.47, 0.42]]; for (let i = 0; i < p.count; i++) { const q = Math.max(0, p.getZ(i) - (z - 0.04)); let a = 0; while (a < 2 && q > k[a + 1][0]) a++; const f = Math.min(1, (q - k[a][0]) / (k[a + 1][0] - k[a][0])); c.push(...[1, 2, 3].map((n) => k[a][n] + (k[a + 1][n] - k[a][n]) * f)); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); }
  return [{ part: 'bumper_rear', geo: g, mat }, { part: 'bumper_rear', geo: done(steel, 0.7), mat: 'steel' }, { part: 'bumper_rear', geo: done(net, 0.8), mat: 'mesh' }, { part: 'bumper_rear', geo: done(dark), mat: 'dark' }];
}
