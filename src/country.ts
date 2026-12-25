import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ROAD_HALF } from './config.ts';
import { box, cyl, paintGeo, sway } from './city.ts';
import { clamp, lerp, makeRng } from './rng.ts';
import type { Road } from './road.ts';
import { asphaltN, asphaltR, canvas, extend, grassTexture, roadTexture, type Slot } from './surface.ts';

// Карта «За городом»: ровная трасса в отбойниках, вокруг поля, лес, деревни и холмы.
const CH = 40, ROWS = 11, FAR = 95; // длина куска, рядов вершин, где кончается ближнее поле (поле вдоль дороги — 80 м)
const PROF = [225, 170, 130, 104, 88, 70, 55, 42, 31, 23, 17, 13, 10.6, 8.6, ROAD_HALF]; // точки рельефа от края к дороге
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const join = (g: THREE.BufferGeometry[]) => mergeGeometries(g)!;

type Type = 'wheat' | 'corn' | 'sun' | 'hay' | 'plow' | 'meadow' | 'forest' | 'farm' | 'village';
/** Цвет поля (линейный) и сила рядков */
const GROUND: Record<Type, [number, number, number, number]> = {
  wheat: [0.42, 0.29, 0.09, 0.25], corn: [0.1, 0.17, 0.035, 0.75], sun: [0.3, 0.24, 0.03, 0.6], hay: [0.38, 0.3, 0.13, 0.4], plow: [0.13, 0.085, 0.05, 0.8],
  meadow: [0.12, 0.19, 0.045, 0], forest: [0.045, 0.06, 0.02, 0], farm: [0.13, 0.18, 0.05, 0], village: [0.12, 0.18, 0.05, 0],
};

/* ---------- текстуры ---------- */
/** Два дерева для дали: слева лиственное, справа ель */
export function treeTexture() {
  const r = makeRng(41);
  return canvas(1024, 512, (c) => {
    c.fillStyle = '#3d3226'; c.fillRect(247, 360, 18, 152); c.fillRect(761, 430, 14, 82);
    for (let i = 0; i < 2600; i++) { // крона из мазков: снизу темнее, сверху и слева светлее
      const [bx, by, br] = [[256, 190, 150], [160, 260, 105], [350, 255, 110], [225, 110, 95], [300, 320, 90]][i % 5], a = r() * 6.283, q = Math.sqrt(r()) * br, x = bx + Math.cos(a) * q, y = by + Math.sin(a) * q * 0.92, l = 11 + (1 - y / 440) * 17 + (Math.cos(a) < 0 ? 3 : 0) + r() * 8;
      c.fillStyle = `hsl(${76 + r() * 26},${30 + r() * 16}%,${l}%)`; c.beginPath(); c.ellipse(x, y, 5 + r() * 9, 3 + r() * 5, r() * 3, 0, 7); c.fill();
    }
    for (let i = 0; i < 46; i++) { // еловые лапы ярусами
      const t = i / 45, y = 18 + t * 440, w = 10 + t * 150 * (0.86 + 0.14 * Math.sin(i * 2.4));
      for (let k = 0; k < 34; k++) { const e = (r() * 2 - 1) * w, l = 8 + (1 - t) * 6 + r() * 11 + (e < 0 ? 3 : 0); c.strokeStyle = `hsl(${104 + r() * 34},${24 + r() * 16}%,${l * 1.55}%)`; c.lineWidth = 2.4 + r() * 2.6; c.beginPath(); c.moveTo(768 + e * 0.6, y); c.lineTo(768 + e, y + 9 + Math.abs(e) * 0.2 + r() * 13); c.stroke(); }
    }
  }, false);
}
/** Полоса растений: стебли снизу вверх. Рисунок повторяется по горизонтали */
function plants(seed: number, draw: (c: CanvasRenderingContext2D, x: number, r: () => number) => void, n: number) {
  const r = makeRng(seed); const t = canvas(512, 256, (c) => { c.lineCap = 'round'; for (let i = 0; i < n; i++) { const x = r() * 512, st = r.bind(null); c.save(); draw(c, x, st); c.restore(); } }); t.wrapT = THREE.ClampToEdgeWrapping; return t;
}
const stem = (c: CanvasRenderingContext2D, x: number, top: number, lean: number, w: number, col: string) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x, 258); c.quadraticCurveTo(x, (top + 256) / 2, x + lean, top); c.stroke(); };
const wheatT = () => plants(71, (c, x, r) => { const y = 30 + r() * 70, l = (r() - 0.5) * 34, k = 36 + r() * 22; stem(c, x, y, l, 2.2, `hsl(40,48%,${k}%)`); c.fillStyle = `hsl(${36 + r() * 8},${56 + r() * 12}%,${k + 8}%)`; c.translate(x + l, y); c.rotate(l * 0.02); c.beginPath(); c.ellipse(0, -10, 4.6, 19, 0, 0, 7); c.fill(); }, 420);
const cornT = () => plants(72, (c, x, r) => { const y = 14 + r() * 50, k = 17 + r() * 13; stem(c, x, y, (r() - 0.5) * 10, 5, `hsl(82,36%,${k}%)`); for (let i = 0; i < 7; i++) { const q = lerp(y + 10, 235, i / 6), s = i % 2 ? 1 : -1; c.strokeStyle = `hsl(${84 + r() * 16},${38 + r() * 12}%,${k + r() * 9}%)`; c.lineWidth = 6; c.beginPath(); c.moveTo(x, q); c.quadraticCurveTo(x + s * 22, q - 30, x + s * (38 + r() * 14), q + 6); c.stroke(); } c.fillStyle = '#b79a55'; c.fillRect(x - 2, y - 14, 4, 18); }, 34);
const sunT = () => plants(73, (c, x, r) => { const y = 38 + r() * 46, k = 20 + r() * 10; stem(c, x, y, 0, 4.5, `hsl(88,34%,${k}%)`); for (let i = 0; i < 5; i++) { c.fillStyle = `hsl(92,36%,${k + r() * 8}%)`; c.beginPath(); c.ellipse(x + (i % 2 ? 17 : -17), lerp(y + 45, 225, i / 4), 19, 9, i % 2 ? 0.4 : -0.4, 0, 7); c.fill(); } c.translate(x, y); c.fillStyle = '#e8a91a'; for (let i = 0; i < 14; i++) { c.rotate(0.449); c.beginPath(); c.ellipse(0, -18, 5, 11, 0, 0, 7); c.fill(); } c.fillStyle = '#3a2413'; c.beginPath(); c.arc(0, 0, 12, 0, 7); c.fill(); }, 30);
const tuftT = () => plants(74, (c, _, r) => { const e = (r() + r() + r()) / 1.5 - 1, x = 256 + e * 190, y = 40 + Math.abs(e) * 170 + r() * 70; stem(c, x, y, e * 60 + (r() - 0.5) * 50, 2 + r() * 2, `hsl(${62 + r() * 34},${30 + r() * 20}%,${28 + r() * 24}%)`); if (r() < 0.07) { c.fillStyle = ['#e8e6da', '#d9b72e', '#7f74c4', '#c8402f'][Math.floor(r() * 4)]; c.beginPath(); c.arc(x, y, 6, 0, 7); c.fill(); } }, 230);

/* ---------- предметы ---------- */
interface Tree { trunk: THREE.BufferGeometry; crown: THREE.BufferGeometry; leaf: THREE.Material }
export interface Inst { kind: string; mesh: THREE.InstancedMesh }

/** Плоскости крест-накрест; u0..u1 — кусок текстуры. Нормали вверх, чтобы карточки освещались одинаково */
export function cross(w: number, h: number, n: number, u0 = 0, u1 = 1) {
  const out = Array.from({ length: n }, (_, i) => { const g = new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0).rotateY((i * Math.PI) / n), uv = g.attributes.uv, nor = g.attributes.normal; for (let k = 0; k < uv.count; k++) { uv.setX(k, lerp(u0, u1, uv.getX(k))); nor.setXYZ(k, g.attributes.position.getX(k) / w, 0.8, g.attributes.position.getZ(k) / w); } return g; });
  return join(out);
}
/** Клок поля 10 × 8 м: ряды поперёк и вдоль дороги */
function crop(h: number, rep: number) {
  const out: THREE.BufferGeometry[] = [], add = (g: THREE.BufferGeometry, k: number) => { const uv = g.attributes.uv, n = g.attributes.normal, c: number[] = []; for (let i = 0; i < uv.count; i++) { const v = uv.getY(i); uv.setX(i, uv.getX(i) * rep * k + out.length * 0.37); n.setXYZ(i, 0, 1, 0); const q = 0.42 + 0.7 * v; c.push(q, q, q); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); out.push(g); };
  for (let i = 0; i < 8; i++) add(new THREE.PlaneGeometry(8, h).translate(0, h / 2, -4.4 + i * 1.25), 0.8);
  for (let i = 0; i < 4; i++) add(new THREE.PlaneGeometry(10, h).rotateY(Math.PI / 2).translate(-3.9 + i * 1.6, h / 2, 0), 1);
  return join(out);
}
/** Двускатная крыша: призма вдоль оси x */
function roof(w: number, d: number, h: number, y: number, c: number) { return paintGeo(new THREE.ExtrudeGeometry(new THREE.Shape([[-d / 2, 0], [0, h], [d / 2, 0], [d / 2, -0.18], [0, h - 0.2], [-d / 2, -0.18]].map(([a, b]) => new THREE.Vector2(a, b))), { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(Math.PI / 2).translate(0, y, 0), c); }
const gable = (w: number, d: number, h: number, y: number, c: number) => paintGeo(new THREE.ExtrudeGeometry(new THREE.Shape([[-d / 2, 0], [0, h], [d / 2, 0]].map(([a, b]) => new THREE.Vector2(a, b))), { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(Math.PI / 2).translate(0, y, 0), c);
const windowGeo = (x: number, y: number, z: number, side = false) => side ? [box(0.1, 1.35, 1.15, x, y, z, 0xf1eee4), box(0.14, 1.1, 0.42, x, y, z - 0.25, 0x27353f), box(0.14, 1.1, 0.42, x, y, z + 0.25, 0x27353f)] : [box(1.15, 1.35, 0.1, x, y, z, 0xf1eee4), box(0.42, 1.1, 0.14, x - 0.25, y, z, 0x27353f), box(0.42, 1.1, 0.14, x + 0.25, y, z, 0x27353f)];
export function house(wall: number, top: number, logs: boolean) {
  const W = 9, D = 7, out = [box(W + 0.3, 1.6, D + 0.3, 0, -0.4, 0, 0x77716a), box(W, 2.9, D, 0, 1.85, 0, wall), gable(W - 0.05, D, 2.7, 3.3, wall), roof(W + 1, D + 1.3, 3.15, 3.02, top), box(0.75, 2.2, 0.75, 2.2, 5.6, -0.9, 0x8a4f3c), box(0.95, 0.14, 0.95, 2.2, 6.7, -0.9, 0x4a4440)];
  for (const x of [-2.9, 2.9]) out.push(...windowGeo(x, 2, D / 2)); out.push(...windowGeo(-0.9, 2, -D / 2)); for (const s of [-1, 1]) out.push(...windowGeo((s * W) / 2, 2, -1.4, true), ...windowGeo((s * W) / 2, 2, 1.6, true), ...windowGeo((s * W) / 2, 4.5, 0, true));
  out.push(box(1, 2.1, 0.12, 0, 1.45, D / 2 + 0.02, 0x5a3a26), box(2.6, 0.22, 1.7, 0, 0.3, D / 2 + 0.8, 0x8b7a63), paintGeo(new THREE.BoxGeometry(3, 0.1, 2).rotateX(0.24).translate(0, 2.95, D / 2 + 0.85), top)); for (const x of [-1.2, 1.2]) out.push(box(0.12, 2.5, 0.12, x, 1.6, D / 2 + 1.5, 0xe9e4d6));
  if (logs) for (let y = 0.75; y < 3.2; y += 0.36) out.push(box(W + 0.12, 0.05, D + 0.12, 0, y, 0, 0x4b3322));
  return join(out);
}
function barn() {
  const red = 0x8a2f25, wh = 0xe8e2d4, out = [box(12, 5, 16, 0, 2, 0, red), box(4.2, 4.2, 0.12, 0, 2, 8.02, 0x64201a)];
  const pr: [number, number][] = [[-6, 4.5], [-4.6, 7.4], [0, 9.4], [4.6, 7.4], [6, 4.5]], sh = (p: [number, number][], z: number, d: number, c: number) => paintGeo(new THREE.ExtrudeGeometry(new THREE.Shape(p.map((q) => new THREE.Vector2(...q))), { depth: d, bevelEnabled: false }).translate(0, 0, z), c);
  out.push(sh(pr, -8, 16, red), sh([[-6.5, 4.2], [-4.9, 7.6], [0, 9.8], [4.9, 7.6], [6.5, 4.2], [6.1, 4.2], [4.6, 7.4], [0, 9.45], [-4.6, 7.4], [-6.1, 4.2]], -8.6, 17.2, 0x59606a));
  for (const x of [-2.1, 0, 2.1]) out.push(box(0.2, 4.2, 0.1, x, 2, 8.12, wh)); for (const y of [0, 4.1]) out.push(box(4.4, 0.2, 0.1, 0, y, 8.12, wh));
  for (const s of [-1, 1]) out.push(paintGeo(new THREE.BoxGeometry(0.16, 4.5, 0.08).rotateZ(s * 0.46).translate(s * 1.05, 2.05, 8.14), wh)); out.push(box(1.5, 1.5, 0.1, 0, 6.8, 8.04, wh), box(1.15, 1.15, 0.12, 0, 6.8, 8.06, 0x2a1d18));
  for (const s of [-1, 1]) for (const z of [-5, 0, 5]) out.push(...windowGeo(s * 6, 2.6, z, true)); return join(out);
}
function cow() {
  const w = 0xece7dc, b = 0x1f1c1b, out = [paintGeo(new THREE.SphereGeometry(0.5, 12, 8).scale(0.78, 0.86, 1.7).translate(0, 1.02, 0), w), paintGeo(new THREE.SphereGeometry(0.4, 9, 7).scale(0.98, 0.8, 0.95).translate(0.06, 1.16, -0.3), b), paintGeo(new THREE.SphereGeometry(0.34, 9, 7).scale(1.05, 0.9, 0.9).translate(-0.1, 1.12, 0.4), b)];
  out.push(paintGeo(new THREE.CylinderGeometry(0.17, 0.28, 0.6, 8).rotateX(1.15).translate(0, 1.18, 0.95), b), paintGeo(new THREE.BoxGeometry(0.27, 0.3, 0.52).rotateX(0.35).translate(0, 1.24, 1.32), b), box(0.25, 0.18, 0.12, 0, 1.13, 1.57, 0xc99a8c), box(0.62, 0.07, 0.13, 0, 1.38, 1.14, b));
  for (const x of [-0.24, 0.24]) for (const z of [-0.58, 0.55]) out.push(cyl(0.09, 0.07, 0.75, x, 0.37, z, z > 0 ? w : b, 6)); out.push(paintGeo(new THREE.SphereGeometry(0.17, 7, 5).translate(0, 0.68, -0.4), 0xd9a79a), cyl(0.025, 0.04, 0.75, 0, 0.92, -0.86, b, 4)); return join(out);
}
export function railGeo() {
  const y = [0.44, 0.5, 0.56, 0.61, 0.66, 0.72, 0.78], x = [0, -0.055, -0.055, 0, -0.055, -0.055, 0], p: number[] = [];
  for (let i = 0; i < 6; i++) { const a = [x[i], y[i], -2.06], b = [x[i], y[i], 2.06], c = [x[i + 1], y[i + 1], 2.06], d = [x[i + 1], y[i + 1], -2.06]; p.push(...a, ...b, ...c, ...a, ...c, ...d, ...a, ...c, ...b, ...a, ...d, ...c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((p.length / 3) * 2), 2)); g.computeVertexNormals();
  return join([paintGeo(g, 0xaab0b4), box(0.09, 0.95, 0.14, 0.09, 0.28, 0, 0x868c90), box(0.02, 0.08, 0.12, -0.05, 0.84, 0, 0xd8892a)]);
}
/** Путепровод над трассой с насыпями по бокам */
function overpass() {
  const con = 0xa3a19b, out = [box(150, 0.9, 11, 0, 6.6, 0, con), ...[-5.4, 5.4].flatMap((z) => [box(150, 0.75, 0.25, 0, 7.35, z, 0xb9b7b0), box(150, 0.07, 0.07, 0, 8, z, 0x7d8388)])];
  for (const s of [-1, 1]) { out.push(box(1, 1, 11.4, s * 9.2, 5.9, 0, 0x8f8d88)); for (const z of [-3.6, 0, 3.6]) out.push(cyl(0.5, 0.5, 6.6, s * 9.2, 2.8, z, con, 14)); const g = new THREE.ExtrudeGeometry(new THREE.Shape([[12.5, -2], [18, 6.15], [75, 6.9], [118, -2]].map(([a, b]) => new THREE.Vector2(s * a, b))), { depth: 2, bevelEnabled: false }).translate(0, 0, -1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * lerp(17, 5.8, clamp((p.getY(i) + 2) / 8.2, 0, 1))); g.computeVertexNormals(); out.push(paintGeo(g, 0x66703c, 0.1)); } // откосы насыпи
  return join(out);
}
function station() {
  const wh = 0xeceae4, rd = 0xc8352b, out = [box(34, 0.3, 26, 0, -0.1, 0, 0x6b6b6a), box(15, 0.9, 10, -4, 5.2, 4, wh), box(15.1, 0.35, 10.1, -4, 5.2, 4, rd), box(13, 4, 7, -2, 2, -8, wh), box(13.6, 0.5, 7.8, -2, 4.1, -8, rd), box(9, 2.4, 0.12, -2.6, 1.6, -4.48, 0x2b3b45), box(0.9, 0.16, 0.16, 12, 6.2, 6, wh), box(0.4, 7, 0.4, 13, 3.5, 6, 0x8a9094), box(3, 2.8, 0.45, 13, 6.4, 6, rd), box(2.3, 0.6, 0.5, 13, 6.9, 6, wh), box(2.3, 0.6, 0.5, 13, 5.9, 6, wh)];
  for (const x of [-8, 0]) out.push(cyl(0.2, 0.2, 5, x, 2.5, 4, 0xc9ccce), box(1.4, 0.25, 5, x, 0.2, 4, 0xb8b6ae), box(0.7, 1.7, 0.5, x, 1.1, 2.6, rd), box(0.7, 1.7, 0.5, x, 1.1, 5.4, rd), box(0.5, 0.4, 0.54, x, 1.55, 2.6, 0x20282e), box(0.5, 0.4, 0.54, x, 1.55, 5.4, 0x20282e)); return join(out);
}
/** Провода: единичная длина вдоль +z, растягиваются до следующего столба */
function wires() {
  const out: THREE.BufferGeometry[] = []; for (const [x, y] of [[-0.95, 8.15], [0, 8.6], [0.95, 8.15]]) for (let i = 0; i < 8; i++) { const h = (t: number) => y - 1.1 * 4 * t * (1 - t), a = i / 8, b = (i + 1) / 8, g = new THREE.BoxGeometry(0.035, 0.035, 1 / 8), p = g.attributes.position; for (let k = 0; k < p.count; k++) p.setXYZ(k, p.getX(k) + x, p.getY(k) + h(p.getZ(k) > 0 ? b : a), p.getZ(k) + (a + b) / 2); out.push(paintGeo(g, 0x26282b)); }
  return join(out);
}

export class Country {
  readonly extra: THREE.Mesh[] = []; inst: Inst[] = []; chunks: { mesh: THREE.Mesh; idx: number }[] = [];
  private roads: THREE.Material[]; private land: THREE.Material; private field: THREE.DataTexture; private cells = new Uint8Array(64 * 4 * 4);
  private seed = 1; private f = { x: 0, z: 0, h: 0, k: 0 };

  constructor(group: THREE.Group, n: number, tree: Tree, shared: Inst[]) {
    this.field = new THREE.DataTexture(this.cells, 64, 4); this.field.magFilter = this.field.minFilter = THREE.NearestFilter;
    // Земля: щебень у асфальта, трава, дальше поля с рядками. d — поперёк дороги, s — вдоль
    const land = extend(new THREE.MeshLambertMaterial({ map: grassTexture() }), 'land', [['map_fragment', `
      vec2 g = vMapUv * 4.; float n1 = ns(vW.xz * .05), n2 = ns(vW.xz * .4), n3 = ns(vW.xz * 2.6), d = g.x, a = abs(d) + (n2 - .5) * 1.6, sl = g.y + (n1 - .5) * 5.;
      float det = clamp(dot(diffuseColor.rgb, vec3(.33)) / .062, .45, 1.8), fi = floor(sl / 80.), fs = sl - fi * 80., band = a < 95. ? 1. : 0.; if (d > 0.) band = 3. - band;
      vec4 F = texture2D(uField, vec2((mod(fi, 64.) + .5) / 64., (band + .5) / 4.));
      float w = fwidth(d), st = mix(.5 + .5 * sin(d * 5.2), .5, smoothstep(.25, .7, w));
      vec3 crop = F.rgb * mix(1., .55 + .9 * st, F.a), grass = mix(vec3(.085, .135, .032), vec3(.2, .19, .06), n1 * .6 + n3 * .15);
      float inF = smoothstep(14.5, 16., a) * smoothstep(.8, 2., min(fs, 80. - fs)) * smoothstep(1., 2.6, abs(a - 95.));
      vec3 c = mix(grass, crop, inF) * det * mix(.78, 1.18, n2);
      c = mix(vec3(.27, .245, .21) * (.62 + .7 * n3), c, smoothstep(8.1, 9.3, a)); diffuseColor.rgb = c;`]]);
    const base = land.onBeforeCompile; land.onBeforeCompile = (s, r) => { base.call(land, s, r); s.uniforms.uField = { value: this.field }; s.fragmentShader = 'uniform sampler2D uField;\n' + s.fragmentShader; }; this.land = land;
    const map = roadTexture(true), std = extend(new THREE.MeshStandardMaterial({ map, normalMap: asphaltN(), normalScale: new THREE.Vector2(0.13, 0.13), roughnessMap: asphaltR(), roughness: 0.96, metalness: 0, envMapIntensity: 0.8 }), 'highway', [['map_fragment', 'diffuseColor.rgb *= mix(.82, 1.12, ns(vW.xz * .09) * .6 + ns(vW.xz * .7) * .4);']]);
    this.roads = [new THREE.MeshLambertMaterial({ map }), std, std];
    for (let i = 0; i < n; i++) { const m = new THREE.Mesh(this.chunkGeo(), [this.roads[2], land]); m.frustumCulled = false; m.receiveShadow = true; group.add(m); this.chunks.push({ mesh: m, idx: -999 }); }

    const vc = new THREE.MeshLambertMaterial({ vertexColors: true });
    const add = (kind: string, g: THREE.BufferGeometry, m: THREE.Material, count: number, shadow = true, tint = false) => { const im = new THREE.InstancedMesh(g, m, count); im.frustumCulled = false; im.castShadow = shadow; im.receiveShadow = true; if (tint) im.setColorAt(0, new THREE.Color(1, 1, 1)); group.add(im); this.inst.push({ kind, mesh: im }); };
    const card = (t: THREE.Texture, code: string, vertexColors = false, alphaTest = 0.36) => sway(new THREE.MeshLambertMaterial({ map: t, alphaTest, side: THREE.DoubleSide, vertexColors }), code);
    const birch = tree.trunk.clone(), bc = birch.attributes.color.clone(); for (let i = 0; i < bc.count; i++) { const k = Math.sin(birch.attributes.position.getY(i) * 23) > 0.55 ? 0.12 : 0.72; bc.setXYZ(i, k, k, k * 0.95); } birch.setAttribute('color', bc);
    add('tree', tree.trunk, vc, 90); add('tree', tree.crown, tree.leaf, 90, true, true); add('birch', birch, vc, 70); add('birch', tree.crown.clone().scale(0.78, 1.12, 0.78), tree.leaf, 70, true, true);
    const tt = treeTexture(), wood = card(tt, 'transformed.x += sin(uT*.9 + ph)*.02*position.y;'); add('pine', cross(5.2, 9.5, 4, 0.5, 1), wood, 200, true, true); add('far0', cross(7.5, 7.5, 2, 0, 0.5), wood, 900, false, true); add('far1', cross(5, 9.5, 2, 0.5, 1), wood, 900, false, true);
    const bend = 'transformed.xz += vec2(sin(uT*1.7 + ph + position.x*.5), cos(uT*1.3 + ph + position.z*.6))*.07*position.y;';
    add('wheat', crop(1.05, 5), card(wheatT(), bend, true), 100, false); add('corn', crop(2.1, 3), card(cornT(), bend + '\n', true), 100, true); add('sun', crop(1.6, 3), card(sunT(), bend + '\n\n', true), 100, true);
    const tf = cross(2, 0.62, 3); add('tuft', tf, card(tuftT(), bend + '\n\n\n', false, 0.3), 300, false, true);
    add('bush', tree.crown.clone().translate(0, -2.9, 0).scale(0.55, 0.42, 0.55), tree.leaf, 90, true, true);
    add('rail', railGeo(), vc, n * 20); add('house0', house(0xe6dfcf, 0x9a4a34, false), vc, 26, true, true); add('house1', house(0x8c6342, 0x4d565c, true), vc, 26, true, true); add('barn', barn(), vc, 8);
    add('silo', join([cyl(2, 2, 10, 0, 4.5, 0, 0xb9bec2, 20), paintGeo(new THREE.SphereGeometry(2, 20, 8, 0, 7, 0, Math.PI / 2).translate(0, 9.5, 0), 0x8f969b), ...[1, 3, 5, 7, 9].map((y) => cyl(2.05, 2.05, 0.1, 0, y, 0, 0x90979c, 20))]), vc, 10);
    add('hay', join([paintGeo(new THREE.CylinderGeometry(0.8, 0.8, 1.3, 20).rotateZ(Math.PI / 2).translate(0, 0.74, 0), 0xb8954a, 0.12), ...[-0.66, 0.66].map((x) => paintGeo(new THREE.TorusGeometry(0.45, 0.05, 5, 18).rotateY(Math.PI / 2).translate(x, 0.74, 0), 0x8f7238)), cyl(0, 0, 0.01, 0, 0, 0, 0)]), vc, 90);
    add('cow', cow(), vc, 50); add('fence', join([...[0.45, 0.95].map((y) => box(0.05, 0.13, 4.05, 0, y, 0, 0x7a624a)), box(0.13, 1.5, 0.13, 0.06, 0.45, -2, 0x6a533d)]), vc, 240);
    add('ppole', join([cyl(0.12, 0.17, 10.6, 0, 3.3, 0, 0x5c4a39, 8), box(2.2, 0.13, 0.13, 0, 8, 0, 0x5c4a39), ...[[-0.95, 8.1], [0, 8.6], [0.95, 8.1]].map(([x, y]) => cyl(0.05, 0.07, 0.16, x, y, 0, 0xd9dcd6, 6))]), vc, n + 1); add('wire', wires(), vc, n + 1, false);
    add('mast', join([cyl(0.9, 1.9, 62, 0, 29, 0, 0xe4e7e8, 14), box(2.3, 2.4, 6, 0, 60.5, 0.6, 0xe4e7e8)]), vc, 10, false);
    const blades = [0, 1, 2].map((i) => paintGeo(new THREE.CylinderGeometry(0.15, 0.95, 27, 5).scale(1, 1, 0.25).translate(0, 14, 0).rotateZ((i * Math.PI * 2) / 3), 0xf0f2f2)); add('mast', join([...blades, paintGeo(new THREE.SphereGeometry(1.2, 10, 8), 0xe4e7e8)]), sway(new THREE.MeshLambertMaterial({ vertexColors: true }), 'float ra = uT*1.1 + ph; transformed.xy = mat2(cos(ra), sin(ra), -sin(ra), cos(ra))*transformed.xy; transformed.y += 60.5; transformed.z += 4.;'), 10, false);
    add('over', overpass(), vc, 2); add('station', station(), vc, 2);
    const board = canvas(512, 256, (c) => { c.fillStyle = '#17573a'; c.fillRect(0, 0, 512, 256); c.strokeStyle = '#eef2ee'; c.lineWidth = 7; c.strokeRect(12, 12, 488, 232); c.fillStyle = '#eef2ee'; c.font = '700 50px Arial, sans-serif'; c.fillText('PINE HILL', 40, 104); c.fillText('LAKE TOWN', 40, 190); c.textAlign = 'right'; c.fillText('12', 472, 104); c.fillText('34', 472, 190); }, false);
    add('board', new THREE.PlaneGeometry(5, 2.5).translate(0, 4.1, 0.08), new THREE.MeshLambertMaterial({ map: board }), 6, false); add('board', join([box(5.1, 2.6, 0.08, 0, 4.1, 0, 0x8b9195), ...[-1.7, 1.7].map((x) => cyl(0.09, 0.09, 6.2, x, 2.2, -0.12, 0x8b9195))]), vc, 6);
    this.inst.push(...shared);
  }

  set(seed: number) {
    this.seed = seed; for (const c of this.chunks) c.idx = -999;
    for (let i = 0; i < 64; i++) for (let b = 0; b < 4; b++) { const [r, g, bl, a] = GROUND[this.cell(i, b)]; this.cells.set([r * 255, g * 255, bl * 255, a * 255], (b * 64 + i) * 4); }
    this.field.needsUpdate = true;
  }
  follow(_x: number, _z: number) { /* двигать нечего */ }
  quality(q: number) { for (const c of this.chunks) c.mesh.material = [this.roads[q], this.land]; }

  /** Что растёт на участке: i — номер по длине (повтор через 64), b — полоса: дальняя слева, ближняя слева, ближняя справа, дальняя справа */
  private cell(i: number, b: number): Type {
    i = ((i % 64) + 64) % 64; if (i === 0) return b === 1 ? 'wheat' : b === 2 ? 'meadow' : 'forest'; // у старта всегда красиво и просторно
    const r = makeRng(this.seed * 53 + i * 1013 + b * 7919), q = r();
    if (b === 0 || b === 3) return q < 0.42 ? 'forest' : q < 0.56 ? 'meadow' : q < 0.7 ? 'wheat' : q < 0.8 ? 'plow' : q < 0.9 ? 'hay' : 'corn';
    return q < 0.27 ? 'forest' : q < 0.4 ? 'wheat' : q < 0.5 ? 'sun' : q < 0.58 ? 'corn' : q < 0.68 ? 'hay' : q < 0.73 ? 'plow' : q < 0.84 ? 'meadow' : q < 0.92 ? 'farm' : 'village';
  }
  private rnd(x: number, y: number) { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(this.seed, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  private noise(x: number, y: number) { const i = Math.floor(x), j = Math.floor(y), a = smooth(0, 1, x - i), b = smooth(0, 1, y - j); return lerp(lerp(this.rnd(i, j), this.rnd(i + 1, j), a), lerp(this.rnd(i, j + 1), this.rnd(i + 1, j + 1), a), b); }
  /** Высота земли: у дороги канава, дальше волны, на краю холмы */
  height(s: number, d: number) {
    const a = Math.abs(d); if (a <= 8.6) return -0.02 * smooth(ROAD_HALF, 8.6, a);
    return -0.4 * smooth(8.6, 10.6, a) * (1 - smooth(10.6, 14, a)) + smooth(14, 48, a) * (this.noise(s / 62, d / 45) - 0.42) * 3 + smooth(58, 215, a) * (3 + this.noise(s / 170 + 40, d / 190) * 38);
  }

  private chunkGeo() {
    const g = new THREE.BufferGeometry(), L = PROF.length, M = L * 2 + 2, idx: number[] = [], strip = (p: number) => { for (let r = 0; r < ROWS - 1; r++) { const a = r * M + p, b = a + 1, c = a + M, d = c + 1; idx.push(a, b, c, b, d, c); } };
    for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2]] as const) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(ROWS * M * n), n));
    strip(L); g.addGroup(0, idx.length, 0); const st = idx.length; for (let i = 0; i < L - 1; i++) { strip(i); strip(L + 2 + i); } g.addGroup(st, idx.length - st, 1); g.setIndex(idx); return g;
  }
  fill(mesh: THREE.Mesh, idx: number, road: Road) {
    const g = mesh.geometry, p = g.attributes.position as THREE.BufferAttribute, n = g.attributes.normal as THREE.BufferAttribute, u = g.attributes.uv as THREE.BufferAttribute, L = PROF.length, M = L * 2 + 2, o = road.at(idx * CH, this.f), ox = o.x, oz = o.z; mesh.position.set(ox, 0, oz);
    for (let r = 0; r < ROWS; r++) {
      const s = idx * CH + (r * CH) / (ROWS - 1), f = road.at(s, this.f), c = Math.cos(f.h), sn = Math.sin(f.h);
      for (let i = 0; i < M; i++) {
        const k = r * M + i, asphalt = i === L || i === L + 1, d = i < L ? -PROF[i] : i === L ? -ROAD_HALF : i === L + 1 ? ROAD_HALF : PROF[M - 1 - i], y = asphalt ? 0 : this.height(s, d);
        p.setXYZ(k, f.x + c * d - ox, y, f.z + sn * d - oz); if (asphalt) { n.setXYZ(k, 0, 1, 0); u.setXY(k, i - L, s / 12); continue; }
        const e = 1.5, hd = (this.height(s, d + e) - this.height(s, d - e)) / (2 * e), hs = (this.height(s + e, d) - this.height(s - e, d)) / (2 * e), q = 1 / Math.hypot(hd, hs, 1); n.setXYZ(k, (-hd * c - hs * sn) * q, q, (-hd * sn + hs * c) * q); u.setXY(k, d / 4, s / 4);
      }
    }
    p.needsUpdate = n.needsUpdate = u.needsUpdate = true;
  }

  plan(idx: number): Slot[] {
    const r = makeRng(this.seed * 977 + idx * 131), out: Slot[] = [], at = idx * CH, bridge = ((idx % 17) + 17) % 17 === 11, gas = ((idx % 23) + 23) % 23 === 7;
    const add = (kind: string, s: number, d: number, ry = 0, o: Partial<Slot> = {}) => out.push({ kind, s: at + s, d, ry, sc: 1, tint: 0xffffff, near: false, ...o, y: (o.y ?? 0) + this.height(at + s, d) - 0.1 });
    const near = { near: true }, green = () => new THREE.Color().setRGB(0.75 + r() * 0.5, 0.8 + r() * 0.35, 0.65 + r() * 0.4).getHex(), size = (a: number, b: number) => ({ sc: a + r() * (b - a), tint: green() }), any = () => r() * 6.283, pick = (l: string[]) => l[Math.floor(r() * l.length)];
    // Линия электропередачи: верх столбов на одной высоте, провод тянется до следующего
    out.push({ kind: 'ppole', s: at, d: 17.6, ry: 0, sc: 1, tint: 0, y: -0.1, near: false }, { kind: 'wire', s: at, d: 17.6, ry: 0, sc: 1, tint: 0, y: -0.1, near: false, to: at + CH });
    if (bridge) { add('over', 20, 0, 0, { y: 0 }); for (let i = 0; i < 14; i++) { const o = 7 + r() * 9; add('bush', 20 + (i % 3 ? -o : o), (i & 1 ? -1 : 1) * (19 + r() * 55), any(), { ...size(0.6, 1.3), y: Math.max(0, 6.2 - (o - 5.8) * 0.73) - 0.3 }); } } if (gas) add('station', 20, 36, -Math.PI / 2, { y: 0.25 });
    if (((idx % 9) + 9) % 9 === 4) add('board', 8, 12.6); else if (!bridge && idx > 2 && r() < 0.14) add('ad' + Math.floor(r() * 3), 12, r() < 0.5 ? -21 : 24, 0, { y: 0.4 });
    for (const side of [-1, 1]) {
      const face = (-side * Math.PI) / 2, fi = Math.floor(idx / 2), type = this.cell(fi, side < 0 ? 1 : 2), far = this.cell(fi, side < 0 ? 0 : 3), odd = idx & 1;
      for (let i = 0; i < 10; i++) add('rail', 2 + i * 4, side * 7.3, side > 0 ? 0 : Math.PI);
      for (let i = 0; i < 22; i++) add('tuft', r() * 40, side * (8.9 + r() * r() * 8), any(), { ...size(0.7, 1.3), near: true });
      for (let i = 0; i < 3; i++) if (r() < 0.4) add('bush', r() * 40, side * (12 + r() * 3), any(), size(0.7, 1.3));
      // Даль: лес на холмах или посадка по краю поля
      if (far === 'forest') for (let i = 0; i < 30; i++) add(r() < 0.45 ? 'far0' : 'far1', r() * 40, side * (99 + r() * 112), any(), size(0.9, 1.6)); else if (this.rnd(fi, side + 5) < 0.6) for (let i = 0; i < 8; i++) add('far0', i * 5 + r() * 3, side * (FAR + r() * 3), any(), size(0.6, 1.3));
      if (this.rnd(Math.floor(idx / 6), side + 9) < 0.45 && idx % 3 === 0) add('mast', 20, side * (150 + r() * 50), side * 0.25);
      if (bridge || (gas && side > 0)) continue;
      const fence = (d: number) => { for (let i = 0; i < 10; i++) add('fence', 2 + i * 4, side * d, 0, near); };
      switch (type) {
        case 'forest':
          for (let i = 0; i < 4; i++) add(pick(['tree', 'birch', 'birch']), i * 10 + r() * 8, side * (14 + r() * 7), any(), size(1.1, 1.7));
          for (let i = 0; i < 9; i++) add('pine', i * 4.4 + r() * 4, side * (16 + r() * 18), any(), size(0.9, 1.6));
          for (let i = 0; i < 34; i++) add(r() < 0.5 ? 'far0' : 'far1', r() * 40, side * (30 + r() * 62), any(), size(1, 1.7)); break;
        case 'wheat': case 'corn': case 'sun': for (let i = 0; i < 4; i++) add(type, 5 + i * 10, side * 23.4, side > 0 ? 0 : Math.PI, { y: -0.12 }); if (r() < 0.25) add('tree', 20, side * (55 + r() * 20), any(), size(1.3, 1.8)); break;
        case 'hay': for (let i = 0; i < 4; i++) add('hay', r() * 40, side * (20 + r() * 45), any()); break;
        case 'plow': if (r() < 0.5) add('tree', r() * 40, side * (22 + r() * 40), any(), size(1.3, 1.8)); break;
        case 'meadow': fence(15); for (let i = 0; i < 3; i++) add('cow', r() * 40, side * (19 + r() * 25), any(), { sc: 0.95 + r() * 0.2 }); if (r() < 0.6) add(pick(['tree', 'birch']), r() * 40, side * (28 + r() * 30), any(), size(1.2, 1.7)); break;
        case 'farm':
          fence(15); if (odd) { add('house' + Math.floor(r() * 2), 16, side * 30, face); for (let i = 0; i < 3; i++) add('hay', 28 + i * 2.2, side * 26, 0); } else { add('barn', 20, side * 42, face); add('silo', 32, side * 44); add('silo', 36.5, side * 44); add('cow', 6, side * 22, any()); }
          for (let i = 0; i < 2; i++) add('tree', i * 22 + r() * 6, side * (22 + r() * 4), any(), size(1, 1.4)); for (let i = 0; i < 8; i++) add('far0', r() * 40, side * (58 + r() * 30), any(), size(0.8, 1.3)); break;
        case 'village': fence(15.5); for (const s of [10, 30]) { add('house' + Math.floor(r() * 2), s, side * (25 + r() * 4), face + (r() - 0.5) * 0.3, { tint: new THREE.Color().setHSL(r(), 0.12, 0.88).getHex() }); add('tree', s + 9, side * (20 + r() * 12), any(), size(0.8, 1.3)); if (r() < 0.8) add('house' + Math.floor(r() * 2), s - 3, side * (50 + r() * 8), face); } for (let i = 0; i < 8; i++) add('far0', r() * 40, side * (38 + r() * 45), any(), size(0.7, 1.1)); break;
      }
    }
    return out;
  }
}
