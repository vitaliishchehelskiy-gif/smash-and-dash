// Свои диски, собранные кодом: node tools/make-rims.mjs [имя] -> public/models/rims/*.glb
// Формат тот же, что у prep-rims: ось +X наружу, радиус обода 1, наружная кромка x=0; face перекрашивается в игре.
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import * as THREE from 'three';
import fs from 'node:fs';
import path from 'node:path';

const out = path.resolve(import.meta.dirname, '..', 'public', 'models', 'rims'), only = process.argv[2], CREASE = Math.cos((34 * Math.PI) / 180), TAU = Math.PI * 2;
const LOOK = { face: [0.42, 1, 0.24], lip: [0.62, 1, 0.12], dark: [0.02, 0.5, 0.42], bolt: [0.3, 1, 0.25], gold: [[0.6, 0.42, 0.14], 1, 0.25], gray: [0.13, 1, 0.3], black: [0.012, 0.4, 0.25], white: [0.62, 0, 0.35], bronze: [[0.36, 0.2, 0.1], 1, 0.3] };
const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, k) => a + (b - a) * k;
/** Плавная кривая по точкам [r, значение]: без волн между точками */
const curve = (...p) => { const n = p.length, d = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0])), m = p.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  return (r) => { if (r <= p[0][0]) return p[0][1]; for (let i = 1; i < n; i++) if (r <= p[i][0]) { const h = p[i][0] - p[i - 1][0], t = (r - p[i - 1][0]) / h, u = 1 - t; return p[i - 1][1] * (1 + 2 * t) * u * u + p[i][1] * t * t * (3 - 2 * t) + h * m[i - 1] * t * u * u - h * m[i] * t * t * u; } return p[n - 1][1]; }; };

/* Треугольники копятся по материалам: [x, y, z, ...] */
let T, SM; const tri = (m, ...p) => (T[m] ??= []).push(...p.flat()), quad = (m, a, b, c, d) => { tri(m, a, b, c); tri(m, a, c, d); };
const at = (x, r, a) => [x, Math.cos(a) * r, Math.sin(a) * r];
/** Тело вращения: точки [x, r] от внутренней стороны к наружной */
const lathe = (m, p, n = 72) => { for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = ((i + 1) / n) * TAU; for (let j = 1; j < p.length; j++) { const [x0, r0] = p[j - 1], [x1, r1] = p[j]; if (r0 > 1e-4) tri(m, at(x0, r0, a), at(x0, r0, b), at(x1, r1, b)); if (r1 > 1e-4) tri(m, at(x0, r0, a), at(x1, r1, b), at(x1, r1, a)); } } };
/** Обод: труба внутрь, полка и отполированная кромка. step — где кончается полка */
const barrel = (shelf = 0.1, r = 0.93, m = 'lip', inner = 'dark') => { lathe(inner, [[-1.1, 0.985], [-1.09, 0.955], [-0.95, 0.9], [-0.62, 0.885], [-0.3 - shelf, r - 0.02], [-0.02 - shelf, r - 0.005]]); lathe(m, [[-0.02 - shelf, r - 0.005], [-0.008 - shelf, r + 0.001], [-shelf * 0.5, r + 0.012], [-0.03, r + 0.02], [-0.014, r + 0.03], [-0.004, 0.966], [0, 0.978], [-0.002, 0.99], [-0.012, 0.998], [-0.05, 1]], 80); };
/** Спица: w — полуширина, x — высота лица, t — толщина, turn — поворот вдоль радиуса */
const spoke = (m, side, { n, r0, r1, w, x, t, turn = () => 0, ch = 0.014, crown = 0, N = 14, off = 0, valley = 0 }) => {
  for (let k = 0; k < n; k++) {
    const rows = [];
    for (let i = 0; i <= N; i++) {
      const r = mix(r0, r1, i / N), a = off + (k / n) * TAU + turn(r), da = (turn(r + 1e-3) - turn(r - 1e-3)) / 2e-3, tx = Math.cos(a) - r * da * Math.sin(a), ty = Math.sin(a) + r * da * Math.cos(a), l = Math.hypot(tx, ty), nx = -ty / l, ny = tx / l, cy = Math.cos(a) * r, cz = Math.sin(a) * r, W = w(r), c = Math.min(ch, W * 0.45);
      const P = (s, d) => { const y = cy + nx * s, z = cz + ny * s; return [x(Math.hypot(y, z)) + d, y, z]; };
      rows.push([P(-W, -t(r)), P(-W, -c), P(-W + c, 0), P(-W * 0.4, crown * 0.84 - valley * 0.9), P(0, crown - valley), P(W * 0.4, crown * 0.84 - valley * 0.9), P(W - c, 0), P(W, -c), P(W, -t(r))]);
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < 8; j++) quad(j === 0 || j === 7 ? side : m, rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]);
    for (let i = 0; i < N; i++) quad(side, rows[i][8], rows[i][0], rows[i + 1][0], rows[i + 1][8]);
  }
};
/** Пластина с вырезами: лицо и стенки разными материалами, затем изгиб по радиусу */
const plate = (m, side, shape, { depth, bevel = 0.012, x, sub = 0.075, seg = 8, bs = 2 }) => {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: bs, curveSegments: seg }), p = g.attributes.position, V = (i) => [p.getX(i), p.getY(i), p.getZ(i) - depth - bevel];
  const put = (mat, a, b, c) => { const L = [[a, b], [b, c], [c, a]].map(([u, v]) => Math.hypot(u[0] - v[0], u[1] - v[1])), i = L.indexOf(Math.max(...L)); if (L[i] > sub) { const q = [a, b, c], u = q[i], v = q[(i + 1) % 3], w = q[(i + 2) % 3], h = u.map((e, k) => (e + v[k]) / 2); put(mat, u, h, w); put(mat, h, v, w); return; } if (mat === m) (SM[m] ??= new Map()).set((T[m]?.length ?? 0) / 9, x); tri(mat, ...[a, b, c].map(([u, v, d]) => [x(Math.hypot(u, v)) + d, u, v])); };
  const wall = (a, b, c) => tri(side, ...[a, b, c].map(([u, v, d]) => [x(Math.hypot(u, v)) + d, u, v])); // лицо и стенки: у лица нормаль считается по кривой, иначе видна сетка
  for (const q of g.groups) for (let i = q.start; i < q.start + q.count; i += 3) { const a = V(i), b = V(i + 1), c = V(i + 2); if (Math.max(a[2], b[2], c[2]) < -depth - bevel * 0.99) continue; if (q.materialIndex === 0) put(m, a, b, c); else wall(a, b, c); }
};
const circle = (r, x = 0, y = 0) => new THREE.Path().absarc(x, y, r, 0, TAU, true), disc = (r, n = 80) => new THREE.Shape(Array.from({ length: n }, (_, i) => new THREE.Vector2(Math.cos((i / n) * TAU) * r, Math.sin((i / n) * TAU) * r)));
/** Пояс, в который вливаются спицы: лицо по той же кривой, внутренняя кромка скошена */
const belt = (m, x, a, b, t = 0.09) => lathe(m, [[x(a) - t, a + 0.004], [x(a) - 0.014, a], [x(a + 0.012), a + 0.012], [x((a + b) / 2), (a + b) / 2], [x(b), b]], 96);
/** Многоугольник со скруглёнными углами */
const soft = (p, k) => { const s = new THREE.Path(), n = p.length; for (let i = 0; i < n; i++) { const a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n], q = (u, v) => { const l = Math.hypot(v[0] - u[0], v[1] - u[1]), t = Math.min(0.49, k / l); return [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t]; }, e = q(b, a), f = q(b, c); s[i ? 'lineTo' : 'moveTo'](...e); s.quadraticCurveTo(...b, ...f); } s.closePath(); return s; };
const nut = (m, r, h, x, y, z, k = 6) => { const P = (i, R, d) => [x + d, y + Math.cos((i / k) * TAU) * R, z + Math.sin((i / k) * TAU) * R]; for (let i = 0; i < k; i++) { quad(m, P(i, r, -0.05), P(i + 1, r, -0.05), P(i + 1, r, h * 0.75), P(i, r, h * 0.75)); quad(m, P(i, r, h * 0.75), P(i + 1, r, h * 0.75), P(i + 1, r * 0.72, h), P(i, r * 0.72, h)); tri(m, [x + h, y, z], P(i, r * 0.72, h), P(i + 1, r * 0.72, h)); } };
/** Ступица: диск с пятью колодцами под гайки и колпачок */
const hub = (x, { r = 0.24, n = 5, pcd = 0.155, hole = 0.036, m = 'face', side = m, cap = 'bolt', cr = 0.085, ch = 0.03, off = 0 } = {}) => {
  const s = disc(r); for (let i = 0; i < n; i++) { const a = off + ((i + 0.5) / n) * TAU; s.holes.push(circle(hole, Math.cos(a) * pcd, Math.sin(a) * pcd)); nut('bolt', hole * 0.66, 0.03, x - 0.045, Math.cos(a) * pcd, Math.sin(a) * pcd); }
  plate(m, side, s, { depth: 0.1, bevel: 0.007, x: () => x, seg: 9, bs: 1, sub: 9 }); lathe('dark', [[x - 0.085, r - 0.02], [x - 0.085, 0]], 24);
  lathe(cap, [[x - 0.01, cr], [x + ch * 0.6, cr * 0.97], [x + ch * 0.92, cr * 0.86], [x + ch, cr * 0.7], [x + ch, 0]], 32);
};
/** Центральная гайка гоночного колеса */
const lock = (x) => { lathe('dark', [[x - 0.16, 0.21], [x - 0.012, 0.21], [x, 0.2], [x, 0.12]], 48); nut('bolt', 0.128, 0.075, x, 0, 0, 6); lathe('lip', [[x + 0.07, 0.07], [x + 0.095, 0.066], [x + 0.1, 0.056], [x + 0.1, 0.034], [x + 0.06, 0.03], [x + 0.06, 0]], 32); };

const RIMS = {
  // Громила: пять толстых сужающихся лап и глубокая полированная полка
  thrust: [{ face: 'gray' }, () => {
    barrel(0.3, 0.915); const x = curve([0.18, -0.125], [0.5, -0.13], [0.75, -0.18], [0.91, -0.27]);
    spoke('face', 'face', { n: 5, r0: 0.17, r1: 0.908, x, t: curve([0.2, 0.17], [0.9, 0.12]), w: (r) => 0.128 - 0.03 * step(0.18, 0.62, r) + 0.045 * step(0.6, 0.93, r), ch: 0.03, crown: 0.022, N: 18 });
    hub(-0.098, { r: 0.24, cap: 'lip', cr: 0.1, ch: 0.07, off: Math.PI / 5 });
  }],
  // Кирпич: двадцать тонких лучей, ступенчатая полка
  twenty: [{ face: 'white' }, () => {
    barrel(0.2, 0.9); lathe('face', [[-0.235, 0.83], [-0.222, 0.836], [-0.215, 0.85], [-0.215, 0.895], [-0.3, 0.9]], 96); const x = curve([0.24, -0.16], [0.5, -0.185], [0.85, -0.225]);
    spoke('face', 'face', { n: 20, r0: 0.23, r1: 0.85, x, t: () => 0.075, w: (r) => 0.018 + 0.012 * step(0.36, 0.24, r) + 0.016 * step(0.76, 0.85, r) ** 2, ch: 0.007, crown: 0.004, N: 9 });
    hub(-0.142, { r: 0.27, pcd: 0.175, cap: 'lip', cr: 0.1, ch: 0.05 });
    for (let i = 0; i < 40; i++) { const a = ((i + 0.5) / 40) * TAU; nut('bolt', 0.0125, 0.012, -0.215, Math.cos(a) * 0.872, Math.sin(a) * 0.872); }
  }],
  // Оса: пчелиные соты целиком из металла
  hive: [{ face: 'black' }, () => {
    barrel(0.1, 0.93); const p = 0.2, R = 0.097, s = disc(0.925), x = curve([0.22, -0.195], [0.55, -0.15], [0.92, -0.105]);
    for (let q = -5; q <= 5; q++) for (let r = -5; r <= 5; r++) { const u = p * (q + r / 2), v = p * r * Math.sqrt(0.75), d = Math.hypot(u, v); if (d < p * 1.5 || d > p * 4.02) continue; s.holes.push(soft(Array.from({ length: 6 }, (_, k) => { const a = -(k / 6) * TAU + Math.PI / 6; return [u + Math.cos(a) * R, v + Math.sin(a) * R]; }), 0.012)); }
    plate('face', 'face', s, { depth: 0.07, bevel: 0.01, x, sub: 0.2, seg: 1, bs: 1 }); hub(-0.188, { r: 0.215, pcd: 0.142, hole: 0.031, n: 5, cr: 0.08 });
  }],
  // Барон: пять широких лопастей, лицо проточено, стенки тёмные
  rotor: [{ face: 'face' }, () => {
    barrel(0.07, 0.945, 'lip'); const s = disc(0.945), x = curve([0.18, -0.2], [0.5, -0.12], [0.93, -0.055]), P = (r, a) => [Math.cos(a) * r, Math.sin(a) * r];
    for (let i = 0; i < 5; i++) { const o = (i / 5) * TAU, z = (r) => o + 0.42 * (r - 0.3); const arc = (r, a, b, n) => Array.from({ length: n }, (_, k) => P(r, mix(a, b, k / (n - 1))));
      s.holes.push(soft([P(0.3, z(0.3) + 0.12), ...[0.38, 0.46, 0.54, 0.62, 0.7, 0.78].map((r) => P(r, z(r) + mix(0.12, 0.3, step(0.28, 0.8, r)))), ...arc(0.875, z(0.875) + 0.3, z(0.875) + 0.86, 5), ...[0.78, 0.7, 0.62, 0.54, 0.46, 0.38].map((r) => P(r, z(r) + mix(0.62, 0.86, step(0.28, 0.8, r)))), P(0.3, z(0.3) + 0.62)].reverse(), 0.035)); // большое окно
      s.holes.push(soft([P(0.4, z(0.4) - 0.045), P(0.62, z(0.62) - 0.05), P(0.86, z(0.86) - 0.055), P(0.86, z(0.86) + 0.055), P(0.62, z(0.62) + 0.05), P(0.4, z(0.4) + 0.045)].reverse(), 0.02)); } // узкая прорезь по лопасти
    plate('face', 'dark', s, { depth: 0.1, bevel: 0.014, x, sub: 0.15, seg: 3, bs: 1 }); hub(-0.185, { r: 0.2, pcd: 0.13, hole: 0.028, side: 'dark', cr: 0.07, ch: 0.02 });
  }],
  // Комета: десять изогнутых лопаток, под центральную гайку
  comet: [{ face: 'gray' }, () => {
    barrel(0.06, 0.945); const x = curve([0.18, -0.235], [0.5, -0.16], [0.94, -0.055]), turn = (r) => 0.95 * Math.max(0, r - 0.17) ** 1.25; belt('face', x, 0.895, 0.95, 0.05);
    spoke('face', 'dark', { n: 10, r0: 0.17, r1: 0.92, x, turn, t: curve([0.2, 0.13], [0.9, 0.08]), w: (r) => 0.034 + 0.016 * step(0.3, 0.9, r) + 0.05 * step(0.8, 0.93, r) ** 2, ch: 0.01, crown: 0.012, N: 18 });
    spoke('face', 'dark', { n: 10, r0: 0.5, r1: 0.92, x: (r) => x(r) - 0.01, turn: (r) => turn(r) + 0.314 - 0.36 * Math.max(0, 0.92 - r), t: () => 0.06, w: (r) => 0.014 + 0.006 * step(0.5, 0.9, r) + 0.035 * step(0.82, 0.93, r) ** 2, ch: 0.006, crown: 0.004, N: 10 });
    lock(-0.21);
  }],
  // Комета: семь вилок и кольцо между ними
  halo: [{ face: 'black' }, () => {
    barrel(0.07, 0.94); const x = curve([0.18, -0.215], [0.5, -0.145], [0.93, -0.065]), n = 7, R = 0.545; belt('face', x, 0.89, 0.945, 0.05);
    spoke('face', 'face', { n, r0: 0.18, r1: R, x, t: () => 0.11, w: (r) => 0.05 + 0.02 * step(0.34, 0.2, r) + 0.03 * step(0.42, 0.54, r) ** 2, ch: 0.012, crown: 0.01, N: 9 });
    for (const q of [-1, 1]) spoke('face', 'face', { n, r0: R, r1: 0.915, x, turn: (r) => q * (0.045 + 0.36 * (r - R)), t: () => 0.095, w: (r) => 0.03 + 0.012 * step(0.66, 0.56, r) + 0.045 * step(0.8, 0.92, r) ** 2, ch: 0.01, crown: 0.006, N: 11 });
    lathe('lip', [[x(R) - 0.09, R - 0.026], [x(R) + 0.004, R - 0.024], [x(R) + 0.014, R - 0.016], [x(R) + 0.018, R], [x(R) + 0.018, R + 0.016], [x(R) + 0.008, R + 0.024], [x(R) - 0.09, R + 0.026]], 84); hub(-0.2, { r: 0.215, pcd: 0.14, hole: 0.031, cr: 0.072, ch: 0.022 });
  }],
  // Комета: десять прямых кованых спиц с ложбиной
  ten: [{ face: 'bronze' }, () => {
    barrel(0.08, 0.935); const x = curve([0.18, -0.265], [0.55, -0.18], [0.93, -0.075]); belt('face', x, 0.885, 0.94, 0.05);
    spoke('face', 'face', { n: 10, r0: 0.16, r1: 0.91, x, t: curve([0.2, 0.12], [0.9, 0.085]), w: (r) => 0.04 + 0.006 * step(0.4, 0.8, r) + 0.06 * step(0.76, 0.92, r) ** 2, ch: 0.009, crown: 0, valley: 0.013, N: 15 });
    lock(-0.24);
  }],
};

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), quant = ALL_EXTENSIONS.find((e) => e.EXTENSION_NAME === 'KHR_mesh_quantization');
for (const [id, [look, make]] of Object.entries(RIMS)) {
  if (only && id !== only) continue; T = {}; SM = {}; make(); const doc = new Document(), buf = doc.createBuffer(), mesh = doc.createMesh('rim'); let tris = 0, depth = 0;
  for (const [role, r] of Object.entries(T)) {
    const map = new Map(), P = [], I = []; for (let i = 0; i < r.length; i += 3) { const k = [0, 1, 2].map((j) => Math.round(r[i + j] * 8000)).join(); let j = map.get(k); if (j === undefined) { map.set(k, (j = P.length / 3)); P.push(r[i], r[i + 1], r[i + 2]); depth = Math.max(depth, -r[i]); } I.push(j); }
    const F = [], near = new Map(); for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i], I[i + 1], I[i + 2]].map((k) => new THREE.Vector3(...P.slice(k * 3, k * 3 + 3))), n = b.sub(a).cross(c.sub(a)), l = n.length(); if (l < 1e-9) { F.push(null); continue; } F.push({ u: n.divideScalar(l), l }); for (let k = 0; k < 3; k++) (near.get(I[i + k]) ?? near.set(I[i + k], []).get(I[i + k])).push(F.length - 1); }
    const vm = new Map(), pos = [], nor = [], ind = []; F.forEach((f, t) => { if (!f) return; for (let k = 0; k < 3; k++) { const i = I[t * 3 + k], s = new THREE.Vector3(), curved = SM[role]?.get(t); if (curved) { const y = P[i * 3 + 1], z = P[i * 3 + 2], q = Math.hypot(y, z) || 1e-6, e = (curved(q + 0.004) - curved(q - 0.004)) / 0.008; s.set(1, (-e * y) / q, (-e * z) / q); if (f.u.x < 0) s.negate(); } else for (const g of near.get(i)) if (F[g].u.dot(f.u) >= CREASE) s.addScaledVector(F[g].u, F[g].l); const n = s.normalize().toArray().map((v) => Math.round(v * 127)), key = i + '|' + n; let j = vm.get(key); if (j === undefined) { vm.set(key, (j = pos.length / 3)); pos.push(...P.slice(i * 3, i * 3 + 3).map((v) => Math.round((v / 2) * 32767))); nor.push(...n); } ind.push(j); } });
    if (pos.length / 3 > 65535) throw Error('слишком много вершин'); const [c, m, ro] = LOOK[look[role] ?? role], col = Array.isArray(c) ? c : [c, c, c], acc = (type, a, norm) => doc.createAccessor().setType(type).setArray(a).setNormalized(!!norm).setBuffer(buf);
    mesh.addPrimitive(doc.createPrimitive().setMaterial(doc.createMaterial(role).setBaseColorFactor([...col, 1]).setMetallicFactor(m).setRoughnessFactor(ro).setDoubleSided(true)).setIndices(acc('SCALAR', new Uint16Array(ind))).setAttribute('POSITION', acc('VEC3', new Int16Array(pos), true)).setAttribute('NORMAL', acc('VEC3', new Int8Array(nor), true))); tris += ind.length / 3;
  }
  doc.createExtension(quant).setRequired(true); doc.createScene().addChild(doc.createNode('rim').setMesh(mesh).setScale([2, 2, 2]).setExtras({ depth: +depth.toFixed(3) }));
  const f = path.join(out, id + '.glb'); await io.write(f, doc); console.log(id, tris, 'тр.', (fs.statSync(f).size / 1024) | 0, 'КБ', Object.keys(T).join());
}
