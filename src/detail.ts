// Доводит простые модели машин до правдоподобного вида: округляет кузов и арки, делает хром, фары, стёкла, колёса и номера.
import * as THREE from 'three';
import { FINISH } from './config.ts';
import { tier } from './tier.ts';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type Std = THREE.MeshStandardMaterial;
const body = (o: THREE.Object3D) => !/^(wheel_|steering)/.test(o.name);
/** Какие материалы округлять (кроме них — ничего, у решёток и так много треугольников) и сколько раз делить */
const REFINE: Record<string, { mats: string[]; levels: number; /** косинус угла, до которого грань сглаживается */ soft?: number; /** сколько раз разгладить нормали краски: у грубой сетки блики ломаются по треугольникам */ calm?: number }> = {
  car1: { mats: ['paint', 'glass', 'm1'], levels: 1 }, car2: { mats: ['paint', 'glass'], levels: 1 }, car3: { mats: ['paint', 'glass'], levels: 1 },
  car4: { mats: ['paint', 'glass', 'm1', 'm4', 'm5'], levels: 1, soft: 0.8, calm: 4 }, car5: { mats: ['paint', 'glass', 'm4'], levels: 2, soft: 0.8, calm: 4 },
};

/** Делит треугольники и выгибает рёбра по нормалям. Меняет геометрию модели один раз при загрузке. */
/** Во сколько приёмов скругляется кузов: на слабых телефонах ни одного */
export const rounds = (id: string) => Math.min(tier.q < 0 ? 0 : tier.q < 1 ? 1 : 9, REFINE[id]?.levels ?? 0);
export function smoothBody(model: THREE.Object3D, id: string, levels: number) {
  const cfg = REFINE[id], soft = cfg?.soft ?? 0.86; if (!cfg || !levels) return; model.updateMatrixWorld(true);
  const P: number[] = [], grid = new Map<number, number[]>(), cell = (a: number, b: number, c: number) => ((a + 2048) * 4096 + b + 2048) * 4096 + c + 2048, EPS = 0.0011, v = new THREE.Vector3(), n = new THREE.Vector3();
  const weld = (x: number, y: number, z: number) => { // близкие точки разных деталей считаем одной
    const a = Math.round(x / 0.004), b = Math.round(y / 0.004), c = Math.round(z / 0.004);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) for (const q of grid.get(cell(a + i, b + j, c + k)) ?? []) if (Math.abs(P[q * 3] - x) < EPS && Math.abs(P[q * 3 + 1] - y) < EPS && Math.abs(P[q * 3 + 2] - z) < EPS) return q;
    const q = P.length / 3, key = cell(a, b, c); P.push(x, y, z); if (grid.has(key)) grid.get(key)!.push(q); else grid.set(key, [q]); return q;
  };
  interface Tri { p: number[]; n: number[][]; uv: number[][]; mesh: number; mat: string }
  const meshes: THREE.Mesh[] = []; let tris: Tri[] = []; const nm = new THREE.Matrix3();
  for (const c of model.children) if (body(c)) c.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh) return; const mat = (m.material as Std).name; if (!cfg.mats.includes(mat)) return;
    const g = m.geometry, pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv, idx = g.index!, k = meshes.push(m) - 1; nm.getNormalMatrix(m.matrixWorld);
    const ids = new Int32Array(pos.count).fill(-1), ns: number[][] = [], us: number[][] = [];
    const point = (q: number) => { if (ids[q] < 0) { v.fromBufferAttribute(pos, q).applyMatrix4(m.matrixWorld); ids[q] = weld(v.x, v.y, v.z); n.fromBufferAttribute(nor, q).applyMatrix3(nm).normalize(); ns[q] = [n.x, n.y, n.z]; if (uv) us[q] = [uv.getX(q), uv.getY(q)]; } return ids[q]; };
    for (let i = 0; i < idx.count; i += 3) {
      const t: Tri = { p: [], n: [], uv: [], mesh: k, mat };
      for (let j = 0; j < 3; j++) { const q = idx.getX(i + j); t.p.push(point(q)); t.n.push(ns[q]); if (uv) t.uv.push(us[q]); }
      if (t.p[0] !== t.p[1] && t.p[1] !== t.p[2] && t.p[2] !== t.p[0]) tris.push(t);
    }
  });
  const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], norm = (a: number[]) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  // Нормали заново: в файле они сжаты до 8 бит, из-за этого отражения идут ступеньками
  const at: number[][] = Array.from({ length: P.length / 3 }, () => []), fn: number[][] = [], ang: number[][] = [];
  const sub = (a: number, b: number) => [P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]];
  tris.forEach((t, i) => {
    const e = sub(t.p[1], t.p[0]), f = sub(t.p[2], t.p[0]), c = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], area = Math.hypot(c[0], c[1], c[2]);
    let u = norm(c); if (dot(u, t.n[0]) + dot(u, t.n[1]) + dot(u, t.n[2]) < 0) u = u.map((x) => -x); fn.push(u); ang.push([]);
    for (let j = 0; j < 3; j++) { at[t.p[j]].push(i * 3 + j); const a = norm(sub(t.p[(j + 1) % 3], t.p[j])), b = norm(sub(t.p[(j + 2) % 3], t.p[j])); ang[i].push(area < 1e-9 ? 0 : Math.acos(Math.max(-1, Math.min(1, dot(a, b)))) * Math.min(1, area * 400)); }
  });
  const fresh = tris.map((t, i) => t.p.map((p, j) => {
    const s = [0, 0, 0]; for (const q of at[p]) { const k = (q / 3) | 0, c = q % 3, o = tris[k]; if (o.mat !== t.mat) continue; const d = dot(fn[i], fn[k]); if (d < soft && !(d > 0.3 && dot(o.n[c], t.n[j]) > 0.985)) continue; for (let x = 0; x < 3; x++) s[x] += fn[k][x] * ang[k][c]; }
    return Math.hypot(s[0], s[1], s[2]) > 1e-6 ? norm(s) : t.n[j];
  }));
  tris.forEach((t, i) => (t.n = fresh[i]));
  if (cfg.calm) { // углы треугольников с общей нормалью собираем в узлы и тянем каждый узел к соседям; через кромки не тянем
    const node: number[][] = [], N0: number[][] = [], at0: number[] = [], near: number[][] = [], wide: number[][] = [], edge = new Map<number, number>();
    const of = tris.map((t) => (t.mat !== 'paint' ? null : t.p.map((p, j) => { const l = (node[p] ??= []); let k = l.find((q) => dot(N0[q], t.n[j]) > 0.9999); if (k === undefined) { k = N0.push(t.n[j]) - 1; at0.push(p); near.push([]); wide.push([]); l.push(k); } return k; })));
    const link = (a: number, b: number, least: number) => { const p = at0[a] * 3, q = at0[b] * 3, w = 1 / Math.max(least, Math.hypot(P[p] - P[q], P[p + 1] - P[q + 1], P[p + 2] - P[q + 2])); near[a].push(b); wide[a].push(w); };
    for (const o of of) if (o) for (let j = 0; j < 3; j++) { const a = o[j], b = o[(j + 1) % 3], e = a < b ? a * 4194304 + b : b * 4194304 + a; link(a, b, 0.02); link(b, a, 0.02); edge.set(e, (edge.get(e) ?? 0) + 1); }
    const rim = new Uint8Array(N0.length); for (const [e, c] of edge) if (c === 1) rim[Math.floor(e / 4194304)] = rim[e % 4194304] = 1; // 1 — край листа, 2 — у края есть сосед через щель
    const box = new Map<number, number[]>(), S5 = 0.05, spot = (a: number, i: number, j: number, k: number) => cell(Math.floor(P[at0[a] * 3] / S5) + i, Math.floor(P[at0[a] * 3 + 1] / S5) + j, Math.floor(P[at0[a] * 3 + 2] / S5) + k);
    for (let a = 0; a < rim.length; a++) if (rim[a]) { const k = spot(a, 0, 0, 0), l = box.get(k); if (l) l.push(a); else box.set(k, [a]); }
    for (let a = 0; a < rim.length; a++) if (rim[a]) for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) for (const b of box.get(spot(a, i, j, k)) ?? []) if (b !== a && dot(N0[a], N0[b]) > 0.8) { const p = at0[a] * 3, q = at0[b] * 3; if (Math.hypot(P[p] - P[q], P[p + 1] - P[q + 1], P[p + 2] - P[q + 2]) < 0.045) { link(a, b, 0.006); rim[a] = 2; } } // крыло и дверь по обе стороны щели тоже соседи, иначе блик на стыке ломается
    let cur = N0; for (let it = 0; it < cfg.calm; it++) { const last = cur; cur = last.map((n, a) => { let x = 0, y = 0, z = 0, W = 0; const l = near[a], w = wide[a]; for (let i = 0; i < l.length; i++) { const m = last[l[i]], k = w[i] * Math.max(0, (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] - 0.82) / 0.18); W += k; x += m[0] * k; y += m[1] * k; z += m[2] * k; } if (!W) return n; const f = [0.6, 0.15, 0.5][rim[a]], g = f / W, h = 1 - f; return norm([n[0] * h + x * g, n[1] * h + y * g, n[2] * h + z * g]); }); }
    tris.forEach((t, i) => { const o = of[i]; if (o) t.n = o.map((k) => cur[k]); });
  }

  for (let lv = 0; lv < levels; lv++) {
    interface Edge { a: number; b: number; na: number[]; nb: number[]; count: number; ok: boolean; mid: number }
    const edges = new Map<number, Edge>(), key = (a: number, b: number) => (a < b ? a * 4194304 + b : b * 4194304 + a);
    for (const t of tris) for (let j = 0; j < 3; j++) {
      const k = (j + 1) % 3, sw = t.p[j] > t.p[k], a = sw ? k : j, b = sw ? j : k, id = key(t.p[a], t.p[b]), e = edges.get(id);
      if (!e) edges.set(id, { a: t.p[a], b: t.p[b], na: t.n[a], nb: t.n[b], count: 1, ok: true, mid: -1 }); else { e.count++; if (dot(e.na, t.n[a]) < 0.97 || dot(e.nb, t.n[b]) < 0.97) e.ok = false; }
    }
    const smooth = (e: Edge) => e.ok && e.count === 2 && dot(e.na, e.nb) > 0.4, creases: Edge[][] = [];
    for (const e of edges.values()) if (!smooth(e)) { (creases[e.a] ??= []).push(e); (creases[e.b] ??= []).push(e); }
    // Кромка (арка, край капота) продолжает соседнюю кромку плавно, если угол между ними небольшой
    const tangent = (e: Edge, p: number, dir: number[]) => { let best = 0.76, t = dir; for (const o of creases[p] ?? []) if (o !== e) { const q = o.a === p ? o.b : o.a, w = norm(p === e.a ? sub(p, q) : sub(q, p)), d = dot(w, dir); if (d > best) { best = d; t = norm([w[0] + dir[0], w[1] + dir[1], w[2] + dir[2]]); } } return t; };
    for (const e of edges.values()) {
      const A = [P[e.a * 3], P[e.a * 3 + 1], P[e.a * 3 + 2]], B = [P[e.b * 3], P[e.b * 3 + 1], P[e.b * 3 + 2]], d = sub(e.b, e.a), len = Math.hypot(d[0], d[1], d[2]), M = A.map((x, i) => (x + B[i]) / 2);
      if (smooth(e)) {
        const wa = dot(d, e.na) / 8, wb = -dot(d, e.nb) / 8, s = [0, 1, 2].map((i) => -(wa * e.na[i] + wb * e.nb[i])), l = Math.hypot(s[0], s[1], s[2]), c = l > len * 0.1 ? (len * 0.1) / l : 1; for (let i = 0; i < 3; i++) M[i] += s[i] * c;
      } else if (len > 0.02) { const u = d.map((x) => x / len), ta = tangent(e, e.a, u), tb = tangent(e, e.b, u); for (let i = 0; i < 3; i++) M[i] += (ta[i] - tb[i]) * len / 8; }
      e.mid = P.length / 3; P.push(M[0], M[1], M[2]);
    }
    const next: Tri[] = [];
    for (const t of tris) {
      const m = [0, 1, 2].map((j) => edges.get(key(t.p[j], t.p[(j + 1) % 3]))!.mid), mn = [0, 1, 2].map((j) => norm(t.n[j].map((x, i) => x + t.n[(j + 1) % 3][i]))), mu = t.uv.length ? [0, 1, 2].map((j) => t.uv[j].map((x, i) => (x + t.uv[(j + 1) % 3][i]) / 2)) : [];
      const add = (p: number[], q: number[][], u: number[][]) => next.push({ p, n: q, uv: t.uv.length ? u : [], mesh: t.mesh, mat: t.mat });
      for (let j = 0; j < 3; j++) { const k = (j + 2) % 3; add([t.p[j], m[j], m[k]], [t.n[j], mn[j], mn[k]], [t.uv[j], mu[j], mu[k]]); } add(m, mn, mu);
    }
    tris = next;
  }
  meshes.forEach((m, k) => {
    const made: { n: number[]; u: number[] }[] = [], pos: number[] = [], nor: number[] = [], uvs: number[] = [], idx: number[] = [], map = new Map<number, number[]>(), inv = m.matrixWorld.clone().invert(), back = new THREE.Matrix3().getNormalMatrix(inv);
    for (const t of tris) if (t.mesh === k) for (let j = 0; j < 3; j++) {
      const q = t.n[j], u = t.uv[j], same = map.get(t.p[j]) ?? []; let i = same.find((k) => { const c = made[k]; return dot(c.n, q) > 0.99999 && (!u || Math.abs(c.u[0] - u[0]) + Math.abs(c.u[1] - u[1]) < 0.0004); });
      if (i === undefined) { i = pos.length / 3; made.push({ n: q, u }); same.push(i); map.set(t.p[j], same); v.set(P[t.p[j] * 3], P[t.p[j] * 3 + 1], P[t.p[j] * 3 + 2]).applyMatrix4(inv); pos.push(v.x, v.y, v.z); n.set(q[0], q[1], q[2]).applyMatrix3(back).normalize(); nor.push(n.x, n.y, n.z); if (u) uvs.push(u[0], u[1]); }
      idx.push(i);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); if (uvs.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); m.geometry = g;
  });
}

/** Глушитель «Осы» в модели слит с салоном — отделяем, чтобы сделать его стальным */
export function splitExhaust(model: THREE.Object3D) {
  model.updateMatrixWorld(true); const v = new THREE.Vector3(), add: [THREE.Object3D, THREE.Mesh][] = [];
  model.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh || (m.material as Std).name !== 'interior') return; const g = m.geometry, p = g.attributes.position, idx = g.index!, tail: number[] = [], rest: number[] = [];
    for (let i = 0; i < idx.count; i += 3) { let out = true; for (let j = 0; j < 3; j++) { v.fromBufferAttribute(p, idx.getX(i + j)).applyMatrix4(m.matrixWorld); if (v.z > -1.7 || v.y > 0.45) out = false; } (out ? tail : rest).push(idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)); }
    if (!tail.length) return; const a = g.clone(), b = g.clone(); a.setIndex(tail); b.setIndex(rest); m.geometry = b; const steel = (m.material as Std).clone(); steel.name = 'exhaust'; const q = new THREE.Mesh(a, steel); q.name = 'exhaust'; q.position.copy(m.position); q.quaternion.copy(m.quaternion); q.scale.copy(m.scale); add.push([m.parent!, q]);
  });
  for (const [p, q] of add) p.add(q);
}

/** Каждому отдельному фонарю — свои координаты от -1 до 1: по ним рисуются отражатель и кромка */
export function lampCoords(model: THREE.Object3D) {
  model.updateMatrixWorld(true); const v = new THREE.Vector3();
  model.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh || !['lights', 'taillights', 'm6'].includes((m.material as Std).name) || (m.material as Std).map) return;
    const g = m.geometry, p = g.attributes.position, idx = g.index!, par = Array.from({ length: p.count }, (_, i) => i), find = (a: number): number => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; }, seen = new Map<string, number>(), w: number[][] = [];
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); w.push([v.x, v.y]); const k = `${Math.round(v.x * 500)},${Math.round(v.y * 500)},${Math.round(v.z * 500)}`; if (seen.has(k)) par[find(i)] = find(seen.get(k)!); else seen.set(k, i); }
    for (let i = 0; i < idx.count; i += 3) { par[find(idx.getX(i))] = find(idx.getX(i + 1)); par[find(idx.getX(i + 1))] = find(idx.getX(i + 2)); }
    const box = new Map<number, number[]>(); w.forEach(([x, y], i) => { const r = find(i), b = box.get(r) ?? [9, 9, -9, -9]; b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); box.set(r, b); });
    const a: number[] = []; w.forEach(([x, y], i) => { const b = box.get(find(i))!, sx = (b[2] - b[0]) / 2 || 1, sy = (b[3] - b[1]) / 2 || 1; a.push((x - b[0]) / sx - 1, (y - b[1]) / sy - 1, sx / sy); });
    m.geometry = g.clone(); m.geometry.setAttribute('lamp', new THREE.Float32BufferAttribute(a, 3));
  });
}

/* ---------- материалы ---------- */
const inject = (m: THREE.Material, key: string, f: (s: { vertexShader: string; fragmentShader: string }) => void) => { m.onBeforeCompile = (s) => f(s); m.customProgramCacheKey = () => key; };
const after = (s: string, chunk: string, code: string) => s.replace(`#include <${chunk}>`, `#include <${chunk}>\n${code}`);
const VW = (s: { vertexShader: string; fragmentShader: string }) => { s.vertexShader = 'varying vec3 vW;\n' + after(s.vertexShader, 'project_vertex', 'vW = (modelMatrix * vec4(transformed, 1.)).xyz;'); s.fragmentShader = 'varying vec3 vW;\n' + s.fragmentShader; };

export interface PaintFx { uFin: { value: number }; uVin: { value: THREE.Texture | null }; uOn: { value: number }; uHalf: { value: number }; /** наклон рисунка: насколько он уходит назад на каждый метр вверх, одинаково на бортах и сверху; второе число — докуда к носу он действует */ uCut: { value: THREE.Vector3 } }
/** Отделка краски: номер для шейдера, шероховатость, лак, металл, отражения */
export const PAINTS: Record<string, { n: number; rough: number; coat: number; cr: number; metal: number; env: number }> = {
  '': { n: 0, rough: 0.6, coat: 1, cr: 0.05, metal: -1, env: 0.72 }, metal: { n: 1, rough: 0.34, coat: 1, cr: 0.04, metal: 0.75, env: 1.1 }, pearl: { n: 2, rough: 0.4, coat: 1, cr: 0.03, metal: 0.45, env: 1 },
  satin: { n: 3, rough: 0.42, coat: 0.35, cr: 0.45, metal: 0.35, env: 0.9 }, matte: { n: 6, rough: 0.92, coat: 0, cr: 1, metal: 0, env: 0.7 }, chameleon: { n: 4, rough: 0.3, coat: 1, cr: 0.03, metal: 0.8, env: 1.2 }, chrome: { n: 5, rough: 0.07, coat: 0, cr: 0, metal: 1, env: 1.25 },
  candy: { n: 7, rough: 0.26, coat: 1, cr: 0.02, metal: 0.6, env: 1.15 }, raw: { n: 8, rough: 0.4, coat: 0.25, cr: 0.3, metal: 0.95, env: 1.05 },
};
const CP = (s: { vertexShader: string; fragmentShader: string }) => { s.vertexShader = 'attribute vec3 cp; attribute vec3 cn; varying vec3 vCP; varying vec3 vCN;\n' + after(s.vertexShader, 'begin_vertex', 'vCP = cp; vCN = cn;'); s.fragmentShader = 'varying vec3 vCP; varying vec3 vCN;\n' + s.fragmentShader; };
/** Краска: темнеет к краям, лак с отражением, лёгкая дорожная пыль понизу, наклейки под лаком. Блик ограничен, иначе он засвечивает кадр */
export function paintMat(name: string) {
  const p = new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.05, specularIntensity: 0.05 }); p.name = name;
  const u: PaintFx = { uFin: { value: 0 }, uVin: { value: null }, uOn: { value: 0 }, uHalf: { value: 2.5 }, uCut: { value: new THREE.Vector3(0, 9, 1) } }; p.userData.fx = u;
  p.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); VW(s); CP(s);
    s.fragmentShader = 'uniform float uFin, uOn, uHalf; uniform vec3 uCut; uniform sampler2D uVin;\nfloat h31(vec3 p){ p = fract(p * .1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }\n' + after(s.fragmentShader, 'normal_fragment_maps', `float nv = saturate(abs(dot(normal, normalize(vViewPosition)))); vec3 bc = diffuseColor.rgb;
      if (uFin > .5 && uFin < 2.5) { vec3 q = vCP * 420.; float fd = 1. - smoothstep(.25, 1.1, max(fwidth(q.x), max(fwidth(q.y), fwidth(q.z)))); float fl = h31(floor(q)); bc *= mix(1.35, .75 + fl * 1.5, fd); if (uFin > 1.5) bc += (vec3(.5, .55, .62) * .22 + .5 * bc) * pow(1. - nv, 1.6) + vec3(.02, .03, .06) * fd * fl; }
      if (uFin > 6.5) { vec3 q = vCP * 360.; float fd = 1. - smoothstep(.25, 1.1, max(fwidth(q.x), max(fwidth(q.y), fwidth(q.z))));
        if (uFin < 7.5) { float fl = h31(floor(q)); vec3 deep = bc * bc * .55 + bc * .12; bc = mix(deep, bc * 1.7 + bc * bc * .8, pow(nv, 1.7)); bc *= 1. + fd * (fl * fl * 1.5 - .5); } // прозрачный цвет поверх серебра: в лоб светится, к краям густой
        else { vec3 c0 = vec3(floor(vCP.x * 260.) * step(.6, abs(vCN.y)), floor(vCP.y * 260.) * (1. - step(.6, abs(vCN.y))), floor(vCP.z * 5.)); float br = 1. - smoothstep(.3, 1.2, max(fwidth(vCP.x), fwidth(vCP.y)) * 260.), st = h31(c0) - .5, bl = sin(vCP.z * 3.1 + sin(vCP.y * 5.) * 1.3) * sin(vCP.x * 4.3 + vCP.z * 1.7); vec3 tint = bc / max(max(bc.r, max(bc.g, bc.b)), .02); bc = vec3(.33, .34, .355) * mix(vec3(1.), tint, .1) * (1. + st * .3 * br + bl * .07); roughnessFactor = clamp(roughnessFactor + st * .16 * br, .1, 1.); } // шлифованная сталь: штрихи вдоль кузова
      }
      if (uFin > 3.5 && uFin < 4.5) { float hq = nv * .5 + vCN.y * .1 + dot(bc, vec3(1.7, .4, 2.6)); bc = pow(.5 + .5 * cos(6.2832 * (hq + vec3(0., .36, .7))), vec3(1.6)) * .34 + .01; }
      if (uFin > 5.5 && uFin < 6.5) bc = bc * 1.05 + .026 + .04 * pow(1. - nv, 2.);
      if (uFin > 4.5 && uFin < 5.5) { float ry = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix).y; float lb = dot(bc, vec3(.33)); bc = mix(vec3(.72), bc / max(max(bc.r, max(bc.g, bc.b)), .02) * .8, clamp((max(bc.r, max(bc.g, bc.b)) - min(bc.r, min(bc.g, bc.b))) * 6., 0., .92)) * mix(.45, 1., smoothstep(.0, .1, lb)); bc *= ry < .02 ? mix(.16, .75, smoothstep(.0, .9, .02 - ry)) : mix(.3, 1.35, smoothstep(.02, .3, ry)); // тёмная линия горизонта, как в настоящем хроме
        #ifndef USE_ENVMAP
        metalnessFactor = .35;
        #endif
      }
      if (uOn > .5) { // борта и верх берутся из разных полос картинки; изнанка дверей и крыльев без наклеек, бока ковшей на капоте — по виду сверху
        float vz = clamp((uHalf - vCP.z - (vCP.z < uCut.y ? uCut.x * (vCP.y - 1.) : 0.)) / (2. * uHalf), .001, .999); vec3 an = abs(normalize(vCN));
        float tz = vz, dn = (1. - vCP.y) / (2. * uHalf); if (uOn > 1.5 && an.z > .7) tz = clamp(vCN.z > 0. ? abs(vz - dn) : 1. - abs(1. - vz - dn), .001, .999); // узор на бамперах идёт дальше, а не вытягивается
        vec4 vs = texture2D(uVin, vec2(vz, 1. - (340. * (1. - clamp(vCP.y / 1.5, .005, .995)) + (vCP.x < 0. ? 340. : 0.)) / 1024.)), vt = texture2D(uVin, vec2(tz, 1. - (680. + 344. * (.5 + clamp(vCP.x / 2.1, -.495, .495))) / 1024.));
        bool sd = an.x > .62 + clamp((vCP.y - uCut.z) * 1.6, -.12, .2) && abs(vCP.x) > .45; vec4 vd = sd ? vs : vt; if (!gl_FrontFacing || (sd && vCN.x * vCP.x < 0.)) vd.a = 0.; vec3 vc = pow(vd.rgb, vec3(1.3)) * .5; bc = mix(bc, vc, vd.a); if (uFin > 3.5 && uFin != 6.) metalnessFactor = mix(metalnessFactor, .1, vd.a), roughnessFactor = mix(roughnessFactor, .45, vd.a);
      }
      diffuseColor.rgb = bc * mix(.55, 1.12, nv); float dust = smoothstep(.5, .12, vW.y) * .4; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.075, .068, .06), dust);`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoatF90 = .5; // под острым углом лак не должен выбеливать цвет\n#endif\n')
      .replace('#include <opaque_fragment>', 'outgoingLight = min(outgoingLight, vec3(2.6)); outgoingLight = mix(outgoingLight, totalDiffuse, dust * .8);\n#include <opaque_fragment>');
  };
  p.customProgramCacheKey = () => 'paint'; return p;
}
/** Карбон: плетение по осям машины, издалека сливается в ровный тон */
export const carbonMat = (() => { const list: THREE.MeshPhysicalMaterial[] = []; return (satin = false) => { // satin — полуматовый для сплиттеров и стоек: небо не выбеливает плоские места
  if (list[+satin]) return list[+satin]; const m = (list[+satin] = new THREE.MeshPhysicalMaterial({ clearcoat: satin ? 0.12 : 1, clearcoatRoughness: satin ? 0.3 : 0.04, specularIntensity: 0.3, roughness: 0.45, metalness: 0.2, envMapIntensity: satin ? 0.5 : 0.8, side: THREE.DoubleSide })); m.name = 'carbon';
  inject(m, 'carbon', (s) => { CP(s); s.fragmentShader = after(s.fragmentShader, 'normal_fragment_maps', 'vec3 an = abs(normalize(vCN)); vec2 q = (an.y > .55 ? vCP.xz : an.x > .55 ? vCP.zy : vCP.xy) * 165.; vec2 ce = floor(q); float tw = step(2., mod(ce.x + ce.y, 4.)), fr = tw > .5 ? fract(q.x) : fract(q.y), fd = 1. - smoothstep(.3, 1.2, max(fwidth(q.x), fwidth(q.y))); float sh = mix(.012, .032, tw) * (.7 + .6 * sin(fr * 3.1416)); diffuseColor.rgb = vec3(mix(.018, sh, fd)); roughnessFactor = mix(.45, tw > .5 ? .3 : .55, fd);').replace('#include <opaque_fragment>', 'outgoingLight = min(outgoingLight, vec3(2.6));\n#include <opaque_fragment>'); });
  return m; }; })();
/** Чёрная сетка с шестигранными ячейками для воздухозаборников */
export const netMat = () => { const m = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.6, side: THREE.DoubleSide }); m.name = 'net';
  inject(m, 'net', (s) => { CP(s); s.fragmentShader = after(s.fragmentShader, 'normal_fragment_maps', 'vec3 an = abs(normalize(vCN)); vec2 q = (an.y > .55 ? vCP.xz : an.x > .55 ? vCP.zy : vCP.xy) * 62.; vec2 hs = vec2(1., 1.732); vec4 hc = floor(vec4(q, q - vec2(.5, .866)) / hs.xyxy) + .5; vec4 hh = vec4(q - hc.xy * hs, q - vec2(.5, .866) - hc.zw * hs); vec2 c = abs(dot(hh.xy, hh.xy) < dot(hh.zw, hh.zw) ? hh.xy : hh.zw); float d = max(dot(c, hs * .5), c.x), aa = max(fwidth(q.x), fwidth(q.y)), e = mix(smoothstep(.36 - aa, .4 + aa, d), .35, smoothstep(.5, 1.4, aa)); diffuseColor.rgb = mix(vec3(.002), vec3(.16), e); metalnessFactor = e * .6; roughnessFactor = mix(1., .4, e);'); }); return m; };
/** Записывает в каждую вершину краски её место на машине: детали двигаются, а рисунок остаётся на них */
export function carCoords(model: THREE.Object3D) {
  model.updateMatrixWorld(true); const v = new THREE.Vector3(), N = new THREE.Matrix3();
  model.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh || (m.material as THREE.Material).name !== 'paint') return; if (m.geometry.attributes.cp) m.geometry = m.geometry.clone();
    const g = m.geometry, p = g.attributes.position, n = g.attributes.normal, a = new Float32Array(p.count * 3), b = new Float32Array(p.count * 3); N.getNormalMatrix(m.matrixWorld);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).toArray(a, i * 3); v.fromBufferAttribute(n, i).applyMatrix3(N).normalize().toArray(b, i * 3); } g.setAttribute('cp', new THREE.BufferAttribute(a, 3)); g.setAttribute('cn', new THREE.BufferAttribute(b, 3)); });
}
/** Стекло: прозрачное, но отражения на нём видны полностью */
export function glassFx(m: THREE.Material) {
  inject(m, 'glass', (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = min(outgoingLight, vec3(3.)); vec3 sp = min(totalSpecular, vec3(1.)); diffuseColor.a = clamp(diffuseColor.a + dot(sp, vec3(.33)) * 1.4, 0., 1.);\n#include <opaque_fragment>'); });
}
/** Общая текстура отделки: светлые серые места — хром, остальное — пластик и резина */
function trimFx(m: Std, bright: number) {
  m.metalness = 1; m.roughness = 1; m.envMapIntensity = 1.15;
  inject(m, 'trim' + bright, (s) => {
    s.fragmentShader = after(after(s.fragmentShader, 'map_fragment', `float hi = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), lo = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)), chrome = smoothstep(.16, .42, hi) * smoothstep(.35, .12, (hi - lo) / (hi + .001)); float amber = smoothstep(.55, .8, (hi - lo) / (hi + .001)) * step(.25, hi); diffuseColor.rgb = mix(diffuseColor.rgb * .8, vec3(${bright.toFixed(2)}), chrome * .8); diffuseColor.rgb *= mix(1., .55, amber);`), 'metalnessmap_fragment', 'metalnessFactor = chrome; roughnessFactor = mix(mix(.5, .13, chrome), .12, amber);')
      .replace('#include <opaque_fragment>', 'outgoingLight = min(outgoingLight, vec3(2.6));\n#include <opaque_fragment>');
  });
}
/** Фара или фонарь без текстуры: отражатель с гранями под рифлёным стеклом */
function lampFx(m: Std, kind: 'head' | 'tail' | 'led') {
  m.metalness = kind === 'head' ? 0.9 : 0; m.roughness = 0.12; m.envMapIntensity = kind === 'head' ? 1 : kind === 'led' ? 0.35 : 1.2;
  inject(m, 'lamp' + kind, (s) => {
    s.vertexShader = 'attribute vec3 lamp; varying vec3 vL;\n' + after(s.vertexShader, 'begin_vertex', 'vL = lamp;');
    const f = 'varying vec3 vL;\n' + s.fragmentShader;
    s.fragmentShader = (kind === 'head'
      ? after(after(f, 'map_fragment', `bool rd = vL.z < 1.35; float lr = rd ? length(vL.xy) : max(abs(vL.x), abs(vL.y)), la = atan(vL.y, vL.x);
          float bulb = rd ? smoothstep(.26, .16, lr) : 0., rib = rd ? sin(la * 28.) * smoothstep(.2, .45, lr) : sin(vL.x * 40.);
          diffuseColor.rgb = mix(vec3(.62, .64, .66) * (.72 + .28 * rib), vec3(.9, .88, .8), bulb) * mix(1., .1, smoothstep(.84, .95, lr)) * mix(1., .45, smoothstep(.3, .22, lr) * (1. - bulb));`),
        'normal_fragment_maps', 'normal = normalize(normal + vec3(rib * .16, (rd ? cos(la * 14.) * .1 : 0.) + vL.y * .25, 0.));').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= rd ? bulb + .22 * smoothstep(.95, .3, lr) : 0.;')
      : kind === 'led' ? after(f, 'map_fragment', `float cell = step(vL.z, 3.5), edge = max(abs(vL.x), abs(vL.y)), bar = cell * smoothstep(.5, .66, edge) * smoothstep(1., .9, edge); // светодиодная рамка в каждой секции, между ними тёмное стекло
          diffuseColor.rgb = mix(vec3(.035, .002, .002), vec3(.3, .012, .01), bar);`).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= mix(.05 + cell * .09, 1.7, bar);')
      : after(after(f, 'map_fragment', 'float rx = sin(vL.x * vL.z * 26.), ry = sin(vL.y * 9.); diffuseColor.rgb *= (.42 + .2 * rx * ry) * mix(1., .25, smoothstep(.86, 1., max(abs(vL.x), abs(vL.y))));'),
        'normal_fragment_maps', 'normal = normalize(normal + vec3(rx * .06, ry * .06, 0.));')).replace('#include <opaque_fragment>', 'outgoingLight = min(outgoingLight, vec3(2.6));\n#include <opaque_fragment>');
  });
}
const lum = (c: THREE.Color) => c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
/** Настраивает прочие материалы кузова (краску, стекло и салон настраивает CarView) */
export function trimMat(id: string, name: string, c: Std) {
  if (id === 'car1' && name === 'm1') return trimFx(c, 0.78);
  if (id === 'car2' && name === 'm1') return trimFx(c, 0.6);
  if (id === 'car2' && name === 'm3') return trimFx(c, 0.42);
  if (id === 'car2' && name === 'm6') { c.color.setRGB(0.75, 0.16, 0); return lampFx(c, 'tail'); }
  if (id === 'car4' && name === 'm13') { c.transparent = true; c.opacity = 0.06; c.color.set(0x0a0d10); c.metalness = 0; c.roughness = 0.04; c.depthWrite = false; return glassFx(c); } // прозрачный колпак фары
  if (id === 'car4' && name === 'm5' || name === 'm16') { c.metalness = 1; c.roughness = 0.2; c.color.setScalar(0.6); return; }
  if (name === 'exhaust') { c.color.setScalar(0.5); c.metalness = 1; c.roughness = 0.24; c.side = THREE.DoubleSide; return; }
  if (name === 'black') { c.map = null; c.color.setScalar(0.012); c.metalness = 0; c.roughness = 0.35; return; }
  if (name === 'gloss') { c.color.setScalar(0.006); c.metalness = 0; c.roughness = 0.14; return; }
  if (name === 'cap') { c.color.setScalar(0.1); c.metalness = 1; c.roughness = 0.3; return; }
  if (name === 'engine') { c.color.setScalar(0.03); c.metalness = 0.4; c.roughness = 0.5; return; }
  if (id === 'car4' && name === 'm6') { c.color.setScalar(0.006); c.metalness = 0; c.roughness = 0.16; return; }
  if (id === 'car5' && name === 'm1') { c.color.setScalar(0.01); c.metalness = 0; c.roughness = 0.76; return; } // чёрный пластик: иначе соты на солнце становятся золотыми
  if (id === 'car5' && name === 'm10') { c.color.setRGB(0.05, 0.002, 0.002); c.metalness = 0; c.roughness = 0.08; return; }
  if (id === 'car4' && /^m(1|14)$/.test(name)) { c.color.setScalar(0.004); c.metalness = 0; c.roughness = 0.16; return; } // рамки стёкол — чёрный лак
  if (id === 'car4' && name === 'm4') { c.color.setScalar(0.01); c.metalness = 0; c.roughness = 0.5; c.envMapIntensity = 0.6; return; }
  if (id === 'car4' && /^m(9|15)$/.test(name)) { c.metalness = 0; c.roughness = 0.7; if (name === 'm9') c.color.setScalar(0.002); return; } // решётка
  if (id === 'car3' && name === 'm11') { c.metalness = 0.8; c.roughness = 0.3; return; }
  if (!c.map && lum(c.color) > 0.25) { c.metalness = 1; c.roughness = THREE.MathUtils.clamp(c.roughness, 0.14, 0.35); return; }
  c.metalness = 0; c.roughness = THREE.MathUtils.clamp(c.roughness, 0.34, 0.8);
}
/** Яркость стекла: габариты, стоп-сигнал, фары. Текстуры у моделей разной темноты */
const LAMP: Record<string, [number, number, number]> = { car1: [0.4, 2.4, 1.1], car2: [0.1, 0.8, 1.6], car3: [0.8, 4, 1.6], car4: [0.32, 2.4, 0.6], car5: [0.25, 1.8, 1.3] };
export function lampMat(id: string, name: string, c: Std) {
  const tail = name === 'taillights';
  if (!c.map && id === 'car2') lampFx(c, tail ? 'tail' : 'head'); else if (tail && id === 'car5') lampFx(c, 'led');
  else { c.metalness = 0; c.roughness = 0.08; c.envMapIntensity = 1.2; if (c.map) inject(c, 'lampmap', (s) => { s.fragmentShader = after(s.fragmentShader, 'emissivemap_fragment', 'totalEmissiveRadiance *= smoothstep(.1, .5, max(emissiveColor.r, max(emissiveColor.g, emissiveColor.b))); // тёмные места фары не светят'); }); }
  if (tail && !c.map && id !== 'car2') c.color.setRGB(0.4, 0.008, 0.006); c.emissive.set(tail ? 0xff1408 : 0xfff4dc); c.emissiveMap = c.map;
  const [run, stop] = LAMP[id] ?? [0.5, 2, 1]; c.userData.run = run; c.userData.stop = stop; c.emissiveIntensity = tail ? run : (LAMP[id]?.[2] ?? 1);
}

/* ---------- колёса ---------- */
interface WheelSpec { rim: number; kind: 'classic' | 'twin' | 'mesh' | 'none'; metal: number; rough: number; caliper: number; stripe?: boolean }
/** Доля диска в радиусе колеса, когда стоят купленные диски */
const CUSTOM_RIM: Record<string, number> = { car1: 0.72 };
const WHEELS: Record<string, WheelSpec> = {
  car1: { rim: 0.63, kind: 'classic', metal: 0x9a9c9e, rough: 0.16, caliper: 0x2a2b2d, stripe: true },
  car4: { rim: 0.79, kind: 'twin', metal: 0x9ea1a5, rough: 0.2, caliper: 0xa01414 },
  car5: { rim: 0.8, kind: 'mesh', metal: 0x2c2e32, rough: 0.24, caliper: 0xc79a10 },
};
let discTex: THREE.Texture | null = null;
function disc() {
  if (discTex) return discTex; const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d')!; x.fillStyle = '#8d8f92'; x.fillRect(0, 0, 256, 256);
  for (let r = 40; r < 128; r += 1.5) { x.strokeStyle = `rgba(${Math.random() > 0.5 ? 255 : 20},${128},${128},.05)`; x.beginPath(); x.arc(128, 128, r, 0, 7); x.stroke(); }
  x.fillStyle = '#151516'; for (let i = 0; i < 48; i++) { const a = (i / 48) * 6.283, r = 72 + (i % 4) * 14; x.beginPath(); x.arc(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 3, 0, 7); x.fill(); }
  discTex = new THREE.CanvasTexture(c); discTex.colorSpace = THREE.SRGBColorSpace; return discTex;
}
/** Мелкость колёс: на слабых телефонах вдвое грубее */
const fine = (n: number) => (tier.q < 0 ? Math.max(1, n >> 1) : n);
const lathe = (p: [number, number][], n = fine(56)) => new THREE.LatheGeometry(p.map(([r, x]) => new THREE.Vector2(r, x)), n).rotateZ(-Math.PI / 2);
const plain = (g: THREE.BufferGeometry) => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); return q; };
/** Колесо вдоль оси X, лицо в сторону +X. Возвращает само колесо и неподвижный суппорт */
function makeWheel(R: number, w: number, s: WheelSpec) {
  const h = w / 2, rr = R * s.rim, side = R - rr, tyre: [number, number][] = [[rr - 0.004, -h * 0.84], [rr + side * 0.18, -h * 0.95], [rr + side * 0.5, -h], [rr + side * 0.8, -h * 0.96], [R - 0.008, -h * 0.84], [R - 0.001, -h * 0.72]];
  for (const g of [-0.42, 0, 0.42]) tyre.push([R, h * g - 0.008], [R - 0.008, h * g - 0.005], [R - 0.008, h * g + 0.005], [R, h * g + 0.008]);
  for (const [r, x] of tyre.slice(0, 6).reverse()) tyre.push([r, -x]);
  const face: THREE.BufferGeometry[] = [], dark: THREE.BufferGeometry[] = [], out = h * 0.86;
  face.push(lathe([[rr + 0.002, out], [rr + 0.004, out + 0.008], [rr - 0.006, out + 0.01], [rr - 0.012, out], [rr - 0.02, out - 0.02], [rr - 0.026, out - 0.05]]));
  (s.kind === 'classic' ? face : dark).push(lathe([[rr - 0.026, out - 0.05], [rr - 0.034, -h * 0.2], [rr - 0.03, -h * 0.85]]));
  const spoke = (a: number, r0: number, r1: number, w0: number, w1: number, o0: number, o1: number, depth: number, x: number, conc: number, to: THREE.BufferGeometry[]) => {
    const sh = new THREE.Shape(); sh.moveTo(o0 - w0, r0); sh.quadraticCurveTo((o0 + o1) / 2 - Math.min(w0, w1) * 0.92, (r0 + r1) / 2, o1 - w1, r1); sh.lineTo(o1 + w1, r1); sh.quadraticCurveTo((o0 + o1) / 2 + Math.min(w0, w1) * 0.92, (r0 + r1) / 2, o0 + w0, r0);
    const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.005, bevelSegments: fine(2), curveSegments: fine(6) }).rotateY(Math.PI / 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + x - depth - conc * Math.max(0, 1 - Math.hypot(p.getY(i), p.getZ(i)) / rr) ** 1.5); g.computeVertexNormals(); to.push(g.rotateX(a));
  };
  const T = Math.PI * 2, top = out - 0.012, hub = s.kind === 'classic' ? 0.062 : 0.07, conc = s.kind === 'classic' ? 0.012 : 0.035;
  if (s.kind === 'classic') for (let i = 0; i < 5; i++) spoke((i / 5) * T, hub * 0.8, rr - 0.022, 0.024, 0.032, 0, 0, 0.03, top - 0.012, conc, face);
  if (s.kind === 'twin') for (let i = 0; i < 5; i++) { spoke((i / 5) * T, hub * 0.7, rr - 0.012, 0.012, 0.024, 0, 0, 0.026, top, conc, face); for (const q of [-1, 1]) spoke((i / 5) * T, hub * 0.7, rr - 0.012, 0.01, 0.009, q * 0.02, q * 0.074, 0.024, top - 0.012, conc, dark); }
  if (s.kind === 'mesh') for (let i = 0; i < 10; i++) for (const q of [-1, 1]) spoke((i / 10) * T, hub * 0.7, rr - 0.012, 0.007, 0.007, q * 0.004, q * 0.034, 0.024, top, conc, face);
  const hx = top - conc * 0.72;
  face.push(new THREE.CylinderGeometry(hub, hub * 1.05, 0.05, 32).rotateZ(-Math.PI / 2).translate(hx - 0.028, 0, 0), new THREE.CylinderGeometry(0.024, 0.03, 0.02, 24).rotateZ(-Math.PI / 2).translate(hx + 0.006, 0, 0));
  for (let i = 0; i < 5; i++) dark.push(new THREE.CylinderGeometry(0.008, 0.008, 0.014, 6).rotateZ(-Math.PI / 2).translate(hx + 0.001, Math.cos(((i + 0.5) / 5) * T) * 0.047, Math.sin(((i + 0.5) / 5) * T) * 0.047));
  const M = (c: number, metalness: number, roughness: number) => new THREE.MeshStandardMaterial({ color: c, metalness, roughness, side: THREE.DoubleSide }), g = new THREE.Group(), dr = Math.min(rr - 0.045, 0.185);
  const dx = h * (s.kind === 'none' ? -0.12 : 0.22);
  const add = (geo: THREE.BufferGeometry, m: THREE.Material) => { const q = new THREE.Mesh(geo, m); q.castShadow = q.receiveShadow = true; g.add(q); };
  add(lathe(tyre), M(0x0d0d0e, 0, 0.82)); if (s.kind !== 'none') { add(mergeGeometries(face.map(plain)), M(s.metal, 1, s.rough)); add(mergeGeometries(dark.map(plain)), M(0x141517, 0.6, 0.4)); }
  if (s.stripe) add(new THREE.RingGeometry(rr + side * 0.3, rr + side * 0.4, 56).rotateY(Math.PI / 2).translate(h * 0.985, 0, 0), new THREE.MeshStandardMaterial({ color: 0xb9b7b0, roughness: 0.7, side: THREE.DoubleSide }));
  const dm = M(0xffffff, 0.9, 0.34); dm.map = disc(); dm.userData.flat = 0x7f8184; add(new THREE.RingGeometry(0.06, dr, 48).rotateY(Math.PI / 2).translate(dx, 0, 0), dm);
  const cs = new THREE.Shape(); cs.absarc(0, 0, dr + 0.012, -0.45, 0.45, false); cs.absarc(0, 0, dr - 0.062, 0.45, -0.45, true);
  const cal = new THREE.Mesh(new THREE.ExtrudeGeometry(cs, { depth: 0.06, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.005, bevelSegments: fine(2), curveSegments: fine(10) }).rotateY(Math.PI / 2).translate(dx - 0.028, 0, 0), M(s.caliper, 0, 0.35));
  return { wheel: g, cal };
}
const wheelCache = new Map<string, ReturnType<typeof makeWheel>>(), plateCache = new Map<string, THREE.Material[]>();
/** Ступица: вращается вместе с колесом; суппорт стоит на месте и только поворачивает с рулём */
export interface Hub { /** стойка: место, развал и вынос колеса */ axle: THREE.Group; at: THREE.Vector3; pivot: THREE.Group; left: boolean; front: boolean; R: number; w: number; stock: THREE.Object3D; stockCal: THREE.Group | null; own: THREE.Object3D | null; cal: THREE.Group | null }
const caliper = (cal: THREE.Mesh, h: Hub) => { const o = new THREE.Group(), face = new THREE.Group(), c = cal.clone(); c.rotation.x = h.front === h.left ? 0.3 : Math.PI - 0.3; face.add(c); if (!h.left) face.rotation.y = Math.PI; o.add(face); return o; }; // спереди суппорт за осью, сзади — перед ней
const turned = (g: THREE.Object3D, left: boolean) => { if (!left) g.rotation.y = Math.PI; return g; };
/** Наклон колёс, с которым они отлиты в самой модели, рад. Без выпрямления колесо крутится вокруг чужой оси и бьёт восьмёркой */
export const LEAN: Record<string, Record<string, number>> = { car3: { wheel_fl: -0.0415, wheel_rl: -0.0646, wheel_fr: 0.0772, wheel_rr: 0.0541 } };
export function makeHubs(id: string, wheels: THREE.Object3D[], root: THREE.Object3D): Hub[] {
  const s = WHEELS[id];
  return wheels.map((w) => {
    const lean = LEAN[id]?.[w.name], at = new THREE.Box3().setFromObject(w).getCenter(new THREE.Vector3()); if (lean) { w.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), lean)); w.updateMatrixWorld(true); }
    const b = new THREE.Box3().setFromObject(w, !!lean), z = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()); if (lean) at.set(Math.sign(at.x) * (at.z > 0 ? 0.791 : 0.778), z.y / 2, at.z); // слева и справа поровну
    const pivot = new THREE.Group(); pivot.name = w.name; pivot.rotation.order = 'YXZ'; const axle = new THREE.Group(); axle.position.copy(at); axle.add(pivot); root.add(axle);
    const h: Hub = { axle, at, pivot, left: c.x > 0, front: c.z > 0, R: z.y / 2, w: z.x, stock: w, stockCal: null, own: null, cal: null };
    if (s) { const key = id + (tier.q < 0 ? '~' : ''); let p = wheelCache.get(key); if (!p) wheelCache.set(key, (p = makeWheel(h.R, h.w, s))); root.remove(w); h.stock = turned(p.wheel.clone(true), h.left); h.stockCal = caliper(p.cal, h); axle.add(h.stockCal); } else w.position.sub(c);
    pivot.add(h.stock); return h;
  });
}
/** Красит суппорты; null — заводской цвет */
export function paintCal(hubs: Hub[], c: string | null) {
  for (const h of hubs) for (const q of [h.stockCal, h.cal]) q?.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const base = (m.userData.base ??= m.material) as Std; if (!c) { m.material = base; return; } const n = base.clone(); n.color.set(c); n.color.multiplyScalar(0.6); m.material = n; });
}
/** Ставит купленные диски со своей шиной; без модели возвращает заводские */
export function fitRims(id: string, hubs: Hub[], src: THREE.Object3D | null, finish: number) {
  const mats = new Map<THREE.Material, THREE.Material>(), f = FINISH[finish];
  for (const h of hubs) {
    if (h.own) { h.pivot.remove(h.own); for (const m of (h.own.userData.mats ?? []) as THREE.Material[]) m.dispose(); } if (h.cal) h.axle.remove(h.cal); h.own = h.cal = null; h.stock.visible = !src; if (h.stockCal) h.stockCal.visible = !src; if (!src) continue;
    const rim = CUSTOM_RIM[id] ?? 0.76, key = id + (tier.q < 0 ? '~+' : '+'); let p = wheelCache.get(key); if (!p) wheelCache.set(key, (p = makeWheel(hubs[0].R, hubs[0].w, { rim, kind: 'none', metal: 0, rough: 0, caliper: WHEELS[id]?.caliper ?? 0xa01414 })));
    const own = p.wheel.clone(true), g = src.clone(true), rr = h.R * rim + 0.003, half = h.w / 2, k = new THREE.Group(); k.add(g); k.scale.set(Math.min(rr, (half * 1.72) / (src.userData.depth ?? 1)), rr, rr); k.position.x = half * 0.88;
    g.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const a = m.material as Std; if (!mats.has(a)) { const c = a.clone(); c.envMapIntensity = 1.15; if (c.name === 'face' && finish) { c.color.set(f.c); c.metalness = f.m; c.roughness = f.r; } mats.set(a, c); } m.material = mats.get(a)!; m.castShadow = m.receiveShadow = true; });
    own.add(k); h.own = turned(own, h.left); h.own.userData.mats = [...mats.values()]; h.pivot.add(own); h.cal = caliper(p.cal, h); h.axle.add(h.cal);
  }
}

/* ---------- номера ---------- */
const PLATE: Record<string, number> = { car1: 0.6, car2: 0.69, car3: 0.5, car4: 0.76, car5: 0.45 };
/** Перерисовывает номер машины */
export function plateText(id: string, text: string) {
  const m = plateMats(id)[5] as Std, x = (m.map!.image as HTMLCanvasElement).getContext('2d')!; m.map!.needsUpdate = true; x.fillStyle = '#d9d9d4'; x.fillRect(0, 0, 512, 116); x.strokeStyle = '#1a1a1c'; x.lineWidth = 7; x.strokeRect(6, 6, 500, 104); x.fillStyle = '#17181a'; x.font = '700 88px "Arial Narrow", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 256, 63, 440);
}
function plateMats(id: string) {
  const old = plateCache.get(id); if (old) return old;
  const c = document.createElement('canvas'); c.width = 512; c.height = 116;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const side = new THREE.MeshStandardMaterial({ color: 0x111112, roughness: 0.5 }), front = new THREE.MeshStandardMaterial({ map: t, roughness: 0.35, metalness: 0.1 }), list = [side, side, side, side, side, front]; plateCache.set(id, list); return list;
}
/** Номер сзади: место и наклон находит лучами по самому кузову */
export function plate(id: string, chassis: THREE.Object3D) {
  const d = PLATE[id]; if (!d) return; chassis.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = []; chassis.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && (m.material as Std).name !== 'glass') meshes.push(m); });
  const ray = new THREE.Raycaster(), hit = (x: number, y: number) => { ray.set(new THREE.Vector3(x, y, -4), new THREE.Vector3(0, 0, 1)); return ray.intersectObjects(meshes, false)[0]; };
  const W = 0.44, H = 0.1, all = [-0.42, 0, 0.42].flatMap((k) => [-1, 1].map((q) => ({ k, h: hit(k * W, d + q * H * 0.42), q }))), lo = all.filter((a) => a.h && a.q < 0), hi = all.filter((a) => a.h && a.q > 0); if (!lo.length || !hi.length) return;
  const zl = Math.min(...lo.map((a) => a.h.point.z)), zh = Math.min(...hi.map((a) => a.h.point.z)), tilt = THREE.MathUtils.clamp(Math.atan2(zh - zl, H * 0.84), -0.5, 0.5);
  const m = new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.012), plateMats(id));
  m.name = 'plate'; m.position.set(0, d, (zl + zh) / 2 - 0.008); m.rotation.x = tilt; m.castShadow = true;
  let part: THREE.Object3D = all[0].h!.object; while (part.parent && part.parent !== chassis) part = part.parent; m.updateMatrix(); part.updateMatrixWorld(true); part.attach(m); return m;
}
