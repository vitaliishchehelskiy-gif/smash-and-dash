// Вмятины: каждый удар сдвигает вершины кузова рядом с местом, куда попали. Сдвиг считается от места на целой машине,
// поэтому соседние детали не расходятся по швам, а от порядка ударов форма не зависит.
import * as THREE from 'three';

/** Удар в осях машины: x влево, z вперёд. n — куда вдавило, d — глубина в метрах, r — полуширина */
export interface Dent { x: number; y: number; z: number; nx: number; nz: number; d: number; r: number }
/** Колесо: рядом с ним кузов почти не мнётся, иначе шина проткнёт крыло */
export interface Wheel { y: number; z: number; R: number }
/** Предел суммарного сдвига вбок, вверх и вдоль машины, м */
export const LIMIT = [0.13, 0.13, 0.34] as const;

const out = new Float64Array(4), step = (a: number, b: number, x: number) => { const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a); return t * t * (3 - 2 * t); };
/** Острая складка: ровные грани и узкий перегиб, как у смятой жести */
const crease = (x: number) => { const t = x - Math.floor(x); return 1 - 4 * Math.abs(t - 0.5); };
/** Прибавляет к out сдвиг точки от одного удара; четвёртое число — насколько содрана краска */
function push(q: Dent, wheels: Wheel[], x: number, y: number, z: number) {
  const dx = x - q.x, dz = z - q.z, h = dx * q.nz - dz * q.nx; if (h > q.r || h < -q.r || y > 1.14) return;
  const dy = y - q.y, s = dx * q.nx + dz * q.nz, end = q.nz * q.nz, L = 0.34 + 0.56 * end; if (s > L) return;
  const e = h / q.r, u = dy / (0.42 + 0.3 * end), l = e * e + u * u; if (l >= 1) return;
  let k = step(0, 0.7, 1 - l) * (s > 0 ? (1 - s / L) * (1 - s / L) : 1) * (1 - step(0.9, 1.14, y));
  for (const w of wheels) { const a = y - w.y, b = z - w.z, g = Math.sqrt(a * a + b * b) - w.R; if (g < 0.3) k *= 0.14 + 0.86 * step(0.02, 0.3, g); }
  const D = q.d * k, f = q.x * 1.7 + q.z * 1.3, w1 = Math.sin(h * 3.1 + dy * 2.3 + f * 5) * 0.28, w2 = Math.sin(h * 1.7 - dy * 4.1 + s * 2 + f * 3) * 0.33; // складки: у каждого удара свой рисунок, изломы не повторяются через равные шаги
  const fold = crease(h * 1.9 + w1 + f) * (0.45 + w2) + crease(s * 2.6 + h * 1.1 + w2 + f * 2) * 0.4 + crease(dy * 2.9 - h * 1.6 + w1 * 2 + f) * (0.38 - w1), a = D * (1 + 0.42 * fold);
  out[0] += q.nx * a + q.nz * h * D * 0.3; out[2] += q.nz * a - q.nx * h * D * 0.3;
  out[1] += D * ((s > 0 && y > 0.55 ? end * 0.8 * step(0.55, 0.85, y) * (s < L * 0.4 ? s / (L * 0.4) : (L - s) / (L * 0.6)) : 0) + 0.13 * crease(h * 1.3 + s * 2.4 + w2 * 1.4 + f) - 0.1); // капот встаёт домиком
  out[3] += k * Math.min(1, q.d / 0.07) * (s > 0 ? Math.max(0, 1 - s / 0.3) : 1);
}
const soft = (v: number, m: number) => v / Math.sqrt(1 + (v / m) ** 2);
/** Сдвиг точки от всех ударов */
export function shift(list: Dent[], wheels: Wheel[], x: number, y: number, z: number): [number, number, number] { out.fill(0); for (const q of list) push(q, wheels, x, y, z); return [soft(out[0], LIMIT[0]), soft(out[1], LIMIT[1]), soft(out[2], LIMIT[2])]; }

/** Делит рёбра длиннее max: на большой ровной панели вмятине иначе не за что зацепиться. Общее ребро делится у обоих соседей одинаково, щелей нет */
export function refine(g: THREE.BufferGeometry, M: THREE.Matrix4, max: number): THREE.BufferGeometry {
  const names = Object.keys(g.attributes), src = names.map((n) => g.attributes[n]), size = src.map((a) => a.itemSize), n0 = src[0].count, V = src.map((a, i) => { const v: number[] = new Array(n0 * size[i]); for (let k = 0; k < n0; k++) for (let c = 0; c < size[i]; c++) v[k * size[i] + c] = a.getComponent(k, c); return v; });
  const P: number[] = [], v = new THREE.Vector3(), pos = g.attributes.position; for (let i = 0; i < n0; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(M); P.push(v.x, v.y, v.z); }
  let ix: number[] = g.index ? Array.from(g.index.array) : Array.from({ length: n0 }, (_, i) => i); const nk = names.indexOf('normal'), m2 = max * max;
  let tag: number[] = []; for (const q of g.groups) for (let i = q.start; i < q.start + q.count; i += 3) tag[i / 3] = q.materialIndex ?? 0; // у номера грани из разных материалов: каждый треугольник помнит свой
  for (let pass = 0; pass < 6; pass++) {
    const mid = new Map<number, number>(), next: number[] = [], tags: number[] = []; let cut = 0;
    const half = (a: number, b: number) => {
      const dx = P[a * 3] - P[b * 3], dy = P[a * 3 + 1] - P[b * 3 + 1], dz = P[a * 3 + 2] - P[b * 3 + 2]; if (dx * dx + dy * dy + dz * dz <= m2 || P[a * 3 + 1] + P[b * 3 + 1] > 2.3) return -1; // крыша не мнётся
      const key = a < b ? a * 1048576 + b : b * 1048576 + a; let m = mid.get(key); if (m !== undefined) return m; m = P.length / 3; mid.set(key, m); cut++;
      for (let c = 0; c < 3; c++) P.push((P[a * 3 + c] + P[b * 3 + c]) / 2);
      for (let i = 0; i < V.length; i++) { const q = V[i], S = size[i], o = q.length; for (let c = 0; c < S; c++) q.push((q[a * S + c] + q[b * S + c]) / 2); if (i === nk) { const e = Math.sqrt(q[o] * q[o] + q[o + 1] * q[o + 1] + q[o + 2] * q[o + 2]) || 1; q[o] /= e; q[o + 1] /= e; q[o + 2] /= e; } } return m;
    };
    for (let i = 0; i < ix.length; i += 3) {
      const a = ix[i], b = ix[i + 1], c = ix[i + 2], x = half(a, b), y = half(b, c), z = half(c, a), n = +(x >= 0) + +(y >= 0) + +(z >= 0);
      if (!n) next.push(a, b, c); else if (n === 3) next.push(a, x, z, x, b, y, z, y, c, x, y, z);
      else if (n === 1) { if (x >= 0) next.push(a, x, c, x, b, c); else if (y >= 0) next.push(a, b, y, a, y, c); else next.push(a, b, z, z, b, c); }
      else if (x < 0) next.push(a, b, y, a, y, z, z, y, c); else if (y < 0) next.push(a, x, z, x, b, z, z, b, c); else next.push(a, x, c, x, y, c, x, b, y);
      if (tag.length) while (tags.length < next.length / 3) tags.push(tag[i / 3]);
    }
    ix = next; tag = tags; if (!cut) break;
  }
  const r = new THREE.BufferGeometry(); names.forEach((n, i) => r.setAttribute(n, new THREE.Float32BufferAttribute(V[i], size[i]))); r.setIndex(ix);
  for (let i = 0; i < tag.length; ) { let j = i; while (j < tag.length && tag[j] === tag[i]) j++; r.addGroup(i * 3, (j - i) * 3, tag[i]); i = j; } return r;
}

/** Одинаковым машинам потока разбивка нужна одна: её считают один раз, а каждой мятой машине достаётся копия */
const fine = new WeakMap<THREE.BufferGeometry, { grain: number; geo: THREE.BufferGeometry }>();
function once(g: THREE.BufferGeometry, M: THREE.Matrix4, grain: number) { let f = fine.get(g); if (f?.grain !== grain) fine.set(g, (f = { grain, geo: refine(g, M, grain) })); return f!.geo; }
const grainOf = (m: THREE.Mesh, grain: number) => ((m.material as THREE.Material)?.name === 'interior' ? 1 : grain);
/** Считает разбивку заранее, чтобы первый удар не ждал её */
export function premake(o: THREE.Object3D, M: THREE.Matrix4, grain: number) { const m = o as THREE.Mesh; if (m.isMesh && m.geometry.attributes.normal) once(m.geometry, M, grainOf(m, grain)); for (const c of o.children) { c.updateMatrix(); premake(c, M.clone().multiply(c.matrix), grain); } }

interface Work { mesh: THREE.Mesh; orig: THREE.BufferGeometry; geo: THREE.BufferGeometry; /** числа вершин мятой сетки */ P: Float32Array; N: Float32Array; /** место и нормаль вершины на целой машине */ at: Float32Array; no: Float32Array; /** сумма сдвигов в самой вершине и в двух точках рядом с ней: по ним поворачивается нормаль */ sum: Float32Array; hurt: Float32Array; inv: Float64Array; box: THREE.Box3; lamp: boolean; /** сетка из мелких прутьев: свет на них поворачивать незачем */ dense: boolean; dirty: boolean; /** какие вершины сдвинулись в этом кадре */ lo: number; hi: number }
const E = 0.02, V = new THREE.Vector3(), N3 = new THREE.Matrix3(), B = new THREE.Box3(), tan = [0, 0, 0, 0, 0, 0];
/** Два направления вдоль поверхности */
function along(x: number, y: number, z: number) {
  const s = z >= 0 ? 1 : -1, a = -1 / (s + z), b = x * y * a; tan[0] = 1 + s * x * x * a; tan[1] = s * b; tan[2] = -s * x; tan[3] = b; tan[4] = s + y * y * a; tan[5] = -y;
}
/** Мятый кузов одной машины. Пока ударов нет, геометрия не отличается от заводской */
export class Dents {
  /** Удары, которые ещё не дошли до металла: считаются частями, чтобы кадр не вставал */ private queue: { q: Dent; w: Work; i: number }[] = [];
  list: Dent[] = []; /** разбитые углы света: 1 — правый задний, 2 — левый задний, 4 — правый передний, 8 — левый передний */ dark = 0; ready = false;
  private work = new Map<THREE.Mesh, Work>(); private wheels: Wheel[]; private grain: number; private twins: boolean;
  /** grain — самое длинное ребро мятой сетки, м; twins — таких машин в потоке много */
  constructor(wheels: Wheel[], grain = 0.11, twins = false) { this.wheels = wheels; this.grain = grain; this.twins = twins; }
  /** Детали, которым копию ещё не сделали, и удары, что ждут её */ private later: [THREE.Object3D, THREE.Matrix4][] = []; private wait: { q?: Dent; corner: number }[] = [];
  /** Готовит кузов по детали за кадр: рывка нет, а первые удары подождут */
  soon(parts: [THREE.Object3D, THREE.Matrix4][]) { this.later = parts; }
  get coming() { return this.later.length > 0; }
  /** Готовит копии деталей к ударам: parts — деталь и её место на целой машине. Вызывать на целой машине */
  prepare(parts: Iterable<[THREE.Object3D, THREE.Matrix4]>) {
    const seen = new Set<THREE.Mesh>(); for (const [o, M] of parts) this.part(o, M, seen); for (const m of [...this.work.keys()]) if (!seen.has(m)) this.drop(m); this.ready = true;
  }
  private part(o: THREE.Object3D, M: THREE.Matrix4, seen?: Set<THREE.Mesh>) {
    const m = o as THREE.Mesh, name = ((m.material as THREE.Material)?.name ?? ''); if (o.userData.cabin) return;
    if (m.isMesh && !(name === 'interior' && m.userData.tuned) && m.geometry.attributes.normal) { seen?.add(m); if (this.work.get(m)?.orig !== m.geometry) { this.drop(m); this.work.set(m, this.make(m, M, name)); } m.geometry = this.work.get(m)!.geo; }
    for (const c of o.children) { c.updateMatrix(); this.part(c, M.clone().multiply(c.matrix), seen); }
  }
  private drop(m: THREE.Mesh) { this.work.get(m)?.geo.dispose(); this.work.delete(m); }
  private make(mesh: THREE.Mesh, M: THREE.Matrix4, name: string): Work {
    const lamp = /light/.test(name);
    const orig = mesh.geometry, geo = orig.userData.fine ? orig : this.twins ? once(orig, M, grainOf(mesh, this.grain)).clone() : refine(orig, M, grainOf(mesh, this.grain)), p = geo.attributes.position, q = geo.attributes.normal, n = p.count, at = new Float32Array(n * 3), no = new Float32Array(n * 3), hurt = new Float32Array(n * 4), box = new THREE.Box3(); N3.getNormalMatrix(M);
    for (let i = 0; i < n; i++) { V.fromBufferAttribute(p, i).applyMatrix4(M); box.expandByPoint(V); V.toArray(at, i * 3); V.toArray(hurt, i * 4 + 1); V.fromBufferAttribute(q, i).applyMatrix3(N3).normalize().toArray(no, i * 3); }
    geo.setAttribute('hurt', new THREE.BufferAttribute(hurt, 4)); if (!orig.boundingSphere) orig.computeBoundingSphere(); geo.boundingSphere = orig.boundingSphere!.clone();
    return { mesh, orig, geo, P: p.array as Float32Array, N: q.array as Float32Array, at, no, sum: new Float32Array(n * 9), hurt, inv: Float64Array.from(M.clone().invert().elements), box, lamp, dense: n > 4000 && !/^(paint|glass)$/.test(name), dirty: false, lo: 0, hi: n - 1 };
  }
  add({ x, y, z, nx, nz, d, r }: Dent) {
    const q: Dent = { x, y, z, nx, nz, d, r };
    if (this.coming) { this.wait.push({ q, corner: 0 }); return; } if (!this.ready) return; this.list.push(q); if (this.list.length > 60) this.list.shift(); const T = Math.abs(q.nz) * 0.34 + 0.95 + q.r; B.min.set(q.x - T, 0, q.z - T); B.max.set(q.x + T, 1.14, q.z + T);
    for (const w of this.work.values()) if (w.box.intersectsBox(B)) this.queue.push({ q, w, i: 0 });
  }
  get busy() { return this.queue.length > 0 || this.coming; }
  /** Мнёт металл не дольше ms миллисекунд; остаток — в следующем кадре */
  run(ms: number) {
    if (this.coming) {
      const until = performance.now() + ms; do this.part(...this.later.shift()!); while (this.coming && performance.now() < until); if (this.coming) return;
      this.ready = true; const w = this.wait; this.wait = []; for (const { q, corner } of w) if (q) this.add(q); else this.smash(corner); return;
    }
    if (!this.queue.length) return; const until = performance.now() + ms, W = this.wheels, touched = new Set<Work>();
    while (this.queue.length) {
      const job = this.queue[0], { q, w } = job, { at, no, sum, hurt } = w, n = at.length / 3, reach = 0.34 + 0.56 * q.nz * q.nz;
      let i = job.i, hard = 0; const far = Math.min(n, i + 1500); // порция — это 50 мятых точек или 1500 нетронутых: часы проверяются часто, и кадр не затягивается
      for (; i < far && hard < 50; i++) {
        const j = i * 3, k = i * 9, x = at[j], y = at[j + 1], z = at[j + 2], dx = x - q.x, dz = z - q.z, h = dx * q.nz - dz * q.nx; if (y > 1.14 || h > q.r || h < -q.r || dx * q.nx + dz * q.nz > reach) continue;
        hard++; out.fill(0); push(q, W, x, y, z); if (out[0] === 0 && out[1] === 0 && out[2] === 0) continue; if (!touched.has(w)) { touched.add(w); w.lo = i; w.hi = i; } else { if (i < w.lo) w.lo = i; if (i > w.hi) w.hi = i; } sum[k] += out[0]; sum[k + 1] += out[1]; sum[k + 2] += out[2];
        if (!w.lamp && no[j] * q.nx + no[j + 2] * q.nz < 0.3) hurt[i * 4] = Math.min(1, hurt[i * 4] + out[3]);
        if (w.dense) { sum[k + 3] = sum[k + 6] = sum[k]; sum[k + 4] = sum[k + 7] = sum[k + 1]; sum[k + 5] = sum[k + 8] = sum[k + 2]; }
        else { along(no[j], no[j + 1], no[j + 2]); for (let t = 0; t < 6; t += 3) { out.fill(0); push(q, W, x + tan[t] * E, y + tan[t + 1] * E, z + tan[t + 2] * E); sum[k + 3 + t] += out[0]; sum[k + 4 + t] += out[1]; sum[k + 5 + t] += out[2]; } }
        this.write(w, i);
      }
      job.i = i; if (i >= n) this.queue.shift(); if (performance.now() > until) break;
    }
    for (const w of touched) this.flush(w, w.lo, w.hi);
  }
  /** Ставит вершину на место и поворачивает нормаль вслед за металлом */
  private write(w: Work, i: number) {
    const j = i * 3, k = i * 9, { at, no, sum } = w, [a, b, c] = LIMIT, x = soft(sum[k], a), y = soft(sum[k + 1], b), z = soft(sum[k + 2], c), nx = no[j], ny = no[j + 1], nz = no[j + 2]; along(nx, ny, nz);
    const ux = tan[0] + (soft(sum[k + 3], a) - x) / E, uy = tan[1] + (soft(sum[k + 4], b) - y) / E, uz = tan[2] + (soft(sum[k + 5], c) - z) / E, vx = tan[3] + (soft(sum[k + 6], a) - x) / E, vy = tan[4] + (soft(sum[k + 7], b) - y) / E, vz = tan[5] + (soft(sum[k + 8], c) - z) / E;
    let mx = uy * vz - uz * vy, my = uz * vx - ux * vz, mz = ux * vy - uy * vx; if (mx * nx + my * ny + mz * nz < 0) { mx = -mx; my = -my; mz = -mz; }
    const e = w.inv, { P, N } = w, X = at[j] + x, Y = at[j + 1] + y, Z = at[j + 2] + z; P[j] = e[0] * X + e[4] * Y + e[8] * Z + e[12]; P[j + 1] = e[1] * X + e[5] * Y + e[9] * Z + e[13]; P[j + 2] = e[2] * X + e[6] * Y + e[10] * Z + e[14];
    const a0 = e[0] * mx + e[4] * my + e[8] * mz, a1 = e[1] * mx + e[5] * my + e[9] * mz, a2 = e[2] * mx + e[6] * my + e[10] * mz, l = Math.sqrt(a0 * a0 + a1 * a1 + a2 * a2) || 1; N[j] = a0 / l; N[j + 1] = a1 / l; N[j + 2] = a2 / l;
  }
  private flush(w: Work, lo = 0, hi = w.at.length / 3 - 1) { w.dirty = true; for (const n of ['position', 'normal', 'hurt']) { const a = w.geo.attributes[n] as THREE.BufferAttribute; a.addUpdateRange(lo * a.itemSize, (hi - lo + 1) * a.itemSize); a.needsUpdate = true; } }
  /** Разбивает стёкла света в углу машины */
  smash(corner: number) {
    this.dark |= corner; if (this.coming) { this.wait.push({ corner }); return; } for (const w of this.work.values()) if (w.lamp) { for (let i = 0; i < w.at.length / 3; i++) if (1 << ((w.at[i * 3] > 0 ? 1 : 0) + (w.at[i * 3 + 2] > 0 ? 2 : 0)) === corner) w.hurt[i * 4] = 1; this.flush(w); }
  }
  /** Возвращает заводской кузов */
  heal() {
    for (const w of this.work.values()) { w.mesh.geometry = w.orig; if (!w.dirty) continue; w.dirty = false; w.sum.fill(0); for (let i = 0; i < w.at.length / 3; i++) { w.hurt[i * 4] = 0; this.write(w, i); } this.flush(w); w.dirty = false; }
    this.list = []; this.queue = []; this.later = []; this.wait = []; this.dark = 0; this.ready = false;
  }
  /** Повторяет старые удары на заново подготовленном кузове */
  replay(list: Dent[], dark: number) { for (const q of list) this.add(q); this.run(1e9); for (let c = 1; c < 16; c *= 2) if (dark & c) this.smash(c); }
  dispose() { this.heal(); for (const m of [...this.work.keys()]) this.drop(m); }
  private static heat = 44; private static dummy: Dents | null = null;
  /** Мнёт невидимую коробку понемногу за кадр. Браузер ускоряет расчёт только после тысяч повторов, и без разогрева первая вмятина на слабом телефоне появлялась секунды через две. false — уже разогрето */
  static warm(ms: number) {
    if (Dents.heat <= 0) return false; const D = (Dents.dummy ??= new Dents([{ y: 0.331, z: 1.41, R: 0.332 }, { y: 0.331, z: -1.41, R: 0.332 }], 0.17)), n = D.work.size;
    if (n < 3) {
      const g = new THREE.BoxGeometry(1.8, 0.8, 4.4, 8 - n, 6 - n, 18 - n).translate(0, 0.6, 0), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ name: ['paint', 'trim', 'lights'][n] })); g.userData.fine = true; D.part(m, new THREE.Matrix4()); D.work.get(m)!.dense = n === 1; D.ready = true; return true;
    }
    if (!D.busy) { const k = Dents.heat-- % 4, s = k & 1 ? 0.99 : -0.99, at = k < 2 ? { x: 0.21 * s, z: 2.21 * s, nx: 0.01, nz: -s } : { x: 0.91 * s, z: 0.41, nx: -s, nz: 0.01 }; D.add({ ...at, y: 0.56, d: 0.17, r: 0.91 }); }
    D.run(ms); if (Dents.heat <= 0) { D.dispose(); Dents.dummy = null; } return true;
  }
}

const NOISE = `varying vec4 vHurt; float hHash(vec3 p){ p = fract(p * vec3(.1031, .103, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float hNoise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(hHash(i), hHash(i + vec3(1,0,0)), f.x), mix(hHash(i + vec3(0,1,0)), hHash(i + vec3(1,1,0)), f.x), f.y), mix(mix(hHash(i + vec3(0,0,1)), hHash(i + vec3(1,0,1)), f.x), mix(hHash(i + vec3(0,1,1)), hHash(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;
/** Краска на месте удара содрана до грунта и металла, стекло фары — в трещинах и не светит */
export function scar<M extends THREE.Material>(m: M, lamp: boolean): M {
  const base = m.onBeforeCompile, key = m.customProgramCacheKey(), std = (m as unknown as THREE.MeshStandardMaterial).isMeshStandardMaterial === true, at = std ? '#include <lights_physical_fragment>' : '#include <lights_lambert_fragment>';
  m.onBeforeCompile = (s, r) => {
    base.call(m, s, r); s.vertexShader = 'attribute vec4 hurt; varying vec4 vHurt;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvHurt = hurt;');
    s.fragmentShader = NOISE + s.fragmentShader.replace(at, (lamp ? `if (vHurt.x > .5) { vec2 cq = vHurt.yz * vec2(1., 1.25) * 34.; vec2 ci = floor(cq); float c1 = 9., c2 = 9., cid = 0.;
        for (int j = -1; j < 2; j++) for (int i = -1; i < 2; i++) { vec2 o = vec2(i, j), g = ci + o; float h = hHash(vec3(g, 3.)); vec2 e = o + vec2(h, hHash(vec3(g, 8.))) - fract(cq); float d = dot(e, e); if (d < c1) { c2 = c1; c1 = d; cid = h; } else if (d < c2) c2 = d; }
        float far = smoothstep(.12, .5, fwidth(cq.x) + fwidth(cq.y)), crack = (1. - smoothstep(.02, .1, sqrt(c2) - sqrt(c1))) * (1. - far), hole = mix(step(.52, cid), .5, far); cid = mix(cid, .4, far); totalEmissiveRadiance *= 0.; diffuseColor.rgb = mix(diffuseColor.rgb * (.25 + .4 * cid), vec3(.012), hole); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62), crack * (1. - hole * .7));
        ${std ? 'normal = normalize(normal + (vec3(cid, fract(cid * 7.), fract(cid * 13.)) - .5) * .7); roughnessFactor = mix(.18, .9, hole); metalnessFactor *= 1. - hole;' : ''} }`
      : `if (vHurt.x > .02) { vec3 hq = vHurt.yzw; float hs = hNoise(hq * vec3(15., 230., 4.5) + hq.yzx * 6.) * .4 + hNoise(hq * vec3(34., 90., 13.)) * .3 + hNoise(hq * vec3(6., 11., 5.)) * .3, ht = 1. - vHurt.x * .56, hk = smoothstep(ht, ht + .05, hs), hr = smoothstep(ht - .13, ht, hs);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * .25 + .02, hr * .8); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.15, .153, .158) * (.55 + .7 * hNoise(hq * 60.)), hk * .9); ${std ? 'roughnessFactor = mix(roughnessFactor, .62, hr); metalnessFactor = mix(metalnessFactor, .5, hk);' : ''} }`) + `\n${at}`);
    if (std && !lamp) s.fragmentShader = s.fragmentShader.replace(at, `${at}\n#ifdef USE_CLEARCOAT\nif (vHurt.x > .02) material.clearcoat *= 1. - .8 * smoothstep(0., .8, vHurt.x);\n#endif`);
  };
  m.customProgramCacheKey = () => key + (lamp ? '|lens' : '|scar'); return m;
}
