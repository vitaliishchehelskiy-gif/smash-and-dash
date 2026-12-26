// Поток на низкой графике. Модель из девяти кусков склеивается в одну сетку с одной картинкой, и все машины этого вида
// рисуются одним заходом. Далёкие — отдельной грубой сеткой: в кадре они всего несколько точек в ширину.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sketch } from './tier.ts';

/** Одна картинка на модель: кузов, правее фары и колесо */
const TILE: Record<string, [number, number, number]> = { paint: [0, 0, 512], lights: [512, 0, 256], wheel: [512, 256, 256] }, W = 768, H = 512;
/** Чем красится точка: 0 — как на картинке, 1 — в цвет машины, 2 — светится, 3 — тёмное стекло */
const KIND: Record<string, number> = { paint: 1, lights: 2, glass: 3 };
const MAX = 40, /** дальше стольких метров — грубая сетка */ FAR = 34;
/** Поворот колеса вокруг своей оси */
const TURN = 'mat2( cos( spin ), sin( spin ), -sin( spin ), cos( spin ) )';

function skin(map: THREE.Texture) {
  const m = new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute vec4 hub; attribute float spin; varying float vKind;\n' + s.vertexShader
      .replace('#include <color_vertex>', '#include <color_vertex>\nvKind = hub.w; if ( abs( hub.w - 1. ) > .5 ) vColor = vec4( 1. );')
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\nif ( hub.z > .5 ) objectNormal.yz = ${TURN} * objectNormal.yz;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nif ( hub.z > .5 ) transformed.yz = hub.xy + ${TURN} * ( transformed.yz - hub.xy );`);
    s.fragmentShader = 'varying float vKind;\n' + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      if ( vKind > 2.5 ) diffuseColor.rgb = vec3( .0055, .0088, .011 ); else if ( vKind > 1.5 ) totalEmissiveRadiance += diffuseColor.rgb * .45;`);
  };
  m.customProgramCacheKey = () => 'crowd'; return m;
}
/** Распаковывает атрибут: в файлах моделей координаты сжаты до целых, и сдвигать их на месте нельзя */
export const plain = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) => { const S = a.itemSize, v = new Float32Array(a.count * S); for (let i = 0; i < a.count; i++) for (let c = 0; c < S; c++) v[i * S + c] = a.getComponent(i, c); return new THREE.BufferAttribute(v, S); };
/** Склеивает модель: src стоит в осях машины */
function weld(src: THREE.Group) {
  const list: THREE.BufferGeometry[] = [], M = new THREE.Matrix4(), art: Record<string, CanvasImageSource> = {}; src.updateMatrixWorld(true); const inv = src.matrixWorld.clone().invert();
  src.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh) return; const a = m.material as THREE.MeshStandardMaterial, g = new THREE.BufferGeometry(), p = m.geometry.attributes, n = p.position.count, uv = new Float32Array(n * 2), hub = new Float32Array(n * 4), [x, y, s] = TILE[a.name] ?? TILE.paint;
    if (a.map) art[a.name] = a.map.image as CanvasImageSource; let w: THREE.Object3D | null = m; while (w && !w.name.startsWith('wheel')) w = w.parent; const at = w && new THREE.Vector3().setFromMatrixPosition(M.multiplyMatrices(inv, w.matrixWorld));
    for (let i = 0; i < n; i++) { // полточки отступа, чтобы соседние картинки не просвечивали по краям
      if (p.uv) { uv[i * 2] = (x + 1 + Math.min(1, Math.max(0, p.uv.getX(i))) * (s - 2)) / W; uv[i * 2 + 1] = (y + 1 + Math.min(1, Math.max(0, p.uv.getY(i))) * (s - 2)) / H; }
      if (at) { hub[i * 4] = at.y; hub[i * 4 + 1] = at.z; hub[i * 4 + 2] = 1; } hub[i * 4 + 3] = KIND[a.name] ?? 0;
    }
    g.setAttribute('position', plain(p.position)); g.setAttribute('normal', plain(p.normal)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('hub', new THREE.BufferAttribute(hub, 4)); g.setIndex(m.geometry.index ?? [...Array(n).keys()]); g.applyMatrix4(M.multiplyMatrices(inv, m.matrixWorld)); list.push(g);
  });
  const map = sketch(W, H, (c) => { c.fillStyle = '#888'; c.fillRect(0, 0, W, H); for (const [k, [x, y, s]] of Object.entries(TILE)) if (art[k]) c.drawImage(art[k], x, y, s, s); }); map.flipY = false; map.anisotropy = 2;
  return { geo: mergeGeometries(list)!, map };
}
/** Грубая копия: соседние вершины сливаются в одну, вырожденные треугольники выбрасываются */
export function coarse(g: THREE.BufferGeometry, step: number) {
  const p = g.attributes.position, nr = g.attributes.normal, h = g.attributes.hub, ix = g.index!, seen = new Map<string, number>(), own: number[] = [], idx: number[] = [], cell = (v: number) => Math.round(v / step);
  for (let i = 0; i < p.count; i++) { const k = [cell(p.getX(i)), cell(p.getY(i)), cell(p.getZ(i)), h ? h.getW(i) : 0, nr.getX(i) > 0.5 ? 1 : nr.getX(i) < -0.5 ? 2 : 0, nr.getY(i) > 0.6 ? 1 : 0].join(); let j = seen.get(k); if (j === undefined) seen.set(k, (j = i)); own.push(j); }
  for (let i = 0; i < ix.count; i += 3) { const a = own[ix.getX(i)], b = own[ix.getX(i + 1)], c = own[ix.getX(i + 2)]; if (a !== b && b !== c && a !== c) idx.push(a, b, c); }
  const used = [...new Set(idx)], at = new Map(used.map((v, i) => [v, i])), r = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(g.attributes)) { const S = a.itemSize, v = new Float32Array(used.length * S); used.forEach((u, i) => { for (let c = 0; c < S; c++) v[i * S + c] = a.getComponent(u, c); }); r.setAttribute(k, new THREE.BufferAttribute(v, S)); } r.setIndex(idx.map((i) => at.get(i)!)); return r;
}

/** Место одной машины потока: положение, поворот колёс и цвет */
export interface Seat { root: THREE.Object3D; wheels: THREE.Object3D[]; tint: THREE.Color; half: readonly number[] }
/** Все машины одного вида */
class Kind {
  private near: THREE.InstancedMesh; private far: THREE.InstancedMesh; private turn: THREE.InstancedBufferAttribute[];
  constructor(scene: THREE.Scene, src: THREE.Group) {
    const { geo, map } = weld(src), m = skin(map); this.turn = [];
    [this.near, this.far] = [geo, coarse(geo, 0.1)].map((g) => { const t = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1); g.setAttribute('spin', t); this.turn.push(t); const i = new THREE.InstancedMesh(g, m, MAX); i.setColorAt(0, new THREE.Color()); i.frustumCulled = false; i.visible = false; i.count = 0; scene.add(i); return i; });
  }
  add(s: Seat, far: boolean) {
    const m = far ? this.far : this.near, n = m.count; if (n >= MAX) return; m.setMatrixAt(n, s.root.matrix); m.setColorAt(n, s.tint); this.turn[+far].array[n] = s.wheels[0].rotation.x; m.count = n + 1;
  }
  open() { this.near.count = this.far.count = 0; }
  close() { [this.near, this.far].forEach((m, i) => { const c = m.count; m.visible = c > 0; if (c) for (const a of [m.instanceMatrix, m.instanceColor!, this.turn[i]]) { a.clearUpdateRanges(); a.addUpdateRange(0, c * a.itemSize); a.needsUpdate = true; } }); }
}
const BALL = new THREE.Sphere(new THREE.Vector3(), 3.2), VIEW = new THREE.Frustum(), PV = new THREE.Matrix4(), BM = new THREE.Matrix4(), BS = new THREE.Vector3();
/** Весь поток */
export class Crowd {
  private kinds = new Map<string, Kind>(); private scene: THREE.Scene; private blobs: THREE.InstancedMesh; private eye = new THREE.Vector3(); private reach = 1e9;
  /** blob — мягкая тень под машиной, плоскость метр на метр */
  constructor(scene: THREE.Scene, blob: THREE.Mesh) { this.scene = scene; const b = (this.blobs = new THREE.InstancedMesh(blob.geometry, blob.material as THREE.Material, MAX)); b.renderOrder = blob.renderOrder; b.frustumCulled = b.visible = false; b.count = 0; scene.add(b); }
  prepare(id: string, src: THREE.Group) { if (!this.kinds.has(id)) this.kinds.set(id, new Kind(this.scene, src)); }
  /** Начинает кадр. Не попавшие в кадр и скрытые туманом машины видеочипу не отправляются */
  open(camera: THREE.Camera, reach: number) { for (const k of this.kinds.values()) k.open(); this.blobs.count = 0; this.eye.setFromMatrixPosition(camera.matrixWorld); this.reach = reach; VIEW.setFromProjectionMatrix(PV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); }
  clear() { for (const k of this.kinds.values()) k.open(); this.blobs.count = 0; this.close(); }
  add(id: string, s: Seat) {
    s.root.updateMatrix(); BALL.center.copy(s.root.position); BALL.center.y += 0.7; const d = BALL.center.distanceTo(this.eye); if (d > this.reach || (d > 14 && !VIEW.intersectsSphere(BALL))) return;
    this.kinds.get(id)?.add(s, d > FAR); const b = this.blobs; if (d > 90 || b.count >= MAX) return; b.setMatrixAt(b.count++, BM.copy(s.root.matrix).scale(BS.set(s.half[0] * 3.1, 1, s.half[1] * 2.4)));
  }
  close() { for (const k of this.kinds.values()) k.close(); const b = this.blobs; b.visible = b.count > 0; if (b.count) { b.instanceMatrix.clearUpdateRanges(); b.instanceMatrix.addUpdateRange(0, b.count * 16); b.instanceMatrix.needsUpdate = true; } }
}
