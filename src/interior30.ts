import * as THREE from 'three';
import { Build, CabinBase, bell, box as box0, canvas, cyl, dialFace, fabric, frame, herm, leather, normalMap, rrect, spline, surf, tube, TILT, type P2, type P3 } from './interior.ts';
import { clamp, lerp } from './rng.ts';

// Салон Кирпича: угловатая чёрная панель восьмидесятых, центр развёрнут к водителю.
// Оси кузова: +X влево, +Y вверх, +Z вперёд; все размеры сняты с модели изнутри.
const box = (w: number, h: number, d: number, r = 0.006, s = 3) => box0(w, h, d, r, Math.max(w, h, d) < 0.024 ? 1 : Math.max(w, h, d) < 0.13 && s < 4 ? 2 : s);
const DX = 0.34;
/** Нижняя кромка лобового стекла: z от |x| */
const glassZ = (x: number) => herm([0, 0.2, 0.32, 0.42, 0.52, 0.6, 0.64], (i) => [0.918, 0.914, 0.904, 0.886, 0.859, 0.826, 0.795][i], Math.abs(x));
/** Передняя кромка полки: у пассажира дальше, у центра ближе, за козырьком приборов уходит вглубь */
const FX: number[] = [-0.64, -0.3, -0.18, -0.135, 0.135, 0.16, 0.54, 0.565, 0.64], FZ = [0.57, 0.548, 0.535, 0.504, 0.566, 0.61, 0.61, 0.545, 0.555];
const edgeZ = (x: number) => { const i = clamp(FX.findIndex((a) => a >= x), 1, 8); return lerp(FZ[i - 1], FZ[i], clamp((x - FX[i - 1]) / (FX[i] - FX[i - 1]), 0, 1)); };
/** Потолок: строки по z, столбцы по |x| */
const RX = [0, 0.15, 0.3, 0.4, 0.46, 0.5, 0.55], RZ = [-1.05, -0.9, -0.7, -0.5, -0.3, -0.1, 0.1, 0.2, 0.25, 0.3, 0.34, 0.4];
const RH = [[1.308, 1.308, 1.302, 1.293, 1.277, 1.262, 1.24], [1.348, 1.348, 1.344, 1.338, 1.318, 1.291, 1.262], [1.36, 1.359, 1.352, 1.344, 1.323, 1.303, 1.292], [1.363, 1.362, 1.354, 1.345, 1.326, 1.305, 1.293], [1.362, 1.361, 1.354, 1.345, 1.328, 1.305, 1.293], [1.359, 1.358, 1.352, 1.343, 1.328, 1.303, 1.291], [1.354, 1.353, 1.347, 1.34, 1.327, 1.303, 1.286], [1.351, 1.35, 1.345, 1.338, 1.326, 1.301, 1.28], [1.348, 1.346, 1.342, 1.333, 1.32, 1.294, 1.264], [1.339, 1.338, 1.328, 1.314, 1.301, 1.284, 1.236], [1.322, 1.319, 1.307, 1.297, 1.29, 1.279, 1.215], [1.305, 1.303, 1.293, 1.283, 1.274, 1.262, 1.19]];
const roofY = (x: number, z: number) => herm(RZ, (j) => herm(RX, (i) => RH[j][i], Math.abs(x)), z) - 0.006;
const roofZ = (x: number) => herm([0, 0.15, 0.3, 0.4, 0.46, 0.5, 0.55], (i) => [0.388, 0.385, 0.374, 0.362, 0.353, 0.343, 0.27][i], Math.abs(x));
/** Плоскость панели: X вправо для водителя, Y вверх, Z на водителя; yaw разворачивает её к нему */
const PANEL = (x: number, y: number, z: number, sin: number, yaw = 0) => new THREE.Matrix4().makeRotationY(-yaw).multiply(TILT(sin, 0, 0, 0)).setPosition(x, y, z);
const CLUSTER = PANEL(DX, 0.87, 0.588, 0.22), STACK = PANEL(0, 0.806, 0.535, 0.15, 0.24), WHEEL = PANEL(DX, 0.832, 0.35, 0.37);

/** Ткань сидений и дверей: мелкая серо-синяя «гусиная лапка» */
const hound = () => canvas(256, 256, (c, w) => { c.fillStyle = '#23282f'; c.fillRect(0, 0, w, w); const q = 16; for (let y = 0; y < w; y += q) for (let x = 0; x < w; x += q) { c.fillStyle = '#4a525c'; c.fillRect(x, y, q / 2, q / 2); c.fillStyle = '#353c45'; c.beginPath(); c.moveTo(x + q / 2, y); c.lineTo(x + q * 0.8, y); c.lineTo(x + q / 2, y + q * 0.3); c.moveTo(x, y + q / 2); c.lineTo(x + q * 0.3, y + q / 2); c.lineTo(x, y + q * 0.8); c.fill(); } });
/** Трикотаж потолка */
const knit = () => normalMap(256, 1.5, (x, y) => 0.5 + 0.3 * Math.sin(x * Math.PI * 96 + Math.sin(y * Math.PI * 96) * 0.8) * Math.cos(y * Math.PI * 96) + 0.1 * Math.sin((x * 11 + y * 7) * Math.PI * 2) * Math.sin((x * 5 - y * 13) * Math.PI * 2));
/** Свет от стёкол на потолке: ярче у лобового и по бокам */
const glow = () => { const t = canvas(64, 256, (c, w, H) => { const im = c.createImageData(w, H); for (let j = 0; j < H; j++) for (let i = 0; i < w; i++) { const x = Math.abs((i / (w - 1)) * 2 - 1), z = j / (H - 1), k = clamp(0.34 + 0.5 * Math.exp(-z * 4) + 0.2 * x ** 3 * (1 - z * 0.6), 0, 1) * (1 - 0.3 * clamp((x - 0.93) / 0.07, 0, 1)); im.data.set([252 * k, 251 * k, 250 * k, 255], (j * w + i) * 4); } c.putImageData(im, 0, 0); }); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.flipY = false; t.channel = 1; return t; };

type M30 = keyof ReturnType<typeof makeMats>;
let mats: ReturnType<typeof makeMats> | null = null;
function makeMats() {
  const L = leather(), F = fabric(), S = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...o }), n = (k: number) => new THREE.Vector2(k, k);
  return {
    soft: S({ color: 0x53524f, roughness: 0.74, normalMap: L, normalScale: n(0.42), envMapIntensity: 0.95 }), // мягкий пластик торпедо
    hard: S({ color: 0x3a3a39, roughness: 0.66, normalMap: L, normalScale: n(0.22), envMapIntensity: 0.85 }), // жёсткий пластик консоли
    rim: S({ color: 0x383837, roughness: 0.55, normalMap: L, normalScale: n(0.35), envMapIntensity: 1 }),
    face: S({ color: 0x1b1b1c, roughness: 0.5, envMapIntensity: 0.7 }),
    black: S({ color: 0x131314, roughness: 0.42 }),
    dark: S({ color: 0x050506, roughness: 0.95, envMapIntensity: 0.25 }),
    rubber: S({ color: 0x0e0e10, roughness: 0.85, envMapIntensity: 0.6 }),
    chrome: S({ color: 0xb4b7bc, metalness: 1, roughness: 0.22, envMapIntensity: 0.8, emissive: 0x08090a }),
    cloth: S({ map: hound(), roughness: 0.95, normalMap: F, normalScale: n(0.5), envMapIntensity: 0.8 }),
    carpet: S({ color: 0x17181b, roughness: 1, normalMap: F, envMapIntensity: 0.5 }),
    liner: S({ color: 0xaeaca6, roughness: 0.92, normalMap: knit(), normalScale: n(0.45), envMapIntensity: 0.75, lightMap: glow(), lightMapIntensity: 1.3 }),
    grey: S({ color: 0x9c9b96, roughness: 0.75, normalMap: L, normalScale: n(0.2), envMapIntensity: 0.8, emissive: 0x141413 }), // козырьки и валики потолка
    lens: S({ color: 0xf4f1e6, roughness: 0.35, emissive: 0xfff0d0, emissiveIntensity: 0.35 }),
    red: S({ color: 0xb01810, roughness: 0.4, emissive: 0xc01808, emissiveIntensity: 0.55 }),
    white: S({ color: 0xe8e6dc, roughness: 0.5, emissive: 0x88867c }),
    thread: S({ color: 0x55585c, roughness: 0.9 }),
  };
}

export class Cabin30 extends CabinBase {
  constructor(mirrors: (THREE.Object3D | undefined)[]) {
    super(); mats ??= makeMats(); const b = new Build<M30>(mats); this.eyeZ = -2.25; this.wq = new THREE.Quaternion().setFromRotationMatrix(WHEEL);
    this.dash(b); this.stack(b); this.console(b); this.seats(b); this.roof(b); b.into(this.group);
    const face = new THREE.Group(); face.applyMatrix4(CLUSTER); this.group.add(face); this.cluster(face); this.steering(); this.door(1); this.door(-1); this.outside(mirrors, 'm1', [-0.31, 0.01, -0.95], [0.754, 0.95, 0.572], 0.0035);
  }
  /** Решётка обдува: рамка, ламели, вертикальные направляющие, барабанчик */
  private vent(b: Build<M30>, M: THREE.Matrix4, x: number, y: number, w: number, h: number) {
    b.add('hard', frame(w, h, 0.006, 0.0032), x, y, 0.0015, M); b.add('dark', box(w - 0.003, h - 0.003, 0.002, 0.001), x, y, 0.0012, M);
    for (let i = 0; i < 7; i++) b.add('black', box(0.0012, h - 0.008, 0.004, 0.0005, 1), x - w * 0.36 + (i * w * 0.72) / 6, y, 0.0035, M);
    const n = 5; for (let i = 0; i < n; i++) { const g = box(w - 0.02, 0.0024, 0.013, 0.001, 2).rotateX(0.32); b.add('hard', g, x - 0.004, y + ((i - (n - 1) / 2) * (h - 0.008)) / n, 0.0075, M); }
    b.add('hard', box(0.02, 0.0075, 0.007, 0.002), x - 0.004, y, 0.0145, M); for (let i = -3; i <= 3; i++) b.add('white', box(0.0009, 0.0052, 0.001, 0.0003, 1), x - 0.004 + i * 0.0024, y, 0.0181, M);
    b.add('black', new THREE.CylinderGeometry(0.0085, 0.0085, 0.006, 22).rotateZ(Math.PI / 2), x + w / 2 - 0.0075, y, 0.0025, M); for (let i = -2; i <= 2; i++) b.add('hard', box(0.0064, 0.0011, 0.001, 0.0004, 1), x + w / 2 - 0.0075, y + i * 0.0029, 0.011 - Math.abs(i) * 0.0009, M);
  }

  /** Полка под стеклом, козырёк приборов, панель пассажира с бардачком, накладка под рулём */
  private dash(b: Build<M30>) {
    const W = 0.64;
    b.add('soft', surf(150, 26, (u, v) => { const x = lerp(-W, W, u), g = glassZ(x) - 0.018, f = edgeZ(x); const p: P2[] = [[g, 0.936], [lerp(g, f, 0.35), 0.938], [lerp(g, f, 0.72), 0.937], [f + 0.022, 0.934], [f + 0.007, 0.929], [f, 0.918], [f + 0.003, 0.904], [f + 0.02, 0.898]], i = Math.min(6, Math.floor(v * 7)), t = v * 7 - i; return [x, lerp(p[i][1], p[i + 1][1], t), lerp(p[i][0], p[i + 1][0], t)]; }, 15));
    b.add('rubber', tube(Array.from({ length: 41 }, (_, i): P3 => { const x = lerp(-0.638, 0.638, i / 40); return [x, 0.939, glassZ(x) - 0.017]; }), 0.006, 120));
    // Щели обдува стекла
    for (const s of [-1, 1]) b.add('dark', surf(30, 2, (u, v) => { const x = s * lerp(0.08, 0.5, u); return [x, 0.9392, glassZ(x) - 0.052 - v * 0.012]; }));
    // Козырёк: одна арка протянута от щитка к водителю, загнута наружу и сходит на полку
    const arch = spline([[-0.216, -0.16], [-0.2, -0.075], [-0.186, -0.026], [-0.14, -0.004], [0, 0.003], [0.14, -0.004], [0.186, -0.026], [0.2, -0.075], [0.216, -0.16]], 0.5), AU = Array.from({ length: 65 }, (_, i) => arch(i / 64));
    const row = new THREE.CatmullRomCurve3([[0.606, 0.2, 0.949], [0.53, 0.202, 0.952], [0.503, 0.204, 0.955], [0.494, 0.209, 0.962], [0.498, 0.215, 0.971], [0.517, 0.22, 0.978], [0.6, 0.223, 0.982], [0.7, 0.215, 0.968], [0.79, 0.19, 0.944], [0.85, 0.16, 0.918]].map((p) => new THREE.Vector3(...p)), false, 'centripetal'), P = new THREE.Vector3();
    b.add('soft', surf(64, 60, (u, v) => { row.getPoint(v, P); const a = AU[Math.round(u * 64)], y = P.z + a[1] * lerp(1, 0.75, clamp((P.x - 0.6) / 0.2, 0, 1)); return [DX - (a[0] * P.y) / 0.2, y, P.x + 0.3 * clamp((0.6 - P.x) / 0.08, 0, 1) * -a[1]]; }, 15));
    // Пассажир: грань с выемкой-полкой и крышка бардачка
    const pas = (x: number) => { const f = edgeZ(x); return spline([[f + 0.004, 0.908], [f - 0.002, 0.88], [f + 0.004, 0.852], [f + 0.03, 0.832], [f + 0.036, 0.815], [f + 0.012, 0.8], [f + 0.008, 0.78], [f + 0.026, 0.7], [f + 0.05, 0.655], [f + 0.1, 0.62]], 0.5); };
    b.add('soft', surf(48, 40, (u, v) => { const x = lerp(-0.64, -0.12, u), [z, y] = pas(x)(v); return [x, y, z]; }, 15));
    const on = (x: number, y: number): P3 => { const f = edgeZ(x); return [x, y, f + 0.0055 + (0.782 - y) * 0.21]; }, lid = rrect(0.4, 0.095, 0.012).map(([a, c]) => on(-0.385 + a, 0.737 + c)); b.add('dark', tube(lid, 0.0014, 200, true)); b.add('black', box(0.07, 0.016, 0.012, 0.004), ...on(-0.385, 0.772));
    // Щиток водителя: глухая стенка вокруг приборов, накладка для коленей
    b.add('dark', surf(64, 2, (u, v) => { const a = AU[Math.round(u * 64)], y = lerp(0.952 + a[1], 0.77, v); return [DX - a[0] * 1.02, y, 0.605 - (0.955 - y) * 0.2]; }, 4));
    const knee = spline([[0.585, 0.802], [0.548, 0.797], [0.538, 0.782], [0.54, 0.74], [0.56, 0.69], [0.62, 0.64]], 0.5); b.add('hard', surf(40, 20, (u, v) => { const [z, y] = knee(v); return [lerp(0.12, 0.64, u), y, z]; }, 9));
    // Крайний блок у двери: сопло и круглая ручка света под ним
    const L = PANEL(0.597, 0.87, 0.552, 0.12, -0.05); b.add('hard', box(0.084, 0.13, 0.09, 0.008), 0, -0.012, -0.0452, L); this.vent(b, L, 0, 0.02, 0.07, 0.046);
    b.add('black', cyl(0.0125, 0.014, 0.014), 0.012, -0.036, 0.006, L); b.add('white', box(0.0012, 0.008, 0.001, 0.0004), 0.012, -0.032, 0.0133, L); b.add('dark', new THREE.TorusGeometry(0.0155, 0.0012, 8, 30), 0.012, -0.036, 0.0005, L);
  }

  private cluster(face: THREE.Group) {
    const b = new Build<M30>(mats!); b.add('face', new THREE.ExtrudeGeometry(new THREE.Shape(rrect(0.392, 0.142, 0.02).map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.006, bevelEnabled: false }), 0, 0, 0.0005);
    const D = (n: string, x: number, y: number, r: number, t: THREE.Texture, lo: number, hi: number) => this.dial(face, b, n, x, y, r, t, lo, hi, 'black', 'black');
    // Одометры нарисованы прямо на шкалах, как на настоящем щитке
    const odo = (t: THREE.CanvasTexture, rows: [string, number][]) => { const c = (t.image as HTMLCanvasElement).getContext('2d')!; c.setTransform(1, 0, 0, 1, 256, 256); c.textAlign = 'center'; c.textBaseline = 'middle'; for (const [s, y] of rows) { const w = s.length * 21 + 8; c.fillStyle = '#000'; c.fillRect(-w / 2, y - 17, w, 34); c.strokeStyle = '#3a3b3d'; c.strokeRect(-w / 2, y - 17, w, 34); c.font = '600 27px Consolas, monospace'; [...s].forEach((d, i) => { c.fillStyle = '#f3efe2'; c.fillText(d, -w / 2 + 14.5 + i * 21, y + 1); }); } t.needsUpdate = true; return t; };
    D('speed', -0.066, 0.0085, 0.0565, odo(dialFace(512, { min: 0, max: 320, step: 40, minor: 10, label: '', unit: 'km/h', big: true }), [['001726', -62], ['019.8', 72]]), 0, 320);
    D('tach', 0.066, 0.0085, 0.0565, dialFace(512, { min: 0, max: 8, step: 1, minor: 0.25, label: '1/min', unit: '× 1000', red: 6.5, big: true }), 0, 8);
    const ends = (a: string, z: string) => (v: number) => (v === 0 ? a : v === 1 ? z : '');
    D('nitro', -0.158, -0.0105, 0.029, dialFace(256, { min: 0, max: 1, step: 0.5, minor: 0.25, label: 'NITRO', fmt: ends('0', '1'), big: false }), 0, 1);
    D('temp', 0.158, -0.0105, 0.029, dialFace(256, { min: 0, max: 1, step: 0.5, minor: 0.25, label: 'TEMP', red: 0.78, fmt: ends('C', 'H'), big: false }), 0, 1);
    // Между шкалами: окошко передачи и лампы
    const gm = new THREE.MeshStandardMaterial({ map: this.gearT, emissiveMap: this.gearT, emissive: 0xffffff, emissiveIntensity: 1.1, roughness: 0.4 }); this.own.push(gm); const g = new THREE.Mesh(new THREE.PlaneGeometry(0.0155, 0.0194), gm); g.position.set(0, -0.033, 0.0074); face.add(g); b.add('black', frame(0.0165, 0.0204, 0.002, 0.0009), 0, -0.033, 0.0074);
    for (const [n, x, y, col] of [['brake', 0, 0.036, 0xff2412], ['boost', 0, 0.05, 0x2fb4ff], ['engine', 0, -0.015, 0xffa114]] as const) { const m = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0, roughness: 0.3 }); m.color.multiplyScalar(0.16); this.lamps[n] = m; const o = new THREE.Mesh(box(0.011, 0.0055, 0.002, 0.001), m); o.position.set(x, y, 0.0075); face.add(o); }
    b.into(face);
    // Нижняя полоска: указатель обслуживания и ряд контрольных значков
    this.print(CLUSTER, 0.32, 0.0145, 0, -0.0605, 0.0078, 1024, 0.7, (c, w, h) => { c.fillStyle = '#060607'; c.fillRect(0, 0, w, h); c.strokeStyle = '#3c3d40'; c.lineWidth = 3; c.strokeRect(1, 1, w - 2, h - 2); ['#35c24a', '#35c24a', '#35c24a', '#35c24a', '#35c24a', '#d8b51e', '#d8321e'].forEach((q, i) => { c.fillStyle = q; c.globalAlpha = i < 5 ? 1 : 0.35; c.fillRect(400 + i * 21, 15, 16, 17); }); c.globalAlpha = 1; c.font = '700 21px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; ([['OIL', 590, '#8c2a1a'], ['BRAKE', 668, '#8c2a1a'], ['LAMP', 752, '#84620e'], ['ABS', 828, '#84620e'], ['SRV', 90, '#c9c2ae'], ['OK', 160, '#35c24a']] as const).forEach(([s, x, q]) => { c.fillStyle = q; c.fillText(s, x, h / 2 + 1); }); });
  }

  /** Центр, развёрнутый к водителю: два сопла, кнопки, магнитола, бортовой компьютер, печка */
  private stack(b: Build<M30>) {
    const S = STACK, put = (m: M30, g: THREE.BufferGeometry, x: number, y: number, z = 0) => b.add(m, g, x, y, z, S);
    put('hard', box(0.278, 0.245, 0.17, 0.012, 5), 0, -0.012, -0.085); put('face', box(0.258, 0.142, 0.003, 0.003), 0, -0.05, 0.0006);
    this.vent(b, S, -0.0645, 0.066, 0.118, 0.05); this.vent(b, S, 0.0645, 0.066, 0.118, 0.05);
    // Ряд клавиш: противотуманки, аварийка, обогрев
    for (let i = 0; i < 5; i++) { put(i === 1 ? 'red' : 'black', box(0.03, 0.0135, 0.008, 0.002), -0.104 + i * 0.0345, 0.0105, 0.0035); }
    // Магнитола: корпус, щель кассеты, клавиши, две ручки
    put('black', box(0.17, 0.05, 0.007, 0.002), -0.04, -0.0265, 0.0015); put('dark', box(0.094, 0.011, 0.002, 0.001), -0.036, -0.0165, 0.0046); put('chrome', box(0.096, 0.0011, 0.001, 0.0004), -0.036, -0.0232, 0.0053);
    for (let i = 0; i < 6; i++) put('hard', box(0.0132, 0.0062, 0.004, 0.0012), -0.0755 + i * 0.0158, -0.0432, 0.0052);
    for (const x of [-0.112, 0.032]) { put('chrome', cyl(0.0098, 0.0104, 0.003), x, -0.031, 0.005); put('black', cyl(0.0082, 0.009, 0.013), x, -0.031, 0.0085); put('white', box(0.0009, 0.005, 0.0008, 0.0003), x, -0.0275, 0.0153); }
    // Бортовой компьютер: окошко и поле кнопок
    put('black', box(0.076, 0.074, 0.007, 0.002), 0.087, -0.0145, 0.0015); for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) put('hard', box(0.0135, 0.0082, 0.004, 0.0012), 0.0622 + k * 0.0166, -0.0135 - r * 0.0107, 0.0052);
    // Печка: температура с красным ободком, два движка, вентилятор
    put('red', new THREE.TorusGeometry(0.0168, 0.0018, 10, 44), -0.1, -0.084, 0.0035); put('black', cyl(0.0132, 0.0152, 0.015), -0.1, -0.084, 0.0085); put('white', box(0.0012, 0.008, 0.0008, 0.0003), -0.1, -0.0785, 0.0163);
    put('black', box(0.11, 0.045, 0.006, 0.002), -0.018, -0.084, 0.0015); for (const [y, x] of [[-0.0725, -0.036], [-0.0845, 0.012], [-0.0965, -0.012]]) { put('dark', box(0.076, 0.0026, 0.001, 0.0004), -0.012, y, 0.0048); put('hard', box(0.0065, 0.0095, 0.011, 0.0018), x, y, 0.0085); put('white', box(0.0011, 0.0068, 0.0008, 0.0003), x, y, 0.0142); }
    put('black', cyl(0.0175, 0.0195, 0.007), 0.087, -0.08, 0.0035); put('hard', box(0.0065, 0.032, 0.013, 0.003).rotateZ(-0.6), 0.087, -0.08, 0.0115); put('white', box(0.0012, 0.009, 0.0008, 0.0003).rotateZ(-0.6), 0.0922, -0.0724, 0.0184);
    // Все надписи и подсветка одной картинкой поверх клавиш
    this.print(S, 0.258, 0.142, 0, -0.05, 0.0078, 1548, 0.75, (c) => {
      const X = (x: number) => (x + 0.129) * 6000, Y = (y: number) => (0.021 - y) * 6000; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 4; c.lineCap = 'round'; c.lineJoin = 'round';
      const tri = (x: number, y: number, r: number) => { c.beginPath(); for (let i = 0; i < 3; i++) c.lineTo(x + Math.sin(i * 2.094) * r, y - Math.cos(i * 2.094) * r); c.closePath(); c.stroke(); }, y0 = Y(0.0105);
      c.strokeStyle = '#ffe9e2'; tri(X(-0.0695), y0 + 6, 28); tri(X(-0.0695), y0 + 6, 13); c.strokeStyle = '#d9d6c8';
      for (const i of [0, 3]) { const x = X(-0.104 + i * 0.0345); c.beginPath(); c.arc(x - 8, y0, 17, -Math.PI / 2, Math.PI / 2, i === 3); c.closePath(); c.stroke(); for (let k = -1; k < 2; k++) { c.beginPath(); c.moveTo(x + (i ? -34 : 20), y0 + k * 11 - 4); c.lineTo(x + (i ? -54 : 42), y0 + k * 11 + 4); c.stroke(); } }
      c.strokeRect(X(-0.035) - 32, y0 - 19, 64, 38); for (let k = -1; k < 2; k++) { c.beginPath(); for (let j = 0; j <= 10; j++) c.lineTo(X(-0.035) + k * 16 + Math.sin(j * 0.9) * 4, y0 + 12 - j * 2.4); c.stroke(); } c.beginPath(); c.arc(X(0.034), y0, 15, 0, 7); c.moveTo(X(0.034), y0 - 24); c.lineTo(X(0.034), y0 + 24); c.stroke();
      // магнитола
      c.fillStyle = '#ff9a2a'; c.font = '700 38px Consolas, monospace'; c.fillText('FM  101.2', X(-0.036), Y(-0.0325)); c.fillStyle = '#c9c6ba'; c.font = '600 20px Arial, sans-serif'; for (let i = 0; i < 6; i++) c.fillText(String(i + 1), X(-0.0755 + i * 0.0158), Y(-0.0432)); c.fillText('VOL', X(-0.112), Y(-0.0462)); c.fillText('TUNE', X(0.032), Y(-0.0462)); c.font = '700 17px Arial, sans-serif'; c.fillText('STEREO CASSETTE', X(-0.036), Y(-0.008));
      // компьютер
      c.fillStyle = '#1c0403'; c.fillRect(X(0.0555), Y(0.0175), 378, 120); c.fillStyle = '#ff3a1c'; c.font = '700 84px Consolas, monospace'; c.fillText('26.0°C', X(0.087), Y(0.007)); c.fillStyle = '#c9c6ba'; c.font = '600 19px Arial, sans-serif'; ['1', '2', '3', 'h', '4', '5', '6', 'km', '7', '8', '9', '°C', '0', 'S/R', 'L', 'OK'].forEach((s, i) => c.fillText(s, X(0.0622 + (i % 4) * 0.0166), Y(-0.0135 - Math.floor(i / 4) * 0.0107)));
      // печка
      c.fillStyle = '#c9c6ba'; c.font = '600 22px Arial, sans-serif'; [0, 1, 2, 3, 4].forEach((i) => { const a = -2.2 + i * 1.1; c.fillText(String(i), X(0.087 + Math.sin(a) * 0.0245), Y(-0.08 + Math.cos(a) * 0.0225)); }); for (const y of [-0.0725, -0.0845, -0.0965]) { c.beginPath(); c.moveTo(X(-0.0665), Y(y) + 9); c.lineTo(X(-0.0665), Y(y) - 9); c.lineTo(X(-0.0665) - 7, Y(y) - 1); c.moveTo(X(-0.0665), Y(y) - 9); c.lineTo(X(-0.0665) + 7, Y(y) - 1); c.stroke(); c.beginPath(); c.arc(X(0.032), Y(y), 6, 0, 7); c.fill(); }
    });
  }

  /** Руль: толстый обод, широкая подушка, четыре спицы с клавишами сигнала */
  private steering() {
    const R = 0.19, w = this.wheel, b = new Build<M30>(mats!); w.applyMatrix4(WHEEL);
    b.add('rim', surf(120, 18, (u, v) => { const a = u * Math.PI * 2, f = v * Math.PI * 2, r = 0.0142 + 0.0007 * Math.cos(f * 2), q = R + Math.cos(f) * r; return [Math.cos(a) * q, Math.sin(a) * q, Math.sin(f) * r * 1.08]; }, 19)); b.add('dark', new THREE.TorusGeometry(R - 0.0143, 0.0007, 6, 120), 0, 0, -0.003);
    // Подушка: скруглённая трапеция, шире вверху
    const hub = (k: number, h: number, z: number, m: M30) => b.add(m, surf(80, 18, (u, v) => { const a = u * Math.PI * 2, n = 4.2, c = Math.cos(a), s = Math.sin(a), l = (Math.abs(c) ** n + Math.abs(s) ** n) ** (-1 / n), t = Math.min(1, v * 1.0), y = s * l * h * t; return [c * l * (k + 0.1 * y) * t, y, z + 0.026 * (1 - t ** 9) + 0.004 * (1 - t * t)]; }, 19));
    hub(0.082, 0.062, 0, 'rim'); b.add('black', cyl(0.062, 0.05, 0.03, 40), 0, 0, -0.012);
    b.add('dark', new THREE.TorusGeometry(0.0205, 0.0009, 8, 48), 0, 0.002, 0.0302); b.add('black', cyl(0.0185, 0.0198, 0.003, 44), 0, 0.002, 0.0308); b.add('chrome', new THREE.TorusGeometry(0.0182, 0.0009, 8, 48), 0, 0.002, 0.0322);
    // Спицы вытекают из углов подушки и расширяются к ободу
    for (const s of [-1, 1]) for (const up of [1, -1]) {
      const A = up > 0 ? [0.066, 0.031] : [0.058, -0.04], e = up > 0 ? 0.2 : -0.72, B = [Math.cos(e) * (R - 0.003), Math.sin(e) * (R - 0.003)], dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy), nx = -dy / l, ny = dx / l, half = (t: number) => lerp(0.026, 0.0175, clamp(t / 0.55, 0, 1)) + 0.017 * clamp((t - 0.62) / 0.38, 0, 1) ** 2;
      const at = (t: number, q: number, lift = 0): P3 => [s * (A[0] + dx * t + nx * q), A[1] + dy * t + ny * q, lerp(0.017, 0.002, t ** 0.8) + lift];
      for (const f of [1, -1]) b.add('rim', surf(20, 12, (t, v) => { const q = v * 2 - 1; return at(t, q * half(t), f * 0.0075 * (1 - Math.abs(q) ** 4)); }, 19));
      const mx = at(0.47, 0, 0.0082), ang = Math.atan2(dy, s * dx), T = new THREE.Matrix4().makeRotationY(s * 0.12).multiply(new THREE.Matrix4().makeRotationZ(ang)).setPosition(...mx); b.add('black', box(0.036, 0.0185, 0.005, 0.002), 0, 0, 0, T); for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) b.add('hard', box(0.0028, 0.0034, 0.0014, 0.0004, 1), -0.0138 + i * 0.0046, -0.0052 + j * 0.0052, 0.0028, T);
    }
    b.into(w); this.group.add(w);
    // Кожух колонки и плоские подрулевые рычаги со значками
    const c = new Build<M30>(mats!); c.add('hard', box(0.092, 0.084, 0.17, 0.022, 5), 0, -0.008, -0.125, WHEEL);
    for (const s of [-1, 1]) { c.add('black', box(0.115, 0.017, 0.0085, 0.004).rotateZ(s * 0.05), s * 0.1, 0.004, -0.05, WHEEL); c.add('black', box(0.036, 0.0225, 0.0095, 0.0045).rotateZ(s * 0.05), s * 0.152, 0.0066, -0.05, WHEEL); }
    c.into(this.group); this.print(WHEEL, 0.34, 0.02, 0, 0.0066, -0.0448, 1360, 0.5, (g, w0, h) => { g.strokeStyle = '#dcd9cc'; g.lineWidth = 4; for (const x of [-0.156, 0.156]) { const X = (x + 0.17) * 4000; g.beginPath(); if (x < 0) { g.arc(X + 4, h / 2, 14, Math.PI / 2, -Math.PI / 2); g.closePath(); for (let i = -1; i < 2; i++) { g.moveTo(X + 14, h / 2 + i * 10); g.lineTo(X + 34, h / 2 + i * 10); } } else { g.arc(X, h / 2 + 22, 34, -2.5, -0.64); g.moveTo(X, h / 2 + 14); g.lineTo(X + 14, h / 2 - 12); } g.stroke(); } });
  }

  /** Низ консоли: карман, пепельница, рычаг в кожаном чехле, ручник, пол */
  private console(b: Build<M30>) {
    // Щёки консоли сужаются от панели к тоннелю
    for (const s of [-1, 1]) b.add('hard', surf(20, 8, (u, v) => { const z = lerp(0.56, -0.1, u), t = lerp(0.7, 0.5, clamp(u * 1.5, 0, 1) ** 0.75); return [s * lerp(0.128, 0.088, Math.min(1, u * 1.4)), lerp(t, 0.3, v), z]; }, 9));
    b.add('hard', surf(20, 24, (u, v) => { const z = lerp(0.56, -0.1, v), w = lerp(0.128, 0.088, Math.min(1, v * 1.4)); return [lerp(-w, w, u), lerp(0.7, 0.5, clamp(v * 1.5, 0, 1) ** 0.75) - 0.012 * (1 - Math.abs(2 * u - 1) ** 8), z]; }, 9));
    const T = (y: number, z: number, sl: number) => new THREE.Matrix4().makeRotationX(-sl).setPosition(0, y, z);
    b.add('black', box(0.13, 0.012, 0.05, 0.004), 0, 0, 0, T(0.603, 0.4, 0.5)); b.add('hard', box(0.05, 0.005, 0.007, 0.002), 0, 0.008, -0.012, T(0.603, 0.4, 0.5));
    b.add('hard', surf(24, 40, (u, v) => { const a = v * Math.PI, k = lerp(-0.1, -0.75, u); return [Math.cos(a) * 0.09, 0.44 + 0.055 * Math.sin(a) ** 0.35, k]; }, 9));
    b.add('carpet', surf(4, 4, (u, v) => [lerp(-0.64, 0.64, u), 0.262, lerp(-0.6, 0.6, v)], 5)); b.add('carpet', surf(4, 4, (u, v) => [lerp(-0.64, 0.64, u), lerp(0.262, 0.68, v), lerp(0.58, 0.74, v)], 5));
    // Рычаг: чехол гармошкой со складками, круглая рукоять со схемой
    const s = this.shifter, q = new Build<M30>(mats!); s.position.set(0, 0.545, 0.245); b.add('black', frame(0.12, 0.135, 0.02, 0.004).rotateX(-Math.PI / 2), 0, 0, 0, T(0.545, 0.245, 0.38));
    q.add('rim', surf(60, 30, (u, v) => { const a = u * Math.PI * 2, r = lerp(0.057, 0.0125, v ** 0.62) + 0.0035 * Math.sin(v * 24 + Math.sin(a * 2) * 1.6) * (1 - v) + 0.002 * Math.sin(a * 5 + v * 7) * (1 - v); const n = lerp(5, 2, Math.min(1, v * 2)), c = Math.cos(a), d = Math.sin(a), l = (Math.abs(c) ** n + Math.abs(d) ** n) ** (-1 / n); return [c * l * r, v * 0.105 - 0.4 * d * l * r * (1 - v) * -1, d * l * r]; }, 9));
    q.add('chrome', new THREE.CylinderGeometry(0.005, 0.006, 0.05, 14), 0, 0.12, 0); q.add('rim', new THREE.LatheGeometry(([[0.0105, 0], [0.0135, 0.012], [0.0155, 0.032], [0.0205, 0.05], [0.0215, 0.062], [0.0185, 0.0705], [0.008, 0.074], [0, 0.0742]] as P2[]).map(([x, y]) => new THREE.Vector2(x, y)), 36), 0, 0.128, 0); q.into(s); this.group.add(s);
    const t = canvas(128, 128, (c) => { c.strokeStyle = c.fillStyle = '#e8e6dc'; c.lineWidth = 4; c.beginPath(); for (const x of [34, 64, 94]) { c.moveTo(x, 40); c.lineTo(x, 88); } c.moveTo(34, 64); c.lineTo(94, 64); c.stroke(); c.font = '700 22px Arial, sans-serif'; c.textAlign = 'center'; ['1', '3', '5'].forEach((d, i) => c.fillText(d, 34 + i * 30, 32)); ['2', '4', 'R'].forEach((d, i) => c.fillText(d, 34 + i * 30, 112)); }), km = new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.5 }); this.own.push(km); const cap = new THREE.Mesh(new THREE.CircleGeometry(0.0165, 28).rotateX(-Math.PI / 2).rotateY(Math.PI), km); cap.position.y = 0.2032; s.add(cap);
    const h = this.handle, k = new Build<M30>(mats!); h.position.set(0, 0.505, -0.3); k.add('hard', box(0.026, 0.03, 0.2, 0.011, 5), 0, 0.012, 0.09); k.add('black', cyl(0.006, 0.006, 0.014, 14), 0, 0.016, 0.194); k.into(h); this.group.add(h);
  }

  /** Спортивные сиденья: клетчатая середина, гладкие валики по бокам, подголовник */
  private seats(b: Build<M30>) {
    const seat = spline([[0.17, 0.33], [0.19, 0.42], [0.15, 0.468], [0, 0.45], [-0.2, 0.425], [-0.36, 0.42]], 0.5), back = spline([[-0.35, 0.41], [-0.41, 0.6], [-0.465, 0.8], [-0.5, 0.96], [-0.53, 1], [-0.57, 0.98], [-0.56, 0.8], [-0.5, 0.41]], 0.5);
    for (const x of [DX, -DX]) for (const [m, a, c] of [['cloth', -0.62, 0.62], ['rim', -1, -0.62], ['rim', 0.62, 1]] as const) {
      const W = 0.235, bulge = (s: number) => (Math.abs(s) <= 0.6201 ? 0.004 * Math.abs(Math.cos(s * 7.6)) : 0.05 * Math.sin(((Math.abs(s) - 0.62) / 0.38) * Math.PI) ** 0.8);
      b.add(m, surf(20, 24, (u, v) => { const s = lerp(a, c, u), [z, y] = seat(v); return [x + s * W, y + bulge(s) - 0.05 * Math.abs(s) ** 9, z]; }, 9)); b.add(m, surf(20, 34, (u, v) => { const s = lerp(a, c, u), [z, y] = back(v); return [x + s * W * (1 - 0.14 * clamp((y - 0.7) / 0.3, 0, 1)), y, z + (v < 0.55 ? bulge(s) : -0.01)]; }, 9));
    }
    for (const x of [DX, -DX]) { b.add('cloth', box(0.24, 0.13, 0.075, 0.03, 5), x, 1.075, -0.56); for (const s of [-1, 1]) b.add('chrome', new THREE.CylinderGeometry(0.005, 0.005, 0.07, 10), x + s * 0.055, 1.01, -0.55); }
  }

  /** Дверь изнутри: мягкий верх, тканевая вставка, наклонная ручка-подлокотник, утопленный замок */
  private door(s: number) {
    const g = new THREE.Group(), b = new Build<M30>(mats!), z0 = -0.42, z1 = 0.497, X = (y: number) => 0.632 - 0.012 * bell(y, 0.6, 0.02, 0.09);
    const pr = spline([[0.697, 0.912], [0.668, 0.92], [0.641, 0.913], [0.629, 0.893], [0.6285, 0.862], [0.6305, 0.846]], 0.5); b.add('soft', surf(40, 18, (u, v) => { const [x, y] = pr(v); return [s * x, y, lerp(z0, z1, u)]; }, 15)); b.add('rubber', tube([[s * 0.696, 0.917, z0], [s * 0.694, 0.917, 0], [s * 0.69, 0.917, z1]], 0.005, 20));
    b.add('hard', surf(30, 30, (u, v) => { const y = lerp(0.86, 0.3, v); return [s * X(y), y, lerp(z0, z1, u)]; }, 9));
    // Вставка чуть выпуклая, по краю кант
    const line: P3[] = [[0, 0.822, 0.45], [0, 0.822, -0.38], [0, 0.56, -0.38], [0, 0.56, 0.3], [0, 0.64, 0.42]]; b.add('cloth', surf(30, 16, (u, v) => { const y = lerp(0.822, 0.56, v), z = lerp(-0.38, lerp(0.45, 0.3, clamp((v - 0.45) / 0.55, 0, 1)), u), e = Math.min(1, 14 * Math.min(u, 1 - u, v, 1 - v)); return [s * (X(y) + 0.002 - 0.007 * e), y, z]; }, 9));
    b.add('dark', new THREE.TubeGeometry(line.reduce((c, p, i) => { const q = line[(i + 1) % line.length]; c.add(new THREE.LineCurve3(new THREE.Vector3(s * (X(p[1]) - 0.001), p[1], p[2]), new THREE.Vector3(s * (X(q[1]) - 0.001), q[1], q[2]))); return c; }, new THREE.CurvePath<THREE.Vector3>()), 160, 0.0016, 6));
    // Ручка: от замка вниз и назад, переходит в подлокотник
    b.add('black', surf(50, 14, (u, v) => { const c = GRIP.getPoint(u), t = GRIP.getTangent(u), a = v * Math.PI * 2, r = 0.0135 + 0.007 * clamp((u - 0.45) / 0.3, 0, 1); return [s * (c.x + Math.cos(a) * r * 0.85), c.y + Math.sin(a) * r * -t.z, c.z + Math.sin(a) * r * t.y]; }, 9));
    b.add('black', box(0.012, 0.062, 0.088, 0.005, 4), s * 0.631, 0.782, 0.335); b.add('dark', new THREE.SphereGeometry(0.03, 24, 14).scale(0.12, 0.72, 1.05), s * 0.6262, 0.782, 0.335); b.add('hard', box(0.007, 0.018, 0.045, 0.003), s * 0.622, 0.782, 0.332);
    b.add('black', new THREE.CylinderGeometry(0.004, 0.0045, 0.022, 14), s * 0.668, 0.929, -0.33); // кнопка замка
    b.add('hard', new THREE.TorusGeometry(0.062, 0.003, 8, 40).rotateY(Math.PI / 2), s * 0.628, 0.45, 0.36); b.add('dark', new THREE.CylinderGeometry(0.061, 0.061, 0.004, 36).rotateZ(Math.PI / 2), s * 0.63, 0.45, 0.36);
    b.into(g); this.group.add(g); this.doors.push(g);
    // Боковина перед дверью, под торпедо
    const k = new Build<M30>(mats!); k.add('hard', surf(6, 10, (u, v) => [s * 0.6385, lerp(0.93, 0.28, v), lerp(0.5, 0.74, u)], 9)); k.add('rubber', tube([[s * 0.637, 0.915, 0.4985], [s * 0.637, 0.3, 0.4985]], 0.005, 6)); k.add('rubber', surf(4, 4, (u, v) => [s * lerp(0.634, 0.722, u), 0.917 + 0.006 * u, lerp(0.49, 0.77, v)])); k.into(this.group);
  }

  /** Потолок, стойки, козырьки, плафон, ручки, зеркало */
  private roof(b: Build<M30>) {
    const W = 0.528, back = -1.05, g = surf(36, 70, (u, v) => { const x = lerp(-W, W, u), z = lerp(roofZ(x), back, v); return [x, roofY(x, z), z]; }, 9), p = g.attributes.position, uv1 = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { g.attributes.uv.setXY(i, p.getX(i) * 5, p.getZ(i) * 5); uv1.set([p.getX(i) / W / 2 + 0.5, (0.39 - p.getZ(i)) / (0.39 - back)], i * 2); } g.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2)); const m = new THREE.Mesh(g, mats!.liner); m.receiveShadow = true; m.name = 'liner'; this.group.add(m);
    // Кромка над стеклом и чёрный уплотнитель над дверями
    b.add('grey', tube(Array.from({ length: 41 }, (_, i): P3 => { const x = lerp(-0.515, 0.515, i / 40), z = roofZ(x) - 0.006; return [x, roofY(x, z) - 0.001, z]; }), 0.0085, 100));
    for (const s of [1, -1]) { b.add('grey', tube(Array.from({ length: 24 }, (_, i): P3 => { const z = lerp(0.27, -0.95, i / 23); return [s * 0.522, roofY(0.522, z) - 0.001, z]; }), 0.0095, 90)); b.add('rubber', tube(Array.from({ length: 24 }, (_, i): P3 => { const z = lerp(0.27, -0.95, i / 23); return [s * 0.538, roofY(0.538, z) - 0.006, z]; }), 0.0085, 90)); }
    // Передние стойки: гладкая накладка и резинка у стекла
    const V = (q: P3[]) => new THREE.CatmullRomCurve3(q.map((a) => new THREE.Vector3(...a)), false, 'centripetal'), F = V([[0.641, 0.925, 0.79], [0.633, 0.98, 0.705], [0.61, 1.04, 0.632], [0.592, 1.1, 0.572], [0.565, 1.16, 0.492], [0.54, 1.22, 0.418], [0.515, 1.268, 0.358], [0.5, 1.284, 0.325]]), B = V([[0.68, 0.925, 0.64], [0.663, 0.98, 0.598], [0.648, 1.04, 0.538], [0.62, 1.1, 0.468], [0.599, 1.16, 0.39], [0.573, 1.22, 0.316], [0.55, 1.268, 0.245], [0.535, 1.29, 0.2]]);
    const a = new THREE.Vector3(), c = new THREE.Vector3(), t = new THREE.Vector3(), n = new THREE.Vector3(), at = (s: number, u: number, v: number): P3 => { F.getPoint(u, a); B.getPoint(u, c); F.getTangent(u, t); n.subVectors(c, a).cross(t).normalize(); if (n.x > 0) n.negate(); a.lerp(c, v).addScaledVector(n, 0.004 + 0.011 * Math.max(0, 1 - Math.abs(2 * v - 1) ** 4)); return [s * a.x, a.y, a.z]; };
    for (const s of [1, -1]) { b.add('soft', surf(48, 16, (u, v) => at(s, u, v), 8)); b.add('rubber', tube(Array.from({ length: 20 }, (_, i) => at(s, i / 19, 0)), 0.0045, 60)); b.add('rubber', tube(Array.from({ length: 20 }, (_, i) => at(s, i / 19, 1)), 0.0065, 60)); }
    const tilt = (x: number, z: number, d = 0) => { const e = 0.02, q = new THREE.Vector3((roofY(x + e, z) - roofY(x - e, z)) / (2 * e), -1, (roofY(x, z + e) - roofY(x, z - e)) / (2 * e)).normalize(), X = new THREE.Vector3(1, 0, 0).addScaledVector(q, -q.x).normalize(); return new THREE.Matrix4().makeBasis(X, q, new THREE.Vector3().crossVectors(X, q)).setPosition(x, roofY(x, z) - d, z); };
    for (const s of [1, -1]) {
      const x = s * 0.275, T = tilt(x, 0.285, 0.012), w = 0.31, d = 0.13; // козырёк лежит у самого стекла
      b.add('grey', new THREE.ExtrudeGeometry(new THREE.Shape(rrect(w, d, 0.024).map(([q, r]) => new THREE.Vector2(q, r))), { depth: 0.006, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 4 }).rotateX(Math.PI / 2), 0, 0.006, 0, T, 14);
      const f = rrect(w - 0.014, d - 0.014, 0.018), cp = new THREE.CurvePath<THREE.Vector3>(); f.forEach(([q, , ], i) => { const r = f[(i + 1) % f.length]; cp.add(new THREE.LineCurve3(new THREE.Vector3(q, 0.0101, f[i][1]), new THREE.Vector3(r[0], 0.0101, r[1]))); }); b.add('thread', new THREE.TubeGeometry(cp, 200, 0.0009, 5, true), 0, 0, 0, T);
      b.add('black', new THREE.CylinderGeometry(0.009, 0.011, 0.012, 20), s * 0.15, 0.002, -0.06, T); b.add('black', box(0.014, 0.012, 0.016, 0.004), -s * 0.15, 0.002, -0.06, T);
    }
    // Плафон с клавишей у зеркала
    const Q = tilt(0, 0.2, 0.004); b.add('black', box(0.074, 0.012, 0.05, 0.005), 0, 0.002, 0, Q); b.add('lens', box(0.044, 0.006, 0.038, 0.003), -0.01, 0.0072, 0, Q); b.add('hard', box(0.012, 0.007, 0.022, 0.002), 0.025, 0.0078, 0, Q);
    // Ручки над дверями
    for (const s of [1, -1]) { const H = (z: number, d: number): P3 => [s * 0.5, roofY(0.5, z) - d, z]; b.add('black', tube([H(-0.02, 0.004), H(-0.035, 0.03), H(-0.1, 0.036), H(-0.165, 0.03), H(-0.18, 0.004)], 0.0068, 40)); for (const z of [-0.02, -0.18]) b.add('black', box(0.022, 0.012, 0.026, 0.004), ...H(z, 0.004)); }
    // Зеркало на ножке
    const y = 1.232, z = 0.335, T = TILT(0.09, 0, y, z); b.add('black', box(0.236, 0.066, 0.024, 0.0115, 5), 0, 0, 0, T); const o = new THREE.Mesh(new THREE.PlaneGeometry(0.216, 0.049).translate(0, 0, 0.0124).applyMatrix4(T), this.mirror); this.group.add(o); b.add('dark', frame(0.217, 0.05, 0.004, 0.0009), 0, 0, 0.0122, T);
    b.add('black', tube([[0, y, z + 0.01], [0, y + 0.03, z + 0.016], [0, y + 0.075, z + 0.012]], 0.0075, 16)); b.add('black', box(0.04, 0.008, 0.036, 0.0035), 0, roofY(0, z + 0.01) - 0.004, z + 0.01);
  }
}
const GRIP = new THREE.CatmullRomCurve3([[0.618, 0.8, 0.27], [0.592, 0.785, 0.262], [0.584, 0.74, 0.235], [0.586, 0.685, 0.19], [0.59, 0.655, 0.12], [0.592, 0.65, 0], [0.594, 0.65, -0.16], [0.61, 0.65, -0.2]].map((p) => new THREE.Vector3(...p)));
