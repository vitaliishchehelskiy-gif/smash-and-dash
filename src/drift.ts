import * as THREE from 'three';
import { GROUND } from './air.ts';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { box, cyl, paintGeo } from './city.ts';
import { Circuit, GRID, HALF, START } from './circuit.ts';
import { cross, type Inst } from './country.ts';
import { clamp, makeRng } from './rng.ts';
import type { Road } from './road.ts';
import { asphaltN, asphaltR, canvas, extend, grassMap, grimy, noise, PALE, LAWN, TURF, turfTex, type Patch, type Slot } from './surface.ts';
import { dust, later } from './tier.ts';
import { crownShade, woods, type Tree } from './trees.ts';

// Карта «Дрифт-трасса»: замкнутый круг виден целиком, поэтому строится один раз и не подгружается кусками.
const WALL = HALF + 1.05, KERB = HALF + 0.85, STEP = 1.5; // отбойник, край бордюра, шаг сетки вдоль трассы
const SIZE = 420; // сторона квадрата с песком вокруг трассы, м
const join = (g: THREE.BufferGeometry[]) => mergeGeometries(g)!;

/** Асфальт в резине: следы тянутся вдоль трассы и плавно гуляют поперёк. uv.x — от оси / 14, uv.y — вдоль / 12 */
const RUBBER: Patch = [['map_fragment', `float d = vMapUv.x * 14., s = vMapUv.y * 12., sw = sin(s * .035) * 3. + sin(s * .083 + 2.) * 1.3;
  float t1 = ns(vec2((d + sw) * 2.6, s * .045)), t2 = ns(vec2((d - sw * .8) * 5.2 + 40., s * .07)), t3 = ns(vec2((d + sw * .4) * 9., s * .11 + 9.));
  float rub = smoothstep(.5, .78, t1) * .55 + smoothstep(.55, .8, t2) * .5 + smoothstep(.6, .85, t3) * .3;
  diffuseColor.rgb *= mix(.66, .88, ns(vW.xz * .06) * .6 + ns(vW.xz * .5) * .4) * (1. - min(.62, rub * .75));
  float e = abs(d), wear = .72 + .28 * smoothstep(.25, .5, ns(vW.xz * 3.1)), aw = max(fwidth(e), .01), ln = smoothstep(${(HALF - 0.62).toFixed(2)} - aw, ${(HALF - 0.62).toFixed(2)} + aw, e) * smoothstep(${(HALF - 0.2).toFixed(2)} + aw, ${(HALF - 0.2).toFixed(2)} - aw, e);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .62, .6), ln * wear);`]];
/** Земля: песок у трассы переходит в траву, граница рваная */
const SAND = `float n1 = ns(vW.xz * .07), n2 = ns(vW.xz * .45), n3 = ns(vW.xz * 2.7), sand = texture2D(uSand, clamp(vec2(vW.x - uBox.x, uBox.y - vW.z) / ${SIZE.toFixed(1)}, 0., 1.)).r;
  vec3 gr = turf(vW.xz, clamp(n1 * .6 + n2 * .2 - .05, 0., 1.)) * mix(.85, 1.15, n2);
  vec3 sd = texture2D(tDirt, vW.xz * .33).rgb * vec3(.78, .9, 1.) * mix(.75, 1.15, n2 * .5 + n1 * .5) * (.8 + .35 * n3); diffuseColor.rgb = mix(gr, sd, smoothstep(.36, .64, sand + (n2 - .5) * .35 + (n3 - .5) * .22));`;

function asphalt() {
  const r = makeRng(5); return canvas(512, 512, (c) => { c.fillStyle = '#4d5054'; c.fillRect(0, 0, 512, 512); const [n, k] = dust(26000); for (let i = 0; i < n; i++) { const v = 44 + r() * (k > 1 ? 74 : 100); c.fillStyle = `rgba(${v * 0.97},${v},${v * 1.03},${0.15 + r() * 0.3})`; c.fillRect(r() * 512, r() * 512, 1.5 * k, 1.3 * k); } noise(c, 512, 512, 1500, 0.08, r); });
}
const checker = (nx: number, ny: number) => { const t = canvas(nx * 16, ny * 16, (c) => { for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { c.fillStyle = (i + j) % 2 ? '#e9e8e4' : '#17181b'; c.fillRect(i * 16, j * 16, 16, 16); } }, false); return t; };

export class Drift {
  /** Кусков дороги нет: всё лежит в extra и показывается целиком */
  inst: Inst[] = []; chunks: { mesh: THREE.Mesh; idx: number }[] = []; extra: THREE.Mesh[] = [];
  private crowd: THREE.InstancedMesh[] = []; private tyres!: THREE.InstancedMesh; /** подробная стопка шин и простая */ private stacks: THREE.BufferGeometry[] = []; private shade: THREE.InstancedMesh; private road = new Circuit(); private track: THREE.Mesh; private mats: (() => THREE.Material)[];
  private f = { x: 0, z: 0, h: 0, k: 0 };

  constructor(group: THREE.Group, tree: Tree) {
    const add = <T extends THREE.Mesh>(m: T, cast = true, receive = true) => { m.castShadow = cast; m.receiveShadow = receive; group.add(m); this.extra.push(m); return m; };
    const road = this.road, n = Math.round(road.lap / STEP), at = (s: number, d: number) => { const f = road.at(s, this.f); return [f.x + Math.cos(f.h) * d, f.z + Math.sin(f.h) * d] as const; };
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < n; i++) { const [x, z] = at(i * STEP, 0); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, ox = cx - SIZE / 2, oz = cz - SIZE / 2;

    // Полотно. Рисунок резины начинается и кончается под клетчатой линией, поэтому стыка не видно
    const D = [-KERB, -11, -8.5, -6, -3, 0, 3, 6, 8.5, 11, KERB], M = D.length, pos: number[] = [], uv: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [], rep = (Math.round(road.lap / 12) * 12) / road.lap;
    for (let i = 0; i <= n; i++) {
      const l = (i / n) * road.lap, s = START + l; let k = 0; for (let j = -3; j <= 3; j++) k += road.at(s + j * 7).k / 7; const line = clamp(k * 260, -7, 7); // накатанная траектория жмётся к внутренней стороне поворота
      for (const d of D) { const [x, z] = at(s, d), q = 1.06 - 0.34 * Math.exp(-(((d - line) / 4.2) ** 2)); pos.push(x, 0, z); nor.push(0, 1, 0); uv.push(d / 14, (l * rep) / 12); col.push(q, q, q); }
      if (i < n) for (let j = 0; j < M - 1; j++) { const a = i * M + j; idx.push(a, a + 1, a + M, a + 1, a + M + 1, a + M); }
    }
    const g = new THREE.BufferGeometry(); for (const [k, v, m] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(v, m)); g.setIndex(idx);
    const map = asphalt(), std = later(() => extend(new THREE.MeshStandardMaterial({ map, vertexColors: true, normalMap: asphaltN(), normalScale: new THREE.Vector2(0.15, 0.15), roughnessMap: asphaltR(), roughness: 0.95, metalness: 0, envMapIntensity: 0.55 }), 'track', RUBBER)), low = extend(new THREE.MeshLambertMaterial({ map, vertexColors: true, color: PALE }), 'trackLow', RUBBER);
    this.mats = [() => low, std, std]; this.track = add(new THREE.Mesh(g, low), false); this.track.renderOrder = GROUND;

    // Земля и маска песка: широкие полупрозрачные мазки вдоль трассы дают мягкий край
    const sand = canvas(1024, 1024, (c) => {
      c.fillStyle = '#000'; c.fillRect(0, 0, 1024, 1024); c.lineJoin = 'round'; const k = 1024 / SIZE;
      for (let w = 0; w < 9; w++) { c.strokeStyle = `rgba(255,255,255,${0.12 + w * 0.05})`; c.lineWidth = (HALF + 10.5 - w * 1.15) * 2 * k; c.beginPath(); for (let i = 0; i < n; i++) { const [x, z] = at((i / n) * road.lap, 0); c[i ? 'lineTo' : 'moveTo']((x - ox) * k, (z - oz) * k); } c.closePath(); c.stroke(); }
    }, false); sand.colorSpace = THREE.NoColorSpace;
    const land = extend(new THREE.MeshLambertMaterial({ map: grassMap(), polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 4 }), 'infield', [...TURF, ['map_fragment', SAND]], turfTex(), [...LAWN, ['map_fragment', SAND]]), base = land.onBeforeCompile;
    land.onBeforeCompile = (s, r) => { base.call(land, s, r); s.uniforms.uSand = { value: sand }; s.uniforms.uBox = { value: new THREE.Vector2(ox, oz + SIZE) }; s.fragmentShader = 'uniform sampler2D uSand; uniform vec2 uBox;\n' + s.fragmentShader; };
    const plane = new THREE.PlaneGeometry(1100, 1100).rotateX(-Math.PI / 2), pu = plane.attributes.uv; for (let i = 0; i < pu.count; i++) pu.setXY(i, pu.getX(i) * 330, pu.getY(i) * 330);
    const floor = add(new THREE.Mesh(plane, land), false); floor.position.set(cx, -0.07, cz); floor.renderOrder = GROUND + 0.1;

    // Бордюры на внутренней стороне поворотов и отбойник по обоим краям
    const vc = grimy({ side: THREE.DoubleSide }), RED = new THREE.Color(0xc4231d), WHITE = new THREE.Color(0xe6e4de), GREY = new THREE.Color(0xa9aaa8), bend = (s: number) => road.at(s, this.f).k;
    const strip = (prof: [number, number][], side: number, from: number, to: number, step: number, tint: (i: number, s: number) => THREE.Color) => {
      const p: number[] = [], c: number[] = [], m = Math.max(1, Math.round((to - from) / step)), h = (to - from) / m;
      for (let i = 0; i < m; i++) { const s = from + i * h, t = tint(i, s); for (let j = 0; j < prof.length - 1; j++) { const v = [[s, j], [s + h, j], [s, j + 1], [s + h, j + 1]].map(([q, w]) => { const [x, z] = at(q, side * prof[w][0]); return [x, prof[w][1], z]; }); for (const w of side > 0 ? [0, 2, 1, 1, 2, 3] : [0, 1, 2, 1, 3, 2]) { p.push(...v[w]); c.push(t.r, t.g, t.b); } } }
      const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); o.computeVertexNormals(); return o;
    };
    const solid: THREE.BufferGeometry[] = [];
    for (const side of [-1, 1]) {
      const on = (s: number) => bend(s) * side > 1 / 48; let from = -1;
      for (let s = 0; s <= road.lap; s += 2) { const w = s < road.lap && (on(s) || on(s - 8) || on(s + 8)); if (w && from < 0) from = s; if (!w && from >= 0) { solid.push(strip([[HALF - 0.12, 0.004], [HALF + 0.15, 0.07], [HALF + 0.75, 0.07], [KERB, -0.05]], side, from, s, 1.3, (i) => (i % 2 ? WHITE : RED))); from = -1; } }
      // Блоки: в поворотах красно-белые, на прямых серые с белым
      solid.push(strip([[WALL - 0.12, -0.08], [WALL - 0.1, 0.24], [WALL - 0.02, 0.62], [WALL + 0.12, 0.62], [WALL + 0.2, 0.24], [WALL + 0.22, -0.08]], side, 0, road.lap, 2, (i, s) => (Math.max(Math.abs(bend(s)), Math.abs(bend(s + 9)), Math.abs(bend(s - 9))) > 0.022 ? (i % 2 ? WHITE : RED) : i % 4 ? GREY : WHITE)));
    }
    add(new THREE.Mesh(join(solid), vc));

    // Разметка: клетчатая линия и стартовые места скобкой, как на настоящей сетке
    const flat = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }, line = add(new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2 - 1.3, 2.4).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: checker(40, 4), ...flat })), false); { const [x, z] = at(START, 0); line.position.set(x, 0.012, z); }
    const marks: THREE.BufferGeometry[] = []; for (const [s, d] of GRID) { const [x, z] = at(s, d), b = (w: number, l: number, dx: number, dz: number) => marks.push(paintGeo(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2).translate(x + dx, 0.012, z + dz), 0xc9c8c4)); b(3.4, 0.18, 0, -3.2); b(0.18, 2.6, -1.61, -1.9); b(0.18, 2.6, 1.61, -1.9); }
    add(new THREE.Mesh(join(marks), new THREE.MeshLambertMaterial({ vertexColors: true, ...flat })), false);

    // Ворота над стартом, трибуна вдоль прямой, мачты света, флаги
    const props: THREE.BufferGeometry[] = [], [sx, sz] = at(START, 0), W = WALL + 0.9;
    for (const q of [-1, 1]) { for (const e of [-0.45, 0.45]) props.push(box(0.14, 6.6, 0.14, sx + q * W, 3.3, sz + e, 0x9aa0a6)); for (let y = 0.6; y < 6.4; y += 1.1) props.push(box(0.08, 0.08, 0.9, sx + q * W, y, sz, 0x9aa0a6)); props.push(box(1.1, 0.5, 1.7, sx + q * W, 0.1, sz, 0x5c6064)); }
    for (const [y, e] of [[6.6, -0.45], [6.6, 0.45], [7.7, -0.45], [7.7, 0.45]]) props.push(box(W * 2 + 0.2, 0.12, 0.12, sx, y, sz + e, 0x9aa0a6)); for (let x = -W; x < W; x += 1.4) props.push(box(0.07, 1.1, 0.07, sx + x, 7.15, sz, 0x9aa0a6));
    const flag = checker(44, 4), banner = add(new THREE.Mesh(new THREE.PlaneGeometry(W * 2 - 3, 1.35).translate(0, 0, 0.62), new THREE.MeshLambertMaterial({ map: flag, side: THREE.DoubleSide }))); banner.position.set(sx, 7.15, sz);
    const people: number[][] = [], faces: number[][] = [];
    const stand = (x: number, z: number, len: number) => { // трибуна смотрит на трассу, ряды поднимаются от неё
      const r = makeRng(Math.round(len)), shirts = [0x9c3a34, 0x3a5a86, 0xc9a548, 0xdcdad4, 0x4c7257, 0x2e3036, 0x8d9298, 0x5a6d84, 0xb06a3c, 0xe2ddd2, 0x43464d], skins = [0xc99a78, 0x8a5e42, 0xe0b596, 0xd8a884]; for (let i = 0; i < 6; i++) { props.push(box(1, 0.5 + i * 0.55, len, x - i, (0.5 + i * 0.55) / 2, z, i % 2 ? 0x8f9498 : 0x9ea3a6)); for (let q = -len / 2 + 0.7; q < len / 2 - 0.4; q += 0.72) if (r() < 0.62) { const p = [x - i - 0.18, z + q + (r() - 0.5) * 0.16, 0.92 + r() * 0.16, (r() - 0.5) * 0.7], y = 0.56 + i * 0.55; people.push([...p, shirts[Math.floor(r() * shirts.length)], y]); faces.push([...p, skins[Math.floor(r() * skins.length)], y]); } }
      props.push(box(7.4, 0.16, len + 1, x - 3, 6.6, z, 0xc4231d)); for (let q = -len / 2; q <= len / 2; q += len / 4) props.push(box(0.16, 6.6, 0.16, x - 5.6, 3.3, z + q, 0x6f757b), box(0.1, 2.2, 0.1, x + 0.2, 5.5, z + q, 0x6f757b)); props.push(box(0.12, 6, len, x - 6, 3, z, 0x4a5058));
    };
    { const [x, z] = at(38, -WALL - 6); stand(x, z, 34); const [a, b] = at(120, -WALL - 6); void b; stand(a, sz - 26, 24); }
    for (const [s, d] of [[20, -WALL - 14], [150, -WALL - 5], [road.lap * 0.44, 0], [road.lap * 0.6, 0], [road.lap * 0.8, -WALL - 5], [road.lap * 0.93, -WALL - 5]]) { let q = d; if (!q) q = bend(s) > 0 ? -WALL - 6 : WALL + 6; const [x, z] = at(s, q); if (road.near(x, z) < WALL + 2) continue; props.push(cyl(0.14, 0.24, 15, x, 7.5, z, 0x7d838a, 7), box(3.4, 1.3, 0.35, x, 15.2, z, 0x4b5056)); for (let i = 0; i < 6; i++) props.push(box(0.8, 0.45, 0.1, x - 1.1 + (i % 3) * 1.1, 14.9 + Math.floor(i / 3) * 0.6, z + 0.2, 0xf6f2e0)); }
    add(new THREE.Mesh(join(props), grimy()));

    const im = (geo: THREE.BufferGeometry, mat: THREE.Material, items: number[][], cast = true, lit = 1) => { // x, z, размер, поворот, цвет, y
      const m = new THREE.InstancedMesh(geo, mat, items.length), M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color(); items.forEach(([x, z, sc, ry, tint, y = 0], i) => { m.setMatrixAt(i, M4.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, ry), new THREE.Vector3(sc, sc, sc))); m.setColorAt(i, c.set(tint).multiplyScalar(lit)); });
      m.computeBoundingSphere(); add(m, cast); return m;
    };
    // Зрители: тело красится в цвет одежды, голова — в цвет кожи. Порядок случайный, чтобы на слабой графике можно было показать часть
    { const order = people.map((_, i) => i).sort((a, b) => ((a * 7919) % 1009) - ((b * 7919) % 1009)), up = (g: THREE.BufferGeometry, c: number) => paintGeo(g, c), dark = 0x3a3d45;
      const body = join([up(new THREE.LatheGeometry([[0.12, 0], [0.165, 0.28], [0.16, 0.42], [0.05, 0.53]].map(([a, b]) => new THREE.Vector2(a, b)), 6).scale(0.8, 1, 1.25), 0xffffff), ...[-1, 1].map((s) => up(new THREE.CylinderGeometry(0.045, 0.05, 0.4, 4, 1, true).rotateZ(0.9).translate(0.13, 0.3, s * 0.21), 0xd8d8d8)), box(0.46, 0.13, 0.3, 0.2, 0.05, 0, dark), box(0.12, 0.44, 0.27, 0.4, -0.2, 0, dark)]);
      const head = join([up(new THREE.SphereGeometry(0.105, 6, 4).scale(1, 1.2, 0.92).translate(0.02, 0.65, 0), 0xffffff), up(new THREE.SphereGeometry(0.118, 6, 2, 0, 7, 0, 1.5).scale(1.05, 1.1, 0.95).rotateZ(0.35).translate(0, 0.67, 0), 0x3c3029)]);
      this.crowd = [[body, people], [head, faces]].map(([g, l]) => im(g as THREE.BufferGeometry, new THREE.MeshLambertMaterial({ vertexColors: true }), order.map((i) => (l as number[][])[i]), false)); }
    // Стопки шин за отбойником снаружи поворотов: туда чаще всего и прилетают
    const tyres: number[][] = [], tr = makeRng(8); for (let s = 0; s < road.lap; s += 1.05) { const k = bend(s); if (Math.abs(k) < 0.03) continue; const [x, z] = at(s, -Math.sign(k) * (WALL + 0.85)); if (road.near(x, z) > WALL + 0.6) tyres.push([x, z, 1, tr() * 6, Math.floor(s / 4) % 3 ? 0xffffff : 0xff6a5c]); }
    const tube = (p: number[][], y: number, c: number) => paintGeo(new THREE.LatheGeometry(p.map(([a, b]) => new THREE.Vector2(a, b)), 12).rotateY(y * 3).translate((y > 0.2 ? 0.03 : 0) - (y > 0.5 ? 0.03 : 0), y, 0), c), wall = [[0.335, 0], [0.366, 0.06], [0.366, 0.2], [0.335, 0.26]]; // скруглённые боковины, сверху видна дырка
    const tyre = join([tube(wall, 0, 0x232427), tube(wall, 0.262, 0xcfccc4), tube([...wall, [0.23, 0.265], [0.21, 0.2]], 0.524, 0x232427)]); this.tyres = im(tyre, grimy({ side: THREE.DoubleSide }), tyres);
    const ring = (r0: number, y0: number, r1: number, y1: number, c: number) => paintGeo(new THREE.LatheGeometry([new THREE.Vector2(r0, y0), new THREE.Vector2(r1, y1)], 8), c); this.stacks = [tyre, join([ring(0.35, 0, 0.366, 0.26, 0x232427), ring(0.35, 0.262, 0.366, 0.52, 0xcfccc4), ring(0.35, 0.524, 0.366, 0.77, 0x232427), ring(0.366, 0.77, 0.21, 0.75, 0x2c2d31)])];

    // Кусты и деревья. На островках — круглые, зелёные и жёлтые, как на макете; координаты в долях круга и метрах от оси
    const G = 0xffffff, Y = 0xffd06a, r = makeRng(17), bushes: number[][] = [], firs: number[][] = [], leafy: number[][] = [], room = (x: number, z: number) => road.near(x, z) - WALL;
    const pic = (px: number, py: number) => [(1126 - py) * 0.24, (px - 690) * 0.24]; // точка на картинке 1188 × 752 → метры
    for (const [px, py, sc, tint] of [[195, 624, 0.95, G], [252, 609, 1, G], [312, 604, 1, G], [370, 607, 1, G], [424, 634, 0.95, G], [628, 640, 1.05, Y], [832, 634, 1.9, G], [288, 794, 1.9, Y], [916, 985, 2.2, G], [352, 846, 0.9, G]]) { const [x, z] = pic(px, py); if (room(x, z) > 1.2) bushes.push([x, z, sc, r() * 6, tint, -1.9 * sc]); }
    for (let i = 0, t = 0; i < 46 && t < 3000; t++) { const x = cx + (r() - 0.5) * 230, z = cz + (r() - 0.5) * 330, q = room(x, z); if (q < 4 || q > 30 || (x < 0 && z > -140 && z < 40) || bushes.some((b) => Math.hypot(b[0] - x, b[1] - z) < 6)) continue; i++; bushes.push([x, z, 0.8 + r() * 0.75, r() * 6, r() < 0.3 ? Y : G, r() < 0.5 ? -1.6 : 0]); }
    for (let i = 0, t = 0; i < 620 && t < 9000; t++) { const a = r() * 6.283, q = 1 + r() * r() * 1.3, x = cx + Math.cos(a) * 130 * q, z = cz + Math.sin(a) * 180 * q, e = room(x, z); if (e < 22 || (x < -10 && x > -40 && z > -140 && z < 40)) continue; i++; (r() < 0.55 ? firs : leafy).push([x, z, 0.9 + r() * 0.8, r() * 6, new THREE.Color().setHSL(0.18 + r() * 0.1, 0.2, 0.72 + r() * 0.25).getHex()]); }
    const wd = woods(); im(cross(5.5, 11, 3, 0.5, 0.75), wd.firs, firs, false); im(cross(9.4, 9.4, 3, 0, 0.25, 0.5, 1), wd.far, leafy, false);
    im(tree.trunk, wd.bark, bushes.map((b) => [...b.slice(0, 4), 0xffffff, b[5]])); im(tree.crown, wd.leaf, bushes, true, 1.15);
    // Тени деревьев для низкой графики: солнце здесь стоит на месте, ложатся туда же, куда настоящие
    this.shade = im(new THREE.PlaneGeometry(4.6, 10.4).rotateX(-Math.PI / 2), crownShade(), bushes.map(([x, z, sc, , , y]) => [x - 0.9 * (4.4 * sc + y), z - 1.48 * (4.4 * sc + y), sc, Math.atan2(-0.45, -0.74), 0xffffff, -0.03]), false);
  }
  set(_seed: number) { /* трасса всегда одна и та же */ }
  quality(q: number) { this.tyres.geometry = this.stacks[+(q < 1)]; this.track.material = this.mats[Math.max(0, q)](); for (const m of this.crowd) m.count = Math.round(m.instanceMatrix.count * (q < 0 ? 0.45 : 1)); this.shade.count = q < 1 ? this.shade.instanceMatrix.count : 0; }
  follow(_x: number, _z: number) { /* всё стоит на месте */ }
  fill(_mesh: THREE.Mesh, _idx: number, _road: Road) { /* кусков нет */ }
  plan(_idx: number): Slot[] { return []; }
}
