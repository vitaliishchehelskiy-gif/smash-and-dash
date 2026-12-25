import * as THREE from 'three';
import { Build, CabinBase, bell, box as box0, canvas, cyl, frame, herm, leather, fabric, normalMap, rrect, spline, surf, tube, TILT, type CabinState, type P2, type P3 } from './interior.ts';
import { clamp, lerp } from './rng.ts';

// Салон Осы: немецкое купе конца нулевых. Чёрная торпедо, два прибора в глубоких кольцах, три датчика
// на полке, сатиновые накладки и красная строчка. Оси кузова: +X влево, +Y вверх, +Z вперёд.
export const box = (w: number, h: number, d: number, r = 0.006, s = 3) => box0(w, h, d, r, Math.max(w, h, d) < 0.024 ? 1 : Math.max(w, h, d) < 0.13 && s < 4 ? 2 : s);
export const DX = 0.35, W = 0.695;
/** Нижняя кромка лобового стекла: z от |x| */
export const glassZ = (x: number) => herm([0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.64, 0.7], (i) => [0.918, 0.914, 0.906, 0.894, 0.876, 0.85, 0.818, 0.786, 0.7][i], Math.abs(x));
/** Передняя кромка полки */
const FX = [-0.7, -0.5, -0.2, -0.125, 0.125, 0.17, 0.53, 0.57, 0.7], FZ = [0.606, 0.588, 0.574, 0.553, 0.553, 0.6, 0.6, 0.588, 0.606];
export const edgeZ = (x: number) => herm(FX, (i) => FZ[i], clamp(x, -0.7, 0.7));
/** Потолок: строки по z, столбцы по |x| */
const RX = [0, 0.15, 0.3, 0.4, 0.45, 0.5, 0.56], RZ = [-1.05, -0.8, -0.6, -0.4, -0.2, 0, 0.1, 0.2, 0.25, 0.31];
const RH = [[1.146, 1.136, 1.126, 1.12, 1.116, 1.112, 1.1], [1.161, 1.15, 1.14, 1.136, 1.133, 1.129, 1.114], [1.172, 1.162, 1.156, 1.152, 1.149, 1.144, 1.128], [1.18, 1.174, 1.169, 1.165, 1.162, 1.157, 1.14], [1.182, 1.178, 1.173, 1.169, 1.166, 1.161, 1.145], [1.18, 1.176, 1.17, 1.166, 1.163, 1.158, 1.144], [1.169, 1.167, 1.161, 1.156, 1.152, 1.148, 1.137], [1.164, 1.162, 1.156, 1.151, 1.148, 1.143, 1.13], [1.165, 1.163, 1.158, 1.153, 1.15, 1.145, 1.128], [1.168, 1.165, 1.16, 1.154, 1.149, 1.141, 1.114]];
const roofY = (x: number, z: number) => herm(RZ, (j) => herm(RX, (i) => RH[j][i], Math.abs(x)), clamp(z, -1.05, 0.31)) - 0.009;
const roofZ = (x: number) => herm(RX, (i) => [0.3, 0.297, 0.285, 0.274, 0.266, 0.256, 0.242][i], Math.abs(x));
/** Подоконная линия двери поднимается назад */
const belt = (z: number) => herm([-0.5, -0.4, -0.2, 0, 0.2, 0.4, 0.55], (i) => [0.862, 0.856, 0.845, 0.834, 0.82, 0.807, 0.8][i], clamp(z, -0.5, 0.55));
export const PANEL = (x: number, y: number, z: number, sin: number, yaw = 0) => new THREE.Matrix4().makeRotationY(-yaw).multiply(TILT(sin, 0, 0, 0)).setPosition(x, y, z);
export const CLUSTER = PANEL(DX, 0.784, 0.6, 0.24), STACK = PANEL(0, 0.7, 0.533, 0.2), WHEEL = PANEL(DX, 0.738, 0.36, 0.37), POD = PANEL(0, 0.888, 0.69, 0.2, 0.1);

const knit = () => normalMap(256, 1.3, (x, y) => 0.5 + 0.3 * Math.sin(x * Math.PI * 128) * Math.cos(y * Math.PI * 128) + 0.1 * Math.sin((x * 11 + y * 7) * Math.PI * 2) * Math.sin((x * 5 - y * 13) * Math.PI * 2));
const glow = () => { const t = canvas(64, 256, (c, w, H) => { const im = c.createImageData(w, H); for (let j = 0; j < H; j++) for (let i = 0; i < w; i++) { const x = Math.abs((i / (w - 1)) * 2 - 1), z = j / (H - 1), k = clamp(0.34 + 0.5 * Math.exp(-z * 4) + 0.2 * x ** 3 * (1 - z * 0.6), 0, 1); im.data.set([250 * k, 251 * k, 253 * k, 255], (j * w + i) * 4); } c.putImageData(im, 0, 0); }); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.flipY = false; t.channel = 1; return t; };
/** Перфорированная кожа: ряды мелких отверстий */
const holes = (x: number, y: number) => { const n = 20, i = Math.floor(y * n), fx = (x * n + (i % 2) * 0.5) % 1, fy = (y * n) % 1; return clamp((Math.hypot(fx - 0.5, fy - 0.5) - 0.13) / 0.12, 0, 1); };
const perf = () => canvas(256, 256, (c, w) => { const im = c.createImageData(w, w); for (let i = 0; i < w * w; i++) { const k = 90 + 165 * holes((i % w) / w, Math.floor(i / w) / w); im.data.set([k, k, k, 255], i * 4); } c.putImageData(im, 0, 0); });

export const SILL = spline([[0.64, 0.16], [0.645, 0.225], [0.66, 0.248], [0.7, 0.252], [0.76, 0.25]], 0.5);

/** carbon, seat, hex есть только в салонах на основе этого */
export type M3 = keyof ReturnType<typeof makeMats> | 'carbon' | 'seat' | 'hex'; export type Mats3 = Record<M3, THREE.MeshStandardMaterial>;
let mats: Mats3 | null = null;
function makeMats() {
  const L = leather(), F = fabric(), S = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...o }), n = (k: number) => new THREE.Vector2(k, k);
  return {
    soft: S({ color: 0x3d3d40, roughness: 0.72, normalMap: L, normalScale: n(0.32), envMapIntensity: 0.95 }), // мягкая торпедо
    hard: S({ color: 0x303033, roughness: 0.62, normalMap: L, normalScale: n(0.16), envMapIntensity: 0.85 }),
    hide: S({ color: 0x2c2c2f, roughness: 0.5, normalMap: L, normalScale: n(0.4), envMapIntensity: 1 }), // кожа руля, сидений, дверей
    perf: S({ color: 0x343437, map: perf(), roughness: 0.58, normalMap: normalMap(256, 1.6, holes), normalScale: n(0.6), envMapIntensity: 1 }),
    satin: S({ color: 0x9a9da2, metalness: 0.92, roughness: 0.36, envMapIntensity: 0.95, emissive: 0x0b0c0d }), // матовый алюминий
    chrome: S({ color: 0xc0c3c8, metalness: 1, roughness: 0.16, envMapIntensity: 0.95, emissive: 0x0a0b0c }),
    piano: S({ color: 0x0b0b0d, roughness: 0.12, envMapIntensity: 0.9 }), // чёрный лак
    black: S({ color: 0x141416, roughness: 0.45 }),
    dark: S({ color: 0x050506, roughness: 0.95, envMapIntensity: 0.25 }),
    rubber: S({ color: 0x0e0e10, roughness: 0.85, envMapIntensity: 0.6 }),
    carpet: S({ color: 0x18191b, roughness: 1, normalMap: F, normalScale: n(0.4), envMapIntensity: 0.5 }),
    liner: S({ color: 0xb2b2b0, roughness: 0.92, normalMap: knit(), normalScale: n(0.4), envMapIntensity: 0.75, lightMap: glow(), lightMapIntensity: 1.3 }),
    grey: S({ color: 0xa2a2a0, roughness: 0.75, normalMap: L, normalScale: n(0.16), envMapIntensity: 0.8, emissive: 0x151515 }),
    plain: S({ color: 0xa6a6a4, roughness: 0.85, envMapIntensity: 0.75, emissive: 0x131313 }), // гладкий пластик козырьков
    lens: S({ color: 0xf6f6f2, roughness: 0.3, emissive: 0xfff6e2, emissiveIntensity: 0.4 }),
    red: S({ color: 0xa8140e, roughness: 0.4, emissive: 0xb01408, emissiveIntensity: 0.5 }),
    white: S({ color: 0xe8e8e4, roughness: 0.5, emissive: 0x888884 }),
    thread: S({ color: 0xd0241c, roughness: 0.75, emissive: 0x4a0805 }), // красная строчка
    seam: S({ color: 0x5b5d60, roughness: 0.9 }),
  };
}

/** Шкала: белые цифры, красная зона, внизу место под маленький прибор */
export const face = (o: { max: number; step: number; minor: number; unit: string; red?: number }) => canvas(512, 512, (c, w) => {
  const R = w / 2, A = (v: number) => -2.3 + (v / o.max) * 4.6 - Math.PI / 2; c.translate(R, R);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, R); g.addColorStop(0, '#1b1c20'); g.addColorStop(0.62, '#0c0c0e'); g.addColorStop(0.64, '#141519'); g.addColorStop(1, '#050506'); c.fillStyle = g; c.fillRect(-R, -R, w, w);
  if (o.red !== undefined) { c.strokeStyle = '#e8241c'; c.lineWidth = R * 0.05; c.beginPath(); c.arc(0, 0, R * 0.93, A(o.red), A(o.max)); c.stroke(); }
  const n = Math.round(o.max / o.minor); for (let i = 0; i <= n; i++) { const v = i * o.minor, a = A(v), M = Math.abs(v / o.step - Math.round(v / o.step)) < 1e-6; c.strokeStyle = o.red !== undefined && v >= o.red ? '#ff4a3c' : '#f6f7f8'; c.lineWidth = R * (M ? 0.032 : 0.012); c.beginPath(); c.moveTo(Math.cos(a) * R * 0.95, Math.sin(a) * R * 0.95); c.lineTo(Math.cos(a) * R * (M ? 0.82 : 0.88), Math.sin(a) * R * (M ? 0.82 : 0.88)); c.stroke(); }
  c.fillStyle = '#f6f7f8'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `600 ${R * (o.max > 20 ? 0.145 : 0.2)}px Arial, sans-serif`; for (let v = 0; v <= o.max; v += o.step) { const a = A(v); c.fillText(String(v), Math.cos(a) * R * 0.67, Math.sin(a) * R * 0.67); }
  c.fillStyle = '#b9bcc0'; c.font = `500 ${R * 0.1}px Arial, sans-serif`; c.fillText(o.unit, 0, -R * 0.3);
});
/** Маленький прибор: деления, подписи по концам, надпись */
const mini = (label: string, ends: string[], red?: number, icon = false) => canvas(256, 256, (c, w) => {
  const R = w / 2, A = (v: number) => -2.3 + v * 4.6 - Math.PI / 2; c.translate(R, R); c.fillStyle = '#08080a'; c.fillRect(-R, -R, w, w);
  if (red !== undefined) { c.strokeStyle = '#e8241c'; c.lineWidth = R * 0.08; c.beginPath(); c.arc(0, 0, R * 0.88, A(red), A(1)); c.stroke(); }
  for (let i = 0; i <= 8; i++) { const a = A(i / 8), M = i % 2 === 0; c.strokeStyle = '#f6f7f8'; c.lineWidth = R * (M ? 0.05 : 0.025); c.beginPath(); c.moveTo(Math.cos(a) * R * 0.92, Math.sin(a) * R * 0.92); c.lineTo(Math.cos(a) * R * (M ? 0.72 : 0.8), Math.sin(a) * R * (M ? 0.72 : 0.8)); c.stroke(); }
  c.fillStyle = '#f6f7f8'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `600 ${R * 0.24}px Arial, sans-serif`; ends.forEach((s, i) => { const a = A(i / (ends.length - 1)); c.fillText(s, Math.cos(a) * R * 0.52, Math.sin(a) * R * 0.52); });
  c.fillStyle = '#c3c6ca'; c.font = `600 ${R * (icon ? 0.3 : 0.2)}px Arial, sans-serif`; c.fillText(label, 0, R * 0.8);
});

export type Skin = 'insert' | 'arm' | 'seat' | 'middle' | 'deck';

export class Cabin3 extends CabinBase {
  constructor(ears: (THREE.Object3D | undefined)[]) {
    super(); this.m = this.palette(); const b = new Build<M3>(this.m); this.eyeZ = -2.3; this.wq = new THREE.Quaternion().setFromRotationMatrix(WHEEL);
    this.dash(b); this.stack(b); this.console(b); this.seats(b); this.roof(b); this.cluster(); this.pod(b); b.into(this.group);
    this.steering(); this.door(1); this.door(-1); this.mirrors(ears);
  }
  protected mirrors(ears: (THREE.Object3D | undefined)[]) { this.outside(ears, 'm8', [-0.379, 0.045, -0.924], [0.973, 0.886, 0.439], 0.006); }
  protected m: Mats3;
  protected palette(): Mats3 {
    if (mats) return mats; const m = makeMats() as Mats3; m.hide.color.set(0x2c2c2f); m.perf.color.set(0x2c2c2f).multiplyScalar(1.15); m.thread.color.set(0xd0241c); m.thread.emissive.set(0xd0241c).multiplyScalar(0.25); m.satin.color.set(0x9a9da2); return (mats = m);
  }
  /** Из чего обшиты места, которые у разных машин отличаются */
  protected skin(k: Skin): M3 { return k === 'middle' ? 'perf' : 'hide'; }
  /** Секундомер на полке идёт сам */
  update(s: CabinState, dt: number) { super.update(s, dt); this.dials.chrono?.set((this.t % 60) / 60); }

  /** Сопло: трапеция в сатиновой рамке, ламели, ползунок */
  protected vent(b: Build<M3>, M: THREE.Matrix4, x: number, y: number, w: number, h: number) {
    b.add('dark', box(w - 0.003, h - 0.003, 0.002, 0.001), x, y, 0.0012, M); b.add('satin', frame(w, h, 0.0105, 0.0026), x, y, 0.0022, M); b.add('black', frame(w - 0.0065, h - 0.0065, 0.008, 0.0022), x, y, 0.0024, M);
    for (let i = 0; i < 6; i++) b.add('black', box(0.0012, h - 0.012, 0.004, 0.0005, 1), x - w * 0.36 + (i * w * 0.72) / 5, y, 0.0026, M);
    for (let i = 0; i < 4; i++) b.add('hard', box(w - 0.012, 0.0022, 0.013, 0.001, 2).rotateX(0.3), x, y + ((i - 1.5) * (h - 0.008)) / 4, 0.0058, M);
    b.add('satin', box(0.018, 0.0068, 0.006, 0.002), x, y + (h - 0.008) / 8, 0.0128, M); b.add('black', box(0.012, 0.0014, 0.001, 0.0004), x, y + (h - 0.008) / 8, 0.0159, M);
  }

  protected dash(b: Build<M3>) {
    // Полка: ровная под стеклом, мягко перекатывается через край
    b.add('soft', surf(150, 30, (u, v) => { const x = lerp(-W, W, u), g = glassZ(x) - 0.01, f = edgeZ(x), p: P2[] = [[g, 0.862], [lerp(g, f, 0.3), 0.863], [lerp(g, f, 0.65), 0.861], [f + 0.035, 0.856], [f + 0.012, 0.848], [f + 0.001, 0.834], [f + 0.001, 0.822], [f + 0.012, 0.812]], i = Math.min(6, Math.floor(v * 7)), t = v * 7 - i; return [x, lerp(p[i][1], p[i + 1][1], t), lerp(p[i][0], p[i + 1][0], t)]; }, 14));
    b.add('rubber', tube(Array.from({ length: 45 }, (_, i): P3 => { const x = lerp(-0.66, 0.66, i / 44); return [x, 0.866, glassZ(x) - 0.012]; }), 0.0075, 130));
    b.add('dark', surf(60, 2, (u, v) => { const x = lerp(-0.55, 0.55, u); return [x, 0.8645, glassZ(x) - 0.05 - v * 0.013]; }));
    // Козырёк приборов: два плавных горба над шкалами
    const hump = (a: number) => 0.006 * Math.exp(-(((Math.abs(a) - 0.074) / 0.045) ** 2)), arch = spline([[-0.188, -0.15], [-0.176, -0.075], [-0.16, -0.028], [-0.122, -0.003], [0, 0.002], [0.122, -0.003], [0.16, -0.028], [0.176, -0.075], [0.188, -0.15]], 0.5), AU = Array.from({ length: 73 }, (_, i) => arch(i / 72));
    const row = new THREE.CatmullRomCurve3([[0.63, 0.178, 0.868], [0.56, 0.18, 0.871], [0.525, 0.182, 0.874], [0.514, 0.187, 0.881], [0.517, 0.194, 0.89], [0.535, 0.2, 0.897], [0.62, 0.205, 0.9], [0.71, 0.198, 0.888], [0.79, 0.175, 0.869], [0.84, 0.15, 0.846]].map((p) => new THREE.Vector3(...p)), false, 'centripetal'), P = new THREE.Vector3();
    b.add('soft', surf(72, 60, (u, v) => { row.getPoint(v, P); const a = AU[Math.round(u * 72)], y = P.z + (a[1] + hump(a[0])) * lerp(1, 0.75, clamp((P.x - 0.62) / 0.2, 0, 1)); return [DX - (a[0] * P.y) / 0.18, y, P.x + 0.34 * clamp((0.62 - P.x) / 0.08, 0, 1) * -a[1]]; }, 14));
    b.stitch((t) => { row.getPoint(0.5, P); const a = arch(lerp(0.16, 0.84, t)); return [DX - (a[0] * P.y) / 0.18, P.z + a[1] + hump(a[0]) + 0.0012, P.x + 0.34 * clamp((0.62 - P.x) / 0.08, 0, 1) * -a[1]]; }, 46, 0.0009, 0.0055);
    b.add('dark', surf(72, 2, (u, v) => { const a = AU[Math.round(u * 72)], y = lerp(0.87 + a[1], 0.69, v); return [DX - a[0] * 1.02, y, 0.622 - (0.872 - y) * 0.2]; }, 4));
    // Пассажир: выемка с сатиновой вставкой, ниже бардачок
    const pas = (f: number) => spline([[f + 0.012, 0.814], [f + 0.016, 0.805], [f + 0.018, 0.768], [f + 0.012, 0.76], [f - 0.002, 0.75], [f - 0.004, 0.735], [f + 0.006, 0.675], [f + 0.028, 0.615], [f + 0.07, 0.565], [f + 0.13, 0.54]], 0.5);
    b.add('soft', surf(50, 44, (u, v) => { const x = lerp(-W, -0.112, u), [z, y] = pas(edgeZ(x))(v); return [x, y, z]; }, 14));
    const strip = (z0: number, m: M3, a: number, c: number, y0: number, y1: number) => b.add(m, surf(50, 10, (u, v) => { const x = lerp(a, c, u), q = 2 * v - 1; return [x, lerp(y0, y1, v), edgeZ(x) + z0 - 0.0045 * (1 - q ** 6)]; }, 6));
    strip(0.0175, 'satin', -0.528, -0.13, 0.803, 0.77); strip(0.0168, 'piano', -0.52, -0.14, 0.7975, 0.7755);
    const on = (x: number, y: number): P3 => { const f = edgeZ(x); return [x, y, f - 0.0055 + (0.735 - y) * 0.2]; }; b.add('dark', tube(rrect(0.44, 0.1, 0.014).map(([a, c]) => on(-0.4 + a, 0.683 + c)), 0.0013, 220, true)); b.add('satin', box(0.075, 0.011, 0.01, 0.004), ...on(-0.4, 0.722));
    b.add('soft', surf(6, 10, (u, v) => [lerp(0.09, 0.215, u), lerp(0.85, 0.68, v), 0.628 - 0.03 * v], 14));
    // Щиток под рулём
    const knee = spline([[0.602, 0.716], [0.566, 0.711], [0.555, 0.696], [0.556, 0.655], [0.575, 0.6], [0.63, 0.55]], 0.5); b.add('hard', surf(44, 20, (u, v) => { const [z, y] = knee(v); return [lerp(0.112, W, u), y, z]; }, 9));
    b.add('dark', tube(rrect(0.13, 0.055, 0.01).map(([a, c]): P3 => [0.58 + a, 0.652 + c, 0.555 + 0.12 * Math.max(0, 0.66 - 0.652 - c)]), 0.0011, 120, true));
    // Крайние сопла у дверей; слева под ним круглый переключатель света
    for (const s of [1, -1]) { const L = PANEL(s * 0.622, 0.788, 0.583, 0.14, s * -0.1); b.add('hard', box(0.13, 0.068, 0.09, 0.012, 4), s * 0.002, -0.002, -0.0462, L); this.vent(b, L, 0, 0, 0.1, 0.052); }
    const K = PANEL(0.622, 0.727, 0.57, 0.12, -0.1); b.add('hard', box(0.13, 0.052, 0.07, 0.01, 4), 0.002, 0, -0.036, K); b.add('satin', new THREE.TorusGeometry(0.0188, 0.0016, 10, 44), 0, 0, 0.0005, K); b.add('black', cyl(0.0165, 0.018, 0.006), 0, 0, 0.002, K); b.add('black', box(0.0075, 0.031, 0.013, 0.003), 0, 0, 0.0085, K); b.add('white', box(0.0012, 0.008, 0.0008, 0.0003), 0, 0.0095, 0.0154, K);
  }

  protected cluster() {
    const g = new THREE.Group(), q = new Build<M3>(this.m); g.applyMatrix4(CLUSTER); this.group.add(g);
    q.add('black', new THREE.ExtrudeGeometry(new THREE.Shape(rrect(0.33, 0.15, 0.03).map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.006, bevelEnabled: false }), 0, 0, 0.0005);
    for (const [n, x, t, hi] of [['tach', -0.077, face({ max: 8, step: 1, minor: 0.25, unit: '1/min × 1000', red: 6.5 }), 8], ['speed', 0.077, face({ max: 320, step: 40, minor: 10, unit: 'km/h' }), 320]] as const) {
      this.dial(g, q, n, x, 0.004, 0.0585, t, 0, hi, 'chrome', 'black');
      // Глубокий колодец с фаской вокруг шкалы
      q.add('black', new THREE.LatheGeometry(([[0.0612, 0.002], [0.0628, 0.022], [0.0655, 0.0245], [0.0685, 0.022], [0.071, 0]] as P2[]).map(([a, c]) => new THREE.Vector2(a, c)), 60).rotateX(Math.PI / 2), x, 0.004, 0.006); q.add('satin', new THREE.TorusGeometry(0.0655, 0.0011, 8, 72), x, 0.004, 0.0302);
      const d = new THREE.Group(), k = new Build<M3>(this.m); d.position.set(x, 0.004 - 0.037, 0.0013); g.add(d); this.dial(d, k, n === 'tach' ? 'temp' : 'fuel', 0, 0, 0.0165, n === 'tach' ? mini('°C', ['50', '90', '130'], 0.8) : mini('FUEL', ['0', '½', '1'], undefined), 0, 1, 'black', 'black'); k.into(d);
    }
    this.dials.fuel.set(0.72);
    // Дисплей между шкалами: время, температура, передача
    this.print(CLUSTER, 0.027, 0.07, 0, 0.004, 0.0074, 256, 0.85, (c, w, h) => { c.fillStyle = '#0a0b0d'; c.fillRect(0, 0, w, h); c.strokeStyle = '#33363b'; c.lineWidth = 5; c.strokeRect(3, 3, w - 6, h - 6); c.fillStyle = '#eef2f6'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '600 58px Arial, sans-serif'; c.fillText('12:45', w / 2, 60); c.font = '500 44px Arial, sans-serif'; c.fillText('+26°C', w / 2, 130); c.strokeStyle = '#6c7178'; c.lineWidth = 3; c.beginPath(); c.moveTo(24, 176); c.lineTo(w - 24, 176); c.moveTo(24, 474); c.lineTo(w - 24, 474); c.stroke(); c.font = '500 40px Arial, sans-serif'; c.fillText('trip', w / 2, 520); c.font = '600 48px Arial, sans-serif'; c.fillText('019.8', w / 2, 574); c.fillStyle = '#9aa0a8'; c.font = '500 36px Arial, sans-serif'; c.fillText('8412 km', w / 2, 626); });
    const m = new THREE.MeshStandardMaterial({ map: this.gearT, emissiveMap: this.gearT, emissive: 0xffffff, emissiveIntensity: 1.1, roughness: 0.4 }); this.own.push(m); const o = new THREE.Mesh(new THREE.PlaneGeometry(0.0195, 0.0244), m); o.position.set(0, 0.0045, 0.0084); g.add(o);
    for (const [n, x, y, col] of [['brake', -0.011, 0.0535, 0xff2412], ['boost', 0.011, 0.0535, 0x2fb4ff], ['engine', 0, 0.0535, 0xffa114]] as const) { const l = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0, roughness: 0.3 }); l.color.multiplyScalar(0.16); this.lamps[n] = l; const a = new THREE.Mesh(box(0.0075, 0.0055, 0.002, 0.001), l); a.position.set(x, y, 0.0078); g.add(a); }
    q.into(g);
  }

  /** Три датчика на полке: нитро, секундомер, температура масла */
  protected pod(b: Build<M3>) {
    b.add('soft', surf(60, 24, (u, v) => { const a = u * Math.PI * 2, n = 3.6, c = Math.cos(a), s = Math.sin(a), l = (Math.abs(c) ** n + Math.abs(s) ** n) ** (-1 / n), k = v < 0.14 ? lerp(0.94, 1, Math.sin((v / 0.14) * Math.PI / 2)) : lerp(1, 0.72, ((v - 0.14) / 0.86) ** 2.2), z = v < 0.14 ? 0.004 * Math.sin((v / 0.14) * Math.PI) + 0.012 : lerp(0.012, -0.12, (v - 0.14) / 0.86); return [c * l * 0.108 * k, s * l * 0.0345 * k - (v > 0.14 ? 0.024 * ((v - 0.14) / 0.86) : 0), z]; }, 14), 0, 0, 0, POD);
    b.add('hard', new THREE.ExtrudeGeometry(new THREE.Shape(rrect(0.2, 0.059, 0.021).map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.003, bevelEnabled: false }), 0, 0, 0.0085, POD);
    const g = new THREE.Group(), q = new Build<M3>(this.m); g.applyMatrix4(POD); g.translateZ(0.0055); this.group.add(g);
    this.dial(g, q, 'nitro', -0.065, 0, 0.0245, mini('NITRO', ['0', '½', '1']), 0, 1, 'satin', 'black'); this.dial(g, q, 'chrono', 0, 0, 0.0245, mini('SEC', ['0', '15', '30', '45', '60']), 0, 1, 'satin', 'black'); this.dial(g, q, 'oil', 0.065, 0, 0.0245, mini('OIL', ['0', '5', '10']), 0, 1, 'satin', 'black');
    q.into(g);
  }

  /** Центр: сопла, ряд клавиш, сенсорная магнитола, климат на две зоны */
  protected stack(b: Build<M3>) {
    const S = STACK, put = (m: M3, g: THREE.BufferGeometry, x: number, y: number, z = 0) => b.add(m, g, x, y, z, S);
    put('hard', box(0.25, 0.268, 0.16, 0.014, 5), 0, -0.012, -0.08); put('satin', frame(0.226, 0.178, 0.014, 0.0022), 0, -0.052, 0.0008); put('black', box(0.224, 0.176, 0.003, 0.0014), 0, -0.052, 0.0003);
    this.vent(b, S, -0.0575, 0.0865, 0.106, 0.052); this.vent(b, S, 0.0575, 0.0865, 0.106, 0.052);
    // Клавиши: стабилизация, парктроник, аварийка по центру, обогревы
    for (let i = 0; i < 5; i++) put(i === 2 ? 'red' : 'hard', box(i === 2 ? 0.04 : 0.036, 0.0145, 0.007, 0.002), (i - 2) * 0.0405, 0.0245, 0.0035);
    // Магнитола: экран в чёрном лаке, клавиши по бокам, две ручки
    put('piano', box(0.212, 0.097, 0.007, 0.004), 0, -0.0375, 0.0018); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) put('hard', box(0.026, 0.0125, 0.004, 0.0016), s * 0.0855, 0.0005 - i * 0.0158, 0.0055);
    for (const s of [-1, 1]) { put('satin', cyl(0.0122, 0.0128, 0.004), s * 0.0855, -0.0705, 0.0062); put('black', cyl(0.0102, 0.0112, 0.012), s * 0.0855, -0.0705, 0.0102); put('white', box(0.001, 0.005, 0.0008, 0.0003), s * 0.0855, -0.0655, 0.0165); }
    // Климат: две ручки с кольцом, два окошка, ряд клавиш
    put('hard', box(0.212, 0.046, 0.006, 0.003), 0, -0.1125, 0.0015); for (const s of [-1, 1]) { put('satin', new THREE.TorusGeometry(0.0172, 0.0015, 10, 44), s * 0.0835, -0.1125, 0.0052); put('black', cyl(0.0145, 0.0162, 0.014), s * 0.0835, -0.1125, 0.009); for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; put('hard', box(0.0012, 0.0016, 0.011, 0.0004, 1), s * 0.0835 + Math.cos(a) * 0.0155, -0.1125 + Math.sin(a) * 0.0155, 0.0095); } }
    for (let i = 0; i < 6; i++) put('black', box(0.0178, 0.0105, 0.004, 0.0014), -0.0485 + i * 0.0194, -0.1255, 0.0048);
    this.print(S, 0.224, 0.176, 0, -0.052, 0.0088, 1792, 0.85, (c) => {
      const X = (x: number) => (x + 0.112) * 8000, Y = (y: number) => (0.036 - y) * 8000, T = (s: string, x: number, y: number, f: string, col = '#e9edf1', al: CanvasTextAlign = 'center') => { c.font = f; c.fillStyle = col; c.textAlign = al; c.fillText(s, x, y); }; c.textBaseline = 'middle'; c.lineCap = c.lineJoin = 'round';
      // значки ряда клавиш
      const y0 = Y(0.0245), tri = (r: number) => { c.beginPath(); for (let i = 0; i < 3; i++) c.lineTo(X(0) + Math.sin(i * 2.094) * r, y0 + 8 - Math.cos(i * 2.094) * r); c.closePath(); c.stroke(); }; c.lineWidth = 6; c.strokeStyle = '#ffece8'; tri(42); tri(20); T('ESP', X(-0.081), y0, '600 34px Arial, sans-serif'); T('P', X(-0.0405) - 12, y0, '700 46px Arial, sans-serif'); c.strokeStyle = '#e9edf1'; for (let i = 1; i < 4; i++) { c.beginPath(); c.arc(X(-0.0405), y0, 12 + i * 12, -0.6, 0.6); c.stroke(); }
      c.lineWidth = 5; c.strokeRect(X(0.0405) - 44, y0 - 26, 88, 52); for (let k = -1; k < 2; k++) { c.beginPath(); for (let j = 0; j <= 10; j++) c.lineTo(X(0.0405) + k * 24 + Math.sin(j * 0.9) * 6, y0 + 17 - j * 3.4); c.stroke(); } T('START', X(0.081), y0 - 14, '600 25px Arial, sans-serif'); T('STOP', X(0.081), y0 + 16, '600 25px Arial, sans-serif');
      // экран: карта города с маршрутом
      const L = X(-0.0665), U = Y(0.0065), w = 0.133 * 8000, h = 0.079 * 8000; c.save(); c.beginPath(); c.rect(L, U, w, h); c.clip(); c.fillStyle = '#1c2733'; c.fillRect(L, U, w, h); c.fillStyle = '#22402f'; c.fillRect(L + 610, U + 120, 210, 170); c.fillStyle = '#1d4a6b'; c.beginPath(); c.moveTo(L, U + 520); c.quadraticCurveTo(L + 300, U + 400, L + 420, U + 700); c.lineTo(L, U + 700); c.fill();
      c.strokeStyle = '#4b5a6a'; c.lineWidth = 12; for (let i = -1; i < 9; i++) { c.beginPath(); c.moveTo(L + i * 150, U); c.lineTo(L + i * 150 + 90, U + h); c.stroke(); c.beginPath(); c.moveTo(L, U + i * 105 + 60); c.lineTo(L + w, U + i * 105 - 20); c.stroke(); } c.strokeStyle = '#8b98a6'; c.lineWidth = 24; c.beginPath(); c.moveTo(L + 450, U); c.lineTo(L + 540, U + h); c.stroke();
      c.strokeStyle = '#2f9bff'; c.lineWidth = 20; c.beginPath(); c.moveTo(L + 525, U + 520); c.lineTo(L + 484, U + 235); c.lineTo(L + 1000, U + 190); c.stroke(); c.fillStyle = '#ff3b2a'; c.beginPath(); c.moveTo(L + 520, U + 450); c.lineTo(L + 560, U + 545); c.lineTo(L + 524, U + 522); c.lineTo(L + 490, U + 548); c.closePath(); c.fill();
      c.fillStyle = 'rgba(8,11,15,.86)'; c.fillRect(L, U, w, 74); c.fillRect(L, U + h - 80, w, 80); T('FM 101.2', L + 28, U + 39, '600 42px Arial, sans-serif', '#fff', 'left'); T('12:45', L + w - 28, U + 39, '600 42px Arial, sans-serif', '#fff', 'right'); ['MAP', 'RADIO', 'CAR', 'SETUP'].forEach((s, i) => T(s, L + w * (0.125 + i * 0.25), U + h - 38, '600 34px Arial, sans-serif', i ? '#c5ccd4' : '#ff5a48')); c.restore();
      ['RADIO', 'MEDIA', 'PHONE', 'MUTE'].forEach((s, i) => T(s, X(-0.0855), Y(0.0005 - i * 0.0158), '600 34px Arial, sans-serif')); ['NAV', 'TRAFFIC', 'TONE', 'SETUP'].forEach((s, i) => T(s, X(0.0855), Y(0.0005 - i * 0.0158), `600 ${s.length > 6 ? 30 : 34}px Arial, sans-serif`));
      // климат
      for (const [x, s] of [[-0.036, '21.0'], [0.036, '21.0']] as const) { c.fillStyle = '#0a0506'; c.fillRect(X(x) - 116, Y(-0.0985), 232, 84); T(s, X(x) - 12, Y(-0.0985) + 44, '700 66px Consolas, monospace', '#ff4a38'); T('°C', X(x) + 86, Y(-0.0985) + 28, '600 26px Arial, sans-serif', '#ff4a38'); } T('AUTO', X(0), Y(-0.1035), '600 30px Arial, sans-serif');
      ['MAX', 'OFF', '–', '+', 'A/C', 'DUAL'].forEach((s, i) => T(s, X(-0.0485 + i * 0.0194), Y(-0.1255), `600 ${s.length > 1 ? 29 : 48}px Arial, sans-serif`));
    });
  }

  /** Руль: срезан снизу, перфорация по бокам, три спицы с сатиновыми рамками, красная строчка */
  protected steering() {
    const R = 0.182, w = this.wheel, b = new Build<M3>(this.m); w.applyMatrix4(WHEEL);
    const rad = (a: number) => { const s = Math.max(0, -Math.sin(a)), k = 11; return s < 1e-3 ? R : (R ** -k + (0.153 / s) ** -k) ** (-1 / k); }; // круг плавно срезан внизу
    const C = (a: number): P2 => { const r = rad(a); return [Math.cos(a) * r, Math.sin(a) * r]; }, N = (a: number): P2 => { const p = C(a - 0.01), q = C(a + 0.01), l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; };
    const thick = (a: number) => 0.0148 + 0.0022 * (Math.exp(-(((a - 0.62) / 0.16) ** 2)) + Math.exp(-(((a - (Math.PI - 0.62)) / 0.16) ** 2))), rim = (a0: number, a1: number, m: M3, n: number) => b.add(m, surf(n, 18, (u, v) => { const a = lerp(a0, a1, u), f = v * Math.PI * 2, c = C(a), q = N(a), r = thick(a) * (1 + 0.05 * Math.cos(f * 2)); return [c[0] + q[0] * Math.cos(f) * r, c[1] + q[1] * Math.cos(f) * r, Math.sin(f) * r * 1.1]; }, m === 'perf' ? 14 : 19));
    const e = 0.86, g = -0.62; rim(e, Math.PI - e, 'hide', 40); rim(g, e, 'perf', 40); rim(Math.PI - e, Math.PI - g, 'perf', 40); rim(Math.PI - g, 2 * Math.PI + g, 'hide', 60);
    for (const a of [e, g, Math.PI - e, Math.PI - g]) { const c = C(a), q = N(a); b.add('dark', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 20 }, (_, i) => { const f = (i / 20) * Math.PI * 2, r = thick(a) * (1 + 0.05 * Math.cos(f * 2)); return new THREE.Vector3(c[0] + q[0] * Math.cos(f) * r, c[1] + q[1] * Math.cos(f) * r, Math.sin(f) * r * 1.1); }), true), 40, 0.0006, 5, true)); }
    b.stitch((t) => { const a = t * Math.PI * 2, c = C(a), q = N(a), r = thick(a); return [c[0] - q[0] * r * 0.9, c[1] - q[1] * r * 0.9, r * 0.56]; }, 120, 0.0008, 0.0046);
    this.hub(b, w); b.into(w); this.group.add(w); this.column();
  }
  protected hub(b: Build<M3>, w: THREE.Group) {
    const R = 0.182;
    // Подушка: сверху шире, снизу сходится
    b.add('hide', surf(90, 18, (u, v) => { const a = u * Math.PI * 2, n = 3.2, c = Math.cos(a), s = Math.sin(a), l = (Math.abs(c) ** n + Math.abs(s) ** n) ** (-1 / n), y = s * l * 0.056 * v; return [c * l * v * (0.068 + 0.17 * y), y + 0.002, 0.024 * (1 - v ** 8) + 0.007 * (1 - v * v)]; }, 19)); b.add('black', cyl(0.058, 0.048, 0.03, 40), 0, 0, -0.012);
    b.add('chrome', new THREE.TorusGeometry(0.0205, 0.0012, 8, 52), 0, 0.004, 0.0308); b.add('piano', cyl(0.0198, 0.0204, 0.002, 48), 0, 0.004, 0.0305);
    // Боковые спицы и клавиши в сатиновой рамке
    for (const s of [-1, 1]) {
      const at = (t: number, q: number, lift = 0): P3 => [s * lerp(0.05, R - 0.006, t), 0.004 + q - 0.004 * t, lerp(0.014, 0.002, t ** 0.8) + lift], half = (t: number) => lerp(0.034, 0.0215, clamp(t / 0.6, 0, 1)) + 0.016 * clamp((t - 0.68) / 0.32, 0, 1) ** 2;
      for (const f of [1, -1]) b.add('black', surf(22, 12, (t, v) => { const q = v * 2 - 1; return at(t, q * half(t), f * 0.0075 * (1 - Math.abs(q) ** 4)); }, 19));
      const T = new THREE.Matrix4().makeRotationY(s * 0.1).setPosition(...at(0.5, 0, 0.0088)); b.add('satin', frame(0.05, 0.034, 0.011, 0.0019), 0, 0, 0, T); b.add('piano', box(0.048, 0.032, 0.003, 0.0014), 0, 0, -0.0004, T);
      for (let r = 0; r < 3; r++) b.add('hard', box(0.041, 0.0082, 0.003, 0.0013), 0, (r - 1) * 0.0096, 0.0014, T);
      this.wheelIcons(T, s, w);
    }
    // Нижняя спица раздвоена, накладка из алюминия
    for (const s of [-1, 1]) b.add('satin', surf(16, 10, (t, v) => { const q = v * 2 - 1, y = lerp(-0.046, -0.143, t); return [s * lerp(0.03, 0.036, t) + q * lerp(0.013, 0.009, Math.sin(t * Math.PI)), y, lerp(0.015, 0.003, t) + 0.0055 * (1 - Math.abs(q) ** 3)]; }, 9)); b.add('black', surf(10, 6, (t, v) => { const y = lerp(-0.046, -0.143, t); return [lerp(-0.026, 0.026, v), y, lerp(0.006, -0.004, t)]; }, 9)); b.add('satin', box(0.06, 0.012, 0.005, 0.0025), 0, -0.134, 0.0065);
  }
  /** Кожух колонки, рычаги, лепестки передач */
  protected column() {
    const c = new Build<M3>(this.m); c.add('hard', box(0.088, 0.084, 0.17, 0.026, 5), 0, -0.006, -0.125, WHEEL);
    for (const s of [-1, 1]) { c.add('black', box(0.1, 0.014, 0.009, 0.0042).rotateZ(s * 0.12), s * 0.095, 0.014, -0.056, WHEEL); c.add('black', box(0.04, 0.019, 0.0105, 0.005).rotateZ(s * 0.12), s * 0.148, 0.0205, -0.056, WHEEL); c.add('satin', box(0.0026, 0.015, 0.0112, 0.001).rotateZ(s * 0.12), s * 0.129, 0.018, -0.056, WHEEL); }
    c.into(this.group);
  }
  /** Значки на клавишах руля: слева громкость, справа телефон и меню */
  protected wheelIcons(T: THREE.Matrix4, s: number, w: THREE.Group) {
    const n = this.group.children.length; this.print(T, 0.041, 0.028, 0, 0, 0.0034, 410, 0.6, (c, W0, h) => { c.fillStyle = '#eef1f4'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 60px Arial, sans-serif'; const m = s > 0 ? ['–', 'VOL', '+'] : ['◄', 'OK', '►'], y = h / 2; c.fillText(m[0], 60, y); c.fillText(m[2], W0 - 60, y); c.font = '600 44px Arial, sans-serif'; c.fillText(m[1], W0 / 2, y); c.fillText(s > 0 ? 'MODE' : 'MFD', W0 / 2, y - 96); c.fillText(s > 0 ? 'VOICE' : 'TEL', W0 / 2, y + 96); });
    w.add(this.group.children[n]); // надписи крутятся вместе с рулём
  }

  /** Пороги, ковёр, педали */
  protected floor(b: Build<M3>) {
    for (const s of [-1, 1]) { b.add('hard', surf(4, 12, (u, v) => { const [x, y] = SILL(v); return [s * x, y, lerp(-0.7, 0.72, u)]; }, 9)); b.add('satin', box(0.012, 0.004, 0.5, 0.002), s * 0.682, 0.252, 0.12); }
    b.add('carpet', surf(4, 4, (u, v) => [lerp(-0.72, 0.72, u), 0.165, lerp(-0.6, 0.62, v)], 3)); b.add('carpet', surf(4, 6, (u, v) => [lerp(-0.72, 0.72, u), lerp(0.165, 0.6, v), lerp(0.6, 0.72, v)], 3));
    // Алюминиевые педали
    for (const [x, y, z, w, h] of [[0.27, 0.27, 0.56, 0.045, 0.11], [0.35, 0.33, 0.555, 0.055, 0.055], [0.44, 0.33, 0.555, 0.055, 0.055]]) { const M = PANEL(x, y, z, 0.45); b.add('satin', box(w, h, 0.008, 0.003), 0, 0, 0, M); for (let i = 0; i < 6; i++) b.add('rubber', box(0.009, 0.006, 0.003, 0.001), (i % 2 ? 1 : -1) * w * 0.22, ((Math.floor(i / 2) - 1) * h) / 3.4, 0.0045, M); }
  }

  /** Консоль: ниша, рычаг в сатиновой рамке, подстаканники, ручник */
  protected console(b: Build<M3>) {
    const H = (z: number) => herm([-0.7, -0.12, 0, 0.12, 0.3, 0.42, 0.56], (i) => [0.5, 0.46, 0.452, 0.455, 0.475, 0.51, 0.575][i], z), wd = (z: number) => herm([-0.7, 0.1, 0.35, 0.56], (i) => [0.092, 0.092, 0.105, 0.118][i], z);
    this.floor(b); for (const s of [-1, 1]) { b.add('hard', surf(26, 14, (u, v) => { const z = lerp(0.6, -0.7, u); return [s * (wd(z) + 0.08 * clamp((v - 0.25) / 0.6, 0, 1)), lerp(H(z), 0.15, v), z]; }, 9)); }
    b.add('hard', surf(16, 60, (u, v) => { const z = lerp(0.56, -0.7, v), q = 2 * u - 1; return [q * wd(z), H(z) + 0.006 * (1 - q ** 8), z]; }, 9));
    const T = (y: number, z: number, sl: number) => new THREE.Matrix4().makeRotationX(-sl).setPosition(0, y, z);
    b.add('dark', box(0.14, 0.008, 0.075, 0.004), 0, 0, 0, T(0.532, 0.44, 0.5)); b.add('satin', frame(0.142, 0.077, 0.012, 0.0014).rotateX(-Math.PI / 2), 0, 0.004, 0, T(0.532, 0.44, 0.5));
    for (let i = 0; i < 9; i++) b.add('rubber', box(0.0035, 0.003, 0.056, 0.001), (i - 4) * 0.013, 0.005, -0.002, T(0.532, 0.44, 0.5)); for (const z of [0.075, -0.015]) { b.add('satin', new THREE.TorusGeometry(0.0385, 0.0016, 8, 48).rotateX(Math.PI / 2), 0, H(z) + 0.0075, z); b.add('dark', new THREE.CylinderGeometry(0.037, 0.037, 0.002, 40), 0, H(z) + 0.0068, z); }
    b.add('hide', box(0.15, 0.06, 0.26, 0.022, 5), 0, 0.51, -0.5); b.stitch((t) => [0.055, 0.5405, lerp(-0.39, -0.61, t)], 22, 0.0009, 0.006); b.stitch((t) => [-0.055, 0.5405, lerp(-0.39, -0.61, t)], 22, 0.0009, 0.006);
    // Рычаг: чехол со складками и красной строчкой, рукоять с алюминиевой шапкой
    const s = this.shifter, q = new Build<M3>(this.m), sy = 0.484, sz = 0.245; s.position.set(0, sy, sz); b.add('satin', frame(0.112, 0.128, 0.022, 0.0042).rotateX(-Math.PI / 2), 0, 0, 0, T(sy, sz, 0.2));
    const boot = (u: number, v: number): P3 => { const a = u * Math.PI * 2, r = lerp(0.054, 0.0125, v ** 0.62) + 0.0032 * Math.sin(v * 22 + Math.sin(a * 2) * 1.5) * (1 - v) + 0.002 * Math.sin(a * 5 + v * 7) * (1 - v), n = lerp(5, 2, Math.min(1, v * 2)), c = Math.cos(a), d = Math.sin(a), l = (Math.abs(c) ** n + Math.abs(d) ** n) ** (-1 / n); return [c * l * r, v * 0.092 + 0.2 * d * l * r * (1 - v), d * l * r]; };
    q.add('hide', surf(60, 30, boot, 9)); for (const k of [0.125, 0.375, 0.625, 0.875]) q.stitch((t) => { const p = boot(k, lerp(0.04, 0.9, t)); return [p[0] * 1.02, p[1], p[2] * 1.02]; }, 12, 0.0009, 0.005);
    q.add('satin', cyl(0.0115, 0.0125, 0.012).rotateX(Math.PI / 2), 0, 0.098, 0); q.add('hide', new THREE.LatheGeometry(([[0.0105, 0], [0.0125, 0.012], [0.0165, 0.03], [0.0225, 0.05], [0.0235, 0.064], [0.0205, 0.0735]] as P2[]).map(([x, y]) => new THREE.Vector2(x, y)), 36), 0, 0.1, 0); q.add('satin', new THREE.LatheGeometry(([[0.0212, 0], [0.0205, 0.004], [0.0165, 0.0068], [0, 0.0078]] as P2[]).map(([x, y]) => new THREE.Vector2(x, y)), 36), 0, 0.172, 0); q.into(s); this.group.add(s);
    const t = canvas(128, 128, (c) => { c.strokeStyle = c.fillStyle = '#17181a'; c.lineWidth = 5; c.beginPath(); for (const x of [30, 54, 78, 102]) { c.moveTo(x, x === 30 ? 64 : 42); c.lineTo(x, x === 30 ? 42 : 86); } c.moveTo(30, 64); c.lineTo(102, 64); c.stroke(); c.font = '700 21px Arial, sans-serif'; c.textAlign = 'center'; ['R', '1', '3', '5'].forEach((d, i) => c.fillText(d, 30 + i * 24, 35)); ['2', '4', '6'].forEach((d, i) => c.fillText(d, 54 + i * 24, 107)); }), km = new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.5 }); this.own.push(km); const cap = new THREE.Mesh(new THREE.CircleGeometry(0.0165, 28).rotateX(-Math.PI / 2).rotateY(Math.PI), km); cap.position.y = 0.1803; s.add(cap);
    const h = this.handle, k = new Build<M3>(this.m); h.position.set(0.045, 0.478, -0.3); k.add('hide', box(0.027, 0.031, 0.17, 0.012, 5), 0, 0.01, 0.08); k.add('satin', box(0.0275, 0.0315, 0.012, 0.006), 0, 0.01, 0.168); k.add('satin', cyl(0.0065, 0.0065, 0.014, 14), 0, 0.013, 0.18); k.stitch((u) => [0, 0.0262, lerp(0.01, 0.15, u)], 15, 0.0009, 0.005); k.into(h); this.group.add(h);
  }

  /** Спортивные сиденья: перфорированная середина, кожаные валики, красная строчка */
  protected seats(b: Build<M3>) {
    const mid = this.skin('middle'), side = this.skin('seat');
    const seat = spline([[0.17, 0.24], [0.19, 0.33], [0.15, 0.376], [0, 0.358], [-0.2, 0.335], [-0.36, 0.33]], 0.5), back = spline([[-0.35, 0.32], [-0.41, 0.5], [-0.465, 0.7], [-0.5, 0.85], [-0.53, 0.89], [-0.57, 0.87], [-0.56, 0.7], [-0.5, 0.32]], 0.5);
    for (const x of [DX, -DX]) {
      const w = 0.235, bulge = (s: number, m = false) => (m ? 0.004 * Math.abs(Math.cos(s * 7.6)) : 0.062 * Math.sin(((Math.abs(s) - 0.6) / 0.4) * Math.PI) ** 0.8), P = (s: number, v: number, m = false): P3 => { const [z, y] = seat(v); return [x + s * w, y + bulge(s, m) - 0.05 * Math.abs(s) ** 9, z]; }, B = (s: number, v: number, m = false): P3 => { const [z, y] = back(v); return [x + s * w * (1 - 0.14 * clamp((y - 0.6) / 0.3, 0, 1)), y, z + (v < 0.55 ? bulge(s, m) : -0.01)]; };
      for (const [m, a, c] of [[mid, -0.6, 0.6], [side, -1, -0.6], [side, 0.6, 1]] as const) { b.add(m, surf(20, 24, (u, v) => P(lerp(a, c, u), v, m === mid), 11)); b.add(m, surf(20, 34, (u, v) => B(lerp(a, c, u), v, m === mid), 11)); }
      for (const s of [-1, 1]) { b.stitch((t) => { const p = P(s * 0.6, lerp(0.2, 0.98, t)); return [p[0], p[1] + 0.003, p[2]]; }, 44, 0.0009, 0.006); b.stitch((t) => { const p = B(s * 0.6, lerp(0.03, 0.5, t)); return [p[0], p[1], p[2] + 0.004]; }, 48, 0.0009, 0.006); }
      b.add(side, box(0.25, 0.14, 0.085, 0.036, 5), x, 0.968, -0.56); for (const s of [-1, 1]) b.add('chrome', new THREE.CylinderGeometry(0.005, 0.005, 0.07, 10), x + s * 0.055, 0.9, -0.55);
      // Ремень на стойке
      const o = Math.sign(x); b.add('black', surf(3, 14, (u, v) => [o * lerp(0.655, 0.6, v) + (u - 0.5) * 0.004, lerp(1.02, 0.34, v), -0.56 + (u - 0.5) * 0.045], 6));
    }
  }

  /** Дверь: мягкий подоконник, кожаная вставка, алюминиевая ручка-трапеция, клавиши окон, динамик */
  protected door(s: number) {
    const g = new THREE.Group(), b = new Build<M3>(this.m), z0 = -0.5, z1 = 0.545, X = (y: number) => 0.705 - 0.014 * bell(y, 0.655, 0.025, 0.07) + 0.02 * clamp((0.32 - y) / 0.1, 0, 1);
    const pr = spline([[0.762, 0.002], [0.742, 0.013], [0.716, 0.008], [0.7035, -0.012], [0.702, -0.045], [0.7035, -0.062]], 0.5); b.add('soft', surf(44, 18, (u, v) => { const z = lerp(z0, z1, u), [x, y] = pr(v); return [s * (x - 0.016 * clamp((-0.3 - z) / 0.2, 0, 1)), belt(z) + y, z]; }, 14)); b.add('rubber', tube(Array.from({ length: 14 }, (_, i): P3 => { const z = lerp(z0, z1, i / 13); return [s * 0.759, belt(z) + 0.004, z]; }), 0.0055, 50));
    b.add('hard', surf(44, 40, (u, v) => { const z = lerp(z0, z1, u), y = lerp(belt(z) - 0.052, 0.235, v); return [s * X(y), y, z]; }, 9));
    // Сатиновая линия под подоконником и кожаная вставка с красной строчкой
    b.add('satin', tube(Array.from({ length: 16 }, (_, i): P3 => { const z = lerp(-0.46, 0.5, i / 15), y = belt(z) - 0.064; return [s * (X(y) - 0.0015), y, z]; }), 0.0032, 60));
    const ins = (u: number, v: number): P3 => { const z = lerp(-0.45, 0.47, u), top = belt(z) - 0.074, y = lerp(top, lerp(0.63, 0.67, u), v), e = Math.min(1, 12 * Math.min(u * 2, (1 - u) * 2, v, 1 - v)); return [s * (X(y) + 0.001 - 0.007 * e), y, z]; }; b.add(this.skin('insert'), surf(44, 16, ins, 11)); b.stitch((t) => { const p = ins(lerp(0.03, 0.97, t), 0.12); return [p[0] - s * 0.001, p[1], p[2]]; }, 90, 0.0009, 0.006);
    // Подлокотник с клавишами
    b.add(this.skin('arm'), surf(40, 16, (u, v) => { const z = lerp(-0.42, 0.24, u), a = v * Math.PI, k = Math.sin(Math.min(1, Math.min(u, 1 - u) * 9) * Math.PI / 2); return [s * (0.708 - 0.068 * k * Math.sin(a) ** 0.6), 0.612 + 0.034 * Math.cos(a), z]; }, 11)); b.add('piano', box(0.044, 0.004, 0.1, 0.002), s * 0.674, 0.6455, 0.13); for (const z of [0.16, 0.115]) b.add('satin', box(0.026, 0.0065, 0.02, 0.0025), s * 0.674, 0.648, z);
    // Ручка: трапеция из алюминия вокруг тёмной ниши, внутри рычажок замка
    const tz: P2[] = [[0.42, 0.742], [0.44, 0.728], [0.4, 0.62], [0.375, 0.602], [0.255, 0.602], [0.235, 0.62], [0.2, 0.735], [0.215, 0.752]], ring = new THREE.CatmullRomCurve3(tz.map(([z, y]) => new THREE.Vector3(s * (X(y) - 0.011), y, z)), true, 'catmullrom', 0.25), c = new THREE.Vector3(), d = new THREE.Vector3();
    b.add('satin', surf(120, 10, (u, v) => { ring.getPointAt(u % 1, c); d.set(0, c.y - 0.677, c.z - 0.322).normalize(); const a = v * Math.PI * 2, q = Math.cos(a) * 0.0105; return [c.x + s * Math.sin(a) * 0.0075, c.y + d.y * q, c.z + d.z * q]; }, 6)); const sh = new THREE.Shape(tz.map(([z, y]) => new THREE.Vector2(-z, y))); b.add('dark', new THREE.ShapeGeometry(sh).rotateY(Math.PI / 2), s * 0.6965); b.add('satin', box(0.008, 0.016, 0.085, 0.004), s * 0.683, 0.716, 0.325); b.add('hide', box(0.024, 0.024, 0.15, 0.011, 4), s * 0.676, 0.655, 0.32);
    // Динамик и карман
    b.add('black', new THREE.CylinderGeometry(0.078, 0.078, 0.004, 44).rotateZ(Math.PI / 2), s * 0.7035, 0.4, 0.38); b.add('satin', new THREE.TorusGeometry(0.079, 0.0022, 8, 52).rotateY(Math.PI / 2), s * 0.702, 0.4, 0.38); for (let r = 1; r < 6; r++) b.add('hard', new THREE.TorusGeometry(r * 0.0135, 0.0012, 6, 40).rotateY(Math.PI / 2), s * 0.7012, 0.4, 0.38); b.add('hard', surf(30, 10, (u, v) => { const z = lerp(-0.4, 0.26, u); return [s * (0.72 - 0.05 * Math.sin(v * Math.PI * 0.5) * Math.min(1, Math.min(u, 1 - u) * 8)), lerp(0.26, 0.38, v), z]; }, 9));
    // Уголок зеркала с пищалкой
    b.add('hard', surf(12, 12, (u, v) => { const z = lerp(0.512, 0.735, u), y = lerp(0.795, lerp(0.935, 0.83, u), v); return [s * (0.755 - 0.32 * (y - 0.8) - 0.18 * (z - 0.51)), y, z]; }, 9)); const Q = new THREE.Matrix4().makeRotationY((-s * Math.PI) / 2 - s * 0.17).setPosition(s * 0.7235, 0.853, 0.575); b.add('satin', new THREE.TorusGeometry(0.0205, 0.0013, 8, 36), 0, 0, 0.001, Q); b.add('black', new THREE.CircleGeometry(0.0198, 28), 0, 0, 0.0008, Q);
    b.into(g); this.group.add(g); this.doors.push(g);
    const k = new Build<M3>(this.m); k.add('hard', surf(6, 10, (u, v) => [s * (lerp(0.703, 0.682, u) - 0.045 * v ** 3), lerp(0.862, 0.16, v), lerp(0.532, 0.74, u)], 9)); k.add('rubber', tube([[s * 0.704, 0.79, 0.532], [s * 0.7, 0.5, 0.532], [s * 0.675, 0.25, 0.532]], 0.0055, 16)); k.add('hard', surf(4, 12, (u, v) => { const x = 0.703 - 0.045 * v ** 3; return [s * lerp(x, 0.78, u), lerp(0.8, 0.16, v), 0.5325]; }, 9)); k.add('rubber', tube([[s * 0.724, 0.79, 0.7], [s * 0.72, 0.853, 0.665], [s * 0.708, 0.9, 0.555]], 0.014, 20)); k.into(this.group);
  }

  protected roof(b: Build<M3>) {
    const HW = 0.56, end = -1.05, g = surf(36, 70, (u, v) => { const x = lerp(-HW, HW, u), z = lerp(roofZ(x), end, v); return [x, roofY(x, z), z]; }, 9), p = g.attributes.position, uv1 = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { g.attributes.uv.setXY(i, p.getX(i) * 6, p.getZ(i) * 6); uv1.set([p.getX(i) / HW / 2 + 0.5, (0.3 - p.getZ(i)) / (0.3 - end)], i * 2); } g.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2)); const m = new THREE.Mesh(g, this.m.liner); m.receiveShadow = true; m.name = 'liner'; this.group.add(m);
    b.add('grey', tube(Array.from({ length: 41 }, (_, i): P3 => { const x = lerp(-0.555, 0.555, i / 40), z = roofZ(x); return [x, roofY(x, z) + 0.001, z]; }), 0.009, 100)); b.add('rubber', tube(Array.from({ length: 41 }, (_, i): P3 => { const x = lerp(-0.56, 0.56, i / 40), z = roofZ(x) + 0.011; return [x, roofY(x, z) + 0.009, z]; }), 0.0085, 100));
    // Боковина крыши над дверным стеклом и уплотнитель
    const dy = (z: number) => herm([-0.95, -0.5, -0.4, -0.2, 0, 0.1, 0.16], (i) => [1.085, 1.128, 1.13, 1.124, 1.108, 1.094, 1.082][i], z), dx = (z: number) => herm([-0.95, -0.5, -0.4, -0.2, 0, 0.1, 0.16], (i) => [0.575, 0.592, 0.597, 0.61, 0.624, 0.633, 0.64][i], z);
    for (const s of [1, -1]) { b.add('grey', surf(44, 10, (u, v) => { const z = lerp(0.1, -0.95, u), bow = 0.006 * Math.sin(v * Math.PI); return [s * (lerp(0.553, dx(z), v) - bow), lerp(roofY(0.553, z), dy(z), v) - bow, z]; }, 9));  }
    // Передние стойки: от стекла до двери
    const V = (q: P3[]) => new THREE.CatmullRomCurve3(q.map((a) => new THREE.Vector3(...a)), false, 'centripetal'), F = V([[0.655, 0.8, 0.815], [0.648, 0.855, 0.79], [0.65, 0.9, 0.745], [0.638, 0.95, 0.664], [0.62, 1.01, 0.554], [0.6, 1.07, 0.438], [0.58, 1.12, 0.335], [0.553, 1.146, 0.25]]), B = V([[0.735, 0.8, 0.7], [0.728, 0.855, 0.66], [0.715, 0.905, 0.535], [0.702, 0.945, 0.456], [0.685, 1, 0.358], [0.665, 1.04, 0.272], [0.648, 1.07, 0.2], [0.636, 1.09, 0.13]]);
    const a = new THREE.Vector3(), c = new THREE.Vector3(), t = new THREE.Vector3(), n = new THREE.Vector3(), at = (s: number, u: number, v: number): P3 => { F.getPoint(u, a); B.getPoint(u, c); F.getTangent(u, t); n.subVectors(c, a).cross(t).normalize(); if (n.x > 0) n.negate(); a.lerp(c, v).addScaledVector(n, 0.005 + 0.012 * Math.max(0, 1 - Math.abs(2 * v - 1) ** 3)); return [s * a.x, a.y, a.z]; };
    for (const s of [1, -1]) { b.add('grey', surf(48, 18, (u, v) => at(s, u, v), 8)); b.add('rubber', tube(Array.from({ length: 20 }, (_, i) => at(s, i / 19, 0)), 0.005, 60)); b.add('rubber', tube(Array.from({ length: 20 }, (_, i) => at(s, i / 19, 1)).concat(Array.from({ length: 24 }, (_, i): P3 => { const z = lerp(0.09, -0.95, i / 23); return [s * dx(z), dy(z), z]; })), 0.008, 140)); }
    // Уголок, где сходятся потолок, боковина и стойка
    for (const s of [1, -1]) b.add('plain', surf(12, 12, (u, v) => { const z = lerp(0.262, 0.1, u), e = at(s, 1, clamp(u * 1.02, 0, 1)), k = clamp((u - 0.75) / 0.25, 0, 1), q: P3 = [lerp(e[0], s * dx(0.1), k), lerp(e[1] - 0.004, dy(0.1), k), lerp(e[2], 0.1, k)], w = 0.006 * Math.sin(v * Math.PI); return [lerp(s * 0.553, q[0], v) - s * w, lerp(roofY(0.553, z), q[1], v) - w, lerp(z, q[2], v)]; }, 9));
    const tilt = (x: number, z: number, d = 0) => { const e = 0.02, q = new THREE.Vector3((roofY(x + e, z) - roofY(x - e, z)) / (2 * e), -1, (roofY(x, z + e) - roofY(x, z - e)) / (2 * e)).normalize(), X = new THREE.Vector3(1, 0, 0).addScaledVector(q, -q.x).normalize(); return new THREE.Matrix4().makeBasis(X, q, new THREE.Vector3().crossVectors(X, q)).setPosition(x, roofY(x, z) - d, z); };
    for (const s of [1, -1]) {
      const T = tilt(s * 0.32, 0.2, 0.009), w = 0.35, d = 0.13; b.add('plain', new THREE.ExtrudeGeometry(new THREE.Shape(rrect(w, d, 0.026).map(([q, r]) => new THREE.Vector2(q, r))), { depth: 0.002, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.003, bevelSegments: 4 }).rotateX(Math.PI / 2), 0, 0.004, 0, T, 8);
      const f = rrect(w - 0.014, d - 0.014, 0.02), cp = new THREE.CurvePath<THREE.Vector3>(); f.forEach(([q], i) => { const r = f[(i + 1) % f.length]; cp.add(new THREE.LineCurve3(new THREE.Vector3(q, 0.0072, f[i][1]), new THREE.Vector3(r[0], 0.0072, r[1]))); }); b.add('seam', new THREE.TubeGeometry(cp, 200, 0.0008, 5, true), 0, 0, 0, T);
      b.add('plain', box(0.13, 0.003, 0.07, 0.0014), 0, 0.0066, 0.005, T); b.add('seam', frame(0.13, 0.07, 0.008, 0.0009).rotateX(Math.PI / 2), 0, 0.0082, 0.005, T); b.add('plain', new THREE.CylinderGeometry(0.009, 0.011, 0.012, 20), s * 0.17, 0.002, -0.064, T);
    }
    // Потолочная консоль: два плафона для чтения, клавиши, ниша для очков
    const Q = tilt(0, 0.165, 0.004); b.add('plain', box(0.13, 0.016, 0.17, 0.008, 4), 0, 0.002, 0, Q); for (const s of [-1, 1]) { b.add('lens', box(0.042, 0.004, 0.05, 0.002), s * 0.034, 0.0095, 0.035, Q); b.add('seam', frame(0.043, 0.051, 0.006, 0.0008).rotateX(Math.PI / 2), s * 0.034, 0.0102, 0.035, Q); b.add('hard', box(0.018, 0.005, 0.012, 0.002), s * 0.034, 0.0105, -0.005, Q); } b.add('seam', frame(0.1, 0.055, 0.01, 0.0008).rotateX(Math.PI / 2), 0, 0.0102, -0.05, Q);
    // Ручка над дверью пассажира
    const H = (z: number, d: number): P3 => [-0.535, roofY(0.535, z) - d, z]; b.add('grey', tube([H(-0.06, 0.004), H(-0.075, 0.026), H(-0.14, 0.032), H(-0.205, 0.026), H(-0.22, 0.004)], 0.007, 40)); for (const z of [-0.06, -0.22]) b.add('grey', box(0.022, 0.012, 0.026, 0.004), ...H(z, 0.004));
    // Зеркало на стекле, за ним корпус датчика дождя
    const y = 1.092, z = 0.345, T = TILT(0.09, 0, y, z); b.add('black', box(0.232, 0.066, 0.026, 0.0125, 5), 0, 0, 0, T); const o = new THREE.Mesh(new THREE.PlaneGeometry(0.212, 0.05).translate(0, 0, 0.0134).applyMatrix4(T), this.mirror); this.group.add(o); b.add('dark', frame(0.213, 0.051, 0.006, 0.0009), 0, 0, 0.0132, T); b.add('hard', box(0.014, 0.008, 0.008, 0.003), 0, -0.036, 0.002, T);
    b.add('black', tube([[0, y, z + 0.01], [0, y + 0.022, z + 0.022], [0, y + 0.05, z + 0.024]], 0.009, 16)); b.add('black', box(0.06, 0.012, 0.07, 0.006, 4).rotateX(0.5), 0, 1.153, 0.363);
  }
}
