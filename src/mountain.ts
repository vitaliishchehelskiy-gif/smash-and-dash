import * as THREE from 'three';
import { GROUND } from './air.ts';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ROAD_HALF } from './config.ts';
import { box, cyl, paintGeo, wind } from './city.ts';
import { cross, house, railGeo, tufts, type Inst } from './country.ts';
import { clamp, lerp, makeRng } from './rng.ts';
import type { Road } from './road.ts';
import { PALE, asphaltN, asphaltR, extend, grassMap, grimy, roadTexture, LAWN, TURF, turfTex, type Patch, type Slot } from './surface.ts';
import { later } from './tier.ts';
import { photo } from './tex.ts';
import { bush, foliage, spruce, woods } from './trees.ts';

// Карта «Серпантин»: дорога вырублена в склоне. Слева скала, справа обрыв к озеру.
const CH = 40, ROWS = 14, WATER = -44; // длина куска, рядов вершин, уровень озера
const PROF = [250, 185, 140, 106, 82, 64, 50, 39, 31, 25, 20.5, 17, 14.6, 12.9, 11.7, 10.4, 8.8, ROAD_HALF]; // точки рельефа от края к дороге
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const join = (g: THREE.BufferGeometry[]) => mergeGeometries(g)!;

/** Скала с травой на пологих местах. Уклон приходит в uv.y, расстояние до дороги — в uv.x */
const ROCK = `
  float dr = abs(vMapUv.x), n1 = ns(vW.xz * .045), n2 = ns(vW.xz * .4), n3 = ns(vW.xz * 2.6); vec3 px = dFdx(vW), py = dFdy(vW), wn = inverseTransformDirection(normalize(vNormal), viewMatrix);
  steep = smoothstep(.72, 1.12, vMapUv.y + (n2 - .5) * .6 + (n3 - .5) * .25);
  vec3 c = turf(vW.xz, clamp(n1 * .7 + n2 * .3, 0., 1.)) * mix(.8, 1.15, n2);
  if (steep > 0.) { // скала считается только там, где её видно
    float hz = vW.x * .75 + vW.z * .66, tilt = vW.y + hz * .12, big = ns(vec2(hz * .13, tilt * .22)), mid = ns(vec2(hz * .55, tilt * .8) + big * 1.5), fine = ns(vec2(hz * 1.9, tilt * 2.7)), grit = ns(vec2(hz * 6.5, vW.y * 8.));
    float led = fract(tilt * .21 + mid * .55), ledge = smoothstep(0., .22, led) * smoothstep(1., .2, led), crk = abs(ns(vec2(hz * .9 + mid * 2.2, tilt * .34)) - .5), cw = .035 + .05 * fine, cf = max(cw, length(abs(px) + abs(py)) * 2.6), cr = (1. - smoothstep(0., cf, crk)) * (.45 + .55 * smoothstep(.25, .5, big)) * cw / cf;
    rk = big * 2.2 + mid * 1.1 + fine * .3 + grit * .05 + ledge * .55 - cr * .12;
    vec3 rock = mix(vec3(.15, .145, .14), vec3(.33, .305, .27), mid * .55 + ns(vec2(tilt * .5, hz * .015)) * .45) * 2.1 * mix(vec3(1.), stone(vW, wn, px, py) / .145, .85) * (.62 + .3 * fine) * mix(.62, 1.1, ledge) * mix(1., .74, cr) * .62;
    c = mix(c, rock, steep);
  }
  c = mix(c, vec3(.3, .275, .225) * (.7 + .5 * n3), smoothstep(${(WATER + 2.4).toFixed(1)}, ${(WATER + 0.8).toFixed(1)}, vW.y + n2));
  c = mix(texture2D(tDirt, vW.xz * .43).rgb * vec3(.6, .84, 1.24) * (.62 + .55 * n3), c, smoothstep(8.7, 10.2, dr + (n2 - .5) * 1.4)); diffuseColor.rgb = c;`;
/** Скала для низкой графики: одна сторона камня, пласты и крупные пятна, без трещин и мелкой крошки */
const CRAG = `
  float dr = abs(vMapUv.x), n1 = ns(vW.xz * .045), n2 = ns(vW.xz * .4), hz = vW.x * .75 + vW.z * .66, tilt = vW.y + hz * .12, mid = ns(vec2(hz * .55, tilt * .8)); vec3 wn = abs(inverseTransformDirection(normalize(vNormal), viewMatrix));
  steep = smoothstep(.72, 1.12, vMapUv.y + (n2 - .5) * .7);
  vec3 c = turf(vW.xz, clamp(n1 * .7 + n2 * .3, 0., 1.)) * mix(.8, 1.15, n2), st = stone(vW, wn - vec3(0., 0., (n2 - .5) * .3), dFdx(vW), dFdy(vW));
  float led = fract(tilt * .21 + mid * .55), ledge = smoothstep(0., .22, led) * smoothstep(1., .2, led); rk = n1 * 2.2 + mid * 1.1 + ledge * .55;
  c = mix(c, mix(vec3(.15, .145, .14), vec3(.33, .305, .27), mid) * st * (6.8 * mix(.62, 1.1, ledge)), steep);
  c = mix(c, vec3(.3, .275, .225) * (.7 + .5 * n2), smoothstep(${(WATER + 2.4).toFixed(1)}, ${(WATER + 0.8).toFixed(1)}, vW.y + n2));
  c = mix(texture2D(tDirt, vW.xz * .43).rgb * vec3(.6, .84, 1.24) * (.62 + .55 * mid), c, smoothstep(8.7, 10.2, dr + (n2 - .5) * 1.4)); diffuseColor.rgb = c;`;
/** Камень с трёх сторон: фотография ложится без растяжек на любой склон. Сторону с малым весом не читаем; px, py — шаг точки мира на пиксель */
export const STONE: Patch = [['common', `vec3 stone(vec3 p, vec3 n, vec3 px, vec3 py){ vec3 w = max(pow(abs(n), vec3(4.)) - .04, 0.), c = vec3(0.); w /= w.x + w.y + w.z; p *= .13; px *= .13; py *= .13;
  if (w.x > 0.) c += textureGrad(tRock, p.zy, px.zy, py.zy).rgb * w.x; if (w.y > 0.) c += textureGrad(tRock, p.xz, px.xz, py.xz).rgb * w.y; if (w.z > 0.) c += textureGrad(tRock, p.xy, px.xy, py.xy).rgb * w.z; return c; }`]];
const PEBBLE: Patch[number] = ['color_fragment', 'diffuseColor.rgb *= stone(vW * 1.7, inverseTransformDirection(normalize(vNormal), viewMatrix), dFdx(vW) * 1.7, dFdy(vW) * 1.7) / .16;'];
/** Одна сторона вместо трёх */
const STONE1: Patch = [['common', `vec3 stone(vec3 p, vec3 n, vec3 px, vec3 py){ n = abs(n); p *= .13; px *= .13; py *= .13;
  return n.y > max(n.x, n.z) ? textureGrad(tRock, p.xz, px.xz, py.xz).rgb : n.x > n.z ? textureGrad(tRock, p.zy, px.zy, py.zy).rgb : textureGrad(tRock, p.xy, px.xy, py.xy).rgb; }`]];
const BUMP = `{ vec3 vp = -vViewPosition, sx = dFdx(vp), sy = dFdy(vp), r1 = cross(sy, normal), r2 = cross(normal, sx); float dt = dot(sx, r1); vec3 gr = sign(dt) * (dFdx(rk) * r1 + dFdy(rk) * r2); gr *= min(1., 1.6 * abs(dt) / (length(gr) + 1e-9)); normal = normalize(max(abs(dt), 1e-9) * normal - .55 * max(steep * 1.05 - .05, 0.) * smoothstep(110., 25., length(vp)) * gr); }`;

/** Пролёт галереи: крыша, стена к скале, колонна к озеру. Длина 1, тянется вдоль дороги; +x — влево */
function gallery() {
  const con = 0xa39f96, dark = 0x7d7a73, w = 1.1, out = [box(21, 0.75, w, 1.2, 6.5, 0.5, con), box(0.5, 1.15, w, -9.2, 6.55, 0.5, 0xb5b1a7), box(0.8, 7.6, w, 11.1, 2.9, 0.5, dark), box(0.75, 0.6, w, -8.5, 5.9, 0.5, con), box(0.5, 1.4, w, -8.55, -0.35, 0.5, dark)];
  out.push(box(0.75, 6.2, 0.17, -8.5, 3, 0.09, con), box(19, 0.45, 0.1, 1.2, 6, 0.09, con)); for (const g of [box(0.16, 0.12, 0.3, 5.6, 6.08, 0.5, 0xfff1cf)]) out.push(g); return join(out);
}
/** Портал галереи: рамка из тёсаного камня */
const portal = () => join([box(22.6, 1.9, 1.1, 1.2, 6.75, 0, 0x8d8679), box(1.5, 8, 1.1, -8.7, 2.8, 0, 0x8d8679), box(1.8, 8, 1.1, 11, 2.8, 0, 0x8d8679), box(23.2, 0.35, 1.5, 1.2, 7.85, 0, 0xa8a193)]);
/** Низкая каменная стенка у скалы: блоки со швами, верх светлее */
const parapet = () => { const r = makeRng(5), out: THREE.BufferGeometry[] = [box(0.42, 0.13, 1.02, 0, 0.77, 0.5, 0xaaa396)]; for (let y = 0; y < 3; y++) for (let i = 0; i < 4; i++) { const v = 0.8 + r() * 0.35; out.push(paintGeo(new THREE.BoxGeometry(0.34 + r() * 0.05, 0.225, 0.238).translate(0, 0.12 + y * 0.24, (i + 0.5) / 4 + (y % 2 ? 0.05 : -0.02)), new THREE.Color(0x857d70).multiplyScalar(v).getHex())); } return join(out); };
function boulder(seed: number) {
  const r = makeRng(seed), raw = new THREE.IcosahedronGeometry(1, 3); raw.deleteAttribute('uv'); raw.deleteAttribute('normal'); const g = mergeVertices(raw), p = g.attributes.position, m = new Map<string, number>();
  for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(2)},${p.getY(i).toFixed(2)},${p.getZ(i).toFixed(2)}`; if (!m.has(k)) m.set(k, 0.78 + r() * 0.34); const q = m.get(k)!; p.setXYZ(i, p.getX(i) * q * 1.15, p.getY(i) * q * 0.8, p.getZ(i) * q); }
  g.computeVertexNormals(); return paintGeo(g, 0x8a8175, 0.1);
}
function boat() {
  const hull = paintGeo(new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1.25, 1.1, 4), 0xf2f1ec), tri = (p: number[][]) => { const s = new THREE.ShapeGeometry(new THREE.Shape(p.map(([a, b]) => new THREE.Vector2(a, b)))).rotateY(-Math.PI / 2), b = s.clone(), i = b.index!; for (let k = 0; k < i.count; k += 3) { const t = i.getX(k); i.setX(k, i.getX(k + 1)); i.setX(k + 1, t); } b.computeVertexNormals(); return [paintGeo(s, 0xfafaf6), paintGeo(b, 0xfafaf6)]; };
  return join([hull, paintGeo(new THREE.CylinderGeometry(1, 1, 0.12, 14).scale(1.27, 1, 4.05), 0xb58a5a), box(1.3, 0.7, 2, 0, 0.4, -0.6, 0xf2f1ec), cyl(0.06, 0.08, 10.5, 0, 5.2, 0.5, 0xd8d8d4, 6), ...tri([[0.2, 1.1], [0.35, 10], [-3.6, 1.1]]), ...tri([[0.8, 1.1], [0.75, 9.2], [3.8, 0.8]])]);
}

export class Mountain {
  inst: Inst[] = []; chunks: { mesh: THREE.Mesh; idx: number }[] = []; /** озеро: едет за машиной */ extra: THREE.Mesh[] = [];
  private roads: (() => THREE.Material)[]; private land: THREE.Material; private water: THREE.Mesh; private seed = 1; private road!: Road; private f = { x: 0, z: 0, h: 0, k: 0 }; private w = { x: 0, z: 0, m: 0 };
  private P = new Float32Array((ROWS + 2) * PROF.length * 2 * 3); private md = new Float32Array((ROWS + 2) * PROF.length * 2);

  constructor(group: THREE.Group, n: number, shared: Inst[]) {
    const tRock = photo('rock', '#6b6a62'); this.land = extend(new THREE.MeshLambertMaterial({ map: grassMap() }), 'cliff', [['common', 'float rk = 0., steep = 0.;'], ...TURF, ...STONE, ['map_fragment', ROCK], ['normal_fragment_maps', BUMP]], { ...turfTex(), tRock }, [['common', 'float rk = 0., steep = 0.;'], ...LAWN, ...STONE1, ['map_fragment', CRAG], ['normal_fragment_maps', BUMP]]);
    const map = roadTexture(true), std = later(() => extend(new THREE.MeshStandardMaterial({ map, normalMap: asphaltN(), normalScale: new THREE.Vector2(0.13, 0.13), roughnessMap: asphaltR(), roughness: 0.96, metalness: 0, envMapIntensity: 0.8 }), 'highway', [['map_fragment', 'diffuseColor.rgb *= vec3(.97, .99, 1.02) * mix(.82, 1.12, ns(vW.xz * .09) * .6 + ns(vW.xz * .7) * .4);']])), low = new THREE.MeshLambertMaterial({ map, color: PALE });
    this.roads = [() => low, std, std];
    for (let i = 0; i < n; i++) { const m = new THREE.Mesh(this.chunkGeo(), [low, this.land]); this.chunks.push({ mesh: m, idx: -999 }); }
    // Озеро: рябь бежит, у берега светлее, вдали сливается с дымкой
    const wm = extend(new THREE.MeshStandardMaterial({ color: 0x17525f, roughness: 0.2, metalness: 0, envMapIntensity: 0.55, fog: false }), 'lake', [['map_fragment', 'diffuseColor.rgb *= mix(.7, 1.5, ns(vW.xz * .012));'],
      ['normal_fragment_maps', `{ vec2 q = vW.xz * .32 + uT * vec2(.5, .3), z = vW.xz * .11 - uT * vec2(.12, .2); float far = smoothstep(420., 60., length(vViewPosition)); vec2 g = vec2(ns(q) - .5 + ns(z) - .5, ns(q.yx + 9.) - .5 + ns(z.yx + 5.) - .5) * .13 * far; normal = normalize((viewMatrix * vec4(g.x, 1., g.y, 0.)).xyz); }`],
      ['opaque_fragment', `float fr = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 4.), far2 = length(vViewPosition); // дымка над водой реже, чем над берегом: иначе озеро белое
        vec3 wc = mix(mix(vec3(.012, .1, .125), vec3(.02, .16, .17), ns(vW.xz * .012)), vec3(.2, .36, .5), fr * .85) + gl_FragColor.rgb * .16; gl_FragColor.rgb = mix(wc, textureLod(airCube, vW - cameraPosition, 0.).rgb, smoothstep(220., 700., far2)); // край озера сливается с нарисованным на небе`]]);
    const base = wm.onBeforeCompile; wm.onBeforeCompile = (s, r) => { base.call(wm, s, r); s.uniforms.uT = wind; s.fragmentShader = 'uniform float uT; uniform samplerCube airCube;\n' + s.fragmentShader; };
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(1500, 1500).rotateX(-Math.PI / 2), wm); this.water.position.y = WATER; this.water.frustumCulled = false; this.water.renderOrder = GROUND + 0.1; group.add(this.water); this.extra.push(this.water);

    const vc = grimy(), homes = grimy(), dbl = grimy({ side: THREE.DoubleSide });
    const add = (kind: string, g: THREE.BufferGeometry, m: THREE.Material, count: number, shadow = true, tint = false) => { const im = new THREE.InstancedMesh(g, m, count); im.frustumCulled = false; im.castShadow = shadow; im.receiveShadow = true; if (tint) im.setColorAt(0, new THREE.Color(1, 1, 1)); group.add(im); this.inst.push({ kind, mesh: im }); };
    const W = woods(), fir = spruce(7), stones = extend(new THREE.MeshLambertMaterial({ vertexColors: true }), 'stones', [...STONE, PEBBLE], { tRock }, [...STONE1, PEBBLE]);
    add('pine', fir.trunk, W.bark, 260); add('pine', fir.crown, W.leaf, 260, true, true); add('fir', cross(5, 10, 2, 0.5, 0.75), W.firs, 1500, false, true); add('leafy', cross(8.4, 8.4, 2, 0, 0.25, 0.5, 1), W.far, 300, false, true);
    add('tuft', tufts(9), foliage({ map: photo('tuft', '#808080'), alphaTest: 0.35 }, 'transformed.xz += vec2(sin(uT*1.7 + ph + position.x*.5), cos(uT*1.3 + ph + position.z*.6))*.07*position.y;', '', 1), 400, false, true);
    add('bush', bush(4, 1, 1.35, 1.5), W.leaf, 120, true, true);
    // Отбойник и стенка тянутся от отметки до отметки, поэтому в дуге без щелей
    add('rail', railGeo().rotateY(Math.PI).translate(0, 0, 2).scale(1, 1, 0.25), vc, n * 10); add('wall', parapet(), vc, n * 10);
    add('gal', gallery(), dbl, 70); add('port', portal(), vc, 10); add('rock0', boulder(3), stones, 160, true, true); add('rock1', boulder(8), stones, 160, true, true);
    add('house0', house(0xe6dfcf, 0x9a4a34, false), homes, 40, false, true); add('house1', house(0x8c6342, 0x4d565c, true), homes, 40, false, true); add('boat', boat(), vc, 30, false);
    this.inst.push(...shared);
  }
  set(seed: number) { this.seed = seed; for (const c of this.chunks) c.idx = -999; }
  quality(q: number) { for (const c of this.chunks) c.mesh.material = [this.roads[Math.max(0, q)](), this.land]; }
  follow(x: number, z: number) { this.water.position.set(x, WATER, z); }

  private rnd(x: number, y: number) { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(this.seed, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  private noise(x: number, y: number) { const i = Math.floor(x), j = Math.floor(y), a = smooth(0, 1, x - i), b = smooth(0, 1, y - j); return lerp(lerp(this.rnd(i, j), this.rnd(i + 1, j), a), lerp(this.rnd(i, j + 1), this.rnd(i + 1, j + 1), a), b); }
  /** Высота зависит только от места на карте: side — сторона дороги, m — расстояние до неё. В крутых дугах куски склона ложатся друг на друга без щелей */
  private height(side: number, m: number, x: number, z: number) {
    if (m <= 8.8) return -0.03 * smooth(ROAD_HALF, 8.8, m);
    const a = this.noise(x / 27, z / 27) - 0.5, b = this.noise(x / 9 + 50, z / 9) - 0.5, c = this.noise(x / 85 + 9, z / 85), r = smooth(12, 24, m);
    if (side < 0) { const w = 0.55 + c * 0.9, e = m + a * 10 * r + b * 4 * r; return -0.2 * smooth(8.8, 10.4, m) + w * (smooth(11.2, 15, e) * 4.6 + smooth(13.5, 34, e) * 17 + smooth(34, 100, e) * 34 + smooth(90, 230, e) * 62) + r * (b * 3.4 + a * 5) + smooth(60, 160, m) * a * 26; }
    const e = m + a * 9 * r + b * 3 * r, floor = lerp(-55, -34, this.noise(x / 120 + 30, z / 120)); return -0.5 * smooth(8.8, 10.4, m) + smooth(10.2, 17, e) * -5 + smooth(14, 62, e) * -30 * (0.8 + c * 0.4) + smooth(45, 110, e) * (floor + 35) + r * (b * 2.2 + a * 2.5) * (1 - smooth(70, 110, m));
  }
  /** Точка карты по отметке и смещению, с расстоянием до дороги */
  private where(s: number, d: number) { const f = this.road.at(s, this.f), a = Math.abs(d), w = this.w; w.x = f.x + Math.cos(f.h) * d; w.z = f.z + Math.sin(f.h) * d; w.m = a < 52 ? a : Math.min(a, this.road.near(w.x, w.z, s, 330)); return w; }

  private chunkGeo() {
    const g = new THREE.BufferGeometry(), L = PROF.length, M = L * 2 + 2, idx: number[] = [], strip = (p: number) => { for (let r = 0; r < ROWS - 1; r++) { const a = r * M + p, b = a + 1, c = a + M, d = c + 1; idx.push(a, b, c, b, d, c); } };
    for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2]] as const) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(ROWS * M * n), n));
    strip(L); g.addGroup(0, idx.length, 0); const st = idx.length; for (let i = 0; i < L - 1; i++) { strip(i); strip(L + 2 + i); } g.addGroup(st, idx.length - st, 1); g.setIndex(idx); return g;
  }
  fill(mesh: THREE.Mesh, idx: number, road: Road) {
    this.road = road; const g = mesh.geometry, p = g.attributes.position as THREE.BufferAttribute, n = g.attributes.normal as THREE.BufferAttribute, u = g.attributes.uv as THREE.BufferAttribute, L = PROF.length, M = L * 2 + 2, D = L * 2, o = road.at(idx * CH, this.f), ox = o.x, oz = o.z, P = this.P; mesh.position.set(ox, 0, oz);
    const step = CH / (ROWS - 1); // сетка с запасным рядом с каждого конца: нормали соседних кусков совпадают
    for (let r = -1; r <= ROWS; r++) for (let i = 0; i < D; i++) { const d = i < L ? -PROF[i] : PROF[D - 1 - i], w = this.where(idx * CH + r * step, d), k = ((r + 1) * D + i) * 3; P[k] = w.x - ox; P[k + 1] = this.height(Math.sign(d), w.m, w.x, w.z); P[k + 2] = w.z - oz; this.md[k / 3] = w.m * Math.sign(d); }
    for (let r = 0; r < ROWS; r++) for (let i = 0; i < M; i++) {
      const v = r * M + i, asphalt = i === L || i === L + 1;
      if (asphalt) { const f = road.at(idx * CH + r * step, this.f), d = i === L ? -ROAD_HALF : ROAD_HALF; p.setXYZ(v, f.x + Math.cos(f.h) * d - ox, 0, f.z + Math.sin(f.h) * d - oz); n.setXYZ(v, 0, 1, 0); u.setXY(v, i - L, (idx * CH + r * step) / 12); continue; }
      const c = i < L ? i : i - 2, k = ((r + 1) * D + c) * 3, l = c === 0 || c === L ? k : k - 3, q = c === D - 1 || c === L - 1 ? k : k + 3, a = k - D * 3, b = k + D * 3;
      const ax = P[q] - P[l], ay = P[q + 1] - P[l + 1], az = P[q + 2] - P[l + 2], bx = P[b] - P[a], by = P[b + 1] - P[a + 1], bz = P[b + 2] - P[a + 2]; let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const s = (ny < 0 ? -1 : 1) / (Math.hypot(nx, ny, nz) || 1); nx *= s; ny *= s; nz *= s;
      p.setXYZ(v, P[k], P[k + 1], P[k + 2]); n.setXYZ(v, nx, ny, nz); u.setXY(v, this.md[k / 3], Math.hypot(nx, nz) / Math.max(ny, 0.05));
    }
    p.needsUpdate = n.needsUpdate = u.needsUpdate = true;
  }
  /** Галерея — 2–3 куска подряд, первая не у старта */
  private roof(idx: number) { const q = ((idx % 19) + 19) % 19; return idx > 0 && q >= 11 && q <= 13; }

  plan(idx: number): Slot[] {
    const r = makeRng(this.seed * 977 + idx * 131), out: Slot[] = [], at = idx * CH, any = () => r() * 6.283, green = () => new THREE.Color().setRGB(0.7 + r() * 0.45, 0.8 + r() * 0.3, 0.7 + r() * 0.35).getHex(), roof = this.roof(idx);
    const flat = (kind: string, s: number, d: number, o: Partial<Slot> = {}) => out.push({ kind, s: at + s, d, ry: 0, sc: 1, tint: 0xffffff, near: false, y: -0.1, ...o });
    /** Ставит на склон, если место не у дороги и подходит по высоте и уклону */
    const put = (kind: string, s: number, d: number, sc: number, tint: number, sink: number, ok?: (y: number, slope: number) => boolean, o: Partial<Slot> = {}) => {
      const w = this.where(at + s, d), side = Math.sign(d), y = this.height(side, w.m, w.x, w.z); if (w.m < Math.min(Math.abs(d) * 0.75, 40)) return; const { x, z, m } = w, e = 2, sl = Math.hypot(this.height(side, m, x + e, z) - y, this.height(side, m, x, z + e) - y, (this.height(side, m + e, x, z) - y)) / e;
      if (y < WATER + 1 || (ok && !ok(y, sl))) return; out.push({ kind, s: at + s, d, ry: any(), sc, tint, near: false, y: y - 0.1 - sink, ...o });
    };
    for (let i = 0; i < 10; i++) { if (!roof) flat('wall', i * 4, -7.55, { to: at + i * 4 + 4 }); flat('rail', i * 4, 7.3, { to: at + i * 4 + 4 }); if (roof) flat('gal', i * 4, 0, { to: at + i * 4 + 4 }); }
    if (roof && !this.roof(idx - 1)) flat('port', 0, 0, { ry: Math.PI }); if (roof && !this.roof(idx + 1)) flat('port', 40, 0, { ry: Math.PI });
    const gentle = (_: number, s: number) => s < 1.15, soft = (_: number, s: number) => s < 0.7;
    if (!roof) { for (let i = 0; i < 5; i++) if (r() < 0.6) put('rock' + (i & 1), r() * 40, -(10.6 + r() * 1.6), 0.3 + r() * 0.6, 0xffffff, 0); for (let i = 0; i < 4; i++) put('bush', r() * 40, 10 + r() * 4, 0.45 + r() * 0.5, green(), 0.1); }
    if (!roof) for (let i = 0; i < 26; i++) put('tuft', r() * 40, i & 1 ? 9.6 + r() * r() * 7 : -(10.4 + r() * r() * 9), 0.7 + r() * 0.6, green(), 0.05, gentle, { near: true });
    for (let i = 0; i < 5; i++) put('bush', r() * 40, -(14 + r() * 16), 0.6 + r() * 0.8, green(), 0.2, gentle);
    for (let i = 0; i < 9; i++) put('pine', r() * 40, -(17 + r() * 26), 0.8 + r() * 0.8, green(), 0.5, gentle); for (let i = 0; i < 6; i++) put('pine', r() * 40, 14 + r() * 26, 0.7 + r() * 0.6, green(), 0.5, gentle);
    for (let i = 0; i < 42; i++) put('fir', r() * 40, -(38 + r() * r() * 170), 0.9 + r() * 0.9, green(), 0.7, (_, s) => s < 1.4); for (let i = 0; i < 48; i++) put('fir', r() * 40, 32 + r() * 160, 0.8 + r() * 0.8, green(), 0.6, (_, s) => s < 1.3); for (let i = 0; i < 14; i++) put('leafy', r() * 40, 60 + r() * 130, 0.8 + r() * 0.8, green(), 0.4, soft);
    for (let i = 0; i < 5; i++) put('rock' + (i & 1), r() * 40, (r() < 0.5 ? -1 : 1) * (18 + r() * 40), 0.8 + r() * 2.2, 0xffffff, 0.5);
    for (let i = 0; i < 7; i++) put('house' + (r() < 0.5 ? 0 : 1), r() * 40, 78 + r() * 110, 1, new THREE.Color().setHSL(r(), 0.12, 0.88).getHex(), 0, (y, s) => s < 0.28 && y < WATER + 14);
    for (let i = 0; i < 2; i++) { const s = r() * 40, d = 95 + r() * 130, w = this.where(at + s, d); if (w.m > 80 && this.height(1, w.m, w.x, w.z) < WATER - 3) flat('boat', s, d, { ry: any(), y: WATER - 0.05, sc: 1.1 }); }
    if (idx > 2 && r() < 0.05 && !roof) flat('ad' + Math.floor(r() * 3), 12, -13.5, { y: 1 });
    return out;
  }
}
