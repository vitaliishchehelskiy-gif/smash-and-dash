import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeRng } from './rng.ts';
import type { Road } from './road.ts';
import { sketch } from './tier.ts';

/** Красит геометрию в один цвет вершинами: весь уличный реквизит рисуется одним материалом */
export const paintGeo = (g: THREE.BufferGeometry, hex: number, jitter = 0) => {
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3), p = g.attributes.position;
  for (let i = 0; i < n; i++) { const k = 1 + jitter * (Math.sin(p.getX(i) * 7 + p.getZ(i) * 5) * 0.5 + p.getY(i) * 0.12); a.set([c.r * k, c.g * k, c.b * k], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv');
  return g.index ? g.toNonIndexed() : g;
};
export const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) => paintGeo(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c);
export const cyl = (r0: number, r1: number, h: number, x: number, y: number, z: number, c: number, n = 8) => paintGeo(new THREE.CylinderGeometry(r0, r1, h, n).translate(x, y, z), c);
const ball = (r: number, x: number, y: number, z: number, c: number, sy = 1) => paintGeo(new THREE.SphereGeometry(r, 8, 6).scale(1, sy, 1).translate(x, y, z), c, 0.1);
const join = (g: THREE.BufferGeometry[]) => mergeGeometries(g)!;

/** Общее время для листвы и флагов */
export const wind = { value: 0 };
export const sway = (m: THREE.Material, code: string) => { m.onBeforeCompile = (s) => { s.uniforms.uT = wind; s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\nfloat ph = instanceMatrix[3].x*.31 + instanceMatrix[3].z*.27;\n${code}`); }; m.customProgramCacheKey = () => code; return m; };

/** Детали фасада: пожарные лестницы, балконы, кондиционеры, маркизы. Фасад смотрит в +z */
export function facadeExtras(w: number, h: number, dep: number, floors: number, brick: boolean, i: number) {
  const z = dep / 2, fh = (h - 4.4) / floors, out: THREE.BufferGeometry[] = [], r = makeRng(i + 50), awn = [0x5e2824, 0x2c4238, 0x2b3a50, 0x6e5434, 0x43343c, 0x2f3238][i];
  for (const q of [-1, 1]) { out.push(paintGeo(new THREE.BoxGeometry(w * 0.4, 0.1, 1.7).rotateX(0.34).translate(q * w * 0.24, 3.4, z + 0.75), awn)); }
  const top = Math.min(floors, 7);
  if (brick) for (let f = 1; f < top; f++) { // пожарная лестница
    const y = 4.4 + f * fh, x = w * 0.25;
    out.push(box(4.2, 0.08, 1.1, x, y, z + 0.55, 0x2b2d31), box(4.2, 0.05, 0.05, x, y + 0.95, z + 1.08, 0x2b2d31), box(4.2, 0.05, 0.05, x, y + 0.5, z + 1.08, 0x2b2d31));
    for (const e of [-2.1, -0.7, 0.7, 2.1]) out.push(box(0.05, 0.95, 0.05, x + e, y + 0.48, z + 1.08, 0x2b2d31));
    if (f < top - 1) out.push(paintGeo(new THREE.BoxGeometry(0.6, 0.07, Math.hypot(fh, 3)).rotateX(Math.atan2(fh, 3)).rotateY(Math.PI / 2 * (f % 2 ? 1 : -1)).translate(x, y + fh / 2, z + 0.6), 0x35383d));
  } else for (let f = 1; f < top; f += 1) for (const x of [-w * 0.33, w * 0.33]) if (r() < 0.75) { // балконы, часть с цветами
    const y = 4.4 + f * fh; out.push(box(3, 0.14, 1.1, x, y, z + 0.55, 0xcfc8ba), box(3, 0.7, 0.05, x, y + 0.42, z + 1.08, i === 4 ? 0x7c98a8 : 0x3a3d42), box(0.05, 0.7, 1.05, x - 1.48, y + 0.42, z + 0.55, 0x3a3d42), box(0.05, 0.7, 1.05, x + 1.48, y + 0.42, z + 0.55, 0x3a3d42));
    if (r() < 0.6) out.push(box(2.4, 0.25, 0.22, x, y + 0.86, z + 1.05, r() < 0.7 ? 0x3d5228 : 0x6d4a3c));
  }
  for (let f = 0; f < top; f++) for (let k = 0; k < 2; k++) if (r() < 0.55) { const x = (Math.floor(r() * 6) - 2.5) * (w / 6); if (brick && x > 0) continue; out.push(box(0.9, 0.5, 0.5, x, 4.4 + f * fh + 0.35, z + 0.25, 0xb9bcbd), box(0.7, 0.34, 0.04, x, 4.4 + f * fh + 0.35, z + 0.51, 0x55595d)); }
  out.push(cyl(0.08, 0.08, h - 4.4, w / 2 - 0.35, 4.4 + (h - 4.4) / 2, z + 0.1, 0x4d4f52, 5)); // водосток
  for (let k = 0; k < 3; k++) out.push(cyl(0.03, 0.03, 3.5, -w * 0.3 + k * 0.7, h + 2, 2, 0x55585c, 4), box(0.9 - k * 0.2, 0.04, 0.04, -w * 0.3 + k * 0.7, h + 3.2, 2, 0x55585c));
  return out;
}

const text = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => { const t = sketch(w, h, draw); t.anisotropy = 4; return t; };
/** Вывески, щиты и переулок. Все марки вымышленные */
const BLADES: [string, string, string][] = [['HOTEL', '#2b0f1d', '#ff5f8a'], ['CAFE', '#0f2a22', '#6dffb5'], ['PIZZA', '#30120c', '#ffb14a'], ['CINEMA', '#10183a', '#79b8ff']];
const ADS: ((c: CanvasRenderingContext2D) => void)[] = [
  (c) => { const g = c.createLinearGradient(0, 0, 512, 256); g.addColorStop(0, '#0b3f8f'); g.addColorStop(1, '#19c3e6'); c.fillStyle = g; c.fillRect(0, 0, 512, 256); c.fillStyle = '#fff'; c.font = 'italic 900 84px Arial'; c.fillText('ZAPP!', 28, 120); c.font = 'italic 700 34px Arial'; c.fillText('ICE COLD ENERGY', 30, 178); c.fillStyle = '#ffd23a'; c.fillRect(400, 40, 62, 180); c.fillStyle = '#d8372b'; c.fillRect(400, 96, 62, 60); c.fillStyle = '#c9ced4'; c.fillRect(406, 30, 50, 12); },
  (c) => { c.fillStyle = '#f4c430'; c.fillRect(0, 0, 512, 256); c.fillStyle = '#1b1c20'; c.font = '900 74px Arial'; c.fillText('DRIFT FM', 34, 110); c.font = '900 92px Arial'; c.fillText('104.7', 34, 212); c.lineWidth = 12; c.strokeStyle = '#1b1c20'; for (const q of [30, 55, 80]) { c.beginPath(); c.arc(360, 180, q, -1.4, 0.1); c.stroke(); } },
  (c) => { c.fillStyle = '#7a1420'; c.fillRect(0, 0, 512, 256); c.fillStyle = '#ffe9c4'; c.font = 'italic 900 62px Georgia'; c.fillText('Big Bun', 30, 100); c.font = '700 32px Arial'; c.fillText('NEXT EXIT', 34, 160); c.fillStyle = '#d9923a'; c.beginPath(); c.arc(400, 120, 70, Math.PI, 0); c.fill(); c.fillStyle = '#5fa03a'; c.fillRect(324, 124, 152, 14); c.fillStyle = '#5a2c18'; c.fillRect(330, 138, 140, 26); c.fillStyle = '#d9923a'; c.fillRect(332, 166, 136, 30); },
];
function streetTexture() {
  const r = makeRng(61); return text(1024, 256, (c) => {
    c.fillStyle = '#5d5b57'; c.fillRect(0, 0, 1024, 256); for (let i = 0; i < 9000; i++) { const v = r() < 0.5 ? 0 : 255; c.fillStyle = `rgba(${v},${v},${v},${r() * 0.12})`; c.fillRect(r() * 1024, r() * 256, 2, 2); }
    c.fillStyle = '#ecebe4'; for (let y = 8; y < 256; y += 26) c.fillRect(28, y, 52, 14); c.fillRect(96, 130, 9, 118); c.fillStyle = '#f2bd2c'; for (let x = 110; x < 1024; x += 60) c.fillRect(x, 125, 36, 5);
  });
}
function zebraTexture() { const r = makeRng(62); return text(512, 128, (c) => { c.fillStyle = '#efeee8'; for (let x = 10; x < 512; x += 36) c.fillRect(x, 0, 19, 128); c.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 1500; i++) { c.fillStyle = `rgba(0,0,0,${r() * 0.6})`; c.fillRect(r() * 512, r() * 128, 1 + r() * 4, 1 + r() * 3); } }); }

/** Простая машина у тротуара: белый кузов красится цветом экземпляра */
function carGeo() {
  const ex = (pts: [number, number][], w: number, c: number) => paintGeo(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(...p))), { depth: w, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1 }).translate(0, 0, -w / 2).rotateY(-Math.PI / 2), c);
  const out = [ex([[-2.1, 0.32], [-2.16, 0.78], [-1.6, 0.94], [1, 0.94], [1.95, 0.8], [2.12, 0.6], [2.1, 0.32]], 1.66, 0xffffff), ex([[-1.62, 0.92], [-1.05, 1.34], [0.3, 1.36], [1.02, 0.92]], 1.42, 0x1a2127), box(1.4, 0.06, 1.3, 0, 1.41, -0.38, 0xffffff)];
  for (const x of [-0.78, 0.78]) for (const z of [-1.32, 1.32]) out.push(paintGeo(new THREE.CylinderGeometry(0.33, 0.33, 0.24, 12).rotateZ(Math.PI / 2).translate(x, 0.33, z), 0x15161a), paintGeo(new THREE.CylinderGeometry(0.19, 0.19, 0.26, 8).rotateZ(Math.PI / 2).translate(x, 0.33, z), 0x9a9ea4));
  for (const x of [-0.6, 0.6]) out.push(box(0.4, 0.16, 0.05, x, 0.68, 2.15, 0xfff3d2), box(0.4, 0.16, 0.05, x, 0.72, -2.2, 0xb01818));
  return join(out);
}

export interface Kind { kind: string; geo: THREE.BufferGeometry; mat: THREE.Material; n: number; tint?: boolean; shadow?: boolean }
/** Весь мелкий реквизит. Локальная ось +z предметов у домов смотрит на дорогу */
export function props(): Kind[] {
  const vc = new THREE.MeshLambertMaterial({ vertexColors: true }), vd = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), out: Kind[] = [];
  const add = (kind: string, geo: THREE.BufferGeometry, mat: THREE.Material, n: number, o: Partial<Kind> = {}) => out.push({ kind, geo, mat, n, ...o });
  const iron = 0x2c3036, wood = 0x8a5a34;
  add('bus', join([box(4, 0.1, 1.5, 0, 2.55, 0, iron), ...[-1.9, 1.9].flatMap((x) => [box(0.08, 2.5, 0.08, x, 1.25, -0.65, iron), box(0.08, 2.5, 0.08, x, 1.25, 0.6, iron)]), box(3.8, 1.8, 0.04, 0, 1.4, -0.68, 0x9db7c2), box(3, 0.08, 0.42, 0, 0.5, -0.4, wood), box(0.06, 1.7, 1.1, 1.92, 1.35, 0, 0xf3e6c0), box(0.08, 1.2, 0.8, 1.96, 1.35, 0, 0xd2483a), box(0.07, 3.1, 0.07, -2.7, 1.55, 0.5, iron), box(0.06, 0.6, 0.6, -2.7, 2.9, 0.5, 0x2b6fc0)]), vc, 8, { shadow: true });
  const stool = (x: number, z: number) => [box(0.38, 0.05, 0.38, x, 0.45, z, 0x3c5a4b), box(0.38, 0.42, 0.04, x, 0.7, z + (z > 0 ? 0.18 : -0.18), 0x3c5a4b), cyl(0.03, 0.03, 0.45, x, 0.22, z, iron, 4)];
  add('cafe', join([cyl(0.42, 0.42, 0.05, 0, 0.74, 0, 0xe9e3d6, 12), cyl(0.04, 0.04, 2.4, 0, 1.2, 0, 0xd8d2c4, 5), paintGeo(new THREE.ConeGeometry(1.35, 0.5, 8, 1).translate(0, 2.4, 0), 0xb9ac92), cyl(0.05, 0.04, 0.12, 0.18, 0.82, 0.1, 0xffffff, 6), ...stool(0, 0.75), ...stool(0, -0.75)]), vc, 26, { shadow: true });
  add('hedge', join([box(2.6, 0.5, 0.7, 0, 0.25, 0, 0x8d8577), box(2.4, 0.06, 0.55, 0, 0.5, 0, 0x2c2219)]), vc, 60, { shadow: true });
  add('hydrant', join([cyl(0.13, 0.16, 0.6, 0, 0.3, 0, 0x8f2b20), ball(0.14, 0, 0.62, 0, 0x8f2b20), box(0.46, 0.12, 0.12, 0, 0.42, 0, 0xe8c04a)]), vc, 22);
  add('mail', join([box(0.55, 0.85, 0.5, 0, 0.75, 0, 0x23405f), cyl(0.05, 0.05, 0.4, 0, 0.2, 0, iron, 5), paintGeo(new THREE.CylinderGeometry(0.25, 0.25, 0.55, 10).rotateZ(Math.PI / 2).translate(0, 1.17, 0), 0x23405f), box(0.35, 0.06, 0.02, 0, 1.05, 0.26, 0xf0f0ea)]), vc, 16);
  add('kiosk', join([box(2.6, 2.4, 1.7, 0, 1.2, 0, 0x2f5d4a), box(3, 0.16, 2.3, 0, 2.5, 0.15, 0xe9dcc0), box(2.1, 0.9, 0.06, 0, 1.6, 0.86, 0xf3d79a), box(2.3, 0.08, 0.5, 0, 1.05, 1.05, 0xc9b48c), ...[-0.8, -0.4, 0, 0.4, 0.8].flatMap((x, i) => [box(0.32, 0.42, 0.04, x, 0.65, 0.88, [0xd2483a, 0xf0ead8, 0x3a7bc2, 0xe8b93a, 0xb45fa0][i]), box(0.26, 0.2, 0.05, x, 1.35, 0.9, [0xe8b93a, 0x5a9a50, 0xd2483a, 0xf0ead8, 0x3a7bc2][i])])]), vc, 8, { shadow: true });
  add('bike', join([-0.7, 0, 0.7].flatMap((x, i) => { const c = [0xd2483a, 0x3a7bc2, 0x4d9a58][i], t = (z: number) => paintGeo(new THREE.TorusGeometry(0.31, 0.03, 4, 12).rotateY(Math.PI / 2).translate(x, 0.34, z), 0x222428); return [t(-0.5), t(0.5), box(0.05, 0.05, 0.75, x, 0.72, 0, c), paintGeo(new THREE.BoxGeometry(0.05, 0.05, 0.7).rotateX(0.7).translate(x, 0.52, 0.1), c), box(0.5, 0.04, 0.04, x, 0.95, 0.42, iron), box(0.14, 0.06, 0.25, x, 0.88, -0.25, iron)]; })), vc, 14);
  // Перекрёсток
  const st = new THREE.PlaneGeometry(53.4, 11, 20, 1).rotateX(-Math.PI / 2), sp = st.attributes.position; for (let i = 0; i < sp.count; i++) { const k = i % 21; sp.setY(i, k ? 0.085 : -0.09); if (k === 0) sp.setX(i, -26.9); if (k === 1) sp.setX(i, -26.45); }
  add('street', st, new THREE.MeshLambertMaterial({ map: streetTexture() }), 8);
  add('zebra', new THREE.PlaneGeometry(13.2, 3.4).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: zebraTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 4);
  const head = (x: number, y: number) => [box(0.42, 1.15, 0.3, x, y, 0, 0x1c1e22), ...[0.36, 0].flatMap((q, i) => [-1, 1].map((z) => paintGeo(new THREE.CircleGeometry(0.12, 10).rotateY(z < 0 ? Math.PI : 0).translate(x, y + q, z * 0.16), i ? 0x4a3a10 : 0x4a1410)))];
  add('light', join([cyl(0.09, 0.13, 6, 0, 3, 0, 0x3f454c), box(4.8, 0.12, 0.12, -2.3, 5.9, 0, 0x3f454c), ...head(-4.4, 5.6), ...head(-1.9, 5.6), ...head(0.3, 3)]), vc, 8, { shadow: true });
  add('light', join([-4.4, -1.9, 0.3].flatMap((x) => [-1, 1].map((z) => { const g = new THREE.CircleGeometry(0.13, 12).rotateY(z < 0 ? Math.PI : 0).translate(x, x > 0 ? 2.64 : 5.24, z * 0.162); g.deleteAttribute('uv'); return g; }))), new THREE.MeshBasicMaterial({ color: 0x4dffa0 }), 8);
  add('car', carGeo(), vc.clone(), 40, { tint: true, shadow: true });
  // Гирлянда флажков через улицу
  const fl: THREE.BufferGeometry[] = [], sag = (x: number) => 7.3 - 1.1 * (1 - (x / 8) ** 2), cols = [0x9c3a30, 0xb8963f, 0x3f627f, 0xcfc9ba, 0x4d6e4c];
  for (let i = 0; i < 32; i++) { const x = -7.75 + i * 0.5, y = sag(x), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([x - 0.2, y, 0, x + 0.2, y, 0, x, y - 0.5, 0.06], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2)); g.computeVertexNormals(); fl.push(paintGeo(g, cols[i % 5])); fl.push(box(0.5, 0.015, 0.015, x, y, 0, 0x30333a)); }
  add('bunt', join(fl), vd, 6);
  const flag = new THREE.PlaneGeometry(0.85, 2.3, 4, 6).translate(0.55, 5.4, 0);
  add('flag', flag, sway(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), 'transformed.z += sin(uT*3.2 + position.y*2.1 + position.x*3. + ph)*.13*position.x;'), 30, { tint: true });
  const signs = new THREE.MeshBasicMaterial({ map: text(400, 340, (c) => { c.fillStyle = '#1a1c20'; c.fillRect(384, 0, 16, 340); c.textAlign = 'center'; BLADES.forEach(([s, bg, fg], i) => { const x = i * 96, h = 310 / s.length; c.fillStyle = bg; c.fillRect(x, 0, 96, 340); c.strokeStyle = fg; c.lineWidth = 5; c.strokeRect(x + 6, 6, 84, 328); c.fillStyle = fg; c.font = `900 ${Math.min(58, h)}px Arial`; [...s].forEach((l, k) => c.fillText(l, x + 48, 18 + h * (k + 0.82))); }); }) });
  BLADES.forEach((_, i) => { const g = new THREE.BoxGeometry(1, 3.6, 0.14), u = g.attributes.uv; for (let k = 0; k < u.count; k++) u.setX(k, k < 16 ? 0.98 : ((i + 0.01 + u.getX(k) * 0.98) * 96) / 400); g.clearGroups(); add('blade' + i, g, signs, 10); }); // все вывески — одна картинка, бока тёмные
  ADS.forEach((draw, i) => { add('ad' + i, new THREE.PlaneGeometry(9, 4.5).translate(0, 4.4, 0.12), new THREE.MeshLambertMaterial({ map: text(512, 256, draw), emissive: 0x222222 }), 8); if (!i) add('adf', join([box(9.4, 4.9, 0.16, 0, 4.4, 0, 0x2b2e33), ...[-3.4, 0, 3.4].flatMap((x) => [box(0.16, 2.2, 0.16, x, 1, 0, 0x3a3e44), paintGeo(new THREE.BoxGeometry(0.1, 0.1, 3.4).rotateX(-0.9).translate(x, 1.4, -1.1), 0x3a3e44)])]), vc, 24, { shadow: true }); });
  return out;
}

/* ---------- птицы ---------- */
const NB = 22;
export class Life {
  private bird: THREE.InstancedMesh; private ba: THREE.InstancedBufferAttribute;
  private flock: { s: number; d: number; y: number; v: number; w: number; ph: number }[] = []; private fs = -999;
  private f = { x: 0, z: 0, h: 0, k: 0 }; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private sc = new THREE.Vector3(); private up = new THREE.Vector3(0, 1, 0);
  constructor(parent: THREE.Object3D) {
    const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.35, 0.05, 0, -0.1, -0.05, 0, -0.1, 0, 0, -0.32, -0.05, 0, -0.1, 0.05, 0, -0.1, 0.04, 0, 0.14, 0.62, 0, -0.08, 0.04, 0, -0.12, -0.04, 0, 0.14, -0.04, 0, -0.12, -0.62, 0, -0.08], 3));
    this.ba = new THREE.InstancedBufferAttribute(new Float32Array(NB), 1); this.ba.setUsage(THREE.DynamicDrawUsage); b.setAttribute('aF', this.ba);
    const bm = new THREE.MeshBasicMaterial({ color: 0x3a3d45, side: THREE.DoubleSide });
    bm.onBeforeCompile = (s) => { s.vertexShader = 'attribute float aF;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += abs(position.x)*sin(aF)*.8;'); };
    this.bird = new THREE.InstancedMesh(b, bm, NB); this.bird.frustumCulled = false; parent.add(this.bird);
  }
  reset() { this.fs = -999; }
  private set(mesh: THREE.InstancedMesh, i: number, road: Road, s: number, d: number, y: number, ry: number, sc: number) { const f = road.at(s, this.f); this.p.set(f.x + Math.cos(f.h) * d, y, f.z + Math.sin(f.h) * d); this.q.setFromAxisAngle(this.up, -f.h + ry); mesh.setMatrixAt(i, this.m.compose(this.p, this.q, this.sc.setScalar(sc))); }
  update(road: Road, s: number, dt: number) {
    wind.value = (wind.value + dt) % 6283;
    // Стая пересекает улицу впереди; когда остаётся позади, появляется новая
    if (this.fs < s - 10 || (this.flock[0] && Math.abs(this.flock[0].d) > 90)) { this.fs = s + 110 + Math.random() * 90; const w = Math.random() < 0.5 ? -1 : 1; this.flock = Array.from({ length: NB }, (_, i) => ({ s: this.fs + (Math.random() - 0.5) * 16, d: -w * (25 + i * 1.3 + Math.random() * 3), y: 15 + Math.random() * 6, v: 5.5 + Math.random(), w, ph: Math.random() * 6 })); }
    this.flock.forEach((b, i) => { b.d += b.w * b.v * dt; b.ph += dt * 13; this.set(this.bird, i, road, b.s, b.d, b.y + Math.sin(b.ph * 0.13) * 0.7, (b.w * Math.PI) / 2, 1.1); this.ba.setX(i, b.ph); });
    this.bird.instanceMatrix.needsUpdate = this.ba.needsUpdate = true;
  }
}
