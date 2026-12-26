import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { clamp, lerp, makeRng } from './rng.ts';
import { tier } from './tier.ts';

// Салон Громилы. Оси модели: +X влево, +Y вверх, +Z вперёд. Водитель сидит слева.
const DX = 0.34, OFF = new THREE.Vector3(0, 0.115, 0.06); // салон построен от сиденья водителя и целиком сдвинут на место в кузове
export type P2 = [number, number]; export type P3 = [number, number, number];
export interface CabinState { kmh: number; rpm: number; gear: string; nitro: number; nitroOn: boolean; damage: number; brake: boolean; hand: boolean; steer: number; doorL: boolean; doorR: boolean }

/* ---------- слабый телефон: салон попроще ---------- */
const lean = () => tier.q < 1;
/** Сколько граней у круглой детали */
const few = (n: number, min: number) => (lean() ? Math.min(n, Math.max(min, Math.ceil(n * 0.4))) : n);
/** Общие материалы сделаны под одну графику: когда её переключили, заводим их заново */
export const renew: (() => void)[] = []; let was = true;
export const scrap = (set: Record<string, THREE.Material> | null) => { if (set) for (const m of Object.values(set) as THREE.MeshStandardMaterial[]) { m.map?.dispose(); m.normalMap?.dispose(); m.lightMap?.dispose(); m.dispose(); } return null; };

/* ---------- текстуры, рисуются один раз ---------- */
export const canvas = (w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, rx = 1, ry = 1, color = true) => {
  let e = document.createElement('canvas'); e.width = w; e.height = h; draw(e.getContext('2d')!, w, h);
  if (lean() && w * h > 40000) { const s = document.createElement('canvas'); s.width = w / 2; s.height = h / 2; s.getContext('2d')!.drawImage(e, 0, 0, s.width, s.height); e = s; }
  const t = new THREE.CanvasTexture(e); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = lean() ? 2 : 8; if (color) t.colorSpace = THREE.SRGBColorSpace; return t;
};
/** Карта нормалей из функции высоты, стыкуется по краям */
export const normalMap = (n: number, k: number, height: (x: number, y: number) => number) => (lean() ? canvas(1, 1, (c) => { c.fillStyle = '#8080ff'; c.fillRect(0, 0, 1, 1); }, 1, 1, false) : canvas(n, n, (c) => {
  const H = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) H[y * n + x] = height(x / n, y / n);
  const im = c.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (H[y * n + ((x + 1) % n)] - H[y * n + ((x + n - 1) % n)]) * k, dy = (H[((y + 1) % n) * n + x] - H[((y + n - 1) % n) * n + x]) * k, l = 1 / Math.hypot(dx, dy, 1), i = (y * n + x) * 4;
    im.data[i] = (-dx * l * 0.5 + 0.5) * 255; im.data[i + 1] = (dy * l * 0.5 + 0.5) * 255; im.data[i + 2] = (l * 0.5 + 0.5) * 255; im.data[i + 3] = 255;
  }
  c.putImageData(im, 0, 0);
}, 1, 1, false));
/** Кожа: неровные ячейки с бороздками */
export const leather = () => {
  const N = 26, r = makeRng(5), px = Array.from({ length: N * N }, () => [r(), r(), r()]);
  return normalMap(256, 2.4, (x, y) => {
    const gx = Math.floor(x * N), gy = Math.floor(y * N); let a = 9, b = 9, h = 0;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const p = px[((gy + j + N) % N) * N + ((gx + i + N) % N)], d = Math.hypot(gx + i + p[0] - x * N, gy + j + p[1] - y * N); if (d < a) { b = a; a = d; h = p[2]; } else if (d < b) b = d; }
    return Math.min(1, (b - a) * 2.6) * 0.8 + h * 0.25;
  });
};
const walnut = () => canvas(1024, 256, (c, w, h) => {
  const r = makeRng(12); c.fillStyle = '#5b3217'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 520; i++) { const y = r() * h, a = 3 + r() * 9, f = 0.002 + r() * 0.004, p = r() * 9; c.strokeStyle = r() < 0.55 ? `rgba(30,13,4,${0.05 + r() * 0.2})` : `rgba(176,108,52,${0.04 + r() * 0.13})`; c.lineWidth = 0.6 + r() * 2.6; c.beginPath(); for (let x = 0; x <= w; x += 16) c.lineTo(x, y + Math.sin(x * f * 3 + p) * a + Math.sin(x * f + p * 2) * a * 1.5); c.stroke(); }
  for (let i = 0; i < 900; i++) { c.strokeStyle = `rgba(20,8,2,${0.1 + r() * 0.25})`; c.lineWidth = 0.8; const x = r() * w, y = r() * h; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 6 + r() * 26, y + r() * 1.5); c.stroke(); }
});
export const fabric = () => normalMap(128, 1.6, (x, y) => 0.5 + 0.25 * Math.sin(x * Math.PI * 64) * Math.sin(y * Math.PI * 64) + 0.12 * Math.sin((x * 7 + y * 5) * Math.PI * 2));
/** Потолочный винил: мелкая перфорация рядами, как в машинах 60-х */
const holes = (c: number) => (x: number, y: number) => { const i = Math.floor(y * c), fx = (x * c + (i % 2) * 0.5) % 1, fy = (y * c) % 1; return Math.hypot(fx - 0.5, fy - 0.5); };
const perfColor = () => canvas(512, 512, (c, w) => { const im = c.createImageData(w, w), h = holes(18), r = makeRng(3); for (let i = 0; i < w * w; i++) { const d = h((i % w) / w, Math.floor(i / w) / w), k = (0.5 + 0.5 * clamp((d - 0.07) / 0.09, 0, 1)) * (0.975 + r() * 0.025); im.data.set([255 * k, 253 * k, 249 * k, 255], i * 4); } c.putImageData(im, 0, 0); });
const perfBump = () => { const h = holes(18); return normalMap(512, 1.3, (x, y) => clamp((h(x, y) - 0.06) / 0.14, 0, 1) + 0.05 * Math.sin((x * 23 + y * 17) * Math.PI * 2) * Math.sin((x * 19 - y * 29) * Math.PI * 2)); };
/** Поперечные швы потолка: оси кузова, м */
const SEAM = { first: 0.27, pitch: 0.2, front: 0.585, back: -1.02 };
/** Свет от стёкол на потолке: ярче у лобового и боковых, темнее к середине и назад */
const bounce = () => { const t = canvas(64, 1024, (c, w, H) => { const im = c.createImageData(w, H); for (let j = 0; j < H; j++) for (let i = 0; i < w; i++) { const x = Math.abs(i / (w - 1) * 2 - 1), z = j / (H - 1), m = SEAM.front - z * (SEAM.front - SEAM.back), e = (((m - SEAM.first) / SEAM.pitch) % 1 + 1) % 1, seam = Math.min(e, 1 - e) * SEAM.pitch, k = (1 - 0.6 * Math.exp(-((seam / 0.008) ** 2))) * (0.93 + 0.1 * Math.cos((e - 0.25) * Math.PI * 2)) * clamp(0.3 + 0.55 * Math.exp(-z * 4.5) + 0.2 * x ** 3 * (1 - z * 0.6) + 0.12 * Math.exp(-(1 - z) * 9), 0, 1) * (1 - 0.35 * clamp((x - 0.93) / 0.07, 0, 1)) * (0.72 + 0.28 * clamp(z / 0.05, 0, 1)); im.data.set([255 * k, 250 * k, 240 * k, 255], (j * w + i) * 4); } c.putImageData(im, 0, 0); }); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.flipY = false; t.channel = 1; return t; };

let mats: ReturnType<typeof makeMats> | null = null; renew.push(() => (mats = scrap(mats)));
function makeMats() {
  const L = leather(), F = fabric(), W = walnut(); const S = (o: THREE.MeshPhysicalMaterialParameters) => { const m = o.clearcoat ? new THREE.MeshPhysicalMaterial(o) : new THREE.MeshStandardMaterial(o); m.side = THREE.DoubleSide; return m; };
  const nl = new THREE.Vector2(0.45, 0.45);
  return {
    pad: S({ color: 0x1d1d20, roughness: 0.62, normalMap: L, normalScale: nl, envMapIntensity: 0.9 }),
    tan: S({ color: 0x8f4e26, roughness: 0.5, normalMap: L, normalScale: nl, envMapIntensity: 0.9 }),
    wood: S({ map: W, roughness: 0.45, clearcoat: 0.8, clearcoatRoughness: 0.12, envMapIntensity: 0.9 }),
    chrome: S({ color: 0xb4b7bc, metalness: 1, roughness: 0.2, envMapIntensity: 0.8, emissive: 0x08090a }),
    steel: S({ color: 0x83878d, metalness: 1, roughness: 0.36, envMapIntensity: 0.7, emissive: 0x08090a }),
    black: S({ color: 0x0d0d0f, roughness: 0.38 }),
    dark: S({ color: 0x08080a, roughness: 0.95, envMapIntensity: 0.3 }),
    carpet: S({ color: 0x1b1614, roughness: 1, normalMap: F, envMapIntensity: 0.5 }),
    liner: S({ color: 0xcfc4ab, map: perfColor(), roughness: 0.78, normalMap: perfBump(), normalScale: new THREE.Vector2(0.5, 0.5), envMapIntensity: 0.8, lightMap: bounce(), lightMapIntensity: 1.5 }),
    trim: S({ color: 0xc6baa0, roughness: 0.62, normalMap: L, normalScale: new THREE.Vector2(0.18, 0.18), envMapIntensity: 0.85, emissive: 0x1d1a15 }),
    visor: S({ color: 0xc0b295, roughness: 0.58, normalMap: L, normalScale: new THREE.Vector2(0.26, 0.26), envMapIntensity: 0.9, emissive: 0x1d1a14 }),
    lens: S({ color: 0xfff3dc, roughness: 0.35, emissive: 0xffdca8, emissiveIntensity: 0.55 }),
    yarn: S({ color: 0xe2d8c0, roughness: 0.8, emissive: 0x24211b }),
    thread: S({ color: 0xd9a066, roughness: 0.8 }),
  };
}
type MatName = keyof ReturnType<typeof makeMats>;

/* ---------- формы ---------- */
/** Поверхность по сетке; uv в метрах × scale, чтобы фактура везде была одного размера */
export function surf(nu: number, nv: number, f: (u: number, v: number) => P3, scale = 6) {
  if (lean()) { const k = (n: number) => (n >= 60 && n % 3 === 0 ? n / 3 : n >= 8 && n % 2 === 0 ? n / 2 : n); nu = k(nu); nv = k(nv); } // делим нацело: профиль попадает в те же точки
  const p: number[] = [], uv: number[] = [], ix: number[] = [], g = new THREE.BufferGeometry();
  const pts: P3[][] = []; for (let i = 0; i <= nu; i++) { pts.push([]); for (let j = 0; j <= nv; j++) pts[i].push(f(i / nu, j / nv)); }
  const D = (a: P3, b: P3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), mid = nu >> 1, mj = nv >> 1;
  let U = 0; const us = pts.map((q, i) => (i ? (U += D(q[mj], pts[i - 1][mj])) : 0)); let V = 0; const vs = pts[mid].map((q, j) => (j ? (V += D(q, pts[mid][j - 1])) : 0));
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { p.push(...pts[i][j]); uv.push(us[i] * scale, vs[j] * scale); if (i < nu && j < nv) { const a = i * (nv + 1) + j, b = a + nv + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
/** Плавная линия по точкам профиля */
export const spline = (pts: P2[], t = 0.5) => { const c = new THREE.CatmullRomCurve3(pts.map(([a, b]) => new THREE.Vector3(a, b, 0)), false, 'catmullrom', t), v = new THREE.Vector3(); return (x: number): P2 => { c.getPointAt(clamp(x, 0, 1), v); return [v.x, v.y]; }; };
/** Точки прямоугольника со скруглёнными углами: стороны строго прямые */
export const rrect = (w: number, h: number, q: number, n = 8): P3[] => { const o: P3[] = []; [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]].forEach(([sx, sy, k]) => { for (let i = 0; i <= n; i++) { const a = (k + i / n) * Math.PI / 2; o.push([sx * (w / 2 - q) + Math.cos(a) * q, sy * (h / 2 - q) + Math.sin(a) * q, 0]); } }); return o; };
/** Рамка: круглое сечение протянуто по скруглённому прямоугольнику, точки только там, где нужен изгиб */
export const frame = (w: number, h: number, q: number, r: number) => { const p = rrect(w, h, q, 6), n = p.length; return surf(n, 8, (u, v) => { const i = Math.round(u * n) % n, a = (Math.floor(i / 7) + (i % 7) / 6) * Math.PI / 2, f = v * Math.PI * 2; return [p[i][0] + Math.cos(a) * Math.cos(f) * r, p[i][1] + Math.sin(a) * Math.cos(f) * r, Math.sin(f) * r]; }); };
export const box = (w: number, h: number, d: number, r = 0.006, s = 3): THREE.BufferGeometry => { r = Math.min(r, w / 2.01, h / 2.01, d / 2.01); return !lean() ? new RoundedBoxGeometry(w, h, d, s, r) : r < 0.0012 ? new THREE.BoxGeometry(w, h, d) : bevel([w, h, d], r); };
/** Коробка с фаской в одну грань: 44 треугольника вместо шестисот, скругление дорисовывают нормали */
function bevel(S: P3, r: number) {
  const p: number[] = [], n: number[] = [], uv: number[] = [], ix: number[] = [], at = (i: number) => new THREE.Vector3().fromArray(p, i * 3);
  for (let c = 0; c < 8; c++) for (let a = 0; a < 3; a++) { const s = [0, 1, 2].map((k) => (c >> k & 1 ? 1 : -1)), q = s.map((e, k) => e * (S[k] / 2 - (k === a ? 0 : r))), t = q.map((e, k) => e / S[k]); p.push(...q); n.push(...s.map((e, k) => (k === a ? e : 0))); uv.push(0.5 + (a === 0 ? -s[0] * t[2] : a === 2 ? s[2] * t[0] : t[0]), 0.5 + (a === 1 ? -s[1] * t[2] : t[1])); }
  const face = (...q: number[]) => { const a = at(q[0]), out = at(q[1]).sub(a).cross(at(q[2]).sub(a)).dot(a) > 0; for (let i = 1; i + 1 < q.length; i++) ix.push(q[0], q[out ? i : i + 1], q[out ? i + 1 : i]); };
  for (let a = 0; a < 3; a++) { const A = 1 << a, b = (a + 1) % 3, e = (a + 2) % 3, B = 1 << b, E = 1 << e; for (const s of [0, A]) face(...[s, s | B, s | B | E, s | E].map((c) => c * 3 + a)); for (const c of [0, B, E, B | E]) face(c * 3 + b, (c | A) * 3 + b, (c | A) * 3 + e, c * 3 + e); }
  for (let c = 0; c < 8; c++) face(c * 3, c * 3 + 1, c * 3 + 2);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return g;
}
export const drum = (r1: number, r2: number, h: number, n: number, k = 1) => new THREE.CylinderGeometry(r1, r2, h, few(n, 8), k);
export const torus = (r: number, t: number, a: number, b: number) => new THREE.TorusGeometry(r, t, few(a, 5), few(b, 16));
export const lathe = (p: THREE.Vector2[], n: number) => new THREE.LatheGeometry(p, few(n, 14));
export const pipe = (c: THREE.Curve<THREE.Vector3>, n: number, r: number, k: number, closed = false) => new THREE.TubeGeometry(c, few(n, 6), r, r < 0.004 ? few(k, 4) : few(k, 6), closed);
export const cyl = (r1: number, r2: number, h: number, n = 28) => drum(r1, r2, h, n).rotateX(Math.PI / 2);
export const tube = (pts: P3[], r: number, n = 40, closed = false) => pipe(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed), n, r, 10, closed);
export const bell = (x: number, c: number, flat: number, soft: number) => { const t = clamp((Math.abs(x - c) - flat) / soft, 0, 1); return 1 - t * t * (3 - 2 * t); };

/** Копит детали и сливает их по материалам: один вызов отрисовки на материал */
export class Build<M extends string = MatName> {
  private by = new Map<M, THREE.BufferGeometry[]>(); private set: Record<M, THREE.Material>;
  constructor(set: Record<M, THREE.Material>) { this.set = set; }
  add(m: M, g: THREE.BufferGeometry, x = 0, y = 0, z = 0, base?: THREE.Matrix4, uv = 1) {
    if (uv !== 1) { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * uv, a.getY(i) * uv); }
    g.translate(x, y, z); if (base) g.applyMatrix4(base); const q = lean() ? (g.index ? g : g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i))) : g.index ? g.toNonIndexed() : g; for (const n of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(n)) q.deleteAttribute(n);
    const l = this.by.get(m); if (l) l.push(q); else this.by.set(m, [q]); return this;
  }
  /** Строчка: ряд стежков вдоль линии */
  stitch(at: (t: number) => P3, n: number, r = 0.0011, len = 0.007, m0 = 'thread' as M) {
    if (tier.q < 0) return; // стежки тоньше точки экрана
    const a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), m = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < n; i++) { a.set(...at(i / n)); b.set(...at((i + 0.5) / n)).sub(a); if (b.lengthSq() < 1e-9) continue; q.setFromUnitVectors(Y, b.normalize()); this.add(m0, (lean() ? new THREE.CylinderGeometry(r * 1.1, r * 1.1, len + r, 3, 1, true) : new THREE.CapsuleGeometry(r, len, 1, 4, 1)).applyMatrix4(m.compose(a, q, one))); }
  }
  into(parent: THREE.Object3D) { for (const [m, l] of this.by) { const o = new THREE.Mesh(mergeGeometries(l), this.set[m]); o.receiveShadow = true; o.name = m; parent.add(o); } return parent; }
}

/* ---------- приборы ---------- */
interface Dial { needle: THREE.Object3D; set: (v: number) => void; v: number }
const A0 = -2.3, A1 = 2.3; // от упора до упора, рад
export function dialFace(px: number, o: { min: number; max: number; step: number; minor: number; label: string; unit?: string; red?: number; fmt?: (v: number) => string; big: boolean }) {
  return canvas(px, px, (c, w) => {
    const R = w / 2; c.translate(R, R); const g = c.createRadialGradient(0, 0, 0, 0, 0, R); g.addColorStop(0, '#17181b'); g.addColorStop(1, '#070708'); c.fillStyle = g; c.fillRect(-R, -R, w, w);
    const at = (v: number) => A0 + ((v - o.min) / (o.max - o.min)) * (A1 - A0) - Math.PI / 2;
    if (o.red !== undefined) { c.strokeStyle = '#e8321c'; c.lineWidth = R * 0.07; c.beginPath(); c.arc(0, 0, R * 0.86, at(o.red), at(o.max)); c.stroke(); }
    const n = Math.round((o.max - o.min) / o.minor); c.lineCap = 'butt';
    for (let i = 0; i <= n; i++) { const v = o.min + i * o.minor, a = at(v), M = Math.abs(v / o.step - Math.round(v / o.step)) < 1e-6; c.strokeStyle = o.red !== undefined && v >= o.red ? '#ff5a3c' : '#f3efe2'; c.lineWidth = R * (M ? 0.035 : 0.014); c.beginPath(); c.moveTo(Math.cos(a) * R * 0.9, Math.sin(a) * R * 0.9); c.lineTo(Math.cos(a) * R * (M ? 0.75 : 0.82), Math.sin(a) * R * (M ? 0.75 : 0.82)); c.stroke(); }
    c.fillStyle = '#f3efe2'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 ${R * (o.big ? 0.16 : 0.3)}px Arial, sans-serif`;
    for (let v = o.min; v <= o.max + 1e-6; v += o.step) { const a = at(v), s = o.fmt ? o.fmt(v) : String(Math.round(v)); if (s) c.fillText(s, Math.cos(a) * R * 0.585, Math.sin(a) * R * 0.585); }
    c.font = `600 ${R * (o.big ? 0.13 : 0.2)}px Arial, sans-serif`; c.fillStyle = '#c9c2ae'; c.fillText(o.label, 0, R * (o.big ? 0.36 : 0.76)); if (o.unit) { c.font = `500 ${R * 0.1}px Arial, sans-serif`; c.fillText(o.unit, 0, R * 0.52); }
  });
}

let slab: THREE.MeshLambertMaterial | null = null;
function makeSlab() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); m.customProgramCacheKey = () => 'slab';
  m.onBeforeCompile = (s) => { s.vertexShader = 'attribute vec3 glow; varying vec3 vGlow;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;'); s.fragmentShader = 'varying vec3 vGlow;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vGlow;'); }; return m;
}
/** Дерево, карбон и потолок: картинка остаётся, лак и рельеф — нет */
const thins = new WeakMap<THREE.Material, THREE.MeshLambertMaterial>();
const thin = (a: THREE.MeshStandardMaterial) => { let m = thins.get(a); if (!m) thins.set(a, (m = new THREE.MeshLambertMaterial({ color: a.color, map: a.map, lightMap: a.lightMap, lightMapIntensity: a.lightMapIntensity, emissive: a.emissive, emissiveIntensity: a.emissiveIntensity, side: a.side, transparent: a.transparent, opacity: a.opacity }))); return m; };

/** Общее для всех салонов: стрелки, лампы, рычаги, зеркало */
export abstract class CabinBase {
  group = new THREE.Group(); wheel = new THREE.Group(); protected shifter = new THREE.Group(); protected handle = new THREE.Group(); protected doors: THREE.Group[] = [];
  protected dials: Record<string, Dial> = {}; protected lamps: Record<string, THREE.MeshStandardMaterial> = {}; protected gearC: CanvasRenderingContext2D; protected gearT: THREE.CanvasTexture; protected gearNow = ''; protected t = 0; protected own: THREE.Material[] = [];

  /** Зеркало заднего вида: сцена позади машины рисуется в маленькую картинку */
  protected rt = new THREE.WebGLRenderTarget(384, 88, { type: THREE.HalfFloatType, samples: 2 }); protected cam = new THREE.PerspectiveCamera(17, 384 / 88, 0.5, 130); protected mirror = new THREE.MeshBasicMaterial({ color: 0xc4ccd2, map: this.rt.texture }); protected odd = 0;
  protected eyeZ = -2.7; protected wq = WQ; protected turn = 1.9;
  reflect(r: THREE.WebGLRenderer, scene: THREE.Scene, root: THREE.Object3D, on: boolean) {
    const map = on ? this.rt.texture : null; if (this.mirror.map !== map) { this.mirror.map = map; this.mirror.color.set(on ? 0xc4ccd2 : 0x5d676f); this.mirror.needsUpdate = true; } if (!on) return; // на слабых телефонах просто стекло
    if (this.odd++ % 2) return; // через кадр: глазу хватает, видеокарте легче
    this.cam.position.set(0, 1.25, this.eyeZ).applyMatrix4(root.matrixWorld); this.cam.quaternion.setFromRotationMatrix(root.matrixWorld); const auto = r.shadowMap.autoUpdate; // камера и так смотрит назад, вдоль −Z модели
    root.visible = false; r.shadowMap.autoUpdate = false; r.setRenderTarget(this.rt); r.clear(); r.render(scene, this.cam); r.setRenderTarget(null); r.shadowMap.autoUpdate = auto; root.visible = true;
  }

  /** Плоская картинка со свечением: шкалы, значки, надписи */
  protected print(M: THREE.Matrix4, w: number, h: number, x: number, y: number, z: number, px: number, k: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
    const t = canvas(px, Math.round((px * h) / w), draw), m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: k, roughness: 0.5, transparent: true, depthWrite: false }); this.own.push(m);
    this.group.add(new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(x, y, z).applyMatrix4(M), m));
  }
  /** Наружные зеркала показывают дорогу сзади; отлетают вместе со своим корпусом */
  protected outside(parts: (THREE.Object3D | undefined)[], mat: string, dir: P3, on: P3, tol: number) {
    // В модели стекло зеркала поделено между зеркалом и дверью, поэтому ищем его куски по плоскости
    const v = [0, 1, 2].map(() => new THREE.Vector3()), M = new THREE.Matrix4(), inv = new THREE.Matrix4(), found: { o: THREE.Object3D; f: THREE.Vector3[]; s: number }[] = [];
    for (const [i, o] of parts.entries()) o?.traverse((q) => {
      const m = q as THREE.Mesh, s = i % 2 ? -1 : 1; if (!m.isMesh || (m.material as THREE.Material).name !== mat) return; const root = o.parent!; root.updateWorldMatrix(true, true); M.copy(root.matrixWorld).invert().multiply(m.matrixWorld);
      const p = m.geometry.attributes.position, ix = m.geometry.index!, n = new THREE.Vector3(dir[0] * s, dir[1], dir[2]).normalize(), at = new THREE.Vector3(on[0] * s, on[1], on[2]), f: THREE.Vector3[] = [], e = new THREE.Vector3(), c = new THREE.Vector3();
      for (let k = 0; k < ix.count; k += 3) { v.forEach((a, j) => a.fromBufferAttribute(p, ix.getX(k + j)).applyMatrix4(M)); c.subVectors(v[1], v[0]).cross(e.subVectors(v[2], v[0])).normalize(); const d = c.dot(n); if (Math.abs(d) > 0.98 && v.every((a) => Math.abs(e.subVectors(a, at).dot(n)) < tol)) f.push(...(d > 0 ? v : [v[0], v[2], v[1]]).map((a) => a.clone().addScaledVector(n, 0.0015))); }
      if (f.length) found.push({ o, f, s });
    });
    for (const s of [1, -1]) {
      const mine = found.filter((q) => q.s === s); if (!mine.length) continue; const b = new THREE.Box3().setFromPoints(mine.flatMap((q) => q.f)), z = b.getSize(new THREE.Vector3());
      for (const { o, f } of mine) {
        const uv = f.flatMap((a) => [0.5 - s * 0.27 - ((a.x - b.min.x) / z.x - 0.5) * 0.4, (a.y - b.min.y) / z.y]); inv.copy(o.matrixWorld).invert().multiply(o.parent!.matrixWorld);
        const g = new THREE.BufferGeometry().setFromPoints(f.map((a) => a.applyMatrix4(inv))); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); const m = new THREE.Mesh(g, this.mirror); o.add(m); this.side.push(m);
      }
    }
  }
  protected side: THREE.Mesh[] = [];
  constructor() {
    if (was !== lean()) { was = lean(); renew.forEach((f) => f()); }
    this.rt.texture.wrapS = THREE.RepeatWrapping; this.rt.texture.repeat.x = -1;
    const e = document.createElement('canvas'); e.width = 64; e.height = 80; this.gearC = e.getContext('2d')!; this.gearT = new THREE.CanvasTexture(e); this.gearT.colorSpace = THREE.SRGBColorSpace;
  }
  protected dial<M extends string>(face: THREE.Group, b: Build<M>, name: string, x: number, y: number, r: number, tex: THREE.Texture, lo: number, hi: number, ring = 'chrome' as M, hub = 'black' as M) {
    const m = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xfff0d2, emissiveIntensity: 0.62, roughness: 0.6 }); this.own.push(m);
    const f = new THREE.Mesh(new THREE.CircleGeometry(r, 56), m); f.position.set(x, y, 0.0072); face.add(f);
    const pr = [[r * 0.985, 0], [r * 0.985, 0.0095], [r * 1.02, 0.0115], [r * 1.07, 0.0098], [r * 1.1, 0.004], [r * 1.1, 0]].map(([a, c]) => new THREE.Vector2(a, c)); b.add(ring, lathe(pr, 56).rotateX(Math.PI / 2), x, y, 0.0068);
    const n = new THREE.Group(), s = new THREE.Shape(), w = r * 0.035; s.moveTo(-w, -r * 0.2); s.lineTo(w, -r * 0.2); s.lineTo(w * 0.35, r * 0.84); s.lineTo(-w * 0.35, r * 0.84); s.closePath();
    const nm = (this.lamps.needle ??= new THREE.MeshStandardMaterial({ color: 0xff4a1a, emissive: 0xff3508, emissiveIntensity: 1.1, roughness: 0.5 })); n.add(new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.0012, bevelEnabled: false }), nm)); n.position.set(x, y, 0.0105); face.add(n);
    b.add(hub, cyl(r * 0.11, r * 0.13, 0.005), x, y, 0.0125);
    const d: Dial = { needle: n, v: lo, set: (v) => { n.rotation.z = -lerp(A0, A1, clamp((v - lo) / (hi - lo), -0.02, 1.02)); } }; d.set(lo); this.dials[name] = d;
  }
  update(s: CabinState, dt: number) {
    this.t += dt; this.wheel.rotation.z = 0; this.wheel.quaternion.copy(this.wq).multiply(ZQ.setFromAxisAngle(ZA, -s.steer * this.turn));
    const hot = 0.42 + s.damage * 0.55, j = Math.sin(this.t * 47) * 0.004 * s.rpm, to: Record<string, number> = { speed: Math.abs(s.kmh), tach: 0.55 + s.rpm * 6.6, nitro: s.nitro, volt: 0.62 + 0.08 * Math.min(1, s.rpm * 2), temp: hot, oil: 0.25 + 0.5 * Math.min(1, s.rpm * 1.4) - s.damage * 0.15 };
    for (const k in to) { const d = this.dials[k]; if (!d) continue; d.v += (to[k] - d.v) * Math.min(1, dt * (k === 'tach' ? 16 : k === 'speed' ? 12 : 3)); d.set(d.v + (k === 'tach' ? j * 6 : 0)); }
    const lamp = (n: string, on: boolean) => { const m = this.lamps[n]; m.emissiveIntensity += ((on ? 2.4 : 0) - m.emissiveIntensity) * Math.min(1, dt * 18); };
    lamp('brake', s.brake || s.hand); lamp('engine', s.damage > 0.5 && Math.sin(this.t * 7) > -0.3); lamp('boost', s.nitroOn || (s.nitro >= 1 && Math.sin(this.t * 9) > 0));
    if (s.gear !== this.gearNow) { this.gearNow = s.gear; const c = this.gearC; c.fillStyle = '#0b0705'; c.fillRect(0, 0, 64, 80); c.fillStyle = '#ffab3a'; c.font = '700 66px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s.gear, 32, 44); this.gearT.needsUpdate = true; }
    // Рычаг ходит по схеме передач, ручник поднимается в заносе
    const G = s.gear === 'R' ? 6 : s.gear === 'N' ? 0 : +s.gear, tx = G === 0 ? 0 : (G % 2 ? 0.16 : -0.16), tz = G === 0 ? 0 : G < 3 ? 0.13 : G < 5 ? 0 : -0.13, k = Math.min(1, dt * 14);
    this.shifter.rotation.x += (tx - this.shifter.rotation.x) * k; this.shifter.rotation.z += (-tz - this.shifter.rotation.z) * k; this.handle.rotation.x += ((s.hand ? -0.55 : -0.08) - this.handle.rotation.x) * Math.min(1, dt * 16);
    this.doors[0].visible = s.doorL; this.doors[1].visible = s.doorR;
  }
  /** Слабый телефон: всё неподвижное склеивается в одну сетку на каждый подвижный узел, цвет и свечение записаны в вершины */
  slim() {
    const live = new Set<THREE.Material>([...this.own, ...Object.values(this.lamps), this.mirror]), nodes = new Set<THREE.Object3D>([this.group, this.wheel, this.shifter, this.handle, ...this.doors]);
    for (const top of nodes) {
      const bits: THREE.BufferGeometry[] = [], gone: THREE.Mesh[] = [];
      const walk = (o: THREE.Object3D, M: THREE.Matrix4) => { for (const c of o.children) {
        if (nodes.has(c)) continue; c.updateMatrix(); const T = M.clone().multiply(c.matrix), m = c as THREE.Mesh; walk(c, T); if (!m.isMesh || live.has(m.material as THREE.Material)) continue;
        const a = m.material as THREE.MeshStandardMaterial; if (a.map && !/^(perf|hex|seat)$/.test(m.name) || a.lightMap || a.transparent) { m.material = thin(a); continue; }
        const g = m.geometry.applyMatrix4(T), n = g.attributes.position.count, k = a.metalness > 0.5 ? 0.5 : a.map ? 0.85 : 1, sheen = a.metalness > 0.5 ? 0 : 0.013 * (1 - a.roughness * 0.7), col = new Float32Array(n * 3), glow = new Float32Array(n * 3); for (let i = 0; i < n; i++) { col.set([a.color.r * k + sheen, a.color.g * k + sheen, a.color.b * k + sheen], i * 3); // блик заменяет ровная прибавка к цвету
          glow.set([a.emissive.r * a.emissiveIntensity, a.emissive.g * a.emissiveIntensity, a.emissive.b * a.emissiveIntensity], i * 3); }
        for (const q of Object.keys(g.attributes)) if (q !== 'position' && q !== 'normal') g.deleteAttribute(q); if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('glow', new THREE.BufferAttribute(glow, 3)); bits.push(g); gone.push(m);
      } };
      walk(top, new THREE.Matrix4()); if (!bits.length) continue; for (const m of gone) { m.removeFromParent(); for (const c of [...m.children]) top.attach(c); } const o = new THREE.Mesh(mergeGeometries(bits), (slab ??= makeSlab())); o.name = 'slab'; top.add(o); bits.forEach((g) => g.dispose());
    }
  }
  dispose() { this.side.forEach((m) => { m.removeFromParent(); m.geometry.dispose(); }); this.rt.dispose(); this.mirror.dispose(); this.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); }); this.own.forEach((m) => { (m as THREE.MeshStandardMaterial).map?.dispose(); m.dispose(); }); }
}

export class Cabin extends CabinBase {
  constructor(shell: THREE.Mesh[], toCar: (m: THREE.Mesh) => THREE.Matrix4) {
    super(); mats ??= makeMats(); const b = new Build(mats!);
    this.dash(b); this.console(b); this.seats(b); this.roof(b, shell, toCar); this.group.position.copy(OFF);
    b.into(this.group);
    // Плоскость лицевой панели: X вправо для водителя, Z на него
    const face = new THREE.Group(); face.applyMatrix4(FACE(DX)); this.group.add(face);
    this.cluster(face); this.steering(); this.door(1); this.door(-1);
  }

  /** Торпедо: мягкий верх с козырьком над приборами, ореховая панель, радио, печка, бардачок */
  private dash(b: Build) {
    const W = 0.7, prof = (x: number) => {
      const h = bell(x, DX, 0.19, 0.075), zg = glassZ(x * SIDE) - 0.02;
      return spline([[zg, 0.874], [Math.min(0.74, zg - 0.09), 0.871], [0.57, 0.868 + 0.03 * h], [0.46 - 0.04 * h, 0.868 + 0.046 * h], [0.432 - 0.05 * h, 0.858 + 0.047 * h], [0.428 - 0.05 * h, 0.846 + 0.045 * h], [0.445 - 0.03 * h, 0.838 + 0.043 * h], [0.486, 0.838 + 0.036 * h]], 0.4);
    };
    b.add('pad', surf(110, 34, (u, v) => { const x = lerp(-W, W, u), [z, y] = prof(x)(v); const e = clamp((Math.abs(x) - 0.61) / 0.09, 0, 1), n = 1 - clamp((z - 0.5) / 0.2, 0, 1); const far = clamp((z - 0.64) / 0.12, 0, 1); return [x * (1 + 0.1 * (1 - n) - (1.1 - SIDE) * far), y - 0.045 * e * e * n, z + 0.03 * e * e * n]; }, 9));
    // Резиновый уплотнитель закрывает стык торпедо со стеклом
    b.add('black', tube(Array.from({ length: 41 }, (_, i): P3 => { const x = lerp(-0.722, 0.722, i / 40); return [x, 0.875, glassZ(x) - 0.017 - 0.02 * clamp((Math.abs(x) - 0.62) / 0.1, 0, 1)]; }), 0.0065, 120));
    // Лицевая плоскость, нижний валик и подторпедная часть
    b.add('dark', surf(60, 2, (u, v) => { const x = lerp(-W, W, u), y = lerp(0.84 + 0.034 * bell(x, DX, 0.19, 0.075), 0.67, v); return [x, y, faceZ(y) + 0.006]; }));
    const low = spline([[faceZ(0.7) + 0.004, 0.702], [0.418, 0.697], [0.405, 0.678], [0.418, 0.655], [0.47, 0.635], [0.62, 0.56]], 0.5);
    b.add('tan', surf(60, 20, (u, v) => { const [z, y] = low(v), x = lerp(-W, W, u), e = clamp((Math.abs(x) - 0.63) / 0.07, 0, 1); return [x, y, z + 0.035 * e * e]; }, 9));
    b.stitch((t) => [lerp(-0.63, 0.63, t), 0.6945, 0.4145], 100);
    b.stitch((t) => { const x = lerp(-0.6, 0.6, t), h = bell(x, DX, 0.19, 0.075); return [x, 0.8705 + 0.0465 * h, 0.462 - 0.04 * h]; }, 110);
    const M = FACE(0), put = (m: MatName, g: THREE.BufferGeometry, x: number, y: number, z = 0) => b.add(m, g, x, y - 0.77, z, M);
    // Орех: перед пассажиром и вокруг приборов. Координаты x — вправо от водителя
    const veneer = (x0: number, x1: number, y0: number, y1: number) => { const g = box(x1 - x0, y1 - y0, 0.008, 0.004); const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + (x0 + x1) / 2) * 1.6 + 0.3, p.getY(i) * 3.4 + 0.5); put('wood', g, (x0 + x1) / 2, (y0 + y1) / 2); };
    veneer(-0.595, -0.105, 0.703, 0.874); veneer(0.112, 0.6, 0.703, 0.833);
    for (const [x0, x1, y] of [[0.112, 0.6, 0.7065], [0.112, 0.6, 0.8295], [-0.595, -0.105, 0.7065]]) put('chrome', box(x1 - x0, 0.0032, 0.004, 0.0015), (x0 + x1) / 2, y, 0.006);
    // Бардачок
    const gl = new THREE.Shape(), gx = 0.155, gw = 0.33, gy = 0.722, gh = 0.092, q = 0.012; gl.moveTo(gx + q, gy); gl.lineTo(gx + gw - q, gy); gl.quadraticCurveTo(gx + gw, gy, gx + gw, gy + q); gl.lineTo(gx + gw, gy + gh - q); gl.quadraticCurveTo(gx + gw, gy + gh, gx + gw - q, gy + gh); gl.lineTo(gx + q, gy + gh); gl.quadraticCurveTo(gx, gy + gh, gx, gy + gh - q); gl.lineTo(gx, gy + q); gl.quadraticCurveTo(gx, gy, gx + q, gy);
    put('dark', tube(gl.getPoints(8).slice(0, -1).map((p): P3 => [p.x, p.y, 0]), 0.0013, 160, true), 0, 0, 0.0045);
    put('chrome', cyl(0.0095, 0.0105, 0.008), gx + gw / 2, gy + 0.075, 0.007); put('dark', box(0.0022, 0.009, 0.002, 0.0008), gx + gw / 2, gy + 0.075, 0.0115);
    // Обдув по краям: шар с ламелями в хромовом кольце
    for (const x of [-0.632, 0.638]) { put('chrome', torus(0.03, 0.0035, 12, 40), x, 0.79, 0.004); put('dark', cyl(0.029, 0.029, 0.004), x, 0.79, 0.001); for (let i = -2; i <= 2; i++) put('black', box(2 * Math.sqrt(0.027 ** 2 - (i * 0.0098) ** 2), 0.0022, 0.012, 0.001), x, 0.79 + i * 0.0098, 0.004); put('chrome', cyl(0.0035, 0.0035, 0.01, 12), x, 0.79, 0.008); }
    // Центр: радио и печка
    put('black', box(0.2, 0.166, 0.012, 0.008), 0.003, 0.785, 0.001);
    put('chrome', box(0.186, 0.05, 0.006, 0.004), 0.003, 0.817, 0.0065); put('black', box(0.181, 0.045, 0.006, 0.003), 0.003, 0.817, 0.0078);
    for (const x of [-0.073, 0.079]) { put('chrome', cyl(0.0105, 0.0125, 0.017), x, 0.817, 0.017); put('steel', cyl(0.0145, 0.0145, 0.005), x, 0.817, 0.0115); put('black', cyl(0.007, 0.007, 0.002), x, 0.817, 0.0262); }
    for (let i = 0; i < 5; i++) put('chrome', box(0.0165, 0.007, 0.01, 0.0018), -0.036 + i * 0.0195, 0.8015, 0.013);
    put('chrome', box(0.186, 0.0025, 0.004, 0.001), 0.003, 0.7855, 0.007);
    for (const y of [0.771, 0.755]) { put('dark', box(0.12, 0.0035, 0.002, 0.001), -0.02, y, 0.0072); put('chrome', box(0.0075, 0.013, 0.013, 0.002), y > 0.765 ? -0.045 : 0.012, y, 0.012); }
    put('chrome', cyl(0.009, 0.0105, 0.014), 0.076, 0.763, 0.013); put('black', box(0.0018, 0.008, 0.002, 0.0006), 0.076, 0.7665, 0.0205);
    for (let i = 0; i < 4; i++) { put('chrome', box(0.0205, 0.0125, 0.003, 0.002), -0.066 + i * 0.026, 0.7305, 0.0068); put('black', box(0.0175, 0.01, 0.007, 0.002), -0.066 + i * 0.026, 0.7305, 0.0095); }
    put('chrome', torus(0.0115, 0.002, 10, 26), 0.076, 0.7305, 0.0075); put('black', cyl(0.0085, 0.0095, 0.012), 0.076, 0.7305, 0.01); // прикуриватель
    // Светящаяся шкала радио, подписи печки и шильдик
    const glow = (w: number, h: number, x: number, y: number, z: number, px: number, k: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, alpha = false) => {
      const t = canvas(px, Math.round((px * h) / w), draw), m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: k, roughness: 0.4, transparent: alpha }); this.own.push(m);
      const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(x, y - 0.77, z).applyMatrix4(M), m); this.group.add(o);
    };
    glow(0.106, 0.0185, 0.003, 0.8185, 0.0112, 512, 0.95, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#2a1604'); g.addColorStop(1, '#4b2807'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = '#ffb648'; c.font = '700 26px Arial, sans-serif'; c.textAlign = 'center'; ['88', '92', '96', '100', '104', '108'].forEach((s, i) => c.fillText(s, 38 + i * 82, 36)); for (let i = 0; i < 42; i++) c.fillRect(20 + i * 11.4, 50, 2, i % 7 ? 10 : 20); c.fillText('FM', w - 22, 78); c.fillStyle = '#ff3d1e'; c.fillRect(w * 0.57, 6, 5, h - 12); });
    glow(0.022, 0.034, -0.0905, 0.763, 0.0074, 96, 0.4, (c, w, h) => { c.fillStyle = '#0d0d0f'; c.fillRect(0, 0, w, h); c.fillStyle = '#d8d2c0'; c.font = '700 25px Arial, sans-serif'; c.textAlign = 'center'; c.fillText('TEMP', w / 2, h * 0.34, w); c.fillText('AIR', w / 2, h * 0.86, w); });
    glow(0.12, 0.03, 0.535, 0.805, 0.0062, 512, 0.12, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#fff'); g.addColorStop(0.55, '#8d9197'); g.addColorStop(1, '#e8eaee'); c.fillStyle = g; c.font = 'italic 700 92px Georgia, serif'; c.textAlign = 'right'; c.textBaseline = 'middle'; c.fillText('Bruiser', w - 60, h / 2, w - 70); }, true);
  }

  private cluster(face: THREE.Group) {
    const b = new Build(mats!), oy = 0.0;
    b.add('black', new THREE.ExtrudeGeometry(new THREE.Shape(rrect(0.4, 0.12, 0.018).map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.006, bevelEnabled: false }), 0, oy + 0.027, 0.0005); b.add('chrome', frame(0.4, 0.12, 0.018, 0.0016), 0, oy + 0.027, 0.0062);
    const dial = (name: string, x: number, y: number, r: number, tex: THREE.Texture, lo: number, hi: number) => this.dial(face, b, name, x, y, r, tex, lo, hi);
    dial('speed', -0.069, 0.0275, 0.051, dialFace(512, { min: 0, max: 320, step: 40, minor: 10, label: 'km/h', big: true }), 0, 320);
    dial('tach', 0.069, 0.0275, 0.051, dialFace(512, { min: 0, max: 8, step: 1, minor: 0.25, label: 'RPM', unit: '× 1000', red: 6.5, big: true }), 0, 8);
    const ends = (a: string, z: string) => (v: number) => (v === 0 ? a : v === 1 ? z : '');
    dial('nitro', -0.161, 0.0565, 0.0245, dialFace(192, { min: 0, max: 1, step: 0.5, minor: 0.25, label: 'NITRO', fmt: ends('E', 'F'), big: false }), 0, 1);
    dial('volt', -0.161, -0.0005, 0.0245, dialFace(192, { min: 0, max: 1, step: 0.5, minor: 0.25, label: 'VOLT', fmt: ends('8', '16'), big: false }), 0, 1);
    dial('temp', 0.161, 0.0565, 0.0245, dialFace(192, { min: 0, max: 1, step: 0.5, minor: 0.25, label: 'TEMP', red: 0.78, fmt: ends('C', 'H'), big: false }), 0, 1);
    dial('oil', 0.161, -0.0005, 0.0245, dialFace(192, { min: 0, max: 1, step: 0.5, minor: 0.25, label: 'OIL', fmt: ends('L', 'H'), big: false }), 0, 1);
    // Окошко передачи и контрольные лампы между приборами
    b.add('chrome', box(0.0235, 0.029, 0.004, 0.003), 0, 0.0285, 0.0062); const gm = new THREE.MeshStandardMaterial({ map: this.gearT, emissiveMap: this.gearT, emissive: 0xffffff, emissiveIntensity: 1.1, roughness: 0.4 }); this.own.push(gm);
    const g = new THREE.Mesh(new THREE.PlaneGeometry(0.0205, 0.0256), gm); g.position.set(0, 0.0285, 0.0084); face.add(g);
    for (const [name, x, y, col] of [['brake', 0, 0.063, 0xff2412], ['engine', -0.0085, -0.004, 0xffa114], ['boost', 0.0085, -0.004, 0x2fb4ff]] as const) { const m = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0, roughness: 0.3 }); m.color.multiplyScalar(0.18); this.lamps[name] = m; const o = new THREE.Mesh(cyl(0.0048, 0.0048, 0.003, 20), m); o.position.set(x, y, 0.0075); face.add(o); b.add('chrome', torus(0.0052, 0.0009, 8, 22), x, y, 0.0088); }
    b.into(face);
  }

  /** Руль: кожаный обод со строчкой, три стальные спицы с отверстиями, ступица */
  private steering() {
    const R = 0.2, w = this.wheel, b = new Build(mats!); w.applyMatrix4(TILT(0.37, DX, 0.81, 0.205));
    // Обод чуть утолщён под хват на «без десяти два»
    b.add('pad', surf(120, 16, (u, v) => { const a = u * Math.PI * 2, f = v * Math.PI * 2, r = 0.0128 + 0.0022 * (bell(a, 0.45, 0.2, 0.18) + bell(a, Math.PI - 0.45, 0.2, 0.18)), q = R + Math.cos(f) * r; return [Math.cos(a) * q, Math.sin(a) * q, Math.sin(f) * r * 1.08]; }, 10));
    b.stitch((t) => { const a = t * Math.PI * 2; const c = Math.atan2(Math.sin(a), Math.cos(a)), r = 0.0134 + 0.0022 * (bell(c, 0.45, 0.2, 0.18) + bell(c, Math.PI - 0.45, 0.2, 0.18)); return [Math.cos(a) * (R - r * 0.64), Math.sin(a) * (R - r * 0.64), r * 0.83]; }, 130, 0.0009, 0.0052);
    for (const a of [0, Math.PI, -Math.PI / 2]) {
      const s = new THREE.Shape(); s.moveTo(0.03, -0.021); s.lineTo(R - 0.006, -0.0135); s.lineTo(R - 0.006, 0.0135); s.lineTo(0.03, 0.021); s.closePath();
      [[0.076, 0.0095], [0.105, 0.0078], [0.131, 0.0062]].forEach(([x, r]) => { const h = new THREE.Path(); h.absarc(x, 0, r, 0, Math.PI * 2, true); s.holes.push(h); });
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.0035, bevelEnabled: true, bevelSize: 0.0012, bevelThickness: 0.0012, bevelSegments: 2, curveSegments: 22 }), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - 0.012 * (1 - Math.min(1, (p.getX(i) - 0.03) / 0.12)) ** 2 - 0.002); g.computeVertexNormals(); b.add('steel', g.rotateZ(a));
    }
    b.add('black', cyl(0.043, 0.05, 0.026, 48), 0, 0, -0.004); b.add('chrome', torus(0.0425, 0.0022, 10, 56), 0, 0, 0.0092); b.add('tan', new THREE.SphereGeometry(0.04, 40, 12, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.22), 0, 0, 0.009);
    b.add('chrome', cyl(0.0125, 0.014, 0.004, 32), 0, 0, 0.0185); for (let i = 0; i < 6; i++) b.add('chrome', cyl(0.0024, 0.0024, 0.004, 6), Math.cos(i * 1.047) * 0.0465, Math.sin(i * 1.047) * 0.0465, 0.007);
    b.into(w); this.group.add(w);
    const c = new Build(mats!), M = TILT(0.37, DX, 0.81, 0.205); c.add('black', cyl(0.036, 0.042, 0.2, 32), 0, 0, -0.125, M); c.add('chrome', cyl(0.0372, 0.0372, 0.004, 32), 0, 0, -0.04, M);
    for (const s of [-1, 1]) { c.add('chrome', drum(0.0032, 0.0042, 0.105, 12).rotateZ((Math.PI / 2) * -s + s * 0.22), s * 0.08, 0.012, -0.055, M); c.add('black', new THREE.SphereGeometry(0.0085, 14, 10), s * 0.133, 0.0235, -0.055, M); }
    c.into(this.group);
  }

  /** Тоннель с рычагом коробки и ручником, пол */
  private console(b: Build) {
    const pr = spline([[-0.125, 0.3], [-0.118, 0.47], [-0.1, 0.512], [-0.06, 0.52], [0, 0.522], [0.06, 0.52], [0.1, 0.512], [0.118, 0.47], [0.125, 0.3]], 0.4);
    b.add('tan', surf(24, 40, (u, v) => { const [x, y] = pr(v), z = lerp(-0.75, 0.62, u); return [x, y + 0.05 * clamp((z - 0.2) / 0.4, 0, 1), z]; }, 9));
    b.add('wood', box(0.15, 0.008, 0.36, 0.004), 0, 0.5265, 0.06); for (const s of [-1, 1]) { b.add('chrome', box(0.003, 0.009, 0.362, 0.001), s * 0.0765, 0.5275, 0.06); b.stitch((t) => [s * 0.098, 0.5145, lerp(-0.7, 0.2, t)], 70); }
    b.add('carpet', surf(4, 4, (u, v) => [lerp(-0.8, 0.8, u), 0.285, lerp(-1.1, 0.64, v)], 5)); b.add('carpet', surf(4, 4, (u, v) => [lerp(-0.8, 0.8, u), lerp(0.285, 0.7, v), lerp(0.62, 0.74, v)], 5));
    // Рычаг: чехол, шток, деревянная рукоять-пистолет
    const s = this.shifter, q = new Build(mats!); s.position.set(0, 0.531, 0.14); q.add('pad', lathe(([[0.045, 0], [0.041, 0.008], [0.034, 0.012], [0.031, 0.02], [0.024, 0.026], [0.021, 0.036], [0.013, 0.044], [0.009, 0.056]] as P2[]).map(([x, y]) => new THREE.Vector2(x, y)), 32)); q.add('chrome', torus(0.046, 0.0028, 10, 40).rotateX(Math.PI / 2)); q.add('chrome', drum(0.0055, 0.0065, 0.12, 14), 0, 0.105, 0);
    q.add('wood', surf(24, 20, (u, v) => { const a = u * Math.PI * 2, r = 0.0165 * Math.sqrt(Math.max(0, 1 - (2 * v - 1) ** 8)) * (1 - 0.18 * Math.sin(v * Math.PI * 2)); return [Math.cos(a) * r * 0.8, 0.155 + v * 0.092, Math.sin(a) * r * 1.15 - 0.03 * v * v]; }, 5)); q.add('chrome', cyl(0.0075, 0.0085, 0.003, 20).rotateX(-Math.PI / 2), 0, 0.2475, -0.029); q.into(s); this.group.add(s);
    const h = this.handle, k = new Build(mats!); h.position.set(-0.055, 0.532, -0.2); k.add('chrome', drum(0.0065, 0.008, 0.13, 14).rotateX(Math.PI / 2), 0, 0.006, 0.065); k.add('pad', new THREE.CapsuleGeometry(0.0125, 0.085, 6, 18).rotateX(Math.PI / 2), 0, 0.006, 0.17); k.add('chrome', cyl(0.006, 0.006, 0.012, 14), 0, 0.006, 0.226); k.into(h); this.group.add(h);
  }

  /** Сиденья: подушка и спинка с вертикальной отстрочкой, кант и хромированный замок */
  private seats(b: Build) {
    for (const x of [DX, -DX]) {
      const W = 0.25, pad = (u: number, half: number) => { const s = (u - 0.5) * 2, inner = Math.abs(s) < 0.68 ? 0.006 * Math.abs(Math.cos(s * 4.6 * Math.PI)) : 0.028 * Math.sin(((Math.abs(s) - 0.68) / 0.32) * Math.PI) ** 0.7; return [s * half, inner - 0.05 * Math.abs(s) ** 9] as P2; };
      const seat = spline([[0.2, 0.36], [0.215, 0.43], [0.17, 0.475], [0, 0.462], [-0.2, 0.44], [-0.33, 0.44]], 0.5), back = spline([[-0.31, 0.42], [-0.37, 0.6], [-0.425, 0.78], [-0.455, 0.94], [-0.475, 0.99], [-0.52, 0.985], [-0.52, 0.8], [-0.48, 0.42]], 0.5);
      b.add('tan', surf(64, 24, (u, v) => { const [z, y] = seat(v), [dx, h] = pad(u, W); return [x + dx, y + h, z]; }, 9)); b.add('tan', surf(64, 36, (u, v) => { const [z, y] = back(v), [dx, h] = pad(u, W * (1 - 0.12 * clamp((y - 0.7) / 0.3, 0, 1))); return [x + dx, y, z + (v < 0.55 ? h : -h * 0.3)]; }, 9));
      for (const s of [-0.68, 0.68]) { b.stitch((t) => { const [z, y] = seat(0.2 + t * 0.75); return [x + s * W, y + 0.004, z]; }, 44); b.stitch((t) => { const [z, y] = back(0.03 + t * 0.5); return [x + s * W * 0.95, y, z + 0.004]; }, 44); }
      b.add('tan', box(0.27, 0.13, 0.085, 0.036, 6), x, 1.055, -0.505); b.stitch((t) => [lerp(x - 0.1, x + 0.1, t), 1.075, -0.4615], 18); for (const s of [-1, 1]) b.add('chrome', drum(0.0055, 0.0055, 0.08, 12), x + s * 0.06, 0.99, -0.5);
      b.add('chrome', box(0.022, 0.012, 0.045, 0.004), x - Math.sign(x) * 0.2, 0.5, -0.24); b.add('black', box(0.03, 0.05, 0.02, 0.006), x - Math.sign(x) * 0.212, 0.472, -0.25);
    }
  }

  /** Дверь изнутри: s = 1 левая. Кожа, ореховая вставка, подлокотник, ручка, стеклоподъёмник, динамик */
  private door(s: number) {
    const g = new THREE.Group(), b = new Build(mats!), X = (y: number) => 0.692 - 0.03 * clamp((y - 0.55) / 0.33, 0, 1);
    const pr = spline([[0.764, 0.856], [0.715, 0.866], [0.678, 0.861], [0.668, 0.843], [0.676, 0.806]], 0.5); b.add('pad', surf(40, 16, (u, v) => { const [x, y] = pr(v); return [s * x, y, lerp(-0.72, 0.76, u)]; }, 9)); b.stitch((t) => [s * 0.6715, 0.818, lerp(-0.7, 0.74, t)], 110);
    b.add('tan', surf(90, 26, (u, v) => { const z = lerp(-0.72, 0.76, u), y = lerp(0.812, 0.25, v), pl = v < 0.62 && v > 0.27 ? 0.005 * Math.abs(Math.sin(z * 34)) : 0; return [s * (X(y) - pl), y, z]; }, 9));
    const strip = box(0.007, 0.036, 1.3, 0.003), p = strip.attributes.position, uv = strip.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getZ(i) * 1.6, p.getY(i) * 3.4 + 0.4); b.add('wood', strip, s * (X(0.77) - 0.002), 0.768, 0.02); for (const y of [0.748, 0.788]) b.add('chrome', box(0.006, 0.0028, 1.3, 0.001), s * (X(y) - 0.004), y, 0.02);
    b.add('pad', box(0.062, 0.048, 0.4, 0.02, 5), s * 0.655, 0.655, -0.05); b.stitch((t) => [s * 0.633, 0.6788, lerp(-0.23, 0.13, t)], 30);
    b.add('chrome', tube([[s * 0.668, 0.725, 0.17], [s * 0.645, 0.725, 0.175], [s * 0.638, 0.723, 0.21], [s * 0.64, 0.72, 0.27]], 0.0048, 24)); b.add('chrome', drum(0.016, 0.018, 0.006, 24).rotateZ(Math.PI / 2), s * 0.67, 0.725, 0.17);
    b.add('chrome', drum(0.014, 0.017, 0.014, 24).rotateZ(Math.PI / 2), s * 0.668, 0.63, 0.31); b.add('chrome', box(0.006, 0.012, 0.09, 0.003).rotateX(0.6), s * 0.658, 0.606, 0.345); b.add('black', drum(0.009, 0.0105, 0.022, 18).rotateZ(Math.PI / 2), s * 0.642, 0.583, 0.378);
    b.add('chrome', torus(0.068, 0.003, 8, 48).rotateY(Math.PI / 2), s * 0.685, 0.47, 0.43); b.add('black', drum(0.067, 0.067, 0.006, 40).rotateZ(Math.PI / 2), s * 0.687, 0.47, 0.43); for (let i = -5; i <= 5; i++) b.add('steel', box(0.003, 0.0022, 2 * Math.sqrt(0.064 ** 2 - (i * 0.011) ** 2), 0.0008), s * 0.682, 0.47 + i * 0.011, 0.43);
    b.into(g); this.group.add(g); this.doors.push(g);
  }

  /** Обшивка боков и задних стоек повторяет металл кузова изнутри; сам потолок натянут отдельно */
  private roof(b: Build, shell: THREE.Mesh[], toCar: (m: THREE.Mesh) => THREE.Matrix4) {
    const pos: number[] = [], uv: number[] = [], v = [0, 1, 2].map(() => new THREE.Vector3());
    for (const m of shell) {
      const M = toCar(m), p = m.geometry.attributes.position, ix = m.geometry.index, n = ix ? ix.count : p.count;
      for (let i = 0; i < n; i += 3) {
        v.forEach((q, k) => q.fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k).applyMatrix4(M)); if (!v.every((q) => q.y > 0.96) || !v.some((q) => q.y > 1.04 || Math.abs(q.x) > 0.68)) continue;
        if (v.every((q) => q.y < 1.27 && Math.abs(q.x) < 0.62 && q.z < 0.1 && q.z > -1)) continue; // штатные подголовники
        if (v.every((q) => Math.abs(q.x) < 0.12 && q.y > 1.25 && q.y < 1.355 && q.z > 0.36 && q.z < 0.45)) continue; // штатное зеркало: своё стоит ниже
        if (v.every((q) => Math.abs(q.x) > 0.6 && q.z > 0.27)) continue; // широкий клин передней стойки: вместо него тонкая накладка
        if (v.every((q) => Math.abs(q.x) < 0.585 && q.z > -0.99) || v.every((q) => q.z > 0.29 && q.y > 1.27)) continue; // здесь натянут свой потолок
        for (const q of v) { pos.push(q.x - OFF.x, q.y - OFF.y, q.z - OFF.z); uv.push(q.z * 8, (Math.abs(q.x) + q.y * 1.3) * 8); }
      }
    }
    if (pos.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); b.add('trim', toCreasedNormals(g, 0.9)); }
    this.pillars(b); this.ceiling(b);
    // Зеркало стоит ровно поперёк взгляда водителя: на экране это прямоугольник без перекоса
    const y = 1.137, z = 0.49, M = TILT(0.11, 0, y, z);
    b.add('black', box(0.228, 0.062, 0.02, 0.0095, 5), 0, 0, 0, M); b.add('chrome', box(0.22, 0.054, 0.003, 0.0014), 0, 0, 0.0096, M);
    const g = new THREE.PlaneGeometry(0.214, 0.048), o = new THREE.Mesh(g, this.mirror); g.translate(0, 0, 0.0116).applyMatrix4(M); this.group.add(o);
    b.add('chrome', tube([[0, y, z + 0.008], [0, y + 0.034, z + 0.008], [0, y + 0.06, z - 0.03], [0, y + 0.084, z - 0.085]], 0.005, 28)); b.add('chrome', drum(0.017, 0.02, 0.008, 28), 0, y + 0.084, z - 0.085);
  }

  /** Потолок: винил на поперечных дугах со швами, валики по краям, козырьки, свет, ручки */
  private ceiling(b: Build) {
    const L = (x: number, y: number, z: number): P3 => [x - OFF.x, y - OFF.y, z - OFF.z];
    const { pitch, first, back, front } = SEAM, sag = (x: number, z: number) => 0.0065 * Math.abs(Math.sin(Math.PI * (z - first) / pitch)) ** 0.7 * (1 - Math.min(1, Math.abs(x) / 0.6) ** 4) * (z > first ? 0.35 : 1);
    const Y = (x: number, z: number) => roofY(x, z) - sag(x, z), W = 0.603;
    const g = surf(40, 130, (u, v) => { const x = lerp(-W, W, u); return L(x, Y(x, lerp(roofZ(x), back, v)), lerp(roofZ(x), back, v)); }, 9);
    const p = g.attributes.position, uv = g.attributes.uv, uv1 = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i) + OFF.z; uv.setXY(i, x * 9, z * 9); uv1.set([x / W / 2 + 0.5, (front - z) / (front - back)], i * 2); }
    g.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2)); const m = new THREE.Mesh(g, mats!.liner); m.receiveShadow = true; m.name = 'liner'; this.group.add(m);
    // Двойная строчка вдоль каждого поперечного шва
    for (let z = first; z > back + 0.05; z -= pitch) { b.add('visor', tube(Array.from({ length: 25 }, (_, i): P3 => { const x = lerp(-0.598, 0.598, i / 24); return L(x, Y(x, z) - 0.0006, z); }), 0.0022, 72)); for (const d of [-0.0085, 0.0085]) b.stitch((t) => { const x = lerp(-0.57, 0.57, t); return L(x, Y(x, z + d) - 0.0004, z + d); }, 92, 0.0007, 0.0046, 'yarn'); }
    // Мягкие валики: над лобовым, над дверями, над задним стеклом
    const roll = (at: (u: number) => P3, R1: number, R2: number, n: number) => surf(n, 14, (u, v) => { const q = at(u), a = v * Math.PI * 2, e = Math.sqrt(clamp(Math.min(u, 1 - u) / 0.06, 0, 1)), r1 = R1 * e, r2 = R2 * e; const k = at(Math.min(1, u + 0.01)), j = at(Math.max(0, u - 0.01)), dx = k[0] - j[0], dz = k[2] - j[2], l = Math.hypot(dx, dz) || 1; return L(q[0] + (dz / l) * Math.cos(a) * r1, q[1] + Math.sin(a) * r2, q[2] - (dx / l) * Math.cos(a) * r1); }, 9);
    const head = (u: number): P3 => { const x = lerp(-0.6, 0.6, u), z = roofZ(x) - 0.013; return [x, roofY(x, z) - 0.001, z]; }, side = (s: number) => (u: number): P3 => { const z = lerp(0.42, -0.9, u); return [s * 0.6, roofY(0.6, z) - 0.001, z]; }, rear = (u: number): P3 => { const x = lerp(-0.6, 0.6, u); return [x, roofY(x, back) - 0.001, back]; };
    b.add('trim', roll(head, 0.017, 0.0085, 80)); b.stitch((t) => { const q = head(0.03 + t * 0.94); return L(q[0], roofY(q[0], q[2] - 0.022) - 0.0012, q[2] - 0.022); }, 96, 0.0008, 0.005, 'yarn');
    b.add('trim', roll(rear, 0.016, 0.009, 60));
    for (const s of [1, -1]) { b.add('trim', roll(side(s), 0.013, 0.0095, 90)); b.add('chrome', tube(Array.from({ length: 24 }, (_, i): P3 => { const q = side(s)(0.03 + i / 23 * 0.62); return L(q[0] - s * 0.0155, q[1] - 0.0052, q[2]); }), 0.0016, 90)); }
    // Козырьки: мягкие панели на хромовых осях, лежат вдоль потолка
    const tilt = (x: number, z: number) => { const e = 0.02, n = new THREE.Vector3((roofY(x + e, z) - roofY(x - e, z)) / (2 * e), -1, (roofY(x, z + e) - roofY(x, z - e)) / (2 * e)).normalize(), X = new THREE.Vector3(1, 0, 0).addScaledVector(n, -n.x).normalize(); return new THREE.Matrix4().makeBasis(X, n, new THREE.Vector3().crossVectors(X, n)); }; // Y смотрит вниз, в салон
    for (const s of [1, -1]) {
      const x = s * 0.302, z = 0.405, M = tilt(x, z).setPosition(...L(x, roofY(x, z) - 0.018, z)), w = 0.32, d = 0.118, q = 0.026;
      const top = (h: number) => surf(48, 22, (u, v) => { const a = u * Math.PI * 2, k = Math.min(1, v * 1.02), cx = Math.cos(a), cz = Math.sin(a), n = 7, l = (Math.abs(cx) ** n + Math.abs(cz) ** n) ** (-1 / n), t = Math.min(1, v); return [cx * l * w / 2 * k, h * (1 - t ** 5) + h * 0.12 * (1 - t * t), cz * l * d / 2 * k]; }, 9);
      b.add('visor', top(0.0085), 0, 0, 0, M); b.add('visor', top(-0.0065), 0, 0, 0, M);
      const edge = rrect(w - 0.004, d - 0.004, q).map(([a, c]): P3 => [a, 0, c]); const cp = new THREE.CurvePath<THREE.Vector3>(); edge.map((v) => new THREE.Vector3(...v)).forEach((v, i, l) => cp.add(new THREE.LineCurve3(v, l[(i + 1) % l.length]))); b.add('tan', pipe(cp, 200, 0.0027, 8, true), 0, 0, 0, M);
      const line = rrect(w - 0.03, d - 0.03, q * 0.6), P = new THREE.Vector3(), cl = new THREE.CurvePath<THREE.Vector3>(); line.map(([a, c]) => new THREE.Vector3(a, 0.0093, c)).forEach((v, i, l) => cl.add(new THREE.LineCurve3(v, l[(i + 1) % l.length]))); b.stitch((t) => { P.copy(cl.getPointAt(Math.min(t, 0.9999))).applyMatrix4(M); return [P.x, P.y, P.z]; }, 88, 0.0008, 0.0048);
      // Ось у лобового, снаружи поворотная опора, у зеркала защёлка
      const rod = (a: number, h = 0.004): P3 => new THREE.Vector3(a, h, -0.0635).applyMatrix4(M).toArray() as P3; b.add('chrome', tube([rod(-0.176), rod(0), rod(0.176)], 0.0034, 12));
      for (const [a, big] of [[s * 0.176, 1], [-s * 0.176, 0]]) { b.add('chrome', big ? drum(0.0115, 0.0135, 0.012, 24) : box(0.012, 0.014, 0.02, 0.004), a, -0.0015, -0.0635, M); if (big) b.add('steel', drum(0.0034, 0.0034, 0.003, 6), a, 0.0055, -0.0635, M); }
    }
    // Плафон в середине и маленькая лампа с выключателем за зеркалом
    const dome = (z: number, r: number) => { const M = tilt(0, z).setPosition(...L(0, Y(0, z), z)); b.add('chrome', torus(r, r * 0.15, 12, 48).rotateX(Math.PI / 2), 0, 0.003, 0, M); b.add('chrome', drum(r * 1.02, r * 1.12, 0.006, 40), 0, 0.001, 0, M); b.add('lens', new THREE.SphereGeometry(r * 0.96, 32, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.32, 1), 0, 0.003, 0, M); return M; };
    dome(-0.23, 0.05); const M = dome(0.375, 0.021); b.add('black', box(0.012, 0.007, 0.006, 0.002), 0, 0.003, -0.034, M); b.add('chrome', box(0.02, 0.004, 0.012, 0.0018), 0, 0.001, -0.034, M);
    // Кожаные ручки над дверями и крючки для одежды
    for (const s of [1, -1]) for (const c of s > 0 ? [-0.62] : [0.02, -0.62]) {
      const H = (z: number, x = 0.572) => roofY(x, z), a = c + 0.085, e = c - 0.085; const mid: P3[] = [[0.566, 0, a], [0.56, 0.026, a - 0.03], [0.558, 0.031, c], [0.56, 0.026, e + 0.03], [0.566, 0, e]].map(([x, d, z]) => L(s * x, H(z, x) - 0.004 - d, z));
      const cv = new THREE.CatmullRomCurve3(mid.map((v) => new THREE.Vector3(...v))), P = new THREE.Vector3(); b.add('tan', surf(40, 12, (u, v) => { cv.getPoint(u, P); const k = v * Math.PI * 2; return [P.x + Math.cos(k) * 0.0095, P.y + Math.sin(k) * 0.0045, P.z]; }, 9)); b.stitch((t) => { cv.getPoint(0.14 + t * 0.72, P); return [P.x - s * 0.0055, P.y - 0.0042, P.z]; }, 22, 0.0007, 0.0042);
      for (const z of [a, e]) { b.add('chrome', box(0.026, 0.009, 0.03, 0.004), ...L(s * 0.567, H(z, 0.567) - 0.005, z)); b.add('steel', drum(0.004, 0.004, 0.003, 12), ...L(s * 0.567, H(z, 0.567) - 0.0105, z)); }
    }
  }

  /** Передние стойки: накладка ровно по ширине кузовной стойки, вверху расширяется и уходит в потолок */
  private pillars(b: Build) {
    const V = (p: P3[]) => new THREE.CatmullRomCurve3(p.map((q) => new THREE.Vector3(...q).sub(OFF)), false, 'centripetal');
    const front = V([[0.763, 0.93, 0.875], [0.743, 0.985, 0.812], [0.676, 1.15, 0.615], [0.612, 1.302, 0.44], [0.6, 1.326, 0.34]]), back = V([[0.79, 0.93, 0.785], [0.772, 0.985, 0.725], [0.703, 1.15, 0.54], [0.655, 1.272, 0.385], [0.645, 1.31, 0.25]]);
    const p = new THREE.Vector3(), q = new THREE.Vector3(), t = new THREE.Vector3(), n = new THREE.Vector3();
    const at = (s: number, u: number, v: number, lift = 0): P3 => { front.getPoint(u, p); back.getPoint(u, q); front.getTangent(u, t); n.subVectors(q, p).cross(t).normalize(); if (n.x > 0) n.negate(); p.lerp(q, v).addScaledVector(n, 0.014 * Math.max(0, 1 - Math.abs(2 * v - 1) ** 3) + lift); return [s * p.x, p.y, p.z]; };
    for (const s of [1, -1]) { b.add('trim', surf(48, 14, (u, v) => at(s, u, v), 7)); b.stitch((k) => at(s, 0.1 + k * 0.68, 0.84, 0.0006), 46, 0.0009, 0.0055); }
  }

}
/** Высота потолка по замерам кузова: строки по z, столбцы по |x|; между точками плавная кривая. Оси кузова, без OFF */
const RX = [0, 0.15, 0.3, 0.45, 0.55, 0.61], RZ = [-1.1, -1, -0.8, -0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.5, 0.6];
const RH = [[1.303, 1.3, 1.293, 1.268, 1.2, 1.145], [1.316, 1.313, 1.307, 1.28, 1.222, 1.168], [1.333, 1.329, 1.323, 1.3, 1.257, 1.208], [1.349, 1.345, 1.339, 1.318, 1.301, 1.26], [1.359, 1.354, 1.347, 1.329, 1.313, 1.287], [1.365, 1.36, 1.353, 1.335, 1.32, 1.298], [1.367, 1.362, 1.354, 1.337, 1.322, 1.3], [1.363, 1.359, 1.353, 1.337, 1.323, 1.303], [1.346, 1.344, 1.339, 1.328, 1.318, 1.307], [1.334, 1.333, 1.329, 1.322, 1.312, 1.302], [1.322, 1.321, 1.317, 1.309, 1.301, 1.291]];
export const herm = (X: number[], Yv: (i: number) => number, x: number) => { const n = X.length; let i = 0; while (i < n - 2 && x > X[i + 1]) i++; const S = (k: number) => (Yv(k + 1) - Yv(k)) / (X[k + 1] - X[k]), T = (k: number) => (k === 0 ? (X[0] === 0 ? 0 : S(0)) : k === n - 1 ? S(n - 2) : (S(k - 1) + S(k)) / 2), h = X[i + 1] - X[i], t = clamp((x - X[i]) / h, 0, 1), a = t * t, c = a * t; return (2 * c - 3 * a + 1) * Yv(i) + (c - 2 * a + t) * h * T(i) + (3 * a - 2 * c) * Yv(i + 1) + (c - a) * h * T(i + 1); };
const roofY = (x: number, z: number) => herm(RZ, (j) => herm(RX, (i) => RH[j][i], Math.abs(x)), z) - 0.003;
/** Верхний край лобового стекла: докуда тянется потолок */
const EX = [0, 0.15, 0.3, 0.45, 0.55, 0.61], EZ = [0.559, 0.556, 0.544, 0.51, 0.46, 0.405], roofZ = (x: number) => herm(EX, (i) => EZ[i], Math.abs(x));
/** Лицевая панель наклонена: верх дальше от водителя */
/** Нижняя кромка лобового стекла по замерам кузова: z от |x|, в осях салона */
const GLASS: P2[] = [[0, 0.97], [0.17, 0.97], [0.35, 0.96], [0.52, 0.94], [0.66, 0.9], [0.75, 0.82]], SIDE = 1.052;
const glassZ = (x: number) => { const a = Math.min(Math.abs(x), 0.7499), i = GLASS.findIndex((g) => g[0] > a), [x0, z0] = GLASS[i - 1], [x1, z1] = GLASS[i]; return lerp(z0, z1, (a - x0) / (x1 - x0)) - OFF.z; };
const faceZ = (y: number) => 0.452 + (y - 0.77) * 0.24;
/** Матрица «X вправо для водителя, Y вверх, Z на водителя» с наклоном */
export const TILT = (sin: number, x: number, y: number, z: number) => { const c = Math.sqrt(1 - sin * sin); return new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, c, sin), new THREE.Vector3(0, sin, -c)).setPosition(x, y, z); };
const FACE = (x: number) => TILT(0.2334, x, 0.77, 0.452);
const WQ = new THREE.Quaternion().setFromRotationMatrix(TILT(0.37, 0, 0, 0)), ZQ = new THREE.Quaternion(), ZA = new THREE.Vector3(0, 0, 1);
