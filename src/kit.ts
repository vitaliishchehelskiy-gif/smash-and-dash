// Накладные детали: спойлеры, капоты, обвес, выхлоп. Каждая строится по замерам самого кузова, поэтому прилегает к нему.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
export type V = [number, number, number];
/** paint — всегда в цвет кузова, skin — выбранная отделка */
export type Skin = 'paint' | 'skin' | 'dark' | 'chrome' | 'steel' | 'titan' | 'belt' | 'carbon' | 'mesh' | 'satin' | 'hole';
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
export function fit(rows: number[][], v: number[]): (r: number[]) => number {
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
  car1: { deck: [-2.2, -2.64, 0.66], front: { y: 0.3, top: 0.41, at: [0.385, 0.415] }, rear: { y: 0.375, top: 0.455, at: [0.435, 0.465] }, sill: 0.24, pipe: [0.413, 0.395, -2.47], hood: [0.56, 2.45, 1.2] },
  car2: { deck: [-1.75, -2.14, 0.64], front: { y: 0.2, top: 0.29, at: [0.27, 0.35] }, rear: { y: 0.31, top: 0.385, at: [0.37, 0.4] }, sill: 0.24, pipe: [0.32, 0.25, -2.16], hood: [0.56, 1.98, 0.9] },
  car3: { deck: [-1.15, -1.75, 0.54], front: { y: 0.066, top: 0.1, at: [0.07, 0.1] }, rear: { y: 0.055, top: 0.12, at: [0.09, 0.14], from: 0.6 }, sill: 0.075, pipe: [0.27, 0.19, -2.2], hood: [0.6, 1.8, 0.95] },
  car4: { deck: [-2.02, -2.4, 0.56], front: { y: 0.17, top: 0.23, at: [0.215, 0.27] }, rear: { y: 0.225, top: 0.27, at: [0.255, 0.285] }, sill: 0.2, pipe: [0.64, 0.33, -2.4], hood: [0.62, 2.1, 1.05] },
  car5: { deck: [-1.55, -2.12, 0.74], front: { y: 0.14, top: 0.2, at: [0.185, 0.22] }, rear: { y: 0.205, top: 0.25, at: [0.235, 0.275] }, sill: 0.2, pipe: [0.68, 0.33, -2.17], hood: [0.56, 1.95, 1.0] },
};
export interface Body { id: string; /** купленный обвес */ kit?: string; /** купленный выхлоп */ pipe?: string; parts: Map<string, THREE.Object3D>; hubs: { x: number; y: number; z: number; R: number }[] }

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
