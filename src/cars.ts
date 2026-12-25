import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Cabin, type CabinBase, type CabinState } from './interior.ts';
import { Cabin3 } from './interior3.ts';
import { Cabin4 } from './interior4.ts';
import { Cabin5 } from './interior5.ts';
import { Cabin30 } from './interior30.ts';
import { CARS, TRAFFIC, type CarDef } from './config.ts';

const loader = new GLTFLoader();
const cache = new Map<string, Promise<THREE.Group>>();
export const loadModel = (id: string) => {
  let p = cache.get(id);
  if (!p) { p = loader.loadAsync(`./models/${id}.glb`).then((g) => g.scene); p.catch(() => cache.delete(id)); cache.set(id, p); }
  return p;
};

let blobTex: THREE.Texture | null = null;
/** Мягкая тень под машиной */
export function blobShadow(w: number, l: number) {
  if (!blobTex) {
    const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d')!;
    x.filter = 'blur(7px)'; x.fillStyle = '#000'; x.fillRect(13, 13, 38, 102); if (x.filter === undefined) x.fillRect(16, 16, 32, 96);
    blobTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.55, l * 1.2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity: 0.72, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.position.y = 0.025; m.renderOrder = 1;
  return m;
}

/** Краска с лаком: матовая основа и отдельный зеркальный слой сверху */
const carPaint = (a: THREE.MeshStandardMaterial) => { const p = new THREE.MeshPhysicalMaterial({ clearcoat: 0.7, clearcoatRoughness: 0.03 }); p.name = a.name; return p; };
const STAGE_PARTS = [[], ['bumper_front', 'bumper_rear'], ['hood', 'trunk', 'mirror_r'], ['door_l', 'door_r', 'mirror_l']];
const G = new THREE.Vector3(0, -12, 0);

interface Debris { o: THREE.Object3D; v: THREE.Vector3; w: THREE.Vector3; life: number; hinge: number }

export class CarView {
  root = new THREE.Group(); chassis = new THREE.Group(); def: CarDef;
  parts = new Map<string, THREE.Object3D>(); private home = new Map<string, THREE.Matrix4>();
  private wheels: THREE.Object3D[] = []; private wheel?: THREE.Object3D; private axis = new THREE.Vector3(0, 0.3, -1).normalize(); private wheelQ = new THREE.Quaternion();
  private paint: THREE.MeshStandardMaterial[] = []; private glass: THREE.MeshStandardMaterial[] = [];
  private debris: Debris[] = []; private scene: THREE.Scene; private spin = 0; private tint: number; private spinR = 0;

  constructor(def: CarDef, src: THREE.Group, scene: THREE.Scene) {
    this.def = def; this.scene = scene; this.tint = def.fit ? 0.72 : 0.4;
    const mats = new Map<THREE.Material, THREE.MeshStandardMaterial>();
    const model = src.clone(true);
    model.traverse((o) => {
      const m = o as THREE.Mesh; if (!m.isMesh) return;
      const a = m.material as THREE.MeshStandardMaterial;
      if (!mats.has(a)) {
        const c = a.name === 'paint' ? carPaint(a) : a.clone(); mats.set(a, c);
        c.side = THREE.DoubleSide;
        if (a.name === 'paint') { c.map = null; c.metalness = def.metal; c.roughness = 0.36; c.envMapIntensity = 0.6; this.paint.push(c); }
        else if (a.name === 'glass') { c.map = null; c.color.set(0x0c1418); c.transparent = true; c.opacity = this.tint; c.roughness = 0.05; c.metalness = 0.6; c.depthWrite = false; if (def.fit) { c.color.set(0x05080a); c.metalness = 0.1; } this.glass.push(c); }
        else if (a.name === 'interior') { c.metalness = 0; c.roughness = 0.85; c.envMapIntensity = 1.3; if (c.map) c.color.setScalar(1.9); else c.color.setRGB(0.09, 0.09, 0.1); }
        else if (a.name === 'lights') { c.emissive.set(0xfff4dc); c.emissiveIntensity = 0.35; c.emissiveMap = c.map; c.metalness = 0.1; }
        else if (a.name === 'taillights') { c.emissive.set(0xff2010); c.emissiveIntensity = 0.5; c.emissiveMap = c.map; }
        else { c.metalness = Math.min(c.metalness, 0.5); c.roughness = Math.max(c.roughness, 0.35); }
      }
      m.material = mats.get(a)!; m.castShadow = a.name !== 'glass'; m.receiveShadow = true;
    });
    for (const c of [...model.children]) {
      if (c.name.startsWith('wheel_')) { c.rotation.order = 'YXZ'; this.wheels.push(c); this.root.add(c); }
      else { this.chassis.add(c); this.parts.set(c.name, c); c.updateMatrix(); this.home.set(c.name, c.matrix.clone()); if (c.name === 'steering_wheel') { this.wheel = c; this.wheelQ.copy(c.quaternion); if (c.userData.axis) this.axis.fromArray(c.userData.axis); } }
    }
    this.root.add(this.chassis, blobShadow(def.half[0] * 2, def.half[1] * 2));
    scene.add(this.root);
    this.setColor(0);
  }
  setColor(i: number) { this.paint.forEach((m) => { const c = m.color.set(this.def.colors[i % this.def.colors.length]); c.setRGB(c.r ** 1.35 * 0.4, c.g ** 1.35 * 0.4, c.b ** 1.35 * 0.4); }); } // глубокий цвет: блеск добавляет лак
  cabin?: CabinBase; private stock: THREE.Mesh[] = [];
  /** Подробный салон строится при первом взгляде изнутри и заменяет штатную заглушку модели */
  private makeCabin() {
    const id = this.def.id, shell: THREE.Mesh[] = [], old: THREE.Mesh[] = [], inv = new THREE.Matrix4(); this.chassis.updateWorldMatrix(true, true); inv.copy(this.chassis.matrixWorld).invert();
    const ears = ['mirror_l', 'mirror_r', 'door_l', 'door_r'].map((n) => this.parts.get(n));
    if (this.def.fit) { // салон на основе Осы, посаженный в другой кузов: крыша со стойками и заглушка изнутри не нужны
      for (const [n, o] of this.parts) o.traverse((q) => { const m = q as THREE.Mesh; if (m.isMesh && (n === 'top' || (m.material as THREE.Material).name === 'interior')) this.stock.push(m); });
      this.cabin = id === 'car4' ? new Cabin4(ears) : new Cabin5(ears); this.cabin.group.position.set(0, this.def.fit.y, this.def.fit.z); this.chassis.add(this.cabin.group); return;
    }
    const hide = id === 'car2' ? ['interior'] : ['interior', 'm7', 'm8', 'm9'];
    for (const [n, o] of this.parts) o.traverse((q) => {
      const m = q as THREE.Mesh; if (!m.isMesh) return; const a = (m.material as THREE.Material).name, door = n.startsWith('door'); if (n === 'body' && a === 'interior') shell.push(m);
      if (n === 'steering_wheel' || ((n === 'body' || door) && hide.includes(a) && !(id === 'car3' && a === 'm9'))) this.stock.push(m); // m9 у Осы — дворники, их видно с места водителя
      if (id === 'car2' ? (n === 'body' || door) && a === 'm1' || door && a === 'paint' : id === 'car3' && n === 'body' && a === 'm2') old.push(m);
    });
    // У Кирпича режем старую обшивку, у Осы — каркас безопасности и подторпедник
    old.forEach((m) => this.cut(m, inv, id === 'car2' ? (v) => Math.abs(v.x) < 0.662 && v.y > 0.24 && v.y < (v.z > 0.4 ? 0.955 : 0.912) && v.z > -1.2 && v.z < 0.93 : (v) => v.z < 0.83 && v.z > -1.4));
    this.cabin = id === 'car3' ? new Cabin3(ears) : id === 'car2' ? new Cabin30(ears) : new Cabin(shell, (m) => new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)); this.chassis.add(this.cabin!.group);
  }
  /** Отделяет от детали старую обшивку, чтобы прятать её вместе с остальной заглушкой */
  private cut(m: THREE.Mesh, inv: THREE.Matrix4, inside: (v: THREE.Vector3) => boolean) {
    const M = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld), g = m.geometry, p = g.attributes.position, ix = g.index!, v = new THREE.Vector3(), keep: number[] = [], out: number[] = [];
    for (let i = 0; i < ix.count; i += 3) { const t = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)], old = t.every((k) => { v.fromBufferAttribute(p, k).applyMatrix4(M); return inside(v); }); (old ? out : keep).push(...t); }
    if (!out.length) return; const part = g.clone(); part.setIndex(out); m.geometry = g.clone(); m.geometry.setIndex(keep); const o = new THREE.Mesh(part, m.material); o.castShadow = o.receiveShadow = true; m.add(o); this.stock.push(o);
  }
  drive(s: Omit<CabinState, 'doorL' | 'doorR'>, dt: number) { const on = (n: string) => { const o = this.parts.get(n); return !o || (o.visible && o.parent === this.chassis); }; if (this.cabin?.group.visible) this.cabin.update({ ...s, doorL: on('door_l'), doorR: on('door_r') }, dt); }
  /** Из салона стекло почти прозрачное */
  setInside(v: boolean) { if (this.def.cabin) { if (v && !this.cabin) this.makeCabin(); if (this.cabin && this.cabin.group.visible !== v || v && this.stock.some((m) => m.visible)) { this.cabin!.group.visible = v; this.stock.forEach((m) => (m.visible = !v)); this.paint.forEach((p) => { p.envMapIntensity = v ? 0.15 : 0.6; p.roughness = v ? 0.6 : 0.36; (p as THREE.MeshPhysicalMaterial).clearcoat = v ? 0.12 : 0.7; }); } } this.glass.forEach((g) => { g.opacity = v ? 0.05 : this.tint; }); }
  /** steer — руль, angle — угол передних колёс, рад */
  setSteer(steer: number, angle?: number) { if (this.wheel) this.wheel.quaternion.setFromAxisAngle(this.axis, -steer * 1.9).multiply(this.wheelQ); this.wheels.forEach((w) => { if (w.name[6] === 'f') w.rotation.y = -(angle ?? steer * 0.38); }); }
  /** Путь передних и задних колёс за кадр: при пробуксовке и блокировке он разный */
  roll(front: number, rear: number) { this.spin = (this.spin + front / 0.31) % (Math.PI * 2); this.spinR = (this.spinR + rear / 0.31) % (Math.PI * 2); this.wheels.forEach((w) => (w.rotation.x = w.name[6] === 'f' ? this.spin : this.spinR)); }
  repair(stage = 0) {
    this.debris.length = 0;
    for (const [n, o] of this.parts) { this.chassis.add(o); o.visible = true; this.home.get(n)!.decompose(o.position, o.quaternion, o.scale); }
    for (let i = 1; i <= stage; i++) STAGE_PARTS[i]?.forEach((n) => { const o = this.parts.get(n); if (o) o.visible = false; });
  }
  /** Отрывает детали, соответствующие этапам from+1..to */
  detach(from: number, to: number, vel: THREE.Vector3) {
    const names: string[] = [];
    for (let i = from + 1; i <= Math.min(to, 3); i++) for (const n of STAGE_PARTS[i]) {
      const o = this.parts.get(n); if (!o || !o.visible || o.parent !== this.chassis) continue;
      names.push(n);
      const side = o.position.x / this.def.half[0], fwd = o.position.z / this.def.half[1], right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.root.getWorldQuaternion(new THREE.Quaternion())), ahead = new THREE.Vector3(0, 0, 1).applyQuaternion(this.root.quaternion);
      const v = vel.clone().multiplyScalar(0.72).addScaledVector(right, side * 5 + (Math.random() - 0.5) * 3).addScaledVector(ahead, fwd > 0 && n !== 'hood' ? 6 : -2);
      v.y = 3.5 + Math.random() * 2.5 + (n === 'hood' ? 3 : 0);
      const hinge = n === 'hood' ? 0.55 : 0;
      if (!hinge) this.scene.attach(o);
      this.debris.push({ o, v, w: new THREE.Vector3((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 7, (Math.random() - 0.5) * 9), life: 2 + hinge, hinge });
    }
    return names;
  }
  update(dt: number, vel: THREE.Vector3) {
    for (const p of this.debris) {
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
  dispose() { this.cabin?.dispose(); this.repair(); this.scene.remove(this.root); }
}

const TCOL = ['#b9bcc0', '#7a1f26', '#27446f', '#a48a4a', '#26292d', '#3f554c', '#7b8187', '#8a4a2c'];
interface TV { root: THREE.Group; body: THREE.Object3D; wheels: THREE.Object3D[]; paint: THREE.MeshLambertMaterial[]; type: string; used: number }
/** Пул моделей трафика */
export class TrafficView {
  private pool: TV[] = []; private scene: THREE.Scene; private src = new Map<string, THREE.Group>(); private by = new Map<number, TV>();
  constructor(scene: THREE.Scene) { this.scene = scene; }
  async load(ids: string[]) { await Promise.all(ids.map(async (id) => this.src.set(id, await loadModel('traffic/' + id)))); }
  private take(type: string): TV {
    const id = this.src.has(type) ? type : this.src.keys().next().value!;
    let t = this.pool.find((p) => p.used < 0 && p.type === id);
    if (!t) {
      const g = this.src.get(id)!.clone(true), root = new THREE.Group(), wheels: THREE.Object3D[] = [], paint: THREE.MeshLambertMaterial[] = []; let body = g as THREE.Object3D;
      g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { const src = m.material as THREE.MeshStandardMaterial, a = new THREE.MeshLambertMaterial({ name: src.name, map: src.map, color: src.color, side: src.side, vertexColors: src.vertexColors }); m.material = a; // трафик намеренно простой: матовый, без отражений
        m.castShadow = a.name !== 'glass'; m.receiveShadow = true; if (a.name === 'paint') paint.push(a); else if (a.name === 'glass') { a.color.set(0x10181d); a.opacity = 0.82; a.transparent = true; } else if (a.name === 'lights') { a.emissive.set(0xffffff); a.emissiveMap = a.map; a.emissiveIntensity = 0.45; } } });
      for (const c of [...g.children]) if (c.name.startsWith('wheel')) wheels.push(c); else if (c.name === 'body') body = c;
      const def = TRAFFIC.find((d) => d.id === id)!; root.add(g, blobShadow(def.half[0] * 2, def.half[1] * 2)); this.scene.add(root);
      t = { root, body, wheels, paint, type: id, used: -1 }; this.pool.push(t);
    }
    return t;
  }
  sync(list: { id: number; def: { id: string }; color: number }[], place: (t: any, v: TV) => void) {
    const live = new Set(list.map((t) => t.id));
    for (const [id, v] of this.by) if (!live.has(id)) { v.used = -1; v.root.visible = false; this.by.delete(id); }
    for (const t of list) {
      let v = this.by.get(t.id);
      if (!v) { v = this.take(t.def.id); v.used = t.id; v.root.visible = true; v.paint.forEach((p) => p.color.set(TCOL[t.color % TCOL.length])); this.by.set(t.id, v); }
      place(t, v);
    }
  }
}
export const carDef = (id: string) => CARS.find((c) => c.id === id) ?? CARS[0];
