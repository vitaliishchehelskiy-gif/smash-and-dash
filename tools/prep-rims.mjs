// Готовит диски для тюнинга: node tools/prep-rims.mjs <папка с исходниками> -> public/models/rims/*.glb
// Результат: ось +X наружу, радиус обода 1, наружная кромка x=0. Логотипы и текстуры убраны, сетка упрощена.
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptSimplifier } from 'meshoptimizer';
import fs from 'node:fs';
import path from 'node:path';
import { RIMS } from './rims-config.mjs';

const dir = process.argv[2], out = path.resolve(import.meta.dirname, '..', 'public', 'models', 'rims'), only = process.argv[3];
if (!dir) { console.error('Укажи папку с исходными .glb'); process.exit(1); }
fs.mkdirSync(out, { recursive: true }); await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), docs = new Map(), TARGET = 6500, CREASE = Math.cos((38 * Math.PI) / 180);
/** роль материала -> [цвет, металл, шероховатость]; «face» перекрашивается в игре */
const LOOK = { face: [0.42, 1, 0.24], lip: [0.62, 1, 0.12], dark: [0.02, 0.5, 0.42], bolt: [0.3, 1, 0.25], gold: [[0.6, 0.42, 0.14], 1, 0.25], gray: [0.13, 1, 0.3], black: [0.012, 0.4, 0.25], white: [0.62, 0, 0.35] };

for (const cfg of RIMS) {
  if (only && cfg.id !== only) continue;
  if (!docs.has(cfg.src)) docs.set(cfg.src, await io.read(path.join(dir, cfg.src + '.glb')));
  const src = docs.get(cfg.src), roles = new Map(), v = [];
  for (const node of src.getRoot().listNodes()) for (const p of node.getMesh()?.listPrimitives() ?? []) {
    const role = cfg.role(node.getName(), p.getMaterial()?.getName() ?? ''); if (!role) continue;
    const M = node.getWorldMatrix(), a = p.getAttribute('POSITION'), idx = p.getIndices(), n = idx ? idx.getCount() : a.getCount(), r = roles.get(role) ?? roles.set(role, []).get(role);
    const det = M[0] * (M[5] * M[10] - M[6] * M[9]) - M[4] * (M[1] * M[10] - M[2] * M[9]) + M[8] * (M[1] * M[6] - M[2] * M[5]), order = det < 0 ? [0, 2, 1] : [0, 1, 2];
    for (let i = 0; i < n; i += 3) for (const k of order) {
      a.getElement(idx ? idx.getScalar(i + k) : i + k, v); const w = [0, 1, 2].map((c) => M[c] * v[0] + M[4 + c] * v[1] + M[8 + c] * v[2] + M[12 + c]);
      const [x, y, z] = w; r.push(...{ x: [x, y, z], '-x': [-x, y, -z], y: [y, z, x], '-y': [-y, x, z], z: [z, x, y], '-z': [-z, y, x] }[cfg.axis]); // повороты без зеркала
    }
  }
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (const r of roles.values()) for (let i = 0; i < r.length; i++) { mn[i % 3] = Math.min(mn[i % 3], r[i]); mx[i % 3] = Math.max(mx[i % 3], r[i]); }
  const cy = (mn[1] + mx[1]) / 2, cz = (mn[2] + mx[2]) / 2, R = (mx[1] - mn[1] + mx[2] - mn[2]) / 4; let lip = -1e9;
  for (const r of roles.values()) for (let i = 0; i < r.length; i += 3) if (Math.hypot(r[i + 1] - cy, r[i + 2] - cz) > R * 0.93) lip = Math.max(lip, r[i]);
  const w = (k) => Math.sqrt(roles.get(k).length) * ({ lip: 1.8, bolt: 0.5, dark: 0.8 }[k] ?? 1), all = [...roles.keys()].reduce((s, k) => s + w(k), 0), share = (k) => w(k) / all;
  const total = [...roles.values()].reduce((s, r) => s + r.length / 9, 0), doc = new Document(), buf = doc.createBuffer(), mesh = doc.createMesh('rim'); let tris = 0, depth = 0;
  for (const [role, r] of roles) {
    // склейка по положению
    const map = new Map(), P = [], ix = []; for (let i = 0; i < r.length; i += 3) { const q = [(r[i] - lip) / R, (r[i + 1] - cy) / R, (r[i + 2] - cz) / R], k = q.map((x) => Math.round(x * 6000)).join(); let j = map.get(k); if (j === undefined) { j = P.length / 3; map.set(k, j); P.push(...q); } ix.push(j); }
    let I = []; const seen = new Set(); for (let i = 0; i < ix.length; i += 3) { const t = [ix[i], ix[i + 1], ix[i + 2]]; if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) continue; const k = [...t].sort((a, b) => a - b).join(); if (seen.has(k)) continue; seen.add(k); I.push(...t); }
    const goal = Math.floor(Math.min(1, (TARGET * share(role)) / (r.length / 9)) * I.length / 3) * 3; let err = 0;
    if (goal < I.length) { const s = MeshoptSimplifier.simplify(new Uint32Array(I), new Float32Array(P), 3, goal, 0.02, ['Prune']); I = [...s[0]]; err = s[1]; }
    // нормали с изломом на острых рёбрах
    const fn = [], at = new Map(); for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3], e = [0, 1, 2].map((k) => P[b + k] - P[a + k]), f = [0, 1, 2].map((k) => P[c + k] - P[a + k]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const l = Math.hypot(...n) || 1e-12; fn.push({ u: n.map((x) => x / l), a: l }); for (let k = 0; k < 3; k++) (at.get(I[i + k]) ?? at.set(I[i + k], []).get(I[i + k])).push(i / 3); }
    const vm = new Map(), pos = [], nor = [], ind = []; for (let i = 0; i < I.length; i++) { const f = fn[(i / 3) | 0], s = [0, 0, 0]; for (const t of at.get(I[i])) { const g = fn[t]; if (f.u[0] * g.u[0] + f.u[1] * g.u[1] + f.u[2] * g.u[2] >= CREASE) for (let k = 0; k < 3; k++) s[k] += g.u[k] * g.a; } const l = Math.hypot(...s) || 1, n = s.map((x) => Math.round((x / l) * 127)), key = I[i] + '|' + n; let j = vm.get(key); if (j === undefined) { j = pos.length / 3; vm.set(key, j); for (let k = 0; k < 3; k++) pos.push(Math.round((P[I[i] * 3 + k] / 2) * 32767)); nor.push(...n, 0); depth = Math.min(depth, P[I[i] * 3]); } ind.push(j); }
    const pad = new Int16Array((pos.length / 3) * 3); pad.set(pos); const [c, m, ro] = LOOK[cfg.look?.[role] ?? role], col = Array.isArray(c) ? c : [c, c, c];
    mesh.addPrimitive(doc.createPrimitive().setMaterial(doc.createMaterial(role).setBaseColorFactor([...col, 1]).setMetallicFactor(m).setRoughnessFactor(ro).setDoubleSided(true)).setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint16Array(ind)).setBuffer(buf))
      .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(pad).setNormalized(true).setBuffer(buf)).setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(Int8Array.from(nor.filter((_, i) => i % 4 < 3))).setNormalized(true).setBuffer(buf)));
    tris += ind.length / 3; if (pos.length / 3 > 65535) throw Error('слишком много вершин'); if (err > 0.012) console.log('   ошибка упрощения', role, err.toFixed(4));
  }
  const ext = ALL_EXTENSIONS.find((e) => e.EXTENSION_NAME === 'KHR_mesh_quantization'); doc.createExtension(ext).setRequired(true);
  doc.createScene().addChild(doc.createNode('rim').setMesh(mesh).setScale([2, 2, 2]).setExtras({ depth: +(-depth).toFixed(3) }));
  const f = path.join(out, cfg.id + '.glb'); await io.write(f, doc); console.log(cfg.id, Math.round(total), '->', tris, 'тр.', (fs.statSync(f).size / 1024) | 0, 'КБ, глубина', (-depth).toFixed(2), [...roles.keys()].join());
}
