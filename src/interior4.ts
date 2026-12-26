import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Build, canvas, cyl, frame, herm, leather, normalMap, rrect, spline, surf, tube, type CabinState, type P2, type P3, lathe, renew, scrap, torus } from './interior.ts';
import { Cabin3, CLUSTER, DX, PANEL, W, box, edgeZ, face, glassZ, type M3, type Mats3, type Skin } from './interior3.ts';
import { clamp, lerp } from './rng.ts';

// Салон Барона: чёрный бизнес-седан со спортивной отделкой. Экран над торпедо, карбоновая полоса в алюминиевых
// кантах, два прибора в тубусах, круглая подушка руля, селектор автомата, светлые сиденья сотами.
// Крыша, стойки, пол и форма дверей общие с Осой.
const STACK = PANEL(0, 0.7, 0.533, 0.2), SCREEN = PANEL(0, 0.936, 0.655, 0.16, 0.12);

/** Карбон: саржа 2×2, нити вдоль и поперёк */
export const twill = () => canvas(256, 256, (c, w) => {
  const n = 16, q = w / n; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const up = (x + y) % 4 < 2, g = up ? c.createLinearGradient(0, y * q, 0, (y + 1) * q) : c.createLinearGradient(x * q, 0, (x + 1) * q, 0), k = up ? 58 : 24; g.addColorStop(0, `rgb(${k * 0.55},${k * 0.56},${k * 0.6})`); g.addColorStop(0.5, `rgb(${k},${k * 1.01},${k * 1.05})`); g.addColorStop(1, `rgb(${k * 0.55},${k * 0.56},${k * 0.6})`); c.fillStyle = g; c.fillRect(x * q, y * q, q + 1, q + 1);
  }
});
/** Соты: расстояние до ближайшего шва. По ширине 3 соты, по высоте 4 ряда, края стыкуются */
const honey = (x: number, y: number) => { let a = 9, b = 9; for (let j = -1; j <= 4; j++) for (let i = -1; i <= 3; i++) { const d = Math.hypot((i + (Math.abs(j) % 2) * 0.5 + 0.25) - x * 3, (j + 0.5 - y * 4) * 0.866); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return clamp((b - a) / 0.3, 0, 1); };

let mats: Mats3 | null = null; renew.push(() => (mats = scrap(mats)));
function makeMats(base: Mats3): Mats3 {
  const L = leather(), n = (k: number) => new THREE.Vector2(k, k), S = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...o }), re = (k: M3, color: number, more: THREE.MeshStandardMaterialParameters = {}) => { const m = base[k].clone(); m.setValues(more); m.color.set(color); return m; };
  return {
    ...base,
    soft: re('soft', 0x2b2b2e), hard: re('hard', 0x212123), hide: re('hide', 0x1d1d20), perf: re('perf', 0x27272a), satin: re('satin', 0xa9acb1, { roughness: 0.3 }), carpet: re('carpet', 0x111214),
    thread: re('thread', 0xaeb1b6, { emissive: 0x24252a }), liner: re('liner', 0x4a4a4d), grey: re('grey', 0x3a3a3d, { emissive: 0x060606 }), plain: re('plain', 0x434346, { emissive: 0x060606 }),
    carbon: S({ map: twill(), roughness: 0.2, metalness: 0.15, envMapIntensity: 1 }),
    seat: S({ color: 0xb9bbbe, roughness: 0.55, normalMap: L, normalScale: n(0.3), envMapIntensity: 0.9 }),
    hex: S({ color: 0xb4b6b9, roughness: 0.6, normalMap: normalMap(256, 5, honey), normalScale: n(0.9), envMapIntensity: 0.9 }),
  };
}

type At = (x: number, z: number, up?: number) => THREE.Matrix4;
/** Дуга из светящихся делений */
export interface Arc { v: number; key: 'temp' | 'nitro'; n: number; on: THREE.Mesh; off: THREE.Mesh }
/** Столбик из делений: горящие и погасшие лежат в двух сетках, граница между ними ходит */
export function arc(key: Arc['key'], seg: THREE.BufferGeometry[], on: THREE.Material, off: THREE.Material, to: THREE.Object3D): Arc { const g = mergeGeometries(seg), a = new THREE.Mesh(g, on), b = new THREE.Mesh(g.clone(), off); to.add(a, b); return { v: 0, key, n: seg.length, on: a, off: b }; }

export class Cabin4 extends Cabin3 {
  protected override mirrors(ears: (THREE.Object3D | undefined)[]) { this.outside(ears, 'm7', [-0.321, -0.024, -0.947], [0.919, 0.989, 0.59], 0.018); }
  protected override palette(): Mats3 { return (mats ??= makeMats(super.palette())); }
  protected override skin(k: Skin): M3 { return k === 'insert' || k === 'deck' ? 'carbon' : k === 'middle' ? 'hex' : 'seat'; }

  override update(s: CabinState, dt: number) {
    super.update(s, dt); const to = { temp: 0.42 + s.damage * 0.55, nitro: s.nitro };
    for (const a of this.group.userData.arcs as Arc[]) { a.v += (to[a.key] - a.v) * Math.min(1, dt * 4); const k = clamp(Math.ceil(a.v * a.n - 0.3), 0, a.n); a.on.geometry.setDrawRange(0, k * 36); a.off.geometry.setDrawRange(k * 36, (a.n - k) * 36); a.on.visible = k > 0; a.off.visible = k < a.n; }
    // Автомат: селектор стоит в D и сдвигается только на задний ход
    this.shifter.rotation.z = 0; this.shifter.rotation.x = s.gear === 'R' ? 0.12 : -0.05;
  }

  /** Сопло: горизонтальные ламели в тонкой алюминиевой рамке */
  protected override vent(b: Build<M3>, M: THREE.Matrix4, x: number, y: number, w: number, h: number) {
    b.add('dark', box(w - 0.003, h - 0.003, 0.002, 0.001), x, y, 0.0012, M); b.add('satin', frame(w, h, 0.009, 0.0019), x, y, 0.003, M); b.add('piano', frame(w - 0.006, h - 0.006, 0.007, 0.002), x, y, 0.0028, M);
    for (let i = 0; i < 4; i++) b.add('black', box(0.0012, h - 0.012, 0.004, 0.0005, 1), x - w * 0.33 + (i * w * 0.66) / 3, y, 0.0024, M);
    const n = Math.max(3, Math.round(h / 0.0115)); for (let i = 0; i < n; i++) { const q = y + ((i - (n - 1) / 2) * (h - 0.008)) / n; b.add('hard', box(w - 0.012, 0.0024, 0.013, 0.001, 2).rotateX(0.3), x, q, 0.0056, M); b.add('satin', box(w - 0.014, 0.0007, 0.001, 0.0003, 1), x, q + 0.0024, 0.0118, M); }
    b.add('satin', box(0.02, 0.0062, 0.006, 0.002), x, y, 0.0132, M);
  }

  protected override dash(b: Build<M3>) {
    // Полка под стеклом; от неё к дверям уходит дуга с алюминиевой линией
    b.add('soft', surf(150, 30, (u, v) => { const x = lerp(-W, W, u), g = glassZ(x) - 0.01, f = edgeZ(x), p: P2[] = [[g, 0.866], [lerp(g, f, 0.3), 0.862], [lerp(g, f, 0.65), 0.857], [f + 0.035, 0.852], [f + 0.012, 0.845], [f + 0.001, 0.834], [f + 0.001, 0.822], [f + 0.012, 0.812]], i = Math.min(6, Math.floor(v * 7)), t = v * 7 - i; return [x, lerp(p[i][1], p[i + 1][1], t), lerp(p[i][0], p[i + 1][0], t)]; }, 14));
    const arc = (x: number, d: number, y: number): P3 => { const e = clamp((Math.abs(x) - 0.45) / 0.25, 0, 1); return [x, y - 0.012 * e * e, glassZ(x) - d - 0.06 * e * e]; }, line = (d: number, y: number) => Array.from({ length: 57 }, (_, i) => arc(lerp(-0.685, 0.685, i / 56), d, y));
    b.add('soft', tube(line(0.052, 0.8655), 0.0125, 150)); b.add('satin', tube(line(0.0675, 0.867), 0.0016, 150)); b.add('rubber', tube(line(0.012, 0.867), 0.0075, 130));
    b.stitch((t) => arc(lerp(-0.66, 0.66, t), 0.05, 0.8785), 170, 0.0008, 0.005);
    // Козырёк приборов: один широкий пологий свод, сверху окно проекции
    const arch = spline([[-0.205, -0.15], [-0.197, -0.085], [-0.182, -0.04], [-0.14, -0.012], [-0.075, 0.001], [0, 0.004], [0.075, 0.001], [0.14, -0.012], [0.182, -0.04], [0.197, -0.085], [0.205, -0.15]], 0.5), AU = Array.from({ length: 73 }, (_, i) => arch(i / 72));
    const row = new THREE.CatmullRomCurve3([[0.63, 0.178, 0.868], [0.56, 0.18, 0.871], [0.525, 0.182, 0.874], [0.514, 0.187, 0.88], [0.517, 0.193, 0.887], [0.535, 0.198, 0.892], [0.62, 0.202, 0.893], [0.71, 0.196, 0.884], [0.79, 0.175, 0.868], [0.84, 0.15, 0.846]].map((p) => new THREE.Vector3(...p)), false, 'centripetal'), P = new THREE.Vector3();
    const hood = (a: P2, v: number, up = 0): P3 => { row.getPoint(v, P); return [DX - (a[0] * P.y) / 0.18, P.z + up + a[1] * lerp(1, 0.75, clamp((P.x - 0.62) / 0.2, 0, 1)), P.x + 0.34 * clamp((0.62 - P.x) / 0.08, 0, 1) * -a[1]]; };
    b.add('soft', surf(72, 60, (u, v) => hood(AU[Math.round(u * 72)], v), 14)); b.stitch((t) => hood(arch(lerp(0.17, 0.83, t)), 0.52, 0.0012), 50, 0.0008, 0.0052);
    b.add('dark', surf(20, 6, (u, v) => hood(arch(lerp(0.4, 0.6, u)), lerp(0.62, 0.8, v), 0.0015))); b.add('piano', tube(Array.from({ length: 40 }, (_, i): P3 => { const a = (i / 40) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), l = (Math.abs(c) ** 6 + Math.abs(s) ** 6) ** (-1 / 6); return hood(arch(0.5 + 0.103 * c * l), 0.71 + 0.093 * s * l, 0.0022); }), 0.0022, 120, true));
    b.add('dark', surf(72, 2, (u, v) => { const a = AU[Math.round(u * 72)], y = lerp(0.87 + a[1], 0.69, v); return [DX - a[0] * 1.02, y, 0.622 - (0.872 - y) * 0.2]; }, 4));
    this.panels(b);
  }
  /** Правая половина, низ и края торпедо */
  protected panels(b: Build<M3>) {
    // Пассажир: широкая карбоновая полоса в двух алюминиевых кантах, ниже бардачок
    const pas = (f: number) => spline([[f + 0.012, 0.814], [f + 0.017, 0.806], [f + 0.021, 0.72], [f + 0.014, 0.711], [f - 0.002, 0.704], [f - 0.004, 0.69], [f + 0.01, 0.645], [f + 0.034, 0.592], [f + 0.07, 0.556], [f + 0.13, 0.532]], 0.5);
    b.add('soft', surf(50, 48, (u, v) => { const x = lerp(-W, -0.118, u), [z, y] = pas(edgeZ(x))(v); return [x, y, z]; }, 14));
    const low = (x: number) => herm([-0.56, -0.4, -0.25, -0.125], (i) => [0.758, 0.738, 0.727, 0.722][i], x), at = (u: number, v: number): P3 => { const x = lerp(-0.556, -0.128, u), q = 2 * v - 1; return [x, lerp(0.8025, low(x), v), edgeZ(x) + 0.0195 - 0.007 * (1 - q ** 6)]; };
    b.add('carbon', surf(60, 12, at, 48)); for (const v of [0, 1]) b.add('satin', tube(Array.from({ length: 30 }, (_, i) => { const p = at(i / 29, v); return [p[0], p[1], p[2] - 0.0045] as P3; }), 0.0024, 90));
    const on = (x: number, y: number): P3 => [x, y, edgeZ(x) - 0.0055 + Math.max(0, 0.69 - y) * 0.36]; b.add('dark', tube(rrect(0.44, 0.088, 0.014).map(([a, c]) => on(-0.4 + a, 0.644 + c)), 0.0013, 220, true)); b.add('satin', box(0.05, 0.008, 0.008, 0.003), ...on(-0.4, 0.678));
    b.add('soft', surf(6, 10, (u, v) => [lerp(0.09, 0.215, u), lerp(0.85, 0.68, v), 0.628 - 0.03 * v], 14));
    // Под приборами алюминиевая дуга, ниже щиток
    b.add('satin', tube([[0.52, 0.742, 0.588], [0.49, 0.72, 0.58], [0.42, 0.711, 0.571], [DX, 0.708, 0.568], [0.28, 0.711, 0.571], [0.21, 0.72, 0.58], [0.18, 0.742, 0.588]], 0.0042, 70));
    const knee = spline([[0.602, 0.716], [0.566, 0.711], [0.555, 0.696], [0.556, 0.655], [0.575, 0.6], [0.63, 0.55]], 0.5); b.add('hard', surf(44, 20, (u, v) => { const [z, y] = knee(v); return [lerp(0.118, W, u), y, z]; }, 9));
    // Сопла у дверей под алюминиевой накладкой, слева блок света
    for (const s of [1, -1]) { const L = PANEL(s * 0.622, 0.785, 0.581, 0.14, s * -0.1); b.add('hard', box(0.136, 0.08, 0.09, 0.012, 4), s * 0.002, -0.002, -0.0462, L); this.vent(b, L, 0, -0.006, 0.112, 0.054); b.add('piano', box(0.124, 0.0135, 0.006, 0.0025), 0, 0.0305, 0.0012, L); b.add('satin', box(0.122, 0.0022, 0.004, 0.001), 0, 0.0238, 0.0032, L); }
    const K = PANEL(0.615, 0.712, 0.566, 0.14, -0.1); b.add('hard', box(0.13, 0.052, 0.07, 0.01, 4), 0.002, 0, -0.036, K); b.add('piano', box(0.108, 0.042, 0.004, 0.003), 0, 0, 0.0005, K); b.add('satin', torus(0.0165, 0.0015, 10, 44), 0, 0, 0.003, K); b.add('black', cyl(0.0145, 0.016, 0.008), 0, 0, 0.005, K); b.add('satin', box(0.0055, 0.028, 0.009, 0.002), 0, 0, 0.0105, K);
    this.print(K, 0.108, 0.042, 0, 0, 0.0028, 512, 0.9, (c, w, h) => { c.fillStyle = '#ff5a40'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '600 30px Arial, sans-serif'; c.fillText('AUTO', w * 0.15, h * 0.3); c.fillText('0', w * 0.15, h * 0.7); c.fillText('≡D', w * 0.86, h * 0.3); c.fillText('D≡', w * 0.86, h * 0.7); });
  }

  protected override cluster() {
    const g = new THREE.Group(), q = new Build<M3>(this.m); g.applyMatrix4(CLUSTER); this.group.add(g);
    q.add('piano', new THREE.ExtrudeGeometry(new THREE.Shape(rrect(0.352, 0.15, 0.045).map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.006, bevelEnabled: false }), 0, 0, 0.0005);
    for (const [n, x, t, hi] of [['tach', -0.092, face({ max: 8, step: 1, minor: 0.5, unit: '1/min × 1000', red: 6.5 }), 8], ['speed', 0.092, face({ max: 320, step: 40, minor: 20, unit: 'km/h' }), 320]] as const) {
      this.dial(g, q, n, x, 0.006, 0.054, t, 0, hi, 'satin', 'black');
      // Тубус: внутри чёрный, по краю алюминиевое кольцо
      q.add('black', lathe(([[0.0565, 0.002], [0.0575, 0.026], [0.0595, 0.0285]] as P2[]).map(([a, c]) => new THREE.Vector2(a, c)), 60).rotateX(Math.PI / 2), x, 0.006, 0.006); q.add('satin', torus(0.0605, 0.0024, 10, 80), x, 0.006, 0.0338); q.add('black', lathe(([[0.0625, 0.0285], [0.0665, 0]] as P2[]).map(([a, c]) => new THREE.Vector2(a, c)), 60).rotateX(Math.PI / 2), x, 0.006, 0.006);
    }
    // Дуги из делений снаружи шкал: слева температура, справа нитро
    const led = (col: number, k: number) => { const m = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: k, roughness: 0.4 }); if (!k) m.color.multiplyScalar(0.18); this.own.push(m); return m; }, off = led(0xffffff, 0), arcs: Arc[] = [];
    for (const [key, s, col] of [['temp', -1, 0xff3a24], ['nitro', 1, 0x35b6ff]] as const) { const seg = Array.from({ length: 11 }, (_, i) => { const a = lerp(-1.05, 0.35, i / 10), m = new THREE.BoxGeometry(0.0052, 0.0032, 0.001); return m.rotateZ(s * a).translate(s * (0.092 + Math.cos(a) * 0.0735), 0.006 + Math.sin(a) * 0.0735, 0.0085); }); arcs.push(arc(key, seg, led(col, 1.3), off, g)); }
    this.group.userData.arcs = arcs;
    // Дисплей: время, передача, температура, пробег
    this.print(CLUSTER, 0.052, 0.1, 0, 0.002, 0.0074, 384, 0.9, (c, w, h) => {
      const T = (s: string, y: number, f: string, col = '#eef2f6') => { c.font = f; c.fillStyle = col; c.fillText(s, w / 2, y); }; c.fillStyle = '#060708'; c.fillRect(0, 0, w, h); c.textAlign = 'center'; c.textBaseline = 'middle';
      T('12:45', 56, '600 62px Arial, sans-serif', '#ff4a34'); c.strokeStyle = '#5a1a14'; c.lineWidth = 4; for (const y of [104, h - 158]) { c.beginPath(); c.moveTo(30, y); c.lineTo(w - 30, y); c.stroke(); }
      T('+26 °C', h - 106, '500 50px Arial, sans-serif'); T('8412 km', h - 44, '500 42px Arial, sans-serif', '#a5abb2'); T('D', 160, '600 44px Arial, sans-serif', '#a5abb2');
    });
    const m = new THREE.MeshStandardMaterial({ map: this.gearT, emissiveMap: this.gearT, emissive: 0xffffff, emissiveIntensity: 1.1, roughness: 0.4 }); this.own.push(m); const o = new THREE.Mesh(new THREE.PlaneGeometry(0.0225, 0.028), m); o.position.set(0, 0.0045, 0.0084); g.add(o);
    for (const [n, x, col] of [['brake', -0.013, 0xff2412], ['engine', 0, 0xffa114], ['boost', 0.013, 0x2fb4ff]] as const) { const l = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0, roughness: 0.3 }); l.color.multiplyScalar(0.16); this.lamps[n] = l; const a = new THREE.Mesh(box(0.008, 0.0055, 0.002, 0.001), l); a.position.set(x, 0.06, 0.0078); g.add(a); }
    q.into(g);
  }

  /** Экран, выезжающий из торпедо */
  protected override pod(b: Build<M3>) {
    b.add('piano', box(0.2, 0.108, 0.009, 0.0042, 4), 0, 0, -0.0045, SCREEN); b.add('satin', frame(0.2, 0.108, 0.006, 0.0016), 0, 0, -0.003, SCREEN); b.add('black', box(0.12, 0.034, 0.012, 0.004), 0, -0.062, -0.008, SCREEN);
    b.add('dark', box(0.215, 0.004, 0.034, 0.002), 0, 0.8625, 0.655); b.add('satin', frame(0.215, 0.034, 0.006, 0.0012).rotateX(-Math.PI / 2), 0, 0.8645, 0.655);
    this.print(SCREEN, 0.188, 0.096, 0, 0, 0.0004, 1024, 0.95, (c, w, h) => {
      const T = (s: string, x: number, y: number, f: string, col = '#dfe4ea', al: CanvasTextAlign = 'center') => { c.font = f; c.fillStyle = col; c.textAlign = al; c.fillText(s, x, y); }; c.textBaseline = 'middle'; c.fillStyle = '#040506'; c.fillRect(0, 0, w, h);
      const g = c.createRadialGradient(w / 2, h * 0.6, 10, w / 2, h * 0.6, 380); g.addColorStop(0, '#1b1f25'); g.addColorStop(1, '#040506'); c.fillStyle = g; c.fillRect(0, 60, w, h - 60); T('Menu', w / 2, 38, '700 54px Arial, sans-serif', '#fff'); T('Time', 26, 38, '500 40px Arial, sans-serif', '#aeb4bb', 'left'); T('Setup', w - 26, 38, '500 40px Arial, sans-serif', '#aeb4bb', 'right'); T('12:45', w / 2, h / 2 + 8, '700 64px Arial, sans-serif', '#fff');
      // Кольцо пунктов, выбранный — жёлтый
      c.lineJoin = c.lineCap = 'round'; [['Car', 0], ['Tone', 1], ['Media', 2], ['Radio', 3], ['Navi', 4], ['Tel', 5]].forEach(([s, i]) => {
        const a = -Math.PI / 2 + (+i * Math.PI) / 3, x = w / 2 + Math.cos(a) * 390, y = [150, 158, 372, 425, 372, 158][+i], sel = i === 2, col = sel ? '#ffc21a' : '#dfe4ea'; c.strokeStyle = col; c.lineWidth = 4; c.save(); c.translate(x, y - 14); c.scale(1.45, 1.45); c.translate(-x, 14 - y); c.fillStyle = sel ? '#ffc21a' : '#0d1013'; c.beginPath(); c.arc(x, y - 14, 34, 0, 7); c.fill(); c.stroke(); c.strokeStyle = sel ? '#1a1200' : col; c.beginPath();
        const Y = y - 14; if (i === 0) { c.moveTo(x - 20, Y + 8); c.lineTo(x - 20, Y); c.lineTo(x - 10, Y - 10); c.lineTo(x + 10, Y - 10); c.lineTo(x + 20, Y); c.lineTo(x + 20, Y + 8); c.closePath(); } else if (i === 1) { for (const k of [-12, 0, 12]) { c.moveTo(x + k, Y - 14); c.lineTo(x + k, Y + 14); } } else if (i === 2) { c.moveTo(x - 8, Y + 12); c.lineTo(x - 8, Y - 14); c.lineTo(x + 12, Y - 18); c.lineTo(x + 12, Y + 8); } else if (i === 3) { c.moveTo(x, Y + 16); c.lineTo(x, Y - 6); c.moveTo(x - 14, Y - 14); c.lineTo(x, Y - 4); c.lineTo(x + 14, Y - 14); } else if (i === 4) { c.moveTo(x, Y - 17); c.lineTo(x + 13, Y + 14); c.lineTo(x, Y + 6); c.lineTo(x - 13, Y + 14); c.closePath(); } else c.rect(x - 9, Y - 17, 18, 34);
        c.stroke(); c.restore(); T(String(s), x + (Math.abs(x - w / 2) < 9 ? 66 : 0), y + (Math.abs(x - w / 2) < 9 ? -14 : 62), '600 44px Arial, sans-serif', col, Math.abs(x - w / 2) < 9 ? 'left' : 'center');
      });
    });
  }

  /** Центр: два сопла с аварийкой, привод дисков, климат с красными окошками, ниша */
  protected override stack(b: Build<M3>) {
    const S = STACK, put = (m: M3, g: THREE.BufferGeometry, x: number, y: number, z = 0) => b.add(m, g, x, y, z, S);
    put('hard', box(0.254, 0.268, 0.16, 0.014, 5), 0, -0.012, -0.08);
    for (const s of [-1, 1]) this.vent(b, S, s * 0.0705, 0.0865, 0.098, 0.05);
    put('piano', box(0.037, 0.05, 0.006, 0.003), 0, 0.0865, 0.002); put('red', box(0.029, 0.021, 0.004, 0.002), 0, 0.0865, 0.005); for (const y of [0.1045, 0.0685]) put('hard', box(0.029, 0.0105, 0.004, 0.002), 0, y, 0.005);
    // Карбоновая полоса продолжает пассажирскую
    put('carbon', surf(30, 6, (u, v) => { const q = 2 * v - 1; return [lerp(-0.124, 0.124, u), lerp(0.0525, 0.0385, v), 0.0005 + 0.003 * (1 - q ** 4)]; }, 48), 0, 0); for (const y of [0.0545, 0.0365]) put('satin', box(0.25, 0.0024, 0.005, 0.001), 0, y, 0.0022);
    put('piano', box(0.236, 0.042, 0.006, 0.003), 0, 0.0115, 0.0015); put('dark', box(0.13, 0.0036, 0.003, 0.001), 0, 0.0185, 0.0045); put('satin', box(0.132, 0.0009, 0.002, 0.0004), 0, 0.0158, 0.0048); for (const s of [-1, 1]) for (let i = 0; i < 2; i++) put('hard', box(0.036, 0.0125, 0.004, 0.0016), s * 0.0925, 0.0205 - i * 0.0165, 0.0055); for (let i = 0; i < 4; i++) put('hard', box(0.03, 0.0095, 0.004, 0.0014), (i - 1.5) * 0.0335, 0.0015, 0.0055);
    put('piano', box(0.236, 0.058, 0.006, 0.003), 0, -0.0435, 0.0015); put('satin', box(0.236, 0.0016, 0.004, 0.0007), 0, -0.0118, 0.0035);
    for (const s of [-1, 1]) { put('satin', cyl(0.0172, 0.0182, 0.012, 40), s * 0.0915, -0.0405, 0.009); put('black', cyl(0.0132, 0.0132, 0.003, 32), s * 0.0915, -0.0405, 0.0152); put('red', torus(0.0197, 0.0007, 6, 44), s * 0.0915, -0.0405, 0.005); }
    for (let i = 0; i < 6; i++) put('hard', box(0.0205, 0.0125, 0.004, 0.0014), (i - 2.5) * 0.0225, -0.0605, 0.0052);
    put('dark', box(0.2, 0.05, 0.003, 0.0014), 0, -0.106, 0.0006); put('satin', frame(0.204, 0.054, 0.009, 0.0016), 0, -0.106, 0.0012); put('hard', box(0.2, 0.004, 0.02, 0.002), 0, -0.129, 0.008);
    this.print(S, 0.236, 0.13, 0, -0.008, 0.0078, 1416, 0.9, (c) => {
      const X = (x: number) => (x + 0.118) * 6000, Y = (y: number) => (0.057 - y) * 6000, T = (s: string, x: number, y: number, f: string, col = '#ff7a62') => { c.font = f; c.fillStyle = col; c.fillText(s, X(x), Y(y)); }; c.textAlign = 'center'; c.textBaseline = 'middle';
      [['NAV', 'MAP'], ['MEDIA', 'RADIO']].forEach((q, k) => q.forEach((s, i) => T(s, k ? 0.0925 : -0.0925, 0.0205 - i * 0.0165, '600 30px Arial, sans-serif'))); ['ESP', 'P', 'DRIVE', 'SPORT'].forEach((s, i) => T(s, (i - 1.5) * 0.0335, 0.0015, '600 28px Arial, sans-serif'));
      for (const s of [-1, 1]) { c.fillStyle = '#0c0303'; c.fillRect(X(s * 0.034) - 130, Y(-0.0335) - 55, 260, 110); T('21.5', s * 0.034 - 0.004, -0.034, '700 78px Consolas, monospace', '#ff3a28'); T('°C', s * 0.034 + 0.0165, -0.029, '600 28px Arial, sans-serif', '#ff3a28'); }
      ['AUTO', 'MAX', '–', '+', 'A/C', 'OFF'].forEach((s, i) => T(s, (i - 2.5) * 0.0225, -0.0605, `600 ${s.length > 1 ? 32 : 50}px Arial, sans-serif`));
    });
    this.print(S, 0.024, 0.018, 0, 0.0865, 0.0074, 128, 0.7, (c, w, h) => { c.strokeStyle = '#fff'; c.lineJoin = 'round'; c.lineWidth = 6; for (const r of [36, 17]) { c.beginPath(); for (let i = 0; i < 3; i++) c.lineTo(w / 2 + Math.sin(i * 2.094) * r, h / 2 + 9 - Math.cos(i * 2.094) * r); c.closePath(); c.stroke(); } });
  }

  /** Подушка круглая, с алюминиевым кольцом; снизу раздвоенная спица */
  protected override hub(b: Build<M3>, w: THREE.Group) {
    const R = 0.182, y0 = 0.004; b.add('hide', lathe(([[0, 0.034], [0.03, 0.0335], [0.052, 0.031], [0.066, 0.025], [0.0725, 0.015], [0.074, 0.002]] as P2[]).map(([x, y]) => new THREE.Vector2(x, y)), 72).rotateX(Math.PI / 2), 0, y0, 0, undefined, 3); b.add('black', cyl(0.066, 0.054, 0.03, 48), 0, y0, -0.012);
    b.add('satin', torus(0.0435, 0.0019, 10, 80), 0, y0, 0.0332); b.add('hard', cyl(0.0425, 0.0425, 0.002, 56), 0, y0, 0.0336);
    for (const s of [-1, 1]) {
      const at = (t: number, q: number, lift = 0): P3 => [s * lerp(0.058, R - 0.006, t), y0 + q - 0.002 * t, lerp(0.016, 0.002, t ** 0.8) + lift], half = (t: number) => lerp(0.031, 0.0225, clamp(t / 0.6, 0, 1)) + 0.017 * clamp((t - 0.68) / 0.32, 0, 1) ** 2;
      for (const f of [1, -1]) b.add('black', surf(22, 12, (t, v) => { const q = v * 2 - 1; return at(t, q * half(t), f * 0.0075 * (1 - Math.abs(q) ** 4)); }, 19));
      const T = new THREE.Matrix4().makeRotationY(s * 0.12).setPosition(...at(0.5, 0, 0.0092)); b.add('satin', frame(0.054, 0.037, 0.009, 0.0026), 0, 0, 0, T); b.add('piano', box(0.052, 0.035, 0.003, 0.0014), 0, 0, -0.0004, T);
      for (let r = 0; r < 3; r++) b.add('hard', box(0.043, 0.0086, 0.003, 0.0013), 0, (r - 1) * 0.0102, 0.0014, T); b.add('satin', cyl(0.0042, 0.0042, 0.014, 18).rotateX(Math.PI / 2), -s * 0.014, 0, 0.0022, T);
      this.wheelIcons(T, s, w);
      b.add('satin', surf(18, 8, (t, v) => { const q = v * 2 - 1, y = lerp(-0.052, -0.146, t); return [s * (lerp(0.036, 0.03, t) + 0.008 * t * t) + q * lerp(0.0085, 0.0055, Math.sin(t * Math.PI)), y, lerp(0.014, 0.003, t) + 0.005 * (1 - Math.abs(q) ** 3)]; }, 9));
    }
    b.add('hide', surf(12, 8, (t, v) => { const y = lerp(-0.052, -0.146, t); return [lerp(-0.031, 0.031, v), y, lerp(0.012, 0.001, t)]; }, 11)); b.add('piano', box(0.034, 0.0125, 0.004, 0.002), 0, -0.128, 0.0052); b.add('red', box(0.0085, 0.0065, 0.0015, 0.0006), -0.0085, -0.128, 0.0076); b.add('satin', box(0.014, 0.0022, 0.0015, 0.0006), 0.0055, -0.128, 0.0076);
  }

  /** Карбоновая консоль: селектор, пуск, шайба с клавишами, подлокотник */
  protected override console(b: Build<M3>) {
    this.floor(b); const H = (z: number) => herm([-0.7, -0.12, 0, 0.12, 0.3, 0.42, 0.56], (i) => [0.5, 0.47, 0.462, 0.466, 0.486, 0.518, 0.575][i], z), wd = (z: number) => herm([-0.7, 0.05, 0.22, 0.36, 0.56], (i) => [0.098, 0.1, 0.122, 0.136, 0.13][i], z), sl = (z: number) => Math.atan((H(z + 0.01) - H(z - 0.01)) / 0.02), T = (x: number, z: number, up = 0) => new THREE.Matrix4().makeRotationX(-sl(z)).setPosition(x, H(z) + 0.0062 + up, z);
    for (const s of [-1, 1]) { b.add('hard', surf(26, 14, (u, v) => { const z = lerp(0.6, -0.7, u); return [s * (wd(z) + 0.08 * clamp((v - 0.25) / 0.6, 0, 1)), lerp(H(z), 0.15, v), z]; }, 9)); b.add('satin', tube(Array.from({ length: 30 }, (_, i): P3 => { const z = lerp(0.55, -0.32, i / 29); return [s * (wd(z) - 0.002), H(z) + 0.003, z]; }), 0.0032, 80)); }
    b.add(this.skin('deck'), surf(16, 60, (u, v) => { const z = lerp(0.56, -0.34, v), q = 2 * u - 1; return [q * wd(z), H(z) + 0.006 * (1 - q ** 8), z]; }, 48)); b.add('hard', surf(12, 12, (u, v) => { const z = lerp(-0.34, -0.7, v), q = 2 * u - 1; return [q * wd(z), H(z) + 0.004 * (1 - q ** 8), z]; }, 9));
    // Подлокотник и крышка подстаканников
    b.add('hide', box(0.17, 0.062, 0.3, 0.022, 5), 0, 0.515, -0.51); for (const s of [-1, 1]) b.stitch((t) => [s * 0.062, 0.5465, lerp(-0.38, -0.64, t)], 26, 0.0009, 0.006);
    b.add('piano', box(0.092, 0.004, 0.15, 0.002), -0.035, 0, 0, T(0, -0.22)); b.add('satin', frame(0.094, 0.152, 0.008, 0.0012).rotateX(-Math.PI / 2), -0.035, 0.001, 0, T(0, -0.22));
    this.keys(b, T); this.selector(b, T, H, sl);
  }
  protected keys(b: Build<M3>, T: At) {
    // Клавиши слева от селектора, справа пуск и громкость
    b.add('piano', box(0.05, 0.004, 0.11, 0.003), 0, 0, 0, T(0.088, 0.29)); for (let i = 0; i < 3; i++) b.add(i ? 'hard' : 'red', box(0.036, 0.005, 0.022, 0.002), 0, 0.002, (1 - i) * 0.031, T(0.088, 0.29));
    b.add('satin', cyl(0.0185, 0.0195, 0.006, 40).rotateX(Math.PI / 2), 0, 0, 0, T(-0.092, 0.33)); b.add('red', cyl(0.0148, 0.0148, 0.003, 36).rotateX(Math.PI / 2), 0, 0.003, 0, T(-0.092, 0.33)); b.add('satin', cyl(0.0125, 0.0135, 0.016, 36).rotateX(Math.PI / 2), 0, 0.006, 0, T(-0.092, 0.27));
    // Шайба управления экраном, вокруг четыре клавиши, рядом сенсорная площадка
    const M = T(-0.018, 0.095); b.add('piano', box(0.118, 0.004, 0.105, 0.003), 0, 0, 0, M); b.add('satin', frame(0.119, 0.106, 0.012, 0.0013).rotateX(-Math.PI / 2), 0, 0.001, 0, M); b.add('satin', cyl(0.0195, 0.022, 0.017, 48).rotateX(Math.PI / 2), 0, 0.008, 0, M); b.add('piano', cyl(0.0165, 0.0165, 0.002, 40).rotateX(Math.PI / 2), 0, 0.0172, 0, M);
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.add('hard', box(0.03, 0.005, 0.024, 0.002), x * 0.038, 0.002, z * 0.031, M); b.add('black', box(0.05, 0.004, 0.06, 0.002), 0, 0, 0, T(0.074, 0.1)); b.add('satin', frame(0.051, 0.061, 0.006, 0.0009).rotateX(-Math.PI / 2), 0, 0.001, 0, T(0.074, 0.1));
  }
  /** Рычаг автомата; H и sl — высота и наклон консоли */
  protected selector(b: Build<M3>, T: At, H: (z: number) => number, sl: (z: number) => number) {
    // Селектор: чехол, кожаная рукоять, алюминиевая шапка
    const s = this.shifter, q = new Build<M3>(this.m), z = 0.285; s.position.set(0, H(z) + 0.004, z); b.add('satin', frame(0.082, 0.14, 0.016, 0.0036).rotateX(-Math.PI / 2), 0, 0, 0, T(0, z)); b.add('dark', box(0.08, 0.002, 0.138, 0.001), 0, 0, 0, T(0, z));
    const boot = (u: number, v: number): P3 => { const a = u * Math.PI * 2, r = lerp(1, 0.28, v ** 0.6) * (1 + 0.05 * Math.sin(v * 20 + Math.sin(a * 2)) * (1 - v)), n = lerp(6, 2, Math.min(1, v * 2)), c = Math.cos(a), d = Math.sin(a), l = (Math.abs(c) ** n + Math.abs(d) ** n) ** (-1 / n), Z = d * l * r * lerp(0.064, 0.042, v); return [c * l * r * 0.036, v * 0.07 + Math.tan(sl(z)) * Z * (1 - v), Z]; };
    q.add('hide', surf(60, 26, boot, 20)); for (const k of [0.25, 0.75]) q.stitch((t) => { const p = boot(k, lerp(0.04, 0.9, t)); return [p[0], p[1] + 0.001, p[2] * 1.03]; }, 12, 0.0009, 0.005);
    q.add('satin', cyl(0.0105, 0.0125, 0.03, 32).rotateX(Math.PI / 2), 0, 0.078, 0); q.add('hide', lathe(([[0.0115, 0], [0.018, 0.008], [0.0245, 0.022], [0.0265, 0.036], [0.0252, 0.046], [0.019, 0.055]] as P2[]).map(([x, y]) => new THREE.Vector2(x, y)), 40).scale(1, 1, 1.15), 0, 0.092, 0); q.add('satin', lathe(([[0.0193, 0], [0.0182, 0.003], [0.012, 0.0055], [0, 0.0065]] as P2[]).map(([x, y]) => new THREE.Vector2(x, y)), 40).scale(1, 1, 1.15), 0, 0.1468, 0); q.add('piano', box(0.004, 0.011, 0.016, 0.0018), 0.0262, 0.128, 0); q.into(s); this.group.add(s);
  }
}
