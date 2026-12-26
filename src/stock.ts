// Заводские мелочи, которых не хватало моделям: решётка с ноздрями, эмблемы, стойки антикрыла, трубы, сиденья за стеклом.
// Всё ставится один раз на свою машину и живёт на своей детали: оторвётся капот — улетит и эмблема.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { V } from './kit.ts';

/* ---------- разбор готовой модели ---------- */
interface Rule { part: string; mat: string; /** новое имя материала, null — убрать совсем */ to: string | null; /** какие отдельные куски: габарит и число треугольников */ piece?: (b: THREE.Box3, n: number) => boolean; /** какие треугольники: середина и верхняя точка */ tri?: (c: THREE.Vector3, top: number) => boolean }
const RULES: Record<string, Rule[]> = {
  car2: [
    { part: 'body', mat: 'm10', to: null }, { part: 'body', mat: 'm9', to: null }, // сплошные жалюзи вместо ноздрей
    { part: 'body', mat: 'm1', to: null, piece: (b) => b.max.y < 0.36 && b.max.z < -1.2 && b.min.z < -2.05 && b.min.x > 0.05 && b.max.x < 0.62 }, // труба, торчащая вбок
  ],
  car3: [
    { part: 'bumper_front', mat: 'paint', to: 'black', piece: (_, n) => n < 1000 }, { part: 'bumper_front', mat: 'paint', to: 'black', tri: (c, top) => top < 0.142 && c.z > 1.45 }, // рёбра решёток и сплиттер
    { part: 'bumper_rear', mat: 'paint', to: 'black', piece: (_, n) => n < 1000 },
    { part: 'body', mat: 'paint', to: null, piece: (b, n) => n <= 6 && b.min.y > 1 && b.max.z < -1.45 }, // обрубки стоек антикрыла
  ],
  car4: [{ part: 'body', mat: 'interior', to: null, piece: (b) => b.max.z < 0.2 && b.min.z > -0.6 }],
  car5: [
    { part: 'top', mat: 'm6', to: null, piece: (b) => b.min.x > 0.6 }, { part: 'top', mat: 'm6', to: 'cap', piece: (b) => b.max.x < -0.6 }, // лючок бака у настоящей машины только справа
    { part: 'body', mat: 'm1', to: 'gloss', piece: (b, n) => n < 40 && b.max.y > 0.7 && b.max.y - b.min.y > 0.3 }, // боковые лопасти
    { part: 'top', mat: 'm6', to: 'engine' }, { part: 'body', mat: 'm1', to: null, piece: (b, n) => n > 1000 && b.max.z < -1.8 }, // сетка между фонарями в модели смята по краям, вместо неё своя
    { part: 'body', mat: 'interior', to: null, piece: (b) => b.max.z < 0.45 && b.min.z > -0.35 },
  ],
};
/** Разделяет слитые куски модели: одни убирает, другим даёт свой материал. Один раз при загрузке */
export function recut(model: THREE.Object3D, id: string) {
  const rules = RULES[id]; if (!rules) return; model.updateMatrixWorld(true); const v = new THREE.Vector3(), mats = new Map<string, THREE.Material>();
  for (const r of rules) for (const part of model.children.filter((c) => c.name === r.part)) {
    const list: THREE.Mesh[] = []; part.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && (m.material as THREE.Material).name === r.mat) list.push(m); });
    for (const m of list) {
      const g = m.geometry, p = g.attributes.position, ix = g.index!, at = Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld)), hit: number[] = [], keep: number[] = [];
      let ok: (i: number) => boolean = () => true;
      if (r.piece) {
        const seen = new Map<string, number>(), root: number[] = [], id = at.map((q) => { const k = q.toArray().map((c) => Math.round(c * 2000)).join(); let j = seen.get(k); if (j === undefined) { seen.set(k, (j = root.length)); root.push(j); } return j; }), find = (k: number) => { while (root[k] !== k) k = root[k] = root[root[k]]; return k; };
        for (let i = 0; i < ix.count; i += 3) { root[find(id[ix.getX(i)])] = find(id[ix.getX(i + 1)]); root[find(id[ix.getX(i + 1)])] = find(id[ix.getX(i + 2)]); }
        const box = new Map<number, { b: THREE.Box3; n: number }>(); for (let i = 0; i < ix.count; i++) { const k = find(id[ix.getX(i)]), e = box.get(k) ?? { b: new THREE.Box3(), n: 0 }; e.n += 1 / 3; e.b.expandByPoint(at[ix.getX(i)]); box.set(k, e); }
        const yes = new Set([...box].filter(([, e]) => r.piece!(e.b, Math.round(e.n))).map(([k]) => k)); ok = (i) => yes.has(find(id[ix.getX(i)]));
      } else if (r.tri) ok = (i) => { const [a, b, c] = [0, 1, 2].map((k) => at[ix.getX(i + k)]); return r.tri!(v.copy(a).add(b).add(c).divideScalar(3), Math.max(a.y, b.y, c.y)); };
      for (let i = 0; i < ix.count; i += 3) (ok(i) ? hit : keep).push(ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)); if (!hit.length) continue;
      if (keep.length) { m.geometry = g.clone(); m.geometry.setIndex(keep); } else m.visible = false;
      if (r.to) { let q = mats.get(r.to); if (!q) { q = (m.material as THREE.Material).clone(); q.name = r.to; mats.set(r.to, q); } const c = g.clone(); c.setIndex(hit); const o = new THREE.Mesh(c, q); o.name = m.name + '_' + r.to; o.position.copy(m.position); o.quaternion.copy(m.quaternion); o.scale.copy(m.scale); m.parent!.add(o); }
      if (!keep.length) m.removeFromParent();
    }
  }
}

/* ---------- свои детали ---------- */
const std = (color: number, metalness: number, roughness: number, more: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, metalness, roughness, ...more });
type Mat = 'chrome' | 'slat' | 'black' | 'pit' | 'face' | 'seat' | 'trim';
export interface Bit { part: string; geo: THREE.BufferGeometry; mat: THREE.Material; /** прячется вместе с заводским крылом или трубами */ with?: 'wing' | 'pipe' }
/** Эмблемы игры, а не настоящих марок: кирпичи, оса, корона, комета */
const ART: Record<string, (x: CanvasRenderingContext2D) => void> = {
  car2: (x) => { x.fillStyle = '#7d1712'; x.fillRect(0, 0, 128, 128); x.strokeStyle = '#e2ddd2'; x.lineWidth = 5; for (let r = 0; r < 5; r++) { const y = 14 + r * 25; x.beginPath(); x.moveTo(0, y); x.lineTo(128, y); x.stroke(); for (let k = 0; k < 4; k++) { const q = k * 44 + (r % 2 ? 0 : 22) - 2; x.beginPath(); x.moveTo(q, y); x.lineTo(q, y + 25); x.stroke(); } } },
  car3: (x) => { x.fillStyle = '#e8a90c'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#0c0c0d'; for (const [y, h] of [[50, 13], [74, 12], [96, 10]]) { x.beginPath(); x.moveTo(20, y); x.quadraticCurveTo(64, y + 16, 108, y); x.lineTo(104, y + h); x.quadraticCurveTo(64, y + h + 16, 24, y + h); x.fill(); } x.beginPath(); x.arc(64, 30, 15, 0, 7); x.fill(); },
  car4: (x) => { x.fillStyle = '#0b0c0f'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#d7dade'; x.beginPath(); x.moveTo(28, 88); x.lineTo(22, 44); x.lineTo(46, 62); x.lineTo(64, 32); x.lineTo(82, 62); x.lineTo(106, 44); x.lineTo(100, 88); x.fill(); x.fillRect(30, 93, 68, 8); },
  car5: (x) => { x.fillStyle = '#0b0c0f'; x.fillRect(0, 0, 128, 128); const g = x.createLinearGradient(20, 100, 90, 44); g.addColorStop(0, 'rgba(215,220,226,0)'); g.addColorStop(1, '#e4e7ea'); x.fillStyle = g; x.beginPath(); x.moveTo(6, 116); x.lineTo(62, 28); x.lineTo(104, 66); x.fill(); x.fillStyle = '#ffffff'; x.beginPath(); x.arc(82, 46, 28, 0, 7); x.fill(); },
};
const made = new Map<string, Bit[]>(), cache = new Map<string, THREE.Material>();
const mat = (id: string, k: Mat): THREE.Material => {
  const key = k === 'face' || k === 'seat' ? id + k : k, old = cache.get(key); if (old) return old; let m: THREE.Material;
  if (k === 'face') { const c = document.createElement('canvas'); c.width = c.height = 128; ART[id](c.getContext('2d')!); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; m = std(0xffffff, 0.2, 0.18, { map: t }); }
  else m = k === 'chrome' ? std(0xc4c7ca, 1, 0.12) : k === 'black' ? std(0x0a0a0b, 0, 0.3, { side: THREE.DoubleSide }) : k === 'pit' ? std(0x020202, 0, 1) : k === 'slat' ? std(0x5c5e62, 0.3, 0.35) : k === 'trim' ? std(0x101012, 0, 0.55) : std(id === 'car4' ? 0x8f9296 : 0x1b1b1e, 0, 0.62);
  if (k === 'seat') m.name = 'interior'; cache.set(key, m); return m;
};
/** Круглая эмблема: хромовый ободок и чуть выпуклая картинка */
const badge = (id: string, part: string, [x, y, z]: V, [nx, ny, nz]: V, r: number, up = 0.004): Bit[] => {
  const n = new THREE.Vector3(nx, ny, nz).normalize(), right = new THREE.Vector3(0, 1, 0).cross(n).normalize(), M = new THREE.Matrix4().makeBasis(right, new THREE.Vector3().crossVectors(n, right), n).setPosition(x + n.x * up, y + n.y * up, z + n.z * up);
  const face = new THREE.SphereGeometry(r * 3, 28, 6, 0, Math.PI * 2, 0, Math.asin(0.9 / 3)).rotateX(Math.PI / 2).translate(0, 0, -r * 3 * Math.cos(Math.asin(0.9 / 3)) + 0.001), p = face.attributes.position, uv = face.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) / r / 1.8, 0.5 + p.getY(i) / r / 1.8);
  const rim = new THREE.LatheGeometry([[r * 1.0, -0.012], [r * 1.02, 0], [r * 0.99, r * 0.07], [r * 0.93, r * 0.09], [r * 0.87, r * 0.04], [r * 0.85, -0.002]].map(([a, b]) => new THREE.Vector2(a, b)), 40).rotateX(Math.PI / 2);
  return [{ part, geo: face.applyMatrix4(M), mat: mat(id, 'face') }, { part, geo: rim.applyMatrix4(M), mat: mat(id, 'chrome') }];
};
const plain = (g: THREE.BufferGeometry) => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); return q; };
const join = (list: THREE.BufferGeometry[]) => mergeGeometries(list.map(plain));
const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const pillow = (w: number, h: number, d: number, r: number, x: number, y: number, z: number, tilt = 0) => new RoundedBoxGeometry(w, h, d, 3, r).rotateX(tilt).translate(x, y, z);
/** Прямоугольник со скруглёнными углами */
const round = (s: THREE.Path, w: number, h: number, r: number) => { s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.absarc(w - r, -h + r, r, -Math.PI / 2, 0, false); s.lineTo(w, h - r); s.absarc(w - r, h - r, r, 0, Math.PI / 2, false); s.lineTo(-w + r, h); s.absarc(-w + r, h - r, r, Math.PI / 2, Math.PI, false); s.lineTo(-w, -h + r); s.absarc(-w + r, -h + r, r, Math.PI, Math.PI * 1.5, false); return s; };
/** Сиденье: подушка и спинка с боковой поддержкой, подголовник */
const chair = (x: number, z: number, top: number) => { const h = top - 0.44; return [pillow(0.34, 0.13, 0.48, 0.05, x, 0.43, z + 0.26), pillow(0.09, 0.17, 0.46, 0.042, x - 0.19, 0.44, z + 0.25), pillow(0.09, 0.17, 0.46, 0.042, x + 0.19, 0.44, z + 0.25), pillow(0.32, h, 0.11, 0.05, x, 0.44 + h / 2, z - 0.02, -0.16), pillow(0.09, h * 0.86, 0.17, 0.042, x - 0.19, 0.44 + h * 0.46, z + 0.005, -0.16), pillow(0.09, h * 0.86, 0.17, 0.042, x + 0.19, 0.44 + h * 0.46, z + 0.005, -0.16), pillow(0.25, 0.15, 0.09, 0.04, x, top + 0.075, z - 0.09, -0.1)]; };
const helm = (x: number, y: number, z: number) => join([new THREE.TorusGeometry(0.18, 0.016, 8, 32), new THREE.CylinderGeometry(0.055, 0.055, 0.03, 20).rotateX(Math.PI / 2), box(0.33, 0.03, 0.014, 0, 0, 0), box(0.03, 0.17, 0.014, 0, -0.09, 0)].map((g) => plain(g)).map((g) => g.rotateX(0.38).translate(x, y, z)));

/** Соты по изогнутой панели: z(x) снят с кузова, рёбра — настоящие перегородки, поэтому сетка ровная до самого края */
const comb = (z: [number, number][], y0: number, y1: number, lean: number, pitch: number, wall: number, deep: number) => {
  const xs = Array.from({ length: 81 }, (_, i) => (z[z.length - 1][0] * i) / 80), Z = (x: number) => { let k = 1; while (k < z.length - 1 && z[k][0] < x) k++; const [a, p] = z[k - 1], [b, q] = z[k]; return p + ((q - p) * (x - a)) / (b - a); }, len = [0]; for (let i = 1; i < xs.length; i++) len.push(len[i - 1] + Math.hypot(xs[i] - xs[i - 1], Z(xs[i]) - Z(xs[i - 1])));
  const at = (u: number, y: number, d: number): V => { const a = Math.abs(u); let i = 1; while (i < 80 && len[i] < a) i++; const x = xs[i - 1] + ((xs[i] - xs[i - 1]) * (a - len[i - 1])) / (len[i] - len[i - 1]); return [Math.sign(u) * x, y, Z(x) + (y - y0) * lean - d]; };
  const R = pitch / Math.sqrt(3), L = len[80], pos: number[] = [], seen = new Set<string>(), quad = (a: V, b: V, c: V, d: V) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let j = -1; j * R * 1.5 < y1 - y0 + R; j++) for (let i = -Math.ceil(L / pitch) - 1; i <= Math.ceil(L / pitch) + 1; i++) for (let e = 0; e < 6; e++) {
    const cu = (i + (j & 1 ? 0.5 : 0)) * pitch, cy = y0 + j * R * 1.5, P = (k: number) => { const t = ((k + 0.5) * Math.PI) / 3; return [Math.max(-L, Math.min(L, cu + Math.cos(t) * R)), Math.max(y0, Math.min(y1, cy + Math.sin(t) * R))]; }, a = P(e), b = P(e + 1), l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-4) continue;
    const key = [a[0] + b[0], a[1] + b[1]].map((q) => Math.round(q * 2000)).join(); if (seen.has(key)) continue; seen.add(key); const nx = (-(b[1] - a[1]) / l) * wall / 2, ny = ((b[0] - a[0]) / l) * wall / 2, f = (p: number[], s: number, d: number) => at(p[0] + nx * s, p[1] + ny * s, d);
    quad(f(a, 1, deep), f(b, 1, deep), f(b, -1, deep), f(a, -1, deep)); quad(f(a, 1, 0), f(b, 1, 0), f(b, 1, deep), f(a, 1, deep)); quad(f(b, -1, 0), f(a, -1, 0), f(a, -1, deep), f(b, -1, deep));
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
};

export function stock(id: string): Bit[] {
  const old = made.get(id); if (old) return old; const out: Bit[] = []; made.set(id, out);
  const add = (part: string, k: Mat, list: THREE.BufferGeometry[], w?: Bit['with']) => out.push({ part, geo: join(list), mat: mat(id, k), with: w });
  if (id === 'car2') {
    const slat: THREE.BufferGeometry[] = [], ring: THREE.BufferGeometry[] = [];
    for (const s of [-1, 1]) {
      const o = round(new THREE.Shape(), 0.066, 0.083, 0.03) as THREE.Shape; o.holes.push(round(new THREE.Path(), 0.057, 0.074, 0.024));
      ring.push(new THREE.ExtrudeGeometry(o, { depth: 0.05, bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 3, curveSegments: 10 }).translate(s * 0.071, 0.642, 2.024)); for (let k = -4; k <= 4; k++) slat.push(box(0.0035, 0.148, 0.03, s * 0.071 + k * 0.0122, 0.642, 2.045));
    }
    add('body', 'chrome', ring); add('body', 'slat', slat); add('body', 'pit', [box(0.3, 0.185, 0.006, 0, 0.642, 2.012), box(1.34, 0.19, 0.004, 0, 0.642, 1.972)]);
    const tube = (x: number) => new THREE.LatheGeometry([[0.02, 0.32], [0.02, 0.008], [0.0225, 0], [0.026, 0.003], [0.026, 0.3], [0.018, 0.34], [0.018, 0.7]].map(([a, b]) => new THREE.Vector2(a, b)), 28).rotateX(Math.PI / 2).translate(x, 0.272, -2.085);
    add('body', 'chrome', [tube(0.285), tube(0.352)], 'pipe'); add('body', 'pit', [0.285, 0.352].map((x) => new THREE.CircleGeometry(0.0205, 20).rotateY(Math.PI).translate(x, 0.272, -2.01)), 'pipe');
    out.push(...badge(id, 'hood', [0, 0.788, 2.039], [0, 0.928, 0.373], 0.043, 0.001), ...badge(id, 'trunk', [0, 0.824, -2.091], [0, 0.336, -0.942], 0.043, 0.001));
  }
  if (id === 'car3') {
    const arm = new THREE.Shape(); arm.moveTo(-1.5, 1.12); arm.lineTo(-1.5, 1.163); arm.quadraticCurveTo(-1.63, 1.17, -1.8, 1.228); arm.lineTo(-1.935, 1.228); arm.quadraticCurveTo(-1.8, 1.18, -1.655, 1.1); arm.lineTo(-1.5, 1.12);
    add('trunk', 'black', [-1, 1].map((s) => new THREE.ExtrudeGeometry(arm, { depth: 0.012, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 1, curveSegments: 8 }).rotateY(-Math.PI / 2).translate(s * 0.34 + 0.006, 0, 0)), 'wing'); // форма задана в осях z, y
    add('body', 'pit', [-1, 1].map((s) => new THREE.CircleGeometry(0.063, 28).rotateY(Math.PI).translate(s * 0.245, 0.173, -2.09)), 'pipe');
    out.push(...badge(id, 'hood', [0, 0.608, 1.904], [0, 0.816, 0.579], 0.057, 0.004), ...badge(id, 'trunk', [0, 0.727, -2], [0, 0.186, -0.98], 0.048, 0.001));
  }
  if (id === 'car4') {
    out.push(...badge(id, 'bumper_front', [0, 0.625, 2.352], [0, 0.294, 0.956], 0.05, 0.02), ...badge(id, 'trunk', [0, 0.868, -2.339], [0, 0.05, -1], 0.036, 0.003));
    add('body', 'seat', [...chair(0.36, -0.42, 0.96), ...chair(-0.36, -0.42, 0.96), pillow(1.24, 0.16, 0.42, 0.06, 0, 0.44, -0.72), pillow(1.24, 0.5, 0.14, 0.06, 0, 0.7, -0.92, -0.2), pillow(0.24, 0.13, 0.08, 0.036, 0.36, 1, -1, -0.15), pillow(0.24, 0.13, 0.08, 0.036, -0.36, 1, -1, -0.15)]);
    const k = mat(id, 'trim').clone(); k.name = 'interior'; out.push({ part: 'body', geo: join([helm(0.36, 0.8, 0.38), pillow(1.4, 0.2, 0.42, 0.08, 0, 0.82, 0.74), pillow(0.24, 0.2, 0.9, 0.06, 0, 0.48, 0.05)]), mat: k });
  }
  if (id === 'car5') {
    add('body', 'black', [comb([[0, -2.092], [0.2, -2.083], [0.4, -2.055], [0.55, -2.02], [0.65, -1.99], [0.75, -1.953], [0.81, -1.914]], 0.53, 0.688, -0.13, 0.035, 0.0055, 0.016)]);
    out.push(...badge(id, 'hood', [0, 0.662, 2.058], [0, 0.914, 0.406], 0.044, 0.003), ...badge(id, 'body', [0, 0.768, -2.093], [0, 0.482, -0.876], 0.038, 0.003));
    add('body', 'seat', [...chair(0.36, -0.17, 0.87), ...chair(-0.36, -0.17, 0.87)]);
    const k = mat(id, 'trim').clone(); k.name = 'interior'; out.push({ part: 'body', geo: join([helm(0.36, 0.74, 0.62), pillow(1.4, 0.18, 0.4, 0.08, 0, 0.74, 0.96), pillow(0.24, 0.18, 0.9, 0.06, 0, 0.44, 0.3)]), mat: k });
  }
  return out;
}
