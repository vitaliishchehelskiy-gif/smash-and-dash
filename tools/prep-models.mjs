// Готовит модели для игры: исходники из "models/" и "traffic models/" -> public/models/*.glb
// Система координат результата: метры, +Z вперёд, +X влево, Y вверх, земля y=0, центр x=z=0.
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, weld, simplifyPrimitive, quantize, joinPrimitives, transformPrimitive, resample } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import { slice } from './slice.mjs';

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'public', 'models');
fs.mkdirSync(path.join(out, 'traffic'), { recursive: true });
await MeshoptSimplifier.ready;

const io = () => new NodeIO().registerExtensions(ALL_EXTENSIONS);
const box = () => ({ min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] });
const grow = (b, p) => { for (let i = 0; i < 3; i++) { b.min[i] = Math.min(b.min[i], p[i]); b.max[i] = Math.max(b.max[i], p[i]); } };
const primBox = (prim) => { const b = box(), a = prim.getAttribute('POSITION'), v = []; for (let i = 0; i < a.getCount(); i++) grow(b, a.getElement(i, v)); return b; };
const triCount = (p) => (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3;

const mul = (a, b) => { const o = Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
/** Обратная к повороту+сдвигу, масштаб матрицы отбрасывается (мир уже в метрах). */
function rigidInverse(m) {
  const s = Math.hypot(m[0], m[1], m[2]), R = [0, 1, 2].map((c) => [0, 1, 2].map((r) => m[c * 4 + r] / s)), t = [m[12], m[13], m[14]];
  const d = R.map((c) => -(c[0] * t[0] + c[1] * t[1] + c[2] * t[2]));
  return [R[0][0], R[1][0], R[2][0], 0, R[0][1], R[1][1], R[2][1], 0, R[0][2], R[1][2], R[2][2], 0, ...d, 1];
}
/** Ось рулевой колонки: направление наименьшего разброса вершин (обратные итерации по ковариации). */
function thinAxis(prims) {
  const c = [0, 0, 0], C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], pts = [], v = [];
  for (const p of prims) { const a = p.getAttribute('POSITION'); for (let i = 0; i < a.getCount(); i++) pts.push([...a.getElement(i, v)]); }
  pts.forEach((p) => p.forEach((x, i) => (c[i] += x / pts.length)));
  pts.forEach((p) => { for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i][j] += (p[i] - c[i]) * (p[j] - c[j]); });
  let best = [0, 0, 1], bv = 1e9; // ось лежит в плоскости YZ
  for (let a = 0; a < 180; a++) { const d = [0, Math.sin((a * Math.PI) / 180), Math.cos((a * Math.PI) / 180)]; let q = 0; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) q += d[i] * C[i][j] * d[j]; if (q < bv) { bv = q; best = d; } }
  return best[2] > 0 ? best.map((x) => -x) : best; // к водителю
}
async function paint(tex, ops) {
  const { data, info } = await sharp(Buffer.from(tex.getImage())).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (const o of ops) {
    const u = x / w, v = y / h;
    const hit = o.rect ? u >= o.rect[0] && v >= o.rect[1] && u <= o.rect[2] && v <= o.rect[3] : (() => { const d = Math.hypot(u - o.ring[0], v - o.ring[1]); return d >= o.ring[2] && d <= o.ring[3]; })();
    if (hit) for (let k = 0; k < 3; k++) data[(y * w + x) * 4 + k] = o.color[k];
  }
  tex.setImage(new Uint8Array(await sharp(data, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer())).setMimeType('image/png');
}
/** Цветную краску в текстуре трафика переводим в светло-серую, чтобы красить машины в игре. */
async function neutralize(tex) {
  const { data, info } = await sharp(Buffer.from(tex.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const sat = [];
  for (let i = 0; i < data.length; i += 3) { const M = Math.max(data[i], data[i + 1], data[i + 2]), m = Math.min(data[i], data[i + 1], data[i + 2]); if (M > 25 && (M - m) / M > 0.3) sat.push(M); }
  sat.sort((a, b) => a - b);
  const ref = sat.length > data.length / 60 ? sat[(sat.length * 0.7) | 0] : 0;
  if (ref) for (let i = 0; i < data.length; i += 3) { const M = Math.max(data[i], data[i + 1], data[i + 2]), m = Math.min(data[i], data[i + 1], data[i + 2]); if ((M - m) / Math.max(M, 1) > 0.3) data[i] = data[i + 1] = data[i + 2] = Math.min(255, (M / ref) * 225); }
  tex.setImage(new Uint8Array(await sharp(data, { raw: { width: info.width, height: info.height, channels: 3 } }).png().toBuffer())).setMimeType('image/png');
}
/** Связные куски сетки (по совпадающим позициям) с их габаритами. */
function islands(prim) {
  const pos = prim.getAttribute('POSITION'), idx = prim.getIndices(), n = pos.getCount();
  const canon = new Map(), parent = Array.from({ length: n }, (_, i) => i), v = [];
  const find = (a) => { while (parent[a] !== a) a = parent[a] = parent[parent[a]]; return a; };
  for (let i = 0; i < n; i++) {
    const k = pos.getElement(i, v).map((x) => Math.round(x * 5000)).join();
    if (canon.has(k)) parent[find(i)] = find(canon.get(k)); else canon.set(k, i);
  }
  const at = (i) => (idx ? idx.getScalar(i) : i), cnt = idx ? idx.getCount() : n;
  for (let i = 0; i < cnt; i += 3) { parent[find(at(i))] = find(at(i + 1)); parent[find(at(i + 1))] = find(at(i + 2)); }
  const map = new Map();
  for (let i = 0; i < cnt; i += 3) {
    const r = find(at(i));
    if (!map.has(r)) map.set(r, { ...box(), tris: [] });
    const isl = map.get(r);
    isl.tris.push(at(i), at(i + 1), at(i + 2));
    for (let k = 0; k < 3; k++) grow(isl, pos.getElement(at(i + k), v));
  }
  return [...map.values()];
}

/**
 * cfg.classify(meta) -> имя детали | null (удалить) | {split: (island) => имя|null} | {tri: (centroid) => имя|null}
 */
async function build(cfg) {
  const doc = await io().read(path.join(root, cfg.src));
  const buffer = doc.getRoot().listBuffers()[0];
  const wanted = [];
  const visit = (node) => {
    const mesh = node.getMesh();
    if (mesh) for (const prim of mesh.listPrimitives()) wanted.push({ name: node.getName(), prim, m: node.getWorldMatrix() });
    node.listChildren().forEach(visit);
  };
  doc.getRoot().listScenes()[0].listChildren().forEach(visit);

  // Закраска логотипов до любых преобразований текстур
  const texs = doc.getRoot().listTextures();
  for (const [i, ops] of Object.entries(cfg.paint ?? {})) await paint(texs[i], ops);
  let fix = cfg.fix;
  if (cfg.frame) { // машина из набора: система координат её кузова (Z вверх, перёд по -Y) -> игровая
    const node = doc.getRoot().listNodes().find((n) => n.getName() === cfg.frame);
    fix = mul([1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1], rigidInverse(node.getWorldMatrix()));
  }
  const parts = new Map();
  const put = (part, prim) => { if (!part) return; if (!parts.has(part)) parts.set(part, []); parts.get(part).push(prim); };
  const subset = (src, tris) => { // новая сетка только из нужных вершин
    const map = new Map(), idx = tris.map((i) => { if (!map.has(i)) map.set(i, map.size); return map.get(i); });
    const p = doc.createPrimitive().setMaterial(src.getMaterial()).setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(idx)).setBuffer(buffer));
    for (const k of src.listSemantics()) {
      const a = src.getAttribute(k), n = a.getElementSize(), arr = new Float32Array(map.size * n), v = [];
      for (const [from, to] of map) { a.getElement(from, v); for (let j = 0; j < n; j++) arr[to * n + j] = v[j]; }
      p.setAttribute(k, doc.createAccessor().setType(a.getType()).setArray(arr).setBuffer(buffer));
    }
    return p;
  };

  for (const { name, prim: src, m } of wanted) {
    if (cfg.only && !cfg.only(name)) continue;
    const prim = src.clone();
    for (const s of prim.listSemantics()) {
      if (['TANGENT', 'TEXCOORD_1', 'TEXCOORD_2', 'COLOR_0', 'JOINTS_0', 'WEIGHTS_0'].includes(s)) prim.setAttribute(s, null);
      else prim.setAttribute(s, prim.getAttribute(s).clone());
    }
    if (prim.getIndices()) prim.setIndices(prim.getIndices().clone());
    transformPrimitive(prim, m);
    if (fix) transformPrimitive(prim, fix);
    const mat = prim.getMaterial()?.getName() ?? '';
    const res = cfg.classify({ name, mat, box: primBox(prim), prim });
    if (process.env.DUMP) console.log(name, mat, JSON.stringify(res), JSON.stringify(primBox(prim), (k, x) => (typeof x === 'number' ? +x.toFixed(2) : x)));
    if (res && typeof res === 'object') {
      const groups = new Map();
      const add = (k, t) => { if (!k) return; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(...t); };
      if (res.split) for (const isl of islands(prim)) add(res.split(isl), isl.tris);
      else {
        const pos = prim.getAttribute('POSITION'), idx = prim.getIndices(), a = [], b = [], c = [];
        const at = (i) => (idx ? idx.getScalar(i) : i), cnt = idx ? idx.getCount() : pos.getCount();
        for (let i = 0; i < cnt; i += 3) {
          pos.getElement(at(i), a); pos.getElement(at(i + 1), b); pos.getElement(at(i + 2), c);
          add(res.tri(a.map((x, k) => (x + b[k] + c[k]) / 3)), [at(i), at(i + 1), at(i + 2)]);
        }
      }
      for (const [k, t] of groups) put(k, subset(prim, t));
    } else put(res, prim);
  }

  const subsetBy = (prim, test) => {
    const pos = prim.getAttribute('POSITION'), idx = prim.getIndices(), t = [], v = [[], [], []];
    const at = (i) => (idx ? idx.getScalar(i) : i), cnt = idx ? idx.getCount() : pos.getCount();
    for (let i = 0; i < cnt; i += 3) { v.forEach((e, k) => pos.getElement(at(i + k), e)); if (test([0, 1, 2].map((k) => (v[0][k] + v[1][k] + v[2][k]) / 3))) t.push(at(i), at(i + 1), at(i + 2)); }
    return subset(prim, t);
  };
  const boxMats = new Map();
  const addBox = (part, a, b, color, matKey) => {
    const mk = matKey + color.join();
    if (!boxMats.has(mk)) boxMats.set(mk, doc.createMaterial(matKey).setBaseColorFactor([...color, 1]).setRoughnessFactor(0.5).setMetallicFactor(0));
    const P = [], N = [], I = [];
    for (let ax = 0; ax < 3; ax++) for (const s of [0, 1]) {
      const u = (ax + 1) % 3, w = (ax + 2) % 3, base = P.length / 3;
      for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const p = [0, 0, 0], n = [0, 0, 0]; p[ax] = s ? b[ax] : a[ax]; p[u] = i ? b[u] : a[u]; p[w] = j ? b[w] : a[w]; n[ax] = s ? 1 : -1; P.push(...p); N.push(...n); }
      I.push(...(s ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((q) => q + base));
    }
    const acc = (t, arr) => doc.createAccessor().setType(t).setArray(arr).setBuffer(buffer);
    put(part, doc.createPrimitive().setAttribute('POSITION', acc('VEC3', new Float32Array(P))).setAttribute('NORMAL', acc('VEC3', new Float32Array(N))).setIndices(acc('SCALAR', new Uint32Array(I))).setMaterial(boxMats.get(mk)));
  };
  /** Переносит область [условия] из детали from в деталь to; mats — какие материалы резать */
  const carve = (from, to, tests, { mats } = {}) => {
    const rest = [];
    for (const p of parts.get(from) ?? []) {
      if (mats && !mats.includes(p.getMaterial()?.getName())) { rest.push(p); continue; }
      const [a, b] = slice(doc, p, tests); if (a) put(to, a); if (b) rest.push(b);
    }
    parts.set(from, rest);
  };
  cfg.post?.({ parts, subsetBy, addBox, carve });
  const frontZ = cfg.unsteer && ['l', 'r'].reduce((a, s) => a + mid(primBox(parts.get('wheel_f' + s)[0]), 2) / 2, 0);
  if (cfg.unsteer) for (const s of ['l', 'r']) { // передние колёса в исходнике повёрнуты: берём копии задних
    const pb = (n) => { const b = box(); parts.get(n).forEach((p) => { const q = primBox(p); grow(b, q.min); grow(b, q.max); }); return b; };
    const r = pb('wheel_r' + s), dz = frontZ - mid(r, 2);
    parts.set('wheel_f' + s, parts.get('wheel_r' + s).map((p) => { const c = p.clone(); for (const k of c.listSemantics()) c.setAttribute(k, c.getAttribute(k).clone()); transformPrimitive(c, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, dz, 1]); return c; }));
  }

  // Центрирование: колёса задают землю, габариты кузова — центр.
  const all = box(), wheels = box();
  for (const [k, ps] of parts) for (const p of ps) { const b = primBox(p); grow(all, b.min); grow(all, b.max); if (k.startsWith('wheel')) { grow(wheels, b.min); grow(wheels, b.max); } }
  const s = cfg.length ? cfg.length / (all.max[2] - all.min[2]) : 1;
  const off = [-(all.min[0] + all.max[0]) / 2, -wheels.min[1], -(all.min[2] + all.max[2]) / 2];
  const T = [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, off[0] * s, off[1] * s, off[2] * s, 1];

  const scene = doc.createScene('car');
  let total = 0;
  const info = {};
  for (const [name, prims] of parts) {
    const byMat = new Map();
    for (const p of prims) {
      transformPrimitive(p, T);
      const m = p.getMaterial();
      const key = (m ? doc.getRoot().listMaterials().indexOf(m) : -1) + '|' + p.listSemantics().sort().join();
      if (!byMat.has(key)) byMat.set(key, []);
      byMat.get(key).push(p);
    }
    const joined = [...byMat.values()].map((l) => (l.length > 1 ? joinPrimitives(l) : l[0]));
    const b = box();
    joined.forEach((p) => { const q = primBox(p); grow(b, q.min); grow(b, q.max); });
    // Точка вращения: у капота — задний край, у багажника — передний, у остальных — центр.
    const c = b.min.map((x, i) => (x + b.max[i]) / 2);
    if (name === 'body') c.fill(0);
    if (name === 'hood') { c[2] = b.min[2]; c[1] = b.max[1]; }
    if (name === 'trunk') { c[2] = b.max[2]; c[1] = b.max[1]; }
    const mesh = doc.createMesh(name);
    for (const p of joined) { transformPrimitive(p, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -c[0], -c[1], -c[2], 1]); mesh.addPrimitive(p); }
    const node = doc.createNode(name).setMesh(mesh).setTranslation(c);
    if (name === 'steering_wheel') node.setExtras({ axis: thinAxis(joined) });
    scene.addChild(node);
    info[name] = { c, b };
  }
  cfg.materials?.(doc);
  for (const sc of doc.getRoot().listScenes()) if (sc !== scene) sc.dispose();
  doc.getRoot().setDefaultScene(scene);
  for (const n of doc.getRoot().listNodes()) if (!scene.listChildren().includes(n)) n.dispose();
  for (const m of doc.getRoot().listMaterials()) { m.setNormalTexture(null); m.setOcclusionTexture(null); m.setMetallicRoughnessTexture(null); for (const e of m.listExtensions()) m.setExtension(e.extensionName, null); }
  for (const e of doc.getRoot().listExtensionsUsed()) if (e.extensionName !== 'KHR_texture_transform') e.dispose();

  await doc.transform(resample(), dedup(), prune(), weld());
  for (const m of doc.getRoot().listMeshes()) { const r = cfg.ratio?.(m.getName()) ?? 1; for (const p of m.listPrimitives()) if (r < 1 && triCount(p) > 60 && (!cfg.simplify || cfg.simplify.includes(p.getMaterial()?.getName()))) simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: r, error: cfg.error ?? 0.004 }); }
  const paintTex = cfg.neutral && doc.getRoot().listMaterials().find((m) => m.getName() === cfg.neutral)?.getBaseColorTexture();
  for (const t of doc.getRoot().listTextures()) {
    if (t === paintTex) await neutralize(t);
    const img = sharp(Buffer.from(t.getImage()));
    const meta = await img.metadata();
    const size = Math.min(cfg.tex ?? 512, meta.width);
    t.setImage(new Uint8Array(await img.resize(size, Math.min(cfg.tex ?? 512, meta.height), { fit: 'fill' }).webp({ quality: 82, alphaQuality: 80 }).toBuffer())).setMimeType('image/webp').setURI('');
  }
  const { EXTTextureWebP } = await import('@gltf-transform/extensions');
  if (doc.getRoot().listTextures().length) doc.createExtension(EXTTextureWebP).setRequired(true);
  await doc.transform(prune(), quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 12 }));
  // Автор и лицензия остаются на экране «Авторы», марки в файлы не попадают.
  const asset = doc.getRoot().getAsset();
  asset.extras = {}; asset.generator = 'prep-models';
  doc.getRoot().listMeshes().forEach((m) => m.listPrimitives().forEach((p) => (total += triCount(p))));
  doc.getRoot().listMaterials().forEach((m, i) => m.setName(cfg.matName?.(m.getName()) ?? 'm' + i));
  const file = path.join(out, cfg.out);
  await io().write(file, doc);
  console.log(cfg.out, 'tris', total, 'KB', (fs.statSync(file).size / 1024) | 0, 'size', all.max.map((x, i) => ((x - all.min[i]) * s).toFixed(2)).join('x'));
  for (const [k, v] of Object.entries(info)) console.log('  ', k.padEnd(15), v.c.map((x) => x.toFixed(2)).join(' '), ' box', v.b.min.map((x) => x.toFixed(2)).join(','), '/', v.b.max.map((x) => x.toFixed(2)).join(','));
}

const mid = (b, i) => (b.min[i] + b.max[i]) / 2;
const wheelName = (b) => { const x = (b.min[0] + b.max[0]) / 2, z = (b.min[2] + b.max[2]) / 2; return 'wheel_' + (z > 0 ? 'f' : 'r') + (x > 0 ? 'l' : 'r'); };

fs.rmSync(path.join(out, "x.glb"), { force: true });
const { cars, traffic } = await import('./model-config.mjs');
const only = process.argv[2];
const jobs = [...cars({ wheelName, mid }), ...traffic({ wheelName, mid })].filter((c) => !only || c.out.includes(only));
for (const c of jobs) await build(c);
