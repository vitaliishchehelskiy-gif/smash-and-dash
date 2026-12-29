import * as THREE from 'three';
import { wind } from './city.ts';
import { clamp, lerp, makeRng } from './rng.ts';
import { canvas } from './surface.ts';
import { photo } from './tex.ts';

// Деревья: вблизи настоящие ветки с карточками листвы, вдали — готовые снимки дерева на плоскостях.
type V3 = THREE.Vector3;
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = v3(0, 1, 0);
/** Клетки sprig.webp: дуб, ясень, берёза, еловая лапа */
export type Leaf = 0 | 1 | 2 | 3;

class Build {
  p: number[] = []; n: number[] = []; u: number[] = []; c: number[] = []; i: number[] = [];
  put(p: V3, n: V3, u: number, v: number, r: number, g = r, b = r) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.u.push(u, v); this.c.push(r, g, b); return this.p.length / 3 - 1; }
  geo() { const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ['color', this.c, 3]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); g.setIndex(this.i); return g; }
  /** Ствол или сук: труба по ломаной, к концу тоньше */
  limb(path: V3[], r0: number, r1: number, sides: number, tint: [number, number, number]) {
    const from = this.p.length / 3, m = path.length, a = v3(), b = v3(), t = v3(), n = v3(), q = v3(); let len = 0;
    for (let k = 0; k < m; k++) {
      t.subVectors(path[Math.min(k + 1, m - 1)], path[Math.max(k - 1, 0)]).normalize(); a.crossVectors(t, Math.abs(t.y) > 0.9 ? v3(1, 0, 0) : UP).normalize(); b.crossVectors(t, a); if (k) len += path[k].distanceTo(path[k - 1]);
      const r = lerp(r0, r1, k / (m - 1)) * (k ? 1 : 1.18);
      for (let s = 0; s <= sides; s++) { const w = (s / sides) * Math.PI * 2; n.copy(a).multiplyScalar(Math.cos(w)).addScaledVector(b, Math.sin(w)); this.put(q.copy(path[k]).addScaledVector(n, r), n, (s / sides) * Math.max(1, Math.round(r0 * 7)), len * 0.7, ...tint); }
    }
    for (let k = 0; k < m - 1; k++) for (let s = 0; s < sides; s++) { const o = from + k * (sides + 1) + s, w = sides + 1; this.i.push(o, o + 1, o + w, o + 1, o + w + 1, o + w); }
  }
  /** Карточка листвы: растёт из p вдоль dir, side — куда смотрит ширина; bend — провисание. shade даёт нормаль и свет в точке */
  card(cell: Leaf, p: V3, dir: V3, side: V3, w: number, h: number, bend: number, shade: (q: V3, n: V3) => number) {
    const from = this.p.length / 3, rows = bend ? 2 : 1, u0 = (cell % 2) * 0.5, v0 = cell < 2 ? 0.5 : 0, q = v3(), n = v3();
    for (let r = 0; r <= rows; r++) { const t = r / rows; for (const s of [-0.5, 0.5]) { q.copy(p).addScaledVector(dir, h * t).addScaledVector(side, s * w); q.y -= bend * t * t; const l = shade(q, n); this.put(q, n, u0 + (s + 0.5) * 0.5, v0 + t * 0.5, l); } }
    for (let r = 0; r < rows; r++) { const o = from + r * 2; this.i.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
  }
}

export interface Tree { trunk: THREE.BufferGeometry; crown: THREE.BufferGeometry }

/** Лиственное дерево высотой около 7 м. slim — узкая крона, как у берёзы */
export function broadleaf(seed: number, cell: Leaf, slim = false): Tree {
  const r = makeRng(seed), wood = new Build(), leaf = new Build(), rnd = (a: number, b: number) => a + r() * (b - a), H = slim ? 7.6 : 6.1, top = slim ? 0.9 : 0.8, bark: [number, number, number] = [1, 1, 1];
  const axis = Array.from({ length: 6 }, (_, k) => v3((r() - 0.5) * 0.11 * k, (k / 5) * H * top, (r() - 0.5) * 0.11 * k)), at = (t: number) => { const k = Math.min(4, Math.floor(t * 5)); return axis[k].clone().lerp(axis[k + 1], t * 5 - k); };
  wood.limb(axis, slim ? 0.13 : 0.2, 0.035, 7, bark);
  const mid = v3(0, slim ? 4.4 : 4.3, 0), R = slim ? v3(1.6, 3.2, 1.6) : v3(2.9, 2.5, 2.9), d = v3();
  // Свет: наружу и вверх светлее, в глубине кроны темно
  const shade = (q: V3, n: V3) => { d.copy(q).sub(mid).divide(R); const deep = Math.min(1.1, d.length()); n.copy(d); n.y += 0.35; n.normalize(); return clamp(0.3 + 0.62 * deep * deep + 0.24 * d.y, 0.2, 1.12); };
  const tuft = (p: V3, dir: V3, s: number) => { const f = dir.clone().lerp(UP, 0.25).add(v3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.9)).normalize(), side = v3(r() - 0.5, (r() - 0.5) * 0.7, r() - 0.5).cross(f).normalize(), own = 0.82 + r() * 0.32; leaf.card(cell, p.clone().addScaledVector(f, -s * 0.2), f, side, s, s, 0, (q, n) => shade(q, n) * own); };
  const N = slim ? 13 : 12;
  for (let k = 0; k < N; k++) {
    const t = lerp(slim ? 0.28 : 0.36, 0.97, k / (N - 1)), p = at(t), an = k * 2.4 + r(), up = lerp(slim ? 0.7 : 0.35, 1.2, t) + rnd(-0.12, 0.12), L = (slim ? lerp(1.5, 0.6, t) : lerp(2.75, 1, t)) * rnd(0.85, 1.15), dir = v3(Math.cos(an), up, Math.sin(an)).normalize();
    const tip = p.clone().addScaledVector(dir, L), knee = p.clone().addScaledVector(dir, L * 0.5).add(v3(rnd(-0.12, 0.12), -0.12, rnd(-0.12, 0.12))); wood.limb([p, knee, tip], lerp(0.085, 0.035, t), 0.016, 4, bark);
    for (let j = 0; j < (slim ? 3 : 5); j++) { // веточки, на концах листва
      const q = lerp(0.32, 0.95, j / (slim ? 2 : 4)), b = p.clone().lerp(tip, q), e = dir.clone().add(v3(rnd(-0.9, 0.9), rnd(-0.35, 0.6), rnd(-0.9, 0.9))).normalize(), l = L * rnd(0.3, 0.45), z = b.clone().addScaledVector(e, l); wood.limb([b, z], 0.024, 0.008, 3, bark);
      tuft(z, e, rnd(0.95, 1.35) * (slim ? 0.85 : 1)); tuft(b.lerp(z, 0.45), e, rnd(0.8, 1.2) * (slim ? 0.85 : 1)); if (!slim) tuft(z, dir, rnd(0.85, 1.2));
    }
    tuft(tip, dir, rnd(1.1, 1.5) * (slim ? 0.85 : 1)); if (k > N - 4) { tuft(tip, UP, 1.15); }
  }
  tuft(at(1), UP, 1.3); tuft(at(0.95), UP, 1.3); return { trunk: wood.geo(), crown: leaf.geo() };
}

/** Ель высотой 9,5 м: мутовки лап, нижние длиннее и провисают */
export function spruce(seed: number): Tree {
  const r = makeRng(seed), wood = new Build(), leaf = new Build(), H = 9.5, W = 17, d = v3(); wood.limb([v3(), v3(0.03, H * 0.5, 0.02), v3(0, H * 0.97, 0)], 0.17, 0.02, 6, [0.8, 0.62, 0.5]);
  for (let k = 0; k < W; k++) {
    const t = k / (W - 1), y = lerp(0.75, H * 0.94, Math.pow(t, 0.93)), L = 2.45 * Math.pow(1 - y / (H * 1.02), 0.82) + 0.28, n = t > 0.8 ? 4 : t > 0.5 ? 5 : 7;
    const shade = (q: V3, o: V3) => { const e = Math.hypot(q.x, q.z) / (L + 0.2); o.set(q.x / (L + 0.3), 0.85, q.z / (L + 0.3)).normalize(); return clamp(0.36 + 0.62 * e + 0.12 * t, 0.2, 1.1); };
    for (let i = 0; i < n; i++) {
      const an = (i / n) * Math.PI * 2 + k * 1.1 + (r() - 0.5) * 0.4, s = L * (0.82 + r() * 0.36), dir = v3(Math.cos(an), lerp(-0.2, 0.55, t) + (r() - 0.5) * 0.16, Math.sin(an)).normalize(), side = d.crossVectors(dir, UP).normalize().clone().applyAxisAngle(dir, (i % 2 ? 1 : -1) * (0.35 + r() * 0.35));
      leaf.card(3, v3(0, y, 0), dir, side, s * 0.98, s * 1.12, s * 0.17, shade);
    }
  }
  const tip = (q: V3, o: V3) => { o.set(q.x, 0.9, q.z).normalize(); return 1; }; for (const a of [0, 1.57]) leaf.card(3, v3(0, H * 0.9, 0), UP, v3(Math.cos(a), 0, Math.sin(a)), 0.6, 0.95, 0, tip); return { trunk: wood.geo(), crown: leaf.geo() };
}

/** Куст: ветки веером из одной точки. Высота h, размах около 2w */
export function bush(seed: number, cell: Leaf, w: number, h: number, n = 16) {
  const r = makeRng(seed), leaf = new Build(), shade = (q: V3, o: V3) => { o.set(q.x / w, 0.9, q.z / w).normalize(); return clamp(0.32 + 0.6 * (q.y / h) + 0.25 * (Math.hypot(q.x, q.z) / w), 0.25, 1.1); };
  for (let i = 0; i < n; i++) { const an = i * 2.4 + r(), k = Math.sqrt((i + 0.5) / n), f = v3(Math.cos(an) * k * w, h * lerp(1, 0.55, k), Math.sin(an) * k * w), s = f.length() * (0.75 + r() * 0.25), dir = f.normalize(), side = v3(r() - 0.5, (r() - 0.5) * 0.5, r() - 0.5).cross(dir).normalize(); leaf.card(cell, v3((r() - 0.5) * w * 0.5, -0.12, (r() - 0.5) * w * 0.5), dir, side, s * 1.05, s, 0, shade); }
  return leaf.geo();
}

/** Листва: нормали карточек с обеих сторон одинаковые (иначе половина чёрная). rows — рядов клеток в картинке: у верхнего края клетки срезаем то, что просочилось от соседней */
export function foliage(p: THREE.MeshLambertMaterialParameters, code: string, uv = '', rows = 0, far = '') {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaTest: 0.4, vertexColors: true, ...p });
  m.onBeforeCompile = (s) => {
    s.uniforms.uT = wind; s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\nfloat ph = instanceMatrix[3].x*.31 + instanceMatrix[3].z*.27;\n${uv}\n${code}`);
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n${rows ? `float top = (1. - fract(vMapUv.y * ${rows}.)) / ${rows}.; diffuseColor.a *= smoothstep(.0, 1., top / (max(length(dFdx(vMapUv)), length(dFdy(vMapUv))) * 4. + 1e-5));` : ''}${far}`).replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
  };
  m.customProgramCacheKey = () => 'leaf' + rows + uv + code + far; return m;
}
/** Пучок травы: издалека травинки на картинке слипаются в сплошную полоску у корней, поэтому вдали их рисует формула */
export const turf = (code: string, color = new THREE.Color(1, 1, 1)) => foliage({ map: photo('tuft', '#808080'), alphaTest: 0.35, color }, code, '', 0, `float px = max(length(dFdx(vMapUv)), length(dFdy(vMapUv))), bx = vMapUv.x * 5.3 + sin(vMapUv.x * 17.) * .3 + vMapUv.y * .5, bh = .3 + .5 * fract(sin(floor(bx) * 12.9898 + 4.) * 43758.5453);
    diffuseColor.a = mix(diffuseColor.a, step(abs(fract(bx) - .5) * 2., 1. - vMapUv.y / bh), smoothstep(.04, .07, px));`);
const rustle = 'float w1 = uT*1.2 + ph; transformed.xz += vec2(sin(w1), cos(w1*.8))*.012*position.y + vec2(sin(uT*3.7 + position.x*5. + position.y*3.), cos(uT*4.1 + position.z*5.))*.014*min(position.y, 1.);';

let mats: { leaf: THREE.Material; bark: THREE.Material; birch: THREE.Material; far: THREE.Material; firs: THREE.Material } | undefined;
/** Материалы общие для всех карт */
export const woods = () => (mats ??= {
  leaf: foliage({ map: photo('sprig', '#3f5a26'), color: new THREE.Color(0.66, 0.7, 0.56) }, rustle, '', 2),
  bark: new THREE.MeshLambertMaterial({ map: photo('bark'), vertexColors: true }), birch: new THREE.MeshLambertMaterial({ map: photo('birch', '#b9b9b4'), vertexColors: true }),
  // Снимки: четыре лиственных и две ели, какой достанется — решает место дерева
  far: foliage({ map: photo('trees', '#3f5a26'), vertexColors: false, color: new THREE.Color(1.3, 1.25, 1.2) }, 'transformed.x += sin(uT*.9 + ph)*.012*position.y;', 'float id = floor(fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233)))*43758.5453)*4.); vMapUv += vec2(mod(id, 2.)*.25, -.5*floor(id*.5));', 2),
  firs: foliage({ map: photo('trees', '#3f5a26'), vertexColors: false, color: new THREE.Color(1.2, 1.2, 1.2) }, 'transformed.x += sin(uT*.9 + ph)*.012*position.y;', 'vMapUv.x += .25*step(.5, fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233)))*43758.5453));', 1),
});

/** Тень кроны на земле для низкой графики */
export function crownShade() {
  const r = makeRng(12), t = canvas(128, 128, (c) => { c.clearRect(0, 0, 128, 128); for (let i = 0; i < 150; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 50, q = 5 + r() * 8; c.fillStyle = `rgba(255,255,255,${0.22 + r() * 0.25})`; c.beginPath(); c.ellipse(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, q, q * 0.6, r() * 3, 0, 7); c.fill(); } }, false);
  return new THREE.MeshBasicMaterial({ map: t, color: 0x0a0e18, transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
}
