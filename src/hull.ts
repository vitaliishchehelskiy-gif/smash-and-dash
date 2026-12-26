// Своя машина на низкой графике. Кузов из шестидесяти кусков склеивается по материалам в несколько сеток, колёса — в отдельные,
// а каждая деталь помнит свой отрезок: его можно убрать, когда деталь оторвало, или вырезать вместе с вмятинами.
import * as THREE from 'three';
import { refine } from './dents.ts';
import type { Hub } from './detail.ts';
import { simple } from './neon.ts';

type Std = THREE.MeshStandardMaterial;
/** Отрезок общей сетки: исходный кусок, его деталь и треугольники */
interface Span { mesh: THREE.Mesh; part: string; from: number; count: number }
interface Lump { mesh: THREE.Mesh; index: Uint32Array; spans: Span[] }
/** Кусок до склейки: M — место на машине (или в колесе) */
interface Bit { mesh: THREE.Mesh; mat: Std; part: string; geo: THREE.BufferGeometry; M: THREE.Matrix4; bone: number }

/** Гладкий материал без картинки: его цвет и блеск можно записать прямо в вершины */
const flat = (m: Std) => !!m.isMeshStandardMaterial && !(m as unknown as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial && !m.transparent && !m.alphaTest && !/^(paint|glass|net)$|light/.test(m.name) && (m.userData.flat !== undefined || !m.map) && !m.normalMap && !m.bumpMap && !m.roughnessMap && !m.metalnessMap && !m.aoMap && !m.emissiveMap && !(m.emissive.getHex() && m.emissiveIntensity) && simple(m);
const keyOf = (m: Std) => (flat(m) ? 'flat' : /glass|light/.test(m.name) ? [m.name, m.type, m.color.getHex(), m.emissive.getHex(), m.emissiveIntensity, m.roughness, m.metalness, m.opacity, m.transparent, m.depthWrite, m.map?.uuid, m.customProgramCacheKey()].join() : m.uuid);
function flatMat() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, side: THREE.DoubleSide }); m.name = 'trim';
  m.onBeforeCompile = (s) => { s.vertexShader = 'attribute vec2 shine; varying vec2 vShine;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvShine = shine;'); s.fragmentShader = 'varying vec2 vShine;\n' + s.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nroughnessFactor = vShine.x; metalnessFactor = vShine.y;'); };
  m.customProgramCacheKey = () => 'hull'; return m;
}
/** Склеивает куски одного материала. У каждого свой отрезок треугольников */
function glue(bits: Bit[], solid: boolean, bones: boolean): { geo: THREE.BufferGeometry; spans: Span[] } {
  const sizes = new Map<string, number>(); for (const b of bits) for (const [k, a] of Object.entries(b.geo.attributes)) if (k !== 'hurt' && !(solid && /^(uv|color|cp|cn|lamp)/.test(k))) sizes.set(k, a.itemSize);
  const col = solid || bits.some((b) => b.mat.vertexColors), nV = bits.reduce((s, b) => s + b.geo.attributes.position.count, 0), idx: number[] = [], spans: Span[] = [], out = new Map<string, Float32Array>(), N = new THREE.Matrix3(), v = new THREE.Vector3(), c = new THREE.Color(); if (col) sizes.set('color', 3); if (solid) sizes.set('shine', 2); if (bones) sizes.set('bone', 1);
  for (const [k, s] of sizes) out.set(k, new Float32Array(nV * s)); let at = 0;
  for (const b of bits) {
    const g = b.geo, p = g.attributes.position, n = p.count, flip = b.M.determinant() < 0, from = idx.length; N.getNormalMatrix(b.M);
    for (const [k, S] of sizes) { const a = g.attributes[k], o = out.get(k)!; if (a && k !== 'color') for (let i = 0; i < n; i++) for (let j = 0; j < S; j++) o[(at + i) * S + j] = a.getComponent(i, j); }
    const P = out.get('position')!, Q = out.get('normal')!; for (let i = 0; i < n; i++) { v.fromArray(P, (at + i) * 3).applyMatrix4(b.M).toArray(P, (at + i) * 3); v.fromArray(Q, (at + i) * 3).applyMatrix3(N).normalize().toArray(Q, (at + i) * 3); }
    if (col) { const a = b.mat.vertexColors ? g.attributes.color : undefined, o = out.get('color')!; if (!solid) c.set(1, 1, 1); else if (b.mat.userData.flat !== undefined) c.set(b.mat.userData.flat); else c.copy(b.mat.color); for (let i = 0; i < n; i++) { o[(at + i) * 3] = c.r * (a ? a.getX(i) : 1); o[(at + i) * 3 + 1] = c.g * (a ? a.getY(i) : 1); o[(at + i) * 3 + 2] = c.b * (a ? a.getZ(i) : 1); } }
    if (solid) { const o = out.get('shine')!; for (let i = 0; i < n; i++) { o[(at + i) * 2] = b.mat.roughness; o[(at + i) * 2 + 1] = b.mat.metalness; } } if (bones) out.get('bone')!.fill(b.bone, at, at + n);
    const ix = g.index, m = ix ? ix.count : n; for (let i = 0; i < m; i += 3) { const q = [0, flip ? 2 : 1, flip ? 1 : 2]; for (const k of q) idx.push(at + (ix ? ix.getX(i + k) : i + k)); } spans.push({ mesh: b.mesh, part: b.part, from, count: idx.length - from }); at += n;
  }
  const geo = new THREE.BufferGeometry(); for (const [k, s] of sizes) geo.setAttribute(k, new THREE.BufferAttribute(out.get(k)!, s)); geo.setIndex(nV > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1)); return { geo, spans };
}
/** Разбирает сетку с несколькими материалами на куски */
function split(m: THREE.Mesh): [Std, THREE.BufferGeometry][] {
  if (!Array.isArray(m.material)) return [[m.material as Std, m.geometry]]; const g = m.geometry, ix = g.index!, by = new Map<Std, number[]>();
  for (const q of g.groups) { const a = m.material[q.materialIndex!] as Std, l = by.get(a) ?? []; by.set(a, l); for (let i = q.start; i < q.start + q.count; i++) l.push(ix.getX(i)); }
  return [...by].map(([a, l]) => { const c = new THREE.BufferGeometry(); for (const [k, v] of Object.entries(g.attributes)) c.setAttribute(k, v); c.setIndex(l); return [a, c]; });
}
const INV = new THREE.Matrix4(), BONES = 8;

export class Hull {
  /** сетки кузова в осях машины: их мнут удары */ readonly body = new THREE.Group(); private gear = new THREE.Group(); private lumps: Lump[] = []; private wheels: THREE.Mesh[] = [];
  private torn = new Map<string, THREE.Mesh[]>(); private away = new Set<string>(); private hidden: THREE.Mesh[] = []; private bones: THREE.Object3D[] = []; private pose = { value: Array.from({ length: BONES }, () => new THREE.Matrix4()) }; inside = false;
  private parts: Map<string, THREE.Object3D>; private home: Map<string, THREE.Matrix4>; private hubs: Hub[]; private root: THREE.Object3D; private grain: number;
  constructor(parts: Map<string, THREE.Object3D>, home: Map<string, THREE.Matrix4>, hubs: Hub[], root: THREE.Object3D, chassis: THREE.Object3D, grain: number) {
    this.parts = parts; this.home = home; this.hubs = hubs; this.root = root; this.grain = grain; chassis.add(this.body); root.add(this.gear);
  }
  /** Склеивает заново. away — детали, которых сейчас нет на машине, stock — заглушка салона: её прячут при виде изнутри */
  build(away: Iterable<string>, stock: THREE.Mesh[]) {
    this.undo(); this.away = new Set([...away, ...this.torn.keys()]); const bits: Bit[] = [], keep = new Set(stock);
    const walk = (o: THREE.Object3D, M: THREE.Matrix4, part: string, bone: number, to: Bit[]) => {
      if (o.userData.cabin || (!o.visible && !keep.has(o as THREE.Mesh))) return; const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry.attributes.normal) { for (const [mat, g] of split(m)) to.push({ mesh: m, mat, part, M, bone, geo: bone < 0 && !/interior|light/.test(mat.name) ? refine(g, M, this.grain) : g }); m.layers.mask = 0; this.hidden.push(m); }
      for (const c of o.children) { c.updateMatrix(); walk(c, M.clone().multiply(c.matrix), part, bone, to); }
    };
    for (const [n, o] of this.parts) if (n !== 'steering_wheel' && !this.away.has(n)) walk(o, this.home.get(n)!, n, -1, bits);
    const group = (list: Bit[]) => { const by = new Map<string, Bit[]>(); for (const b of list) { const k = keyOf(b.mat), l = by.get(k); if (l) l.push(b); else by.set(k, [b]); } return by; };
    for (const [k, l] of group(bits)) { const { geo, spans } = glue(l, k === 'flat', false), mesh = new THREE.Mesh(geo, k === 'flat' ? flatMat() : l[0].mat); geo.userData.fine = true; mesh.frustumCulled = false; this.body.add(mesh); this.lumps.push({ mesh, spans, index: Uint32Array.from(geo.index!.array) }); }
    // Колёса и суппорты: восемь подвижных кусков, их положение видеочип берёт из таблицы
    this.bones = this.hubs.flatMap((h) => [h.pivot, h.own ? h.cal : h.stockCal].filter((o) => !!o)); const rims: Bit[] = []; this.bones.forEach((o, i) => { for (const c of o.children) { c.updateMatrix(); walk(c, c.matrix.clone(), '', i, rims); } });
    for (const [k, l] of group(rims)) { const { geo } = glue(l, k === 'flat', true), mesh = new THREE.Mesh(geo, this.jointed(k === 'flat' ? flatMat() : l[0].mat)); mesh.frustumCulled = false; mesh.onBeforeRender = () => this.turn(); this.gear.add(mesh); this.wheels.push(mesh); }
    this.dress();
  }
  /** Копия материала, у которой каждая вершина ходит за своим колесом */
  private jointed(m: Std): Std {
    const c = m.name === 'trim' ? m : m.clone(), base = m.onBeforeCompile, key = m.customProgramCacheKey();
    c.onBeforeCompile = (s, r) => { base.call(c, s, r); s.uniforms.uBone = this.pose; s.vertexShader = `attribute float bone; uniform mat4 uBone[${BONES}];\n` + s.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = mat3( uBone[ int( bone ) ] ) * objectNormal;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = ( uBone[ int( bone ) ] * vec4( transformed, 1. ) ).xyz;'); };
    c.customProgramCacheKey = () => key + '|bone'; return c;
  }
  private turn() { const inv = INV.copy(this.root.matrixWorld).invert(); this.bones.forEach((o, i) => this.pose.value[i].multiplyMatrices(inv, o.matrixWorld)); }
  /** Собирает список треугольников заново: только то, что сейчас стоит на машине и видно */
  private dress() {
    const seen = (s: Span) => { if (this.torn.has(s.part) || (this.inside && /^(bumper|trunk)/.test(s.part))) return false; const top = this.parts.get(s.part)!; for (let o: THREE.Object3D | null = s.mesh; o && o !== top; o = o.parent) if (!o.visible) return false; return top === s.mesh ? top.visible : true; };
    for (const { mesh, index, spans } of this.lumps) { const a = mesh.geometry.index!; let n = 0; for (const s of spans) if (seen(s)) { a.array.set(index.subarray(s.from, s.from + s.count), n); n += s.count; } a.needsUpdate = true; mesh.geometry.setDrawRange(0, n); mesh.visible = n > 0; }
    this.gear.visible = !this.inside;
  }
  /** Из салона не видно ни колёс, ни бамперов — их и не рисуем */
  look(inside: boolean) { this.inside = inside; this.dress(); }
  /** Вырезает деталь вместе с вмятинами: дальше она летит сама */
  tear(part: string) {
    if (this.torn.has(part) || this.away.has(part)) return; const list: THREE.Mesh[] = [], o = this.parts.get(part)!, inv = this.home.get(part)!.clone().invert();
    for (const { mesh, index, spans } of this.lumps) {
      const tri: number[] = []; for (const s of spans) if (s.part === part && (s.mesh === o || s.mesh.visible)) for (let i = s.from; i < s.from + s.count; i++) tri.push(index[i]); if (!tri.length) continue;
      const used = [...new Set(tri)], at = new Map(used.map((v, i) => [v, i])), g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(mesh.geometry.attributes)) { const S = a.itemSize, v = new Float32Array(used.length * S); used.forEach((u, i) => { for (let c = 0; c < S; c++) v[i * S + c] = a.array[u * S + c]; }); g.setAttribute(k, new THREE.BufferAttribute(v, S)); }
      g.setIndex(tri.map((v) => at.get(v)!)); const m = new THREE.Mesh(g, mesh.material); m.applyMatrix4(inv); o.add(m); list.push(m);
    }
    this.torn.set(part, list); this.dress();
  }
  /** Целая машина: оторванное возвращается на место. false — часть деталей в склейку не попала, её надо собрать заново */
  reset(): boolean { for (const l of this.torn.values()) for (const m of l) { m.removeFromParent(); m.geometry.dispose(); } this.torn.clear(); if (this.away.size) return false; this.dress(); return true; }
  private undo() {
    const off = new Set([...this.torn.keys()].map((n) => this.parts.get(n)!)), gone = (o: THREE.Object3D | null): boolean => !!o && (off.has(o) || gone(o.parent)); this.hidden = this.hidden.filter((m) => { if (gone(m)) return true; m.layers.mask = 1; return false; });
    for (const { mesh } of this.lumps) { mesh.removeFromParent(); mesh.geometry.dispose(); if ((mesh.material as Std).name === 'trim') (mesh.material as Std).dispose(); } for (const m of this.wheels) { m.removeFromParent(); m.geometry.dispose(); (m.material as Std).dispose(); } this.lumps = []; this.wheels = [];
  }
  /** Собирает шейдеры, не трогая куски, которые заменила склейка */
  skip(f: () => void) { const list = this.hidden.map((m) => m as { isMesh: boolean }); for (const m of list) m.isMesh = false; try { f(); } finally { for (const m of list) m.isMesh = true; } }
  dispose() { this.reset(); this.undo(); this.body.removeFromParent(); this.gear.removeFromParent(); }
}
