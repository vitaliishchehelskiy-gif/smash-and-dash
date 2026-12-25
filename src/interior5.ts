import * as THREE from 'three';
import { Build, canvas, cyl, frame, herm, normalMap, rrect, spline, surf, tube, type CabinState, type P2, type P3 } from './interior.ts';
import { CLUSTER, PANEL, W, box, edgeZ, face, type M3, type Mats3, type Skin } from './interior3.ts';
import { Cabin4, type Arc } from './interior4.ts';
import { clamp, lerp } from './rng.ts';

// Салон Кометы: среднемоторное купе. Всё чёрное, зелёная строчка. Цифровая приборка под аркой в карбоне, экрана
// в центре нет, под соплами три круглые ручки климата, кнопки пуска и режимов прямо на руле.
const STACK = PANEL(0, 0.7, 0.533, 0.2);
/** Простёжка ромбами */
const quilt = (x: number, y: number) => { const d = (t: number) => Math.abs((((t % 1) + 1) % 1) - 0.5) * 2, a = 1 - d(x * 3 + y * 3), b = 1 - d(x * 3 - y * 3); return clamp(Math.min(1 - a, 1 - b) / 0.35, 0, 1) ** 0.6; };

let mats: Mats3 | null = null;
function makeMats(base: Mats3): Mats3 {
  const re = (k: M3, color: number, more: THREE.MeshStandardMaterialParameters = {}) => { const m = base[k].clone(); m.setValues(more); m.color.set(color); return m; };
  return { ...base, soft: re('soft', 0x26272a), seat: re('seat', 0x222225), hex: re('hex', 0x252528, { normalMap: normalMap(256, 5, quilt) }), thread: re('thread', 0x2f9e4f, { emissive: 0x0b2f16 }) };
}

export class Cabin5 extends Cabin4 {
  protected override palette(): Mats3 { return (mats ??= makeMats(super.palette())); }
  protected override skin(k: Skin): M3 { return k === 'insert' ? 'hide' : k === 'deck' ? 'hard' : k === 'middle' ? 'hex' : 'seat'; }

  /** В модели у зеркал нет стёкол: ставим свои на корпус, с чёрным бортиком */
  protected override mirrors(ears: (THREE.Object3D | undefined)[]) {
    const P: P2[] = [[-0.823, 0.859], [-0.823, 0.884], [-0.789, 0.911], [-0.732, 0.937], [-0.68, 0.937], [-0.65, 0.911], [-0.643, 0.884], [-0.643, 0.859], [-0.664, 0.829], [-0.748, 0.827], [-0.803, 0.839]], C: P2 = [-0.733, 0.882];
    for (const [i, o] of [ears[0], ears[1]].entries()) {
      if (!o?.parent) continue; const s = i ? -1 : 1, at = (k: number, z: number, d: number) => { const p = P[k % P.length], r = C[0] + (p[0] - C[0]) * z; return new THREE.Vector3(s * (-0.978 * r - 0.21 * d), C[1] + (p[1] - C[1]) * z, 0.21 * r - 0.978 * d); }, mid = at(0, 0, -0.8125), f: THREE.Vector3[] = [], rim: THREE.Vector3[] = [], uv: number[] = [];
      for (let k = 0; k < P.length; k++) { const a = at(k, 0.9, -0.8125), c = at(k + 1, 0.9, -0.8125); f.push(mid.clone(), ...(s > 0 ? [c, a] : [a, c])); for (const [z0, d0, z1, d1] of [[0.9, -0.8135, 1, -0.8135], [1, -0.8135, 0.98, -0.86]]) { const q = [at(k, z0, d0), at(k + 1, z0, d0), at(k + 1, z1, d1), at(k, z1, d1)]; rim.push(...(s > 0 ? [0, 1, 2, 0, 2, 3] : [2, 1, 0, 3, 2, 0]).map((j) => q[j])); } }
      const b = new THREE.Box3().setFromPoints(f), z = b.getSize(new THREE.Vector3()); for (const a of f) uv.push(0.5 - s * 0.27 - ((a.x - b.min.x) / z.x - 0.5) * 0.4, (a.y - b.min.y) / z.y);
      o.parent.updateWorldMatrix(true, true); const inv = new THREE.Matrix4().copy(o.matrixWorld).invert().multiply(o.parent.matrixWorld), add = (p: THREE.Vector3[], m: THREE.Material, t?: number[]) => { const g = new THREE.BufferGeometry().setFromPoints(p.map((a) => a.clone().applyMatrix4(inv))); if (t) g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2)); g.computeVertexNormals(); const e = new THREE.Mesh(g, m); o.add(e); this.side.push(e); };
      add(f, this.mirror, uv); add(rim, this.m.dark);
    }
  }

  override update(s: CabinState, dt: number) {
    super.update(s, dt); const d = this.group.userData.speed as { c: CanvasRenderingContext2D; t: THREE.CanvasTexture; v: number }, v = Math.round(Math.abs(s.kmh)); if (v === d.v) return;
    d.v = v; const c = d.c, w = 160, h = 96; c.fillStyle = '#050607'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 66px Arial, sans-serif'; c.fillText(String(v), w / 2, 36); c.fillStyle = '#9aa0a8'; c.font = '600 22px Arial, sans-serif'; c.fillText('km/h', w / 2, 82); d.t.needsUpdate = true;
  }

  /** Сопло: вертикальные ламели, рамка из карбона с тонким алюминиевым кантом; k — скос боков */
  private grille(b: Build<M3>, M: THREE.Matrix4, w: number, h: number, k: number, n: number) {
    const o = rrect(w, h, 0.011, 6), sk = (x: number, y: number): P2 => [x + k * y, y], ring = (i: number, f: number, z: number): P3 => { const p = o[i % o.length], [x, y] = sk(p[0] * (1 - (f * 0.018) / w), p[1] * (1 - (f * 0.018) / h)); return [x, y, z]; };
    b.add('carbon', surf(o.length, 6, (u, v) => ring(Math.round(u * o.length), v, 0.002 + 0.005 * Math.sin(v * Math.PI)), 48), 0, 0, 0, M); b.add('satin', tube(o.map((_, i) => ring(i, 1.05, 0.004)), 0.0011, 160, true), 0, 0, 0, M); b.add('satin', tube(o.map((_, i) => ring(i, -0.05, 0.0015)), 0.0009, 160, true), 0, 0, 0, M);
    b.add('dark', new THREE.ShapeGeometry(new THREE.Shape(o.map(([x, y]) => new THREE.Vector2(...sk(x * 0.96, y * 0.96))))), 0, 0, 0.0006, M); const H = h - 0.02, a = Math.atan(k);
    for (let i = 0; i < n; i++) { const x = ((i - (n - 1) / 2) * (w - 0.026)) / n; b.add('hard', box(0.0034, H / Math.cos(a), 0.013, 0.001, 2).rotateY(0.25).rotateZ(-a), x, 0, 0.005, M); b.add('satin', box(0.0009, H / Math.cos(a) - 0.002, 0.001, 0.0003, 1).rotateZ(-a), x, 0, 0.0116, M); }
  }

  /** Гладкая торпедо справа, арка вокруг водителя, высокие сопла по краям */
  protected override panels(b: Build<M3>) {
    const pas = (f: number) => spline([[f + 0.012, 0.814], [f + 0.004, 0.806], [f - 0.006, 0.775], [f - 0.012, 0.735], [f - 0.006, 0.712], [f + 0.012, 0.7], [f + 0.016, 0.69], [f + 0.022, 0.645], [f + 0.042, 0.592], [f + 0.075, 0.556], [f + 0.13, 0.532]], 0.5);
    b.add('soft', surf(50, 54, (u, v) => { const x = lerp(-W, -0.118, u), [z, y] = pas(edgeZ(x))(v); return [x, y, z]; }, 14));
    // Под кромкой алюминиевая линия и пустая табличка
    b.add('satin', tube(Array.from({ length: 30 }, (_, i): P3 => { const x = lerp(-0.55, -0.135, i / 29); return [x, 0.7055, edgeZ(x) + 0.0015]; }), 0.0018, 80)); b.add('satin', box(0.055, 0.0075, 0.003, 0.0012), -0.235, 0.755, edgeZ(-0.235) - 0.0105);
    b.stitch((t) => { const x = lerp(-0.56, -0.13, t); return [x, 0.8, edgeZ(x) - 0.0005]; }, 74, 0.0009, 0.005);
    const on = (x: number, y: number): P3 => [x, y, edgeZ(x) + 0.0145 + Math.max(0, 0.69 - y) * 0.27]; b.add('dark', tube(rrect(0.42, 0.08, 0.014).map(([a, c]) => on(-0.4 + a, 0.638 + c)), 0.0013, 220, true)); b.add('satin', box(0.05, 0.009, 0.008, 0.003), ...on(-0.4, 0.664));
    b.add('soft', surf(6, 10, (u, v) => [lerp(0.09, 0.215, u), lerp(0.85, 0.68, v), 0.628 - 0.03 * v], 14));
    const knee = spline([[0.602, 0.716], [0.566, 0.711], [0.555, 0.696], [0.556, 0.655], [0.575, 0.6], [0.63, 0.55]], 0.5); b.add('hard', surf(44, 20, (u, v) => { const [z, y] = knee(v); return [lerp(0.118, W, u), y, z]; }, 9));
    // Арка: от приборов вниз, слева к двери, справа к консоли
    for (const q of [[[0.548, 0.79, 0.588], [0.556, 0.73, 0.565], [0.56, 0.65, 0.555], [0.566, 0.56, 0.575], [0.57, 0.46, 0.61]], [[0.152, 0.79, 0.588], [0.146, 0.73, 0.56], [0.138, 0.65, 0.53], [0.132, 0.57, 0.47], [0.124, 0.47, 0.35]]] as P3[][]) { b.add('soft', tube(q, 0.0135, 60), 0, 0, 0, undefined, 3); b.stitch((t) => { const i = Math.min(q.length - 2, Math.floor(t * (q.length - 1))), k = t * (q.length - 1) - i; return [lerp(q[i][0], q[i + 1][0], k), lerp(q[i][1], q[i + 1][1], k), lerp(q[i][2], q[i + 1][2], k) - 0.0138]; }, 44, 0.0009, 0.0052); }
    for (const s of [1, -1]) { const L = PANEL(s * 0.627, 0.768, 0.578, 0.12, s * -0.12); b.add('hard', box(0.12, 0.116, 0.09, 0.014, 4), 0, 0, -0.0462, L); this.grille(b, L, 0.088, 0.1, s * 0.12, 5); }
    const K = PANEL(0.618, 0.682, 0.557, 0.1, -0.1); b.add('piano', box(0.088, 0.034, 0.02, 0.003), 0, 0, -0.008, K); b.add('satin', new THREE.TorusGeometry(0.0125, 0.0012, 10, 40), 0, 0, 0.003, K); b.add('black', cyl(0.0112, 0.0122, 0.012), 0, 0, 0.006, K); b.add('satin', box(0.0014, 0.009, 0.001, 0.0004), 0, 0.005, 0.0124, K);
  }

  /** Экран во весь щиток: в середине тахометр с передачей, слева поездка, справа скорость */
  protected override cluster() {
    const g = new THREE.Group(), q = new Build<M3>(this.m); g.applyMatrix4(CLUSTER); this.group.add(g); const o = rrect(0.366, 0.158, 0.05, 8), i1 = rrect(0.322, 0.126, 0.034, 8), n = o.length;
    q.add('carbon', surf(n, 8, (u, v) => { const i = Math.round(u * n) % n; return [lerp(o[i][0], i1[i][0], v), lerp(o[i][1], i1[i][1], v), 0.022 - 0.014 * v ** 1.6]; }, 48)); q.add('satin', tube(i1.map(([x, y]): P3 => [x, y, 0.0085]), 0.0014, 220, true)); q.add('soft', tube(o.map(([x, y]): P3 => [x, y, 0.021]), 0.005, 220, true));
    q.add('dark', new THREE.ExtrudeGeometry(new THREE.Shape(i1.map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.004, bevelEnabled: false }), 0, 0, 0.0005);
    this.print(CLUSTER, 0.3, 0.118, 0, 0, 0.0052, 1536, 0.9, (c, w, h) => {
      const T = (s: string, x: number, y: number, f: string, col = '#eef2f6') => { c.font = f; c.fillStyle = col; c.fillText(s, x, y); }; c.textAlign = 'center'; c.textBaseline = 'middle'; c.beginPath(); c.roundRect(0, 0, w, h, 130); c.clip(); c.fillStyle = '#040506'; c.fillRect(0, 0, w, h);
      const G = c.createRadialGradient(w / 2, h / 2, 180, w / 2, h / 2, 620); G.addColorStop(0, '#2a0d0c'); G.addColorStop(0.5, '#0d0a0b'); G.addColorStop(1, '#040506'); c.fillStyle = G; c.fillRect(0, 0, w, h);
      const m = 0.145 * w; c.strokeStyle = '#3a3e44'; c.lineWidth = 3; for (const s of [-1, 1]) { c.beginPath(); c.arc(w / 2, h / 2, 372, s > 0 ? -0.7 : Math.PI - 0.7, s > 0 ? 0.7 : Math.PI + 0.7); c.stroke(); }
      T('TRIP', m + 40, h * 0.3, '600 36px Arial, sans-serif', '#9aa0a8'); T('019.8 km', m + 40, h * 0.42, '600 50px Arial, sans-serif'); T('8412 km', m + 40, h * 0.55, '500 40px Arial, sans-serif', '#c5cad0'); T('12:45', m + 60, h * 0.86, '600 42px Arial, sans-serif', '#ff5a44'); T('+26 °C', w - m - 60, h * 0.86, '600 42px Arial, sans-serif', '#ff5a44'); T('SPORT', w - m - 40, h * 0.27, '700 36px Arial, sans-serif', '#ff5a44');
    });
    this.dial(g, q, 'tach', 0, 0.001, 0.0555, face({ max: 9, step: 1, minor: 0.25, unit: '1/min × 1000', red: 8 }), 0, 9, 'satin', 'black');
    const plate = (t: THREE.Texture, w: number, h: number, x: number, y: number, z: number) => { const m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 1, roughness: 0.4 }); this.own.push(m); const e = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); e.position.set(x, y, z); g.add(e); };
    plate(this.gearT, 0.0165, 0.0205, 0, -0.03, 0.0082); const e = canvas(160, 96, (c, w, h) => { c.fillStyle = '#050607'; c.fillRect(0, 0, w, h); }); plate(e, 0.05, 0.03, 0.1, 0, 0.0062); this.group.userData.speed = { c: (e.image as HTMLCanvasElement).getContext('2d')!, t: e, v: -1 };
    // Столбики по краям: слева температура, справа нитро
    const led = (col: number, k: number) => { const m = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: k, roughness: 0.4 }); if (!k) m.color.multiplyScalar(0.18); this.own.push(m); return m; }, off = led(0xffffff, 0), arcs: Arc[] = [];
    for (const [key, s, col] of [['temp', -1, 0xff3a24], ['nitro', 1, 0x35b6ff]] as const) { const seg = Array.from({ length: 10 }, (_, i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.0042, 0.001), off); m.position.set(s * 0.141, -0.03 + i * 0.0068, 0.0062); g.add(m); return m; }); arcs.push({ v: 0, key, seg, on: led(col, 1.3), off }); } this.group.userData.arcs = arcs;
    for (const [k, x, col] of [['brake', -0.012, 0xff2412], ['engine', 0, 0xffa114], ['boost', 0.012, 0x2fb4ff]] as const) { const l = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0, roughness: 0.3 }); l.color.multiplyScalar(0.16); this.lamps[k] = l; const a = new THREE.Mesh(box(0.0075, 0.005, 0.002, 0.001), l); a.position.set(x, 0.0605, 0.0065); g.add(a); }
    q.into(g);
  }
  protected override pod() { /* экрана в центре нет */ }

  /** Два сопла в одной рамке, под ними три ручки климата; ниже пусто до самой консоли */
  protected override stack(b: Build<M3>) {
    const S = STACK, put = (m: M3, g: THREE.BufferGeometry, x: number, y: number, z = 0) => b.add(m, g, x, y, z, S);
    put('soft', box(0.262, 0.098, 0.13, 0.018, 5), 0, 0.078, -0.066); put('hard', box(0.24, 0.075, 0.1, 0.016, 5), 0, 0.004, -0.066);
    for (const s of [-1, 1]) this.grille(b, S.clone().multiply(new THREE.Matrix4().makeTranslation(s * 0.062, 0.08, 0.0005)), 0.114, 0.066, s * 0.1, 7);
    put('piano', box(0.013, 0.05, 0.006, 0.002), 0, 0.08, 0.003); put('red', box(0.009, 0.0125, 0.004, 0.0015), 0, 0.08, 0.006);
    // Ручки: алюминиевый стакан, рифлёное кольцо, в торце экранчик
    for (const x of [-0.075, 0, 0.075]) {
      put('satin', cyl(0.0265, 0.028, 0.012, 48), x, 0.002, -0.012); put('black', cyl(0.0225, 0.0255, 0.026, 48), x, 0.002, 0.002); put('satin', new THREE.TorusGeometry(0.0212, 0.0021, 10, 56), x, 0.002, 0.0155); put('piano', cyl(0.0205, 0.0205, 0.002, 44), x, 0.002, 0.0145); put('satin', box(0.011, 0.024, 0.01, 0.003), x, -0.0255, -0.006);
      for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; put('hard', box(0.0016, 0.0018, 0.018, 0.0005, 1), x + Math.cos(a) * 0.0245, 0.002 + Math.sin(a) * 0.0245, 0.002); }
    }
    this.print(S, 0.192, 0.04, 0, 0.002, 0.0158, 1536, 0.95, (c, w, h) => { c.textAlign = 'center'; c.textBaseline = 'middle'; [['AUTO', '5'], ['21.5°', 'A/C'], ['MODE', '≋']].forEach(([a, d], i) => { const x = w / 2 + (i - 1) * 600; c.fillStyle = '#fff'; c.font = `700 ${i === 1 ? 82 : 58}px Arial, sans-serif`; c.fillText(a, x, h / 2 - 30); c.fillStyle = '#ff5a44'; c.font = '700 58px Arial, sans-serif'; c.fillText(d, x, h / 2 + 52); }); });
    put('dark', box(0.23, 0.13, 0.01, 0.004), 0, -0.088, -0.05); put('hard', box(0.16, 0.02, 0.012, 0.004), 0, -0.066, -0.04); for (let i = 0; i < 6; i++) put(i === 2 ? 'red' : 'black', box(0.021, 0.012, 0.004, 0.0015), (i - 2.5) * 0.0245, -0.066, -0.0325);
  }

  /** Маленькая круглая подушка, алюминиевые спицы, четыре кнопки-спутника */
  protected override hub(b: Build<M3>, w: THREE.Group) {
    const R = 0.182, y0 = 0.006; b.add('hide', new THREE.LatheGeometry(([[0, 0.034], [0.028, 0.0332], [0.047, 0.0305], [0.057, 0.025], [0.0625, 0.015], [0.064, 0.002]] as P2[]).map(([x, y]) => new THREE.Vector2(x, y)), 72).rotateX(Math.PI / 2), 0, y0, 0, undefined, 3); b.add('black', cyl(0.058, 0.048, 0.03, 48), 0, y0, -0.012);
    b.add('satin', new THREE.TorusGeometry(0.0405, 0.0018, 10, 80), 0, y0, 0.0328); b.add('hard', cyl(0.0395, 0.0395, 0.002, 56), 0, y0, 0.0332);
    for (const s of [-1, 1]) {
      const at = (t: number, q: number, lift = 0): P3 => [s * lerp(0.05, R - 0.006, t), y0 + 0.004 + q + 0.004 * t, lerp(0.016, 0.002, t ** 0.8) + lift], half = (t: number) => lerp(0.027, 0.0165, clamp(t / 0.7, 0, 1)) + 0.012 * clamp((t - 0.72) / 0.28, 0, 1) ** 2;
      for (const f of [1, -1]) b.add('black', surf(22, 12, (t, v) => { const q = v * 2 - 1; return at(t, q * half(t), f * 0.0075 * (1 - Math.abs(q) ** 4)); }, 19)); b.add('satin', surf(26, 8, (t, v) => { const q = v * 2 - 1; return at(lerp(0.02, 1, t), -half(t) - 0.0015 + q * lerp(0.0058, 0.0035, t), 0.0035 + 0.0045 * (1 - Math.abs(q) ** 3)); }, 9));
      const T = new THREE.Matrix4().makeRotationY(s * 0.12).setPosition(...at(0.48, 0.003, 0.009)); b.add('piano', box(0.054, 0.034, 0.003, 0.003), 0, 0, -0.0002, T); for (let r = 0; r < 3; r++) b.add('hard', box(0.046, 0.009, 0.003, 0.0013), 0, (r - 1) * 0.0104, 0.0014, T); this.wheelIcons(T, s, w);
      // Спутники: справа красный пуск, слева выбор режима, под ними по маленькой
      for (const [x, y, r, m] of [[0.0835, -0.049, 0.0155, s < 0 ? 'hard' : 'red'], [0.066, -0.079, 0.0095, 'hard']] as [number, number, number, M3][]) { const X = s * x; b.add('black', cyl(r * 1.06, r * 1.16, 0.016, 36), X, y, 0.008); b.add('satin', new THREE.TorusGeometry(r, 0.0016, 10, 48), X, y, 0.0162); b.add(m, cyl(r * 0.93, r * 0.93, 0.003, 36), X, y, 0.0165); }
      b.add('black', surf(10, 6, (t, v) => { const q = v * 2 - 1; return [s * lerp(0.048, 0.078, t), lerp(-0.03, -0.06, t) + q * 0.013, 0.004]; }, 9));
      // Нижняя спица сходится буквой V
      b.add('satin', surf(18, 8, (t, v) => { const q = v * 2 - 1, y = lerp(-0.05, -0.146, t); return [s * lerp(0.041, 0.026, t) + q * lerp(0.008, 0.0055, Math.sin(t * Math.PI)), y, lerp(0.014, 0.003, t) + 0.005 * (1 - Math.abs(q) ** 3)]; }, 9));
    }
    b.add('satin', box(0.058, 0.0135, 0.006, 0.003), 0, -0.139, 0.0045); b.add('red', box(0.0085, 0.0065, 0.0015, 0.0006), -0.0085, -0.139, 0.008); b.add('black', box(0.014, 0.003, 0.0015, 0.0006), 0.0055, -0.139, 0.008);
    const n = this.group.children.length; this.print(new THREE.Matrix4(), 0.2, 0.05, 0, -0.056, 0.0184, 1200, 0.7, (c, W0) => { c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.font = '700 34px Arial, sans-serif'; const y = 108; [['START', 'STOP'], ['DRIVE', 'SELECT']].forEach(([a, d], i) => { const x = W0 / 2 + (i ? -1 : 1) * 0.0835 * 6000; c.font = `700 ${i ? 36 : 40}px Arial, sans-serif`; c.fillText(a, x, y - 20); c.fillText(d, x, y + 22); }); }); w.add(this.group.children[n]);
  }

  /** Вокруг селектора чёрный лак в карбоновой рамке */
  protected override keys(b: Build<M3>, T: (x: number, z: number, up?: number) => THREE.Matrix4) {
    const H = (z: number) => herm([-0.7, -0.12, 0, 0.12, 0.3, 0.42, 0.56], (i) => [0.5, 0.47, 0.462, 0.466, 0.486, 0.518, 0.575][i], z), hw = (z: number) => herm([0, 0.12, 0.3, 0.4], (i) => [0.082, 0.09, 0.104, 0.106][i], z);
    const plate = (m: M3, k: number, z0: number, z1: number, up: number) => b.add(m, surf(12, 40, (u, v) => { const z = lerp(z1, z0, v), q = 2 * u - 1; return [q * hw(z) * k, H(z) + 0.0062 + up * (1 - q ** 10), z]; }, 48)); plate('carbon', 1, 0.005, 0.4, 0.002); plate('piano', 0.8, 0.028, 0.385, 0.0032);
    b.add('satin', tube([...Array.from({ length: 20 }, (_, i): P3 => { const z = lerp(0.028, 0.385, i / 19); return [hw(z) * 0.8, H(z) + 0.0082, z]; }), ...Array.from({ length: 20 }, (_, i): P3 => { const z = lerp(0.385, 0.028, i / 19); return [-hw(z) * 0.8, H(z) + 0.0082, z]; })], 0.0013, 200, true));
    const M = T(0, 0.12, 0.002); b.add('satin', cyl(0.0245, 0.027, 0.016, 52).rotateX(Math.PI / 2), 0, 0.008, 0, M); b.add('piano', cyl(0.0215, 0.0215, 0.002, 44).rotateX(Math.PI / 2), 0, 0.0166, 0, M); for (const x of [-1, 1]) for (const z of [-1, 1]) b.add('hard', box(0.026, 0.005, 0.024, 0.002), x * 0.045, 0.002, z * 0.018, M); for (let i = 0; i < 4; i++) b.add('hard', box(0.028, 0.005, 0.016, 0.002), (i - 1.5) * 0.0305, 0.002, 0, T(0, 0.055, 0.002));
    for (let i = 0; i < 3; i++) b.add('hard', box(0.018, 0.005, 0.022, 0.002), 0, 0.002, (1 - i) * 0.028, T(0.064, 0.29, 0.002)); b.add('satin', cyl(0.0105, 0.0115, 0.011, 32).rotateX(Math.PI / 2), 0, 0.005, 0, T(-0.064, 0.27, 0.002));
  }
  /** Рычаг: алюминиевая ножка, широкая кожаная рукоять */
  protected override selector(b: Build<M3>, T: (x: number, z: number, up?: number) => THREE.Matrix4, H: (z: number) => number) {
    const s = this.shifter, q = new Build<M3>(this.m), z = 0.285; s.position.set(0, H(z) + 0.004, z); b.add('satin', frame(0.07, 0.13, 0.014, 0.0026).rotateX(-Math.PI / 2), 0, 0, 0, T(0, z, 0.003)); b.add('dark', box(0.068, 0.002, 0.128, 0.001), 0, 0, 0, T(0, z, 0.003));
    q.add('hide', new THREE.CylinderGeometry(0.016, 0.03, 0.04, 36, 8), 0, 0.02, 0); q.add('satin', surf(28, 14, (u, v) => { const a = u * Math.PI * 2; return [Math.cos(a) * lerp(0.012, 0.022, v ** 2), lerp(0.036, 0.09, v), Math.sin(a) * lerp(0.011, 0.02, v ** 2)]; }, 9)); q.add('hide', box(0.066, 0.036, 0.056, 0.0165, 6), 0, 0.106, -0.004); q.add('satin', frame(0.05, 0.04, 0.012, 0.0011).rotateX(-Math.PI / 2), 0, 0.1236, -0.004); q.add('piano', box(0.005, 0.014, 0.02, 0.002), 0.0325, 0.106, -0.004); q.into(s); this.group.add(s);
  }
}
