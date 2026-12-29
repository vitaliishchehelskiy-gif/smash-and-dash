import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Cabin, type CabinBase, type CabinState } from './interior.ts';
import { Cabin3 } from './interior3.ts';
import { Cabin4 } from './interior4.ts';
import { Cabin5 } from './interior5.ts';
import { Cabin30 } from './interior30.ts';
import { bodyColor, cat, hexOf, PLATES, type Cat, type Setup, type Item, fits } from './parts.ts';
import { kit1 } from './kit1.ts';
import { kit3, TIPS3 } from './kit3.ts';
import { kit2 } from './kit2.ts';
import { kit4 } from './kit4.ts';
import { kit5 } from './kit5.ts';
import { wing } from './aero.ts';
import { hood } from './hoods.ts';
import { pipe, tipsOf } from './pipes.ts';
import { type Body, type Piece, type Skin, type V } from './kit.ts';
import { vinyl } from './vinyl.ts';
import { findLamps, splitTails, type Lamps } from './lamps.ts';
import { carbonMat, netMat, carCoords, paintCal, plateText, PAINTS, type PaintFx, glassFx, lampCoords, lampMat, fitRims, makeHubs, type Hub, paintMat, plate, rounds, smoothBody, splitExhaust, trimMat } from './detail.ts';
import { ahead, crisp } from './air.ts';
import { recut, stock } from './stock.ts';
import { Dents, premake, scar, type Dent } from './dents.ts';
import { catchNeon, Neon } from './neon.ts';
import type { Touch } from './sim.ts';
import { Crowd, type Seat } from './crowd.ts';
import { Hull } from './hull.ts';
import { shrink, tier } from './tier.ts';
import { CARS, POLICE, TRAFFIC, type CarDef } from './config.ts';

const loader = new GLTFLoader();
const cache = new Map<string, Promise<THREE.Group>>();
export const loadModel = (id: string) => {
  const levels = rounds(id), key = id + levels + (tier.q < 1 ? '~' : ''); let p = cache.get(key);
  if (!p) { p = loader.loadAsync(`./models/${id}.glb`).then((g) => { g.scene.traverse((o) => { for (const m of [(o as THREE.Mesh).material].flat() as THREE.MeshStandardMaterial[]) if (m) [m.map, m.emissiveMap, m.normalMap, m.roughnessMap].forEach(shrink); }); if (/^car\d/.test(id)) { if (id === 'car3') splitExhaust(g.scene); recut(g.scene, id); smoothBody(g.scene, id, levels); splitTails(g.scene); lampCoords(g.scene); carCoords(g.scene); } return g.scene; }); p.catch(() => cache.delete(key)); cache.set(key, p); }
  return p;
};
export const loadRim = (id: string) => loadModel('rims/' + id).then((g) => g.getObjectByName('rim') ?? g);

const RGB = (hex: string): [number, number, number] => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
/** Цвет эффекта; 'x' — радуга, меняется со временем */
export const glowColor = (hex: string, t = performance.now()): [number, number, number] => { if (hex !== 'x') return RGB(hex); const c = new THREE.Color().setHSL((t / 4000) % 1, 1, 0.55); return [c.r, c.g, c.b]; };
const SKINS: Partial<Record<Skin, THREE.Material>> = {}, pieces = new Map<string, Piece[]>();
/** Материалы накладных деталей, общие для всех машин */
const skinMat = (k: Skin): THREE.Material => (SKINS[k] ??= k === 'hole' ? new THREE.MeshPhysicalMaterial({ color: 0x020203, roughness: 1, specularIntensity: 0.12, envMapIntensity: 0.3, side: THREE.DoubleSide }) : k === 'carbon' ? carbonMat(true) : k === 'mesh' ? netMat() : k === 'chrome' ? new THREE.MeshStandardMaterial({ color: 0xb8babd, metalness: 1, roughness: 0.14, side: THREE.DoubleSide }) : k === 'steel' ? new THREE.MeshStandardMaterial({ color: 0x8a8d92, metalness: 1, roughness: 0.3 }) : k === 'titan' ? new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 0.2, side: THREE.DoubleSide }) : k === 'belt' ? new THREE.MeshStandardMaterial({ color: 0xa01414, roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide }) : k === 'satin' ? new THREE.MeshPhysicalMaterial({ color: 0x050506, roughness: 0.55, clearcoat: 0.5, clearcoatRoughness: 0.28, specularIntensity: 0.4, envMapIntensity: 0.55, side: THREE.DoubleSide }) : k === 'skin' ? new THREE.MeshPhysicalMaterial({ color: 0x060607, roughness: 0.5, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.55, metalness: 0.2, side: THREE.DoubleSide }));
/** Обвесы одной машины: сборка со спойлером или без и детали, которые перекрашиваются: в отделку обвеса или в цвет кузова */
const FULL: Record<string, { make: (b: Body, spoiler: boolean, blower: boolean, pipes: boolean) => Piece[]; trims: [part: string, mat: RegExp, paint?: boolean][] }> = {
  daytona: { make: kit1, trims: [] },
  ring: { make: kit3, trims: [['body', /^m5$/], ['mirror_l', /^paint$/], ['mirror_r', /^paint$/]] },
  auto: { make: kit4, trims: [['bumper_rear', /^m[45]$/], ['bumper_front', /^m[368]$/], ['mirror_l', /^paint$/], ['mirror_r', /^paint$/]] },
  drift: { make: kit2, trims: [['bumper_front', /^m1$/, true], ['bumper_rear', /^m1$/, true]] },
  lemans: { make: kit5, trims: [['top', /^m6$/], ['mirror_l', /^m1$/], ['mirror_r', /^m1$/]] },
};
/** Посадка: насколько опустить кузов, вынос колёс, развал */
const STANCE: Record<string, [number, number, number]> = { '': [0, 0, 0], sport: [-0.03, 0.01, 0.02], low: [-0.055, 0.02, 0.05], stance: [-0.07, 0.035, 0.13], lift: [0.09, 0.02, 0] };
/** Зазоры в арках у машин разные: доля от общей глубины посадки, при которой шина ещё помещается под крыло */
const DEEP: Record<string, number> = { car3: 0.5, car4: 0.8, car5: 0.45 };
/** На сколько метров убрать колёса внутрь, чтобы шина не протыкала крыло: спереди, спереди на радиан поворота, сзади. Ключ: машина, обвес, посадка */
const TUCK: Record<string, [number, number, number]> = {
  'car1,,low': [0, 0.02, 0], 'car1,,stance': [0, 0.07, 0], 'car1,daytona,sport': [0.002, 0.03, 0], 'car1,daytona,low': [0.011, 0.11, 0],
  'car1,daytona,stance': [0.011, 0.17, 0], 'car2,,stance': [0, 0.02, 0],
  'car2,drift,sport': [0, 0, 0.024], 'car2,drift,low': [0.002, 0, 0], 'car2,drift,stance': [0.028, 0.14, 0.02],
  'car3,,sport': [0.016, 0.09, 0.023], 'car3,,low': [0.023, 0.14, 0.03],
  'car3,,stance': [0.03, 0.2, 0.031], 'car3,ring,': [0, 0.1, 0], 'car3,ring,sport': [0, 0.2, 0], 'car3,ring,low': [0, 0.27, 0],
  'car3,ring,stance': [0, 0.31, 0.003],
  'car4,,low': [0, 0.12, 0], 'car4,,stance': [0.005, 0.18, 0], 'car4,auto,low': [0, 0.12, 0],
  'car4,auto,stance': [0.005, 0.18, 0],
  'car5,,sport': [0, 0.13, 0], 'car5,,low': [0.023, 0.04, 0], 'car5,,stance': [0, 0.21, 0.003], 'car5,lemans,sport': [0, 0.14, 0],
  'car5,lemans,low': [0.009, 0.1, 0], 'car5,lemans,stance': [0.018, 0.1, 0],
};
/** Тонировка: прозрачность, цвет */
const TINT: Record<string, [number, number]> = { light: [0.62, 0x080d10], dark: [0.86, 0x040607], limo: [0.985, 0x010102], gold: [0.9, 0x6b4208], blue: [0.88, 0x06234f], violet: [0.88, 0x2a0b50] };
let blobTex: THREE.Texture | null = null;
/** Мягкая тень под машиной */
export function blobShadow(w: number, l: number, y = 0.025) {
  if (!blobTex) {
    const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d')!;
    x.filter = 'blur(7px)'; x.fillStyle = '#000'; x.fillRect(13, 13, 38, 102); if (x.filter === undefined) x.fillRect(16, 16, 32, 96);
    blobTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.55, l * 1.2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity: 0.72, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.position.y = y; m.renderOrder = 1;
  return m;
}

/** Сколько деталей теряется на каждом этапе. Какие — решает место удара: сначала ближние */
const LOSE = [0, 1, 2, 3];
/** Где стоит деталь: x влево и z вперёд в долях от половины машины; вес — насколько неохотно отрывается */
const SPOTS: Record<string, [number, number, number]> = { bumper_front: [0, 1, 0], bumper_rear: [0, -1, 0], hood: [0, 0.72, 0.3], trunk: [0, -0.8, 0.3], mirror_l: [1, 0.3, 0.15], mirror_r: [-1, 0.3, 0.15], door_l: [1, 0, 0.4], door_r: [-1, 0, 0.4] };
/** Вмятина от удара: лёгкий тычок — сантиметры, полный — до трети метра спереди и сзади */
export const dentOf = (at: Touch, dmg: number, y: number): Dent => { const end = Math.abs(at.nz) > Math.abs(at.nx); return { ...at, y, d: Math.min(end ? 0.36 : 0.17, 0.012 + dmg * (end ? 0.0092 : 0.006)), r: end ? 0.62 + Math.min(0.5, dmg * 0.012) : 0.6 + Math.min(0.45, dmg * 0.012) }; };
/** Углы света, до которых достал удар: см. Dents.dark */
export function lampsHit(at: Touch, dmg: number, half: readonly number[], lamps: Lamps): [number, THREE.Vector3][] {
  const r: [number, THREE.Vector3][] = []; if (dmg < 5) return r;
  for (const [z, list] of [[1, lamps.front], [-1, lamps.rear]] as const) for (const x of [1, -1]) {
    const own = list.filter((s) => s.p.x * x > 0); if (!own.length) continue; const p = own.reduce((a, s) => a.addScaledVector(s.p, 1 / own.length), new THREE.Vector3()), end = Math.abs(at.nz) > Math.abs(at.nx), near = end ? at.z * z > 0 && Math.abs(at.x - p.x) < 0.3 + dmg * 0.022 : at.x * x > 0 && at.z * z > half[1] * (dmg > 12 ? 0.62 : 0.74);
    if (near) r.push([1 << ((x > 0 ? 1 : 0) + (z > 0 ? 2 : 0)), p]);
  }
  return r;
}
const G = new THREE.Vector3(0, -12, 0), HANG = new THREE.Matrix4(), HANG2 = new THREE.Matrix4(), V1 = new THREE.Vector3();

interface Debris { o: THREE.Object3D; v: THREE.Vector3; w: THREE.Vector3; life: number; hinge: number; /** бампер висит на одном креплении: секунды и за какой край держится */ hang?: number; end?: number }

export class CarView {
  readonly src: THREE.Group; root = new THREE.Group(); chassis = new THREE.Group(); def: CarDef;
  parts = new Map<string, THREE.Object3D>(); private home = new Map<string, THREE.Matrix4>();
  private wheels: THREE.Object3D[] = []; private wheel?: THREE.Object3D; private axis = new THREE.Vector3(0, 0.3, -1).normalize(); private wheelQ = new THREE.Quaternion();
  private paint: THREE.MeshStandardMaterial[] = []; private glass: THREE.MeshStandardMaterial[] = [];
  /** точки света на стёклах фар и фонарей */ lamps: Lamps;
  private tails: THREE.MeshStandardMaterial[] = []; private hubs: Hub[] = [];
  private debris: Debris[] = []; private scene: THREE.Scene; private spin = 0; private tint: number; private spinR = 0;

  constructor(def: CarDef, src: THREE.Group, scene: THREE.Scene) {
    this.src = src; this.def = def; this.scene = scene; this.tint = def.fit ? 0.72 : 0.4;
    const mats = new Map<THREE.Material, THREE.MeshStandardMaterial>();
    const model = src.clone(true); this.lamps = findLamps(model, 18, def.id);
    model.traverse((o) => {
      const m = o as THREE.Mesh; if (!m.isMesh) return;
      const a = m.material as THREE.MeshStandardMaterial;
      if (!mats.has(a)) {
        const c = a.name === 'paint' ? paintMat(a.name) : a.clone(); mats.set(a, crisp(c));
        c.side = THREE.DoubleSide;
        if (a.name === 'paint') { scar(c, false); c.map = null; c.metalness = def.metal * 0.2; c.roughness = 0.6; c.envMapIntensity = 0.72; this.paint.push(c); }
        else if (a.name === 'glass') { c.map = null; c.color.set(0x0c1418); c.transparent = true; c.opacity = this.tint; c.roughness = 0.05; c.metalness = 0.6; c.depthWrite = false; c.metalness = 0; c.color.set(def.fit ? 0x05080a : 0x0c1418); glassFx(c); this.glass.push(c); }
        else if (a.name === 'interior') { c.metalness = 0; c.roughness = 0.85; c.envMapIntensity = 1.3; if (c.map) c.color.setScalar(1.9); else c.color.setRGB(0.09, 0.09, 0.1); }
        else if (a.name === 'lights' || a.name === 'taillights') { lampMat(def.id, a.name, c); scar(c, true); if (a.name === 'taillights') this.tails.push(c); else this.lights.push(c); }
        else trimMat(def.id, a.name, c);
      }
      m.material = mats.get(a)!; m.castShadow = a.name !== 'glass'; m.receiveShadow = true;
    });
    for (const c of [...model.children]) {
      if (c.name.startsWith('wheel_')) { this.wheels.push(c); this.root.add(c); }
      else { this.chassis.add(c); this.parts.set(c.name, c); c.updateMatrix(); this.home.set(c.name, c.matrix.clone()); if (c.name === 'steering_wheel') { this.wheel = c; this.wheelQ.copy(c.quaternion); if (c.userData.axis) this.axis.fromArray(c.userData.axis); } }
    }
    for (const b of stock(def.id)) { // эмблемы, решётка, сиденья: лежат на своих деталях, замеры обвесов их не видят
      const o = this.parts.get(b.part); if (!o) continue; const m = new THREE.Mesh(b.geo, crisp(b.mat)); m.applyMatrix4(this.home.get(b.part)!.clone().invert()); m.castShadow = m.receiveShadow = true; m.userData.tuned = true; o.add(m); if (b.with) this.bits.push([b.with, m]);
    }
    this.hubs = makeHubs(def.id, this.wheels, this.root); this.dents = new Dents(this.hubs.filter((h) => h.left).map((h) => ({ y: h.at.y, z: h.at.z, R: h.R }))); this.wheels = this.hubs.map((h) => h.pivot); plate(def.id, this.chassis);
    this.root.add(this.chassis, blobShadow(def.half[0] * 2, def.half[1] * 2));
    scene.add(this.root);
    this.setColor(0); this.gloss(false); plateText(def.id, PLATES[def.id]); this.tips = tipsOf(def.id, '');
  }
  /** Диски из тюнинга, null — заводские */
  setRims(src: THREE.Object3D | null, finish = 0) { fitRims(this.def.id, this.hubs, src, finish); }
  /** Насколько опущен кузов, цвета огня, дыма и фар, концы труб */
  drop = 0; flame = '#5aa6ff'; smoke = ''; lamp2 = ''; tips: [number, number, number][] = []; custom = false;
  private fin = PAINTS['']; private lights: THREE.MeshStandardMaterial[] = []; private keys: Partial<Record<Cat | 'body', string>> = {}; private added = new Map<Cat, THREE.Mesh[]>(); private neon: Neon | null = null; private neonHex = ''; /** модель поставленных дисков */ rim: THREE.Object3D | null = null; private swapped: [THREE.Mesh, THREE.Material][] = []; private trims: [THREE.Mesh, THREE.Material][] = []; private gone: Record<string, THREE.Mesh[]> = {};
  /** Применяет весь тюнинг; перестраивает только то, что изменилось. Кузов должен быть целым */
  tune(s: Setup, color: number, rim: THREE.Object3D | null) {
    this.unweld(); const id = this.def.id, v = (c: Cat) => (cat(c).items.some((i: Item) => i.id === s.t[c] && fits(i, id)) ? s.t[c]! : ''), n = (c: Cat) => s.c[c] ?? 0, fresh = (c: Cat | 'body', key: string) => (this.keys[c] === key ? false : ((this.keys[c] = key), true));
    if (fresh('body', String(color))) this.setColor(color);
    if (fresh('paint', v('paint'))) { this.fin = PAINTS[v('paint')]; for (const m of this.paint) (m.userData.fx as PaintFx).uFin.value = this.fin.n; this.gloss(false); }
    const plate = s.plate || PLATES[id], num = (plate.match(/\d+/)?.[0] ?? '07').slice(0, 3); if (fresh('plate', plate)) plateText(id, plate);
    const bare = /number|lm/.test(v('vinyl')) && /grille|bulge|race|duct|naca/.test(v('hood')); if (fresh('vinyl', v('vinyl') + n('vinyl') + (/number|ring|lm/.test(v('vinyl')) ? num + bare : ''))) { const t = v('vinyl') ? vinyl(this.def, v('vinyl'), cat('vinyl').colors![n('vinyl')], num, tier.q > 1 ? 2 : tier.q > 0 ? 1.5 : 1, bare) : null; for (const m of this.paint) { const u = m.userData.fx as PaintFx; u.uVin.value?.dispose(); u.uVin.value = t; u.uOn.value = t ? (/hive|proto|camo|checker/.test(v('vinyl')) ? 2 : 1) : 0; u.uHalf.value = this.def.half[1]; u.uCut.value.fromArray(t?.userData.cut ?? [0, 9, 1]); } }
    if (this.rim !== rim || fresh('rim', String(n('rim')))) { this.keys.rim = String(n('rim')); this.rim = rim; this.setRims(rim, n('rim')); this.keys.cal = '?'; }
    if (fresh('cal', v('cal'))) paintCal(this.hubs, hexOf('cal', v('cal')) ?? null);
    const [low, out, camber] = STANCE[v('stance')], drop = low < 0 ? low * (DEEP[id] ?? 1) : low, wide = { drift: 0.065, daytona: 0.04, ring: 0.03, lemans: -0.015 }[v('kit')] ?? 0; this.drop = drop;
    const st = v('stance'), full = v('kit'); this.tuck = TUCK[[id, full, st].join()] ?? [0, 0, 0];
    for (const h of this.hubs) { const q = h.left ? 1 : -1; h.axle.position.set(0, h.at.y + Math.sin(camber) * h.w * 0.28, h.at.z); h.axle.userData.x = h.at.x + q * (out + wide); h.axle.rotation.z = q * camber; } this.seat();
    if (fresh('tint', v('tint'))) { const t = TINT[v('tint')]; this.tint = t ? t[0] : this.def.fit ? 0.72 : 0.4; for (const g of this.glass) { g.color.set(t ? t[1] : this.def.fit ? 0x05080a : 0x0c1418); g.opacity = this.tint; } }
    this.lamp2 = hexOf('lamp', v('lamp')) ?? ''; if (fresh('lamp', v('lamp'))) for (const m of this.lights) { const b = (m.userData.lamp ??= { c: m.emissive.clone(), i: m.emissiveIntensity }); m.emissive.copy(b.c); m.emissiveIntensity = b.i; if (this.lamp2) { m.emissive.set(this.lamp2); } }
    this.neonHex = hexOf('neon', v('neon')) ?? ''; if (fresh('neon', v('neon') ? '1' : '')) { this.dropNeon(); if (v('neon')) this.root.add((this.neon = new Neon(this.def.half[0] * 2, this.def.half[1] * 2)).mesh); } this.glow();
    this.flame = hexOf('flame', v('flame')) ?? '#5aa6ff'; this.smoke = hexOf('smoke', v('smoke')) ?? '';
    this.stockParts(!!v('wing') || !!FULL[v('kit')], !!v('pipe') || v('kit') === 'ring'); this.custom = !!v('pipe'); this.tips = v('kit') === 'ring' && !v('pipe') ? TIPS3.flatMap(([x, y, z]): V[] => [[x, y, z], [-x, y, z]]) : tipsOf(id, v('pipe'), v('kit'));
    const body: Body = { id, kit: v('kit'), pipe: v('pipe'), parts: this.parts, hubs: ['fr', 'rr'].map((w) => { const h = this.hubs.find((q) => q.pivot.name === 'wheel_' + w)!; return { x: h.at.x, y: h.at.y, z: h.at.z, R: h.R }; }) };
    for (const [c, make] of [['wing', wing], ['hood', hood], ['kit', null], ['pipe', pipe]] as const) {
      const k = v(c), item = cat(c).items.find((i) => i.id === k), colored = c === 'pipe' ? 0 : item?.skins?.[n(c)] ?? n(c), full = c === 'kit' ? FULL[k] : undefined, float = !!full && !v('wing'), engine = !!full && !v('hood'), exh = !!full && !v('pipe'); const mate = c === 'pipe' ? v('kit') : full ? v('pipe') : ''; /* обвес и выхлоп подгоняются друг под друга */ if (!fresh(c, k + colored + float + engine + exh + mate)) continue; // если спойлер, капот или выхлоп куплен отдельно, такая же деталь обвеса не ставится
      for (const m of this.added.get(c) ?? []) m.removeFromParent(); this.added.delete(c); if (c === 'hood') { for (const [m, a] of this.swapped) m.material = a; this.swapped = []; } if (c === 'kit') { for (const [m, a] of this.trims) m.material = a; this.trims = []; } if (!k) continue;
      const skin = colored === 0 && c !== 'pipe' ? this.paint[0] : colored === 2 ? carbonMat(!!full) : skinMat(full ? 'satin' : 'skin'), key = [id, c, k, float, engine, exh, mate].join(); let list = pieces.get(key); if (!list) pieces.set(key, (list = full ? full.make(body, float, engine, exh) : make!(body, k)));
      if (full) for (const [part, re, own] of full.trims) this.parts.get(part)?.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !m.userData.tuned && re.test((m.material as THREE.Material).name)) { this.trims.push([m, m.material as THREE.Material]); m.material = own ? this.paint[0] : colored ? skin : skinMat('satin'); } }); // хром и зеркала под обвес
      if (c === 'hood' && colored) this.parts.get('hood')?.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && (m.material as THREE.Material).name === 'paint') { this.swapped.push([m, m.material as THREE.Material]); m.material = k === 'black' && colored === 1 ? skinMat('satin') : skin; } });
      const inv = new THREE.Matrix4(); this.added.set(c, list.map((p) => { const m = new THREE.Mesh(p.geo, p.mat === 'skin' ? skin : p.mat === 'paint' ? this.paint[0] : skinMat(p.mat)), o = this.parts.get(p.part) ?? this.parts.get('body')!; inv.copy(this.home.get(o.name)!).invert(); m.applyMatrix4(inv); m.castShadow = m.receiveShadow = true; m.userData.tuned = true; o.add(m); return m; }));
    }
    if (this.neon) catchNeon(this.root);
  }
  /** Прячет заводское крыло и трубы, если стоят другие. Цельный кусок модели отделяется один раз, потом только скрывается */
  private bits: ['wing' | 'pipe', THREE.Mesh][] = [];
  private stockParts(wingOff: boolean, pipeOff: boolean) {
    for (const [k, m] of this.bits) m.visible = !(k === 'wing' ? wingOff : pipeOff);
    const id = this.def.id, set = (k: 'wing' | 'pipe', off: boolean, part: string, mats: RegExp, inside: (b: THREE.Box3) => boolean) => { const key = k + part; if (off && !this.gone[key]) this.gone[key] = this.split(part, mats, inside); this.gone[key]?.forEach((m) => (m.visible = !off)); }, all = () => true;
    if (id === 'car3') { set('wing', wingOff, 'trunk', /^m14$/, all); set('wing', wingOff, 'body', /^paint$/, (b) => b.min.y > 1.04 && b.max.z < -1.45); } if (id === 'car5') set('wing', wingOff, 'trunk', /^m1$/, (b) => b.max.x - b.min.x > 1.5 && b.max.z < -1.7);
    const near = (b: THREE.Box3, x0: number, x1: number, y0: number, y1: number, z: number) => Math.min(Math.abs(b.min.x), Math.abs(b.max.x)) > x0 && Math.max(Math.abs(b.min.x), Math.abs(b.max.x)) < x1 && b.min.y > y0 && b.max.y < y1 && b.min.z < z;
    if (id === 'car3') set('pipe', pipeOff, 'body', /^(exhaust|interior)$/, (b) => near(b, 0.1, 0.35, 0, 0.3, -1.8)); if (id === 'car4') set('pipe', pipeOff, 'bumper_rear', /^m[45]$/, (b) => near(b, 0.49, 0.69, 0.28, 0.42, -2.3)); if (id === 'car5') set('pipe', pipeOff, 'bumper_rear', /^m[14]$/, (b) => near(b, 0.54, 0.8, 0.21, 0.41, -1.93)); if (id === 'car2') set('pipe', pipeOff, 'body', /^m/, (b) => b.max.y < 0.36 && b.max.z < -1.2 && b.min.z < -2.05 && b.min.x > 0.05 && b.max.x < 0.62); if (id === 'car1') set('pipe', pipeOff, 'body', /^m1$/, (b) => near(b, 0.3, 0.5, 0.3, 0.46, -2.4));
  }
  private split(part: string, mats: RegExp, inside: (b: THREE.Box3) => boolean) {
    const o = this.parts.get(part), out: THREE.Mesh[] = [], v = new THREE.Vector3(); if (!o) return out;
    const walk = (q: THREE.Object3D, w: THREE.Matrix4) => {
      if (q.userData.tuned || q.name === 'plate') return; q.updateMatrix(); const M = q === o ? w : w.clone().multiply(q.matrix), m = q as THREE.Mesh, kids = [...q.children];
      if (m.isMesh && mats.test((m.material as THREE.Material).name)) { const g = m.geometry, p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count, keep: number[] = [], cut: number[] = [], tri: number[][] = [], ids: number[] = [], root: number[] = [], seen = new Map<string, number>(), boxes: THREE.Box3[] = [], off: boolean[] = [];
        const key = (k: number) => { const q = [p.getX(k), p.getY(k), p.getZ(k)].map((c) => Math.round(c * 2000)).join(); let j = seen.get(q); if (j === undefined) { seen.set(q, (j = root.length)); root.push(j); } return j; }, find = (k: number) => { while (root[k] !== k) k = root[k] = root[root[k]]; return k; };
        for (let i = 0; i < n; i += 3) { const t = [0, 1, 2].map((k) => (ix ? ix.getX(i + k) : i + k)); tri.push(t); for (const k of t) ids[k] ??= key(k); root[find(ids[t[0]])] = find(ids[t[1]]); root[find(ids[t[1]])] = find(ids[t[2]]); }
        for (const t of tri) { const f = find(ids[t[0]]), b = (boxes[f] ??= new THREE.Box3()); for (const k of t) b.expandByPoint(v.fromBufferAttribute(p, k).applyMatrix4(M)); } for (const t of tri) { const f = find(ids[t[0]]); ((off[f] ??= inside(boxes[f])) ? cut : keep).push(...t); }
        if (cut.length) { m.geometry = g.clone(); m.geometry.setIndex(keep); const c = g.clone(); c.setIndex(cut); this.own.push(m.geometry, c); const x = new THREE.Mesh(c, m.material); x.castShadow = x.receiveShadow = true; m.add(x); out.push(x); } }
      kids.forEach((c) => walk(c, M));
    }; walk(o, this.home.get(part)!); return out;
  }
  private gloss(v: boolean) { const f = this.fin; for (const q of this.paint) { const p = q as THREE.MeshPhysicalMaterial; p.envMapIntensity = v ? 0.3 : f.env; p.roughness = v ? Math.max(0.6, f.rough) : f.rough; p.metalness = f.metal < 0 ? this.def.metal * 0.2 : v ? f.metal * 0.3 : f.metal; p.clearcoat = v ? Math.min(0.35, f.coat) : f.coat; p.clearcoatRoughness = f.cr; p.specularIntensity = f.metal > 0.3 ? 0.6 : 0.05; } }
  private dropNeon() { this.neon?.dispose(); this.neon = null; }
  private own: THREE.BufferGeometry[] = []; // копии, сделанные только для этой машины
  private glow() { if (this.neonHex === 'x') this.neon?.rainbow(); else if (this.neon) this.neon.color(...glowColor(this.neonHex)); }
  /** Стоп-сигналы */
  brake(on: boolean) { for (const m of this.tails) m.emissiveIntensity = on ? m.userData.stop : m.userData.run; }
  setColor(i: number) { this.paint.forEach((m) => { const c = m.color.set(bodyColor(this.def, i)); c.setRGB(c.r ** 1.45 * 0.42, c.g ** 1.45 * 0.42, c.b ** 1.45 * 0.42); }); } // глубокий цвет: блеск добавляет лак
  /** Салон построен упрощённым */ sparse = false;
  cabin?: CabinBase; private stock: THREE.Mesh[] = [];
  /** Подробный салон строится при первом взгляде изнутри и заменяет штатную заглушку модели */
  private makeCabin() {
    this.fit = false; this.sparse = tier.q < 1; if (this.dents.ready) { const { list, dark } = this.dents; this.dents.heal(); this.makeCabin(); this.ready(); this.dents.replay(list, dark); return; } // вырезать старую обшивку можно только из целого кузова
    const id = this.def.id, shell: THREE.Mesh[] = [], old: THREE.Mesh[] = [], inv = new THREE.Matrix4(); this.chassis.updateWorldMatrix(true, true); inv.copy(this.chassis.matrixWorld).invert();
    const ears = ['mirror_l', 'mirror_r', 'door_l', 'door_r'].map((n) => this.parts.get(n));
    if (this.def.fit) { // салон на основе Осы, посаженный в другой кузов: крыша со стойками и заглушка изнутри не нужны
      for (const [n, o] of this.parts) o.traverse((q) => { const m = q as THREE.Mesh; if (m.isMesh && (n === 'top' || (m.material as THREE.Material).name === 'interior')) this.stock.push(m); });
      this.cabin = id === 'car4' ? new Cabin4(ears) : new Cabin5(ears); this.cabin.group.position.set(0, this.def.fit.y, this.def.fit.z); this.chassis.add(this.cabin.group); if (this.sparse) this.cabin.slim(); return;
    }
    const hide = id === 'car2' ? ['interior'] : ['interior', 'm7', 'm8', 'm9'];
    for (const [n, o] of this.parts) o.traverse((q) => {
      const m = q as THREE.Mesh; if (!m.isMesh) return; const a = (m.material as THREE.Material).name, door = n.startsWith('door'); if (n === 'body' && a === 'interior') shell.push(m);
      if (n === 'steering_wheel' || ((n === 'body' || door) && hide.includes(a) && !(id === 'car3' && a === 'm9'))) this.stock.push(m); // m9 у Осы — дворники, их видно с места водителя
      if (id === 'car2' ? (n === 'body' || door) && a === 'm1' || door && a === 'paint' : id === 'car3' && n === 'body' && a === 'm2') old.push(m);
    });
    // У Кирпича режем старую обшивку, у Осы — каркас безопасности и подторпедник
    old.forEach((m) => this.cut(m, inv, id === 'car2' ? (v) => Math.abs(v.x) < 0.662 && v.y > 0.24 && v.y < (v.z > 0.4 ? 0.955 : 0.912) && v.z > -1.2 && v.z < 0.93 : (v) => v.z < 0.83 && v.z > -1.4));
    this.cabin = id === 'car3' ? new Cabin3(ears) : id === 'car2' ? new Cabin30(ears) : new Cabin(shell, (m) => new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)); this.chassis.add(this.cabin!.group); if (this.sparse) this.cabin!.slim();
  }
  /** Отделяет от детали старую обшивку, чтобы прятать её вместе с остальной заглушкой */
  private cut(m: THREE.Mesh, inv: THREE.Matrix4, inside: (v: THREE.Vector3) => boolean) {
    const M = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld), g = m.geometry, p = g.attributes.position, ix = g.index!, v = new THREE.Vector3(), keep: number[] = [], out: number[] = [];
    for (let i = 0; i < ix.count; i += 3) { const t = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)], old = t.every((k) => { v.fromBufferAttribute(p, k).applyMatrix4(M); return inside(v); }); (old ? out : keep).push(...t); }
    if (!out.length) return; const part = g.clone(); part.setIndex(out); m.geometry = g.clone(); m.geometry.setIndex(keep); this.own.push(part, m.geometry); const o = new THREE.Mesh(part, m.material); o.castShadow = o.receiveShadow = true; m.add(o); this.stock.push(o);
  }
  /** Мятый кузов: копии деталей готовятся перед заездом, чтобы удар не подвешивал игру */
  dents!: Dents;
  ready() {
    ahead(this.root); if (tier.q > 0) this.unweld(); else {
      const h = (this.hull ??= new Hull(this.parts, this.home, this.hubs, this.root, this.chassis, tier.q < 0 ? 0.24 : 0.17, tier.q < 0 ? 0.015 : 0.01));
      if (!this.fit) { h.build([...this.parts].filter(([, o]) => o.parent !== this.chassis || this.debris.some((p) => p.o === o) || (!o.visible && !this.stock.includes(o as THREE.Mesh))).map(([n]) => n), this.stock); this.fit = true; if (this.neon) catchNeon(this.root); }
      this.dents.prepare([[h.body, new THREE.Matrix4()]]); return;
    }
    this.dents.prepare([...this.parts].filter(([n]) => n !== 'steering_wheel').map(([n, o]) => [o, this.home.get(n)!]));
  }
  /** На низкой графике в заезде кузов склеен в несколько сеток, см. Hull. В гараже он всегда из отдельных деталей */
  private hull: Hull | null = null; private fit = false;
  private unweld() { if (!this.hull) return; this.dents.heal(); this.hull.dispose(); this.hull = null; this.fit = false; }
  /** Графику переключили посреди заезда */
  quality() { if (!this.dents.ready || tier.q < 1 === !!this.hull) return; const { list, dark } = this.dents; this.dents.heal(); this.ready(); this.dents.replay(list, dark); this.hull?.look(this.within); }
  /** Собирает шейдеры заранее, кроме тех кусков, что в заезде не рисуются */
  compile(f: () => void) { if (this.hull) this.hull.skip(f); else f(); }
  private within = false;
  /** Вминает кузов в месте удара. Возвращает места только что разбитых фар и фонарей */
  hit(at: Touch, dmg: number): THREE.Vector3[] {
    this.dents.add(dentOf(at, dmg, Math.abs(at.nz) > Math.abs(at.nx) ? 0.56 : 0.6)); const r: THREE.Vector3[] = [];
    for (const [c, p] of lampsHit(at, dmg, this.def.half, this.lamps)) if (!(this.dents.dark & c)) { this.dents.smash(c); r.push(p); } return r;
  }
  drive(s: Omit<CabinState, 'doorL' | 'doorR'>, dt: number) { const on = (n: string) => { const o = this.parts.get(n); return !o || (o.visible && o.parent === this.chassis); }; if (this.cabin?.group.visible) this.cabin.update({ ...s, doorL: on('door_l'), doorR: on('door_r') }, dt); }
  /** Из салона стекло почти прозрачное */
  setInside(v: boolean) { if (this.def.cabin) { if (v && !this.cabin) { this.makeCabin(); ahead(this.cabin!.group); } if (this.cabin && this.cabin.group.visible !== v || v && this.stock.some((m) => m.visible)) { this.cabin!.group.visible = v; this.stock.forEach((m) => (m.visible = !v)); this.gloss(v); this.within = !v; } } if (this.within !== v) { this.within = v; this.hull?.look(v); } this.glass.forEach((g) => { g.opacity = v ? 0.05 : this.tint; }); }
  /** steer — руль, angle — угол передних колёс, рад */
  setSteer(steer: number, angle?: number) { if (this.wheel) this.wheel.quaternion.setFromAxisAngle(this.axis, -steer * 1.9).multiply(this.wheelQ); this.wheels.forEach((w) => { if (w.name[6] === 'f') w.rotation.y = -(angle ?? steer * 0.38); }); for (const h of this.hubs) for (const c of [h.stockCal, h.cal]) if (c) c.rotation.y = h.pivot.rotation.y; this.seat(); }
  private tuck: [number, number, number] = [0, 0, 0];
  /** Ставит колёса по ширине: чем сильнее повёрнуты передние, тем глубже они уходят под крыло */
  private seat() { for (const h of this.hubs) { const x: number = h.axle.userData.x ?? h.at.x, [f, k, r] = this.tuck, a = Math.min(0.68, Math.abs(h.pivot.rotation.y)); h.axle.position.x = x - (h.left ? 1 : -1) * (h.front ? f + k * (a < 0.5 ? 2 * a * (1 - a) : a) : r); } }
  /** Путь передних и задних колёс за кадр: при пробуксовке и блокировке он разный */
  roll(front: number, rear: number) { this.spin += front; this.spinR += rear; for (const h of this.hubs) h.pivot.rotation.x = ((h.front ? this.spin : this.spinR) / h.R) % (Math.PI * 2); }
  repair() {
    this.debris.length = 0; this.dents.heal();
    for (const [n, o] of this.parts) { this.chassis.add(o); o.visible = true; this.home.get(n)!.decompose(o.position, o.quaternion, o.scale); }
    if (this.hull && !this.hull.reset()) this.fit = false;
  }
  /** Отрывает детали за этапы from+1..to: сначала те, что ближе к удару. Бампер сперва повисает на одном креплении */
  detach(from: number, to: number, vel: THREE.Vector3, at: Touch = { x: 0, z: 2, nx: 0, nz: -1 }) {
    for (const p of this.debris) if (p.hang) p.hang = 0.01; // висел до первого же удара
    let n = 0; for (let i = from + 1; i <= Math.min(to, 3); i++) n += LOSE[i]; if (to > 3 && from < 4) n += 2;
    const [hw, hl] = this.def.half, u = at.x / hw, w = at.z / hl, far = (k: string) => Math.hypot((SPOTS[k][0] - u) * 0.8, (SPOTS[k][1] - w) * 1.25) + SPOTS[k][2];
    const names = [...this.parts.keys()].filter((k) => SPOTS[k] && this.held(k)).sort((a, b) => far(a) - far(b)).slice(0, n);
    for (const k of names) this.tear(k, vel, at);
    return names;
  }
  /** Деталь на месте и крепко держится */
  private held(n: string) { const o = this.parts.get(n)!; return o.visible && o.parent === this.chassis && !this.debris.some((p) => p.o === o); }
  private tear(n: string, vel: THREE.Vector3, at: Touch) {
    this.hull?.tear(n); const o = this.parts.get(n)!, bump = n.startsWith('bumper'), w = () => new THREE.Vector3((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 7, (Math.random() - 0.5) * 9);
    if (bump) { this.debris.push({ o, v: new THREE.Vector3(), w: w(), life: 2, hinge: 0, hang: 2.6 + Math.random() * 2, end: at.x > 0 ? -1 : 1 }); return; } // держится за дальний от удара край
    const hinge = n === 'hood' ? 0.55 : 0; const v = this.fling(n, vel); if (!hinge) this.scene.attach(o);
    this.debris.push({ o, v, w: w(), life: 2 + hinge, hinge });
  }
  /** С какой скоростью улетает деталь */
  private fling(n: string, vel: THREE.Vector3) {
    const p = SPOTS[n], q = this.root.getWorldQuaternion(new THREE.Quaternion()), v = vel.clone().multiplyScalar(0.72).addScaledVector(new THREE.Vector3(1, 0, 0).applyQuaternion(q), p[0] * 5 + (Math.random() - 0.5) * 3).addScaledVector(new THREE.Vector3(0, 0, 1).applyQuaternion(q), p[1] > 0.5 && n !== 'hood' ? 6 : -2);
    v.y = 3.5 + Math.random() * 2.5 + (n === 'hood' ? 3 : 0); return v;
  }
  /** Где висящий бампер скребёт по дороге, в осях мира */
  drag: THREE.Vector3[] = [];
  update(dt: number, vel: THREE.Vector3) {
    if (this.neonHex === 'x') this.glow(); this.neon?.update(this.root); if (this.dents.busy) this.dents.run(tier.q < 1 ? 6 : 7); else Dents.warm(1.5);
    this.drag.length = 0;
    for (const p of this.debris) {
      if (p.hang) { // край бампера волочится по дороге и подпрыгивает
        p.hang -= dt; const [hw, hl] = this.def.half, e = p.end! * hw * 0.8, z = p.o.name === 'bumper_front' ? hl : -hl, home = this.home.get(p.o.name)!, t = p.hang * 31, down = 0.2 + Math.abs(Math.sin(t)) * 0.035, H = HANG.makeRotationZ(p.end! * down).multiply(HANG2.makeRotationY(-p.end! * (z > 0 ? 0.05 : 0.12)));
        H.setPosition(V1.set(e, 0.5, z * 0.9)); H.multiply(HANG2.makeTranslation(-e, -0.5, -z * 0.9)).multiply(home).decompose(p.o.position, p.o.quaternion, p.o.scale);
        if (dt) this.drag.push(new THREE.Vector3(-e, 0.06, z).applyMatrix4(this.root.matrixWorld)); if (p.hang > 0) continue;
        this.scene.attach(p.o); p.hang = 0; p.v.copy(vel).multiplyScalar(0.8); p.v.y = 1.6; p.w.multiplyScalar(0.5); continue;
      }
      p.life -= dt;
      if (p.hinge > 0) { // капот сначала подлетает на петлях, потом срывается
        p.hinge -= dt; p.o.rotation.x = -Math.min(1.15, (0.55 - p.hinge) * 4.2) + Math.sin(p.hinge * 60) * 0.03;
        if (p.hinge <= 0) { this.scene.attach(p.o); p.v.copy(vel).multiplyScalar(0.55); p.v.y = 8; p.w.set(-7, 1, 2); }
        continue;
      }
      p.v.addScaledVector(G, dt); p.o.position.addScaledVector(p.v, dt);
      p.o.rotation.x += p.w.x * dt; p.o.rotation.y += p.w.y * dt; p.o.rotation.z += p.w.z * dt;
      if (p.o.position.y < 0.12 && p.v.y < 0) { p.o.position.y = 0.12; p.v.y *= -0.42; p.v.x *= 0.75; p.v.z *= 0.75; p.w.multiplyScalar(0.7); }
      if (p.life <= 0) { p.o.visible = false; }
    }
    this.debris = this.debris.filter((p) => p.life > 0);
  }
  dispose() { this.unweld(); this.dents.dispose(); this.setRims(null); for (const m of this.paint) (m.userData.fx as PaintFx).uVin.value?.dispose(); this.dropNeon(); for (const g of this.own) g.dispose(); this.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && (m.geometry.type === 'PlaneGeometry' || m.name === 'plate')) m.geometry.dispose(); }); this.cabin?.dispose(); this.repair(); this.scene.remove(this.root); }
}

const TCOL = ['#b9bcc0', '#7a1f26', '#27446f', '#a48a4a', '#26292d', '#3f554c', '#7b8187', '#8a4a2c'];
interface TV { root: THREE.Group; /** балка с мигалками у полиции */ bar?: THREE.Group; body: THREE.Object3D; wheels: THREE.Object3D[]; paint: THREE.MeshStandardMaterial[]; type: string; used: number; lamps: Lamps; dents: Dents | null; swap: [THREE.Mesh, THREE.Material, THREE.Material][] }
/** Пул моделей трафика */
/** Раскраска полиции: чёрная машина, белые двери и крыша, надпись на борту */
function livery(m: THREE.Material) {
  copText ??= canvasTex(512, 128, (c) => { c.fillStyle = '#fff'; c.fillRect(0, 0, 512, 128); c.fillStyle = '#10141c'; c.font = 'italic 900 92px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('POLICE', 256, 70); });
  m.onBeforeCompile = (s) => {
    s.uniforms.tCop = { value: copText }; s.vertexShader = 'varying vec3 vCop; varying vec3 vCn;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCop = position; vCn = normal;');
    s.fragmentShader = 'varying vec3 vCop; varying vec3 vCn; uniform sampler2D tCop;\n' + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      { vec3 q = vCop * 2.1785; q.y += .743; float door = step(abs(q.z + .16), 1.02) * step(.3, q.y), roof = step(1.12, q.y); vec3 c = mix(vec3(.012, .014, .02), vec3(.86), max(door, roof));
        vec2 u = vec2((q.z + .16) * sign(q.x) * -.62 + .5, (q.y - .57) / .29); if (abs(vCn.x) > .4 && u.x > 0. && u.x < 1. && u.y > 0. && u.y < 1.) c *= texture2D(tCop, u).rgb; diffuseColor.rgb = c; }`);
  };
  m.customProgramCacheKey = () => 'cop'; m.needsUpdate = true;
}
let copText: THREE.Texture | null = null;
const canvasTex = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => { const e = document.createElement('canvas'); e.width = w; e.height = h; draw(e.getContext('2d')!); const t = new THREE.CanvasTexture(e); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
/** Балка с мигалками: два цветных блока на чёрном основании */
function lightBar() {
  const g = new THREE.Group(), add = (w: number, h: number, d: number, x: number, y: number, m: THREE.Material) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, -0.12); g.add(o); return o; };
  add(1.14, 0.05, 0.3, 0, 1.355, new THREE.MeshLambertMaterial({ color: 0x14161a })); add(0.16, 0.1, 0.24, 0, 1.42, new THREE.MeshLambertMaterial({ color: 0xc9ccd0 }));
  add(0.46, 0.115, 0.27, 0.33, 1.43, new THREE.MeshBasicMaterial({ color: 0xff1a12 })); add(0.46, 0.115, 0.27, -0.33, 1.43, new THREE.MeshBasicMaterial({ color: 0x1a4cff })); return g;
}
/** Самое длинное ребро мятой машины потока, м */
const grain = () => (tier.q < 1 ? 0.26 : 0.17);
export class TrafficView {
  /** На низкой графике поток рисует Crowd, а у машины остаётся только её место */ private crowd: Crowd | null = null; private seats = new Map<number, Seat & { type: string }>(); private free: (Seat & { type: string })[] = []; private low = false;
  private pool: TV[] = []; private scene: THREE.Scene; private src = new Map<string, THREE.Group>(); private by = new Map<number, TV>();
  private rich = true; private lamps = new Map<string, Lamps>();
  /** Блики на машинах потока только на высоком качестве */
  quality(q: number) {
    if (this.low !== q < 1) { this.low = q < 1; for (const id of [...this.seats.keys()]) this.leave(id); for (const [id, v] of this.by) if (this.low && !v.bar && !v.dents?.list.length) { this.by.delete(id); v.used = -1; v.root.visible = false; } if (this.low) this.gather(); this.crowd?.clear(); }
    this.rich = q > 1; for (const t of this.pool) for (const [m, low, std] of t.swap) m.material = this.rich ? std : low; }
  constructor(scene: THREE.Scene) { this.scene = scene; }
  async load(ids: string[]) { await Promise.all(ids.map(async (id) => this.src.set(id, await loadModel('traffic/' + id)))); if (this.low) this.gather(); }
  private gather() { if (!this.crowd) { const b = blobShadow(1, 1, 0); b.geometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0.025, 0); this.crowd = new Crowd(this.scene, b); } for (const [id, g] of this.src) { this.crowd.prepare(id, g); g.updateMatrix(); for (const c of g.children) if (!c.name.startsWith('wheel')) { c.updateMatrix(); premake(c, g.matrix.clone().multiply(c.matrix), grain()); } } }
  /** Заранее создаёт настоящую машину и полицию: их шейдеры соберутся при загрузке, а не посреди погони */
  warm() { for (const id of ['sedan', 'police']) this.take(id).root.visible = false; }
  private leave(id: number) { const s = this.seats.get(id); if (s) { this.free.push(s); this.seats.delete(id); } }
  private take(type: string): TV {
    const cop = type === 'police', id = cop || this.src.has(type) ? type : this.src.keys().next().value!;
    let t = this.pool.find((p) => p.used < 0 && p.type === id);
    if (!t) {
      const src = this.src.get(cop ? 'sedan' : id)!; if (!this.lamps.has(id)) this.lamps.set(id, findLamps(src, 3)); const g = src.clone(true), root = new THREE.Group(), wheels: THREE.Object3D[] = [], paint: THREE.MeshStandardMaterial[] = [], swap: TV['swap'] = []; let body = g as THREE.Object3D;
      g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { const src = m.material as THREE.MeshStandardMaterial, a = new THREE.MeshStandardMaterial({ name: src.name, map: src.map, color: src.color, side: src.side, vertexColors: src.vertexColors, roughness: src.name === 'paint' ? 0.27 : src.name === 'glass' ? 0.06 : 0.6, metalness: src.name === 'paint' ? 0.35 : 0, envMapIntensity: src.name === 'lights' ? 1 : 1.3 }); m.material = a; // трафик простой, но с бликами: без них машины выглядят чёрными дырами
        m.castShadow = a.name !== 'glass'; m.receiveShadow = true; if (a.name === 'paint') paint.push(a); else if (a.name === 'glass') { a.color.set(0x10181d); a.opacity = 0.82; a.transparent = true; } else if (a.name === 'lights') { a.emissive.set(0xffffff); a.emissiveMap = a.map; a.emissiveIntensity = 0.45; }
        const low = new THREE.MeshLambertMaterial({ name: a.name, map: a.map, side: a.side, vertexColors: a.vertexColors, opacity: a.opacity, transparent: a.transparent, emissive: a.emissive, emissiveMap: a.emissiveMap, emissiveIntensity: a.emissiveIntensity }); low.color = a.color; swap.push([m, low, a]); m.material = this.rich ? a : low; } });
      for (const c of [...g.children]) if (c.name.startsWith('wheel')) wheels.push(c); else if (c.name === 'body') body = c;
      const def = cop ? POLICE : TRAFFIC.find((d) => d.id === id)!; if (cop) for (const [, low, std] of swap) if (std.name === 'paint') { livery(low); livery(std); } for (const [, low, std] of swap) if (std.name === 'paint' || std.name === 'lights') { scar(low, std.name === 'lights'); scar(std, std.name === 'lights'); } root.add(g, blobShadow(def.half[0] * 2, def.half[1] * 2)); this.scene.add(root); const bar = cop ? lightBar() : undefined; if (bar) body.parent!.add(bar);
      t = { bar, root, body, wheels, paint, type: id, used: -1, lamps: this.lamps.get(id)!, dents: null, swap }; this.pool.push(t);
    }
    return t;
  }
  /** Мнёт машину потока; копия её кузова делается при первом ударе */
  hit(id: number, at: Touch, dmg: number, half: readonly number[]): { root: THREE.Object3D; glass: THREE.Vector3[] } | null {
    const s = this.seats.get(id); if (s) { const v = this.take(s.type); v.used = id; v.root.visible = true; v.root.position.copy(s.root.position); v.root.quaternion.copy(s.root.quaternion); v.root.updateMatrixWorld(true); v.paint.forEach((p) => p.color.copy(s.tint)); this.by.set(id, v); this.leave(id); } // мнётся уже отдельная машина
    const v = this.by.get(id); if (!v) return null; this.fresh = true; const D = (v.dents ??= new Dents(v.wheels.map((w) => ({ y: w.position.y, z: w.position.z, R: 0.32 })), grain(), true)), g = v.root.children[0], glass: THREE.Vector3[] = [];
    if (!D.ready && !D.coming) { g.updateMatrix(); D.soon(g.children.filter((c) => !c.name.startsWith('wheel')).map((c) => { c.updateMatrix(); return [c, g.matrix.clone().multiply(c.matrix)]; })); }
    D.add(dentOf(at, dmg, 0.6)); for (const [c, p] of lampsHit(at, dmg, half, v.lamps)) if (!(D.dark & c)) { D.smash(c); glass.push(p); } return { root: v.root, glass };
  }
  /** Удар только что был: в этом кадре мнётся своя машина, чужая — со следующего */ private fresh = false;
  /** Доводит вмятины потока */
  settle() { if (this.fresh) { this.fresh = false; return; } for (const v of this.by.values()) if (v.dents?.busy) { v.dents.run(tier.q < 1 ? 3 : 5); break; } }
  sync(list: { id: number; def: { id: string; half: readonly number[] }; color: number }[], place: (t: any, v: Pick<TV, 'root' | 'wheels' | 'lamps' | 'bar' | 'dents'>) => void, camera?: THREE.Camera, reach = 1e9) {
    const live = new Set(list.map((t) => t.id)), crowd = this.low ? this.crowd : null; for (const id of this.seats.keys()) if (!live.has(id)) this.leave(id); if (camera) crowd?.open(camera, reach);
    for (const [id, v] of this.by) if (!live.has(id)) { v.used = -1; v.dents?.heal(); v.root.visible = false; this.by.delete(id); }
    for (const t of list) {
      let v = this.by.get(t.id);
      if (!v && crowd && t.def.id !== 'police') {
        let s = this.seats.get(t.id); if (!s) { s = this.free.pop() ?? { root: new THREE.Group(), wheels: [new THREE.Object3D()], tint: new THREE.Color(), half: [1, 2], type: '' }; s.type = this.src.has(t.def.id) ? t.def.id : this.src.keys().next().value!; s.half = t.def.half; s.tint.set(TCOL[t.color % TCOL.length]); this.seats.set(t.id, s); }
        place(t, s as unknown as TV); crowd.add(s.type, s); continue;
      }
      if (!v) { v = this.take(t.def.id); v.used = t.id; v.root.visible = true; v.paint.forEach((p) => p.color.set(t.def.id === 'police' ? 0xffffff : TCOL[t.color % TCOL.length])); this.by.set(t.id, v); }
      place(t, v);
    }
    if (camera) crowd?.close(); else crowd?.clear();
  }
}
export const carDef = (id: string) => CARS.find((c) => c.id === id) ?? CARS[0];
