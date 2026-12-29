// Выхлоп: у каждой машины свои насадки. Форма среза, размер и место описаны в таблице TIPS, строит их одна функция.
import * as THREE from 'three';
import { bolt, DIM, done, ease, Field, loft, span, type Body, type Piece, type Skin, type V } from './kit.ts';

interface Tip {
  /** центр среза; вторая сторона — зеркало, если нет one */ at: V; one?: 1; /** полуширина и полувысота */ r: [number, number];
  /** 2 — овал, больше — прямоугольник со скруглением; hex — шестигранник */ p?: number; hex?: 1; /** низ шире верха */ trap?: number;
  /** длина насадки, подводящая труба за ней */ l?: number; feed?: number; /** косой срез: верх длиннее; yaw — срез повторяет изгиб бампера */ cut?: number; yaw?: number;
  /** глубина видимого нутра: сразу за ним стенка бампера или диффузора */ deep?: number; /** куда смотрит срез */ dir?: V; mat?: Skin;
}
/** Чёрная накладка вокруг труб: закрывает заводской овал в бампере */
interface Plate { at: V; r: [number, number]; p: number; yaw?: number; cut?: number; net?: 1; mat?: Skin }
/** Срез стоит вровень с краем бампера: дальше него труба не торчит */
const TIPS: Record<string, Tip[]> = {
  'car1:slash': [{ at: [0.413, 0.358, -2.4], r: [0.047, 0.047], cut: 0.9, l: 0.24, feed: 0.6 }],
  'car1:rect': [{ at: [0.413, 0.362, -2.39], r: [0.08, 0.04], p: 7, l: 0.2, feed: 0.6 }],
  'car1:four': [{ at: [0.395, 0.36, -2.39], r: [0.041, 0.041], feed: 0.6 }, { at: [0.49, 0.36, -2.39], r: [0.041, 0.041], feed: 0.6 }],
  'car2:pair': [{ at: [0.272, 0.262, -2.05], r: [0.039, 0.039], one: 1, cut: 0.25, feed: 0.6 }, { at: [0.362, 0.262, -2.05], r: [0.039, 0.039], one: 1, cut: 0.25, feed: 0.6 }],
  'car2:mega': [{ at: [0.32, 0.255, -2.05], r: [0.066, 0.066], one: 1, cut: 0.25, l: 0.34, feed: 0.5 }],
  'car2:can': [{ at: [0.36, 0.238, -2.06], r: [0.052, 0.052], one: 1, l: 0.12, dir: [0.06, 0.02, -1], mat: 'titan' }],
  'car2:flank': [{ at: [0.8, 0.195, -0.76], r: [0.055, 0.039], l: 0.17, dir: [0.62, -0.05, -0.78], cut: 0.25 }],
  'car3:ovals': [{ at: [0.243, 0.19, -2.155], r: [0.092, 0.056], cut: 0.12, feed: 0.6 }],
  'car3:center': [{ at: [0.059, 0.19, -2.155], r: [0.053, 0.053], feed: 0.6 }],
  'car3:trio': [{ at: [0, 0.196, -2.165], r: [0.043, 0.043], one: 1, feed: 0.6 }, { at: [0.081, 0.19, -2.15], r: [0.035, 0.035], feed: 0.6 }],
  'car3:blued': [{ at: [0.243, 0.19, -2.165], r: [0.07, 0.07], cut: 0.35, mat: 'titan', feed: 0.6 }],
  'car4:trap': [{ at: [0.594, 0.35, -2.335], r: [0.104, 0.058], p: 5, trap: 0.1, yaw: 0.5 }],
  'car4:duo': [{ at: [0.542, 0.35, -2.36], r: [0.048, 0.048], yaw: 0.4, deep: 0.04 }, { at: [0.646, 0.35, -2.308], r: [0.048, 0.048], yaw: 0.4, deep: 0.04 }],
  'car4:coal': [{ at: [0.594, 0.35, -2.335], r: [0.106, 0.062], yaw: 0.5, mat: 'carbon' }],
  'car4:grand': [{ at: [0.538, 0.35, -2.364], r: [0.051, 0.051], p: 4.5, yaw: 0.45, deep: 0.04 }, { at: [0.65, 0.35, -2.31], r: [0.051, 0.051], p: 4.5, yaw: 0.45, deep: 0.04 }],
  'car5:hexa': [{ at: [0.663, 0.312, -2.06], r: [0.118, 0.098], hex: 1, yaw: 0.12, cut: 0.6, l: 0.26, deep: 0.045 }],
  'car5:quad': [{ at: [0.606, 0.315, -2.04], r: [0.055, 0.055], cut: 0.6, deep: 0.045 }, { at: [0.728, 0.315, -2.025], r: [0.055, 0.055], cut: 0.6, deep: 0.045 }],
  'car5:titan': [{ at: [0.663, 0.312, -2.065], r: [0.116, 0.09], yaw: 0.12, mat: 'titan', cut: 0.6, l: 0.26, deep: 0.045 }],
  'car5:high': [{ at: [0.075, 0.588, -2.165], r: [0.056, 0.056], mat: 'titan', deep: 0.032 }],
};
const PLATES: Record<string, Plate[]> = {
  'car4:duo': [{ at: [0.592, 0.351, -2.295], r: [0.108, 0.064], p: 3.2, yaw: 0.52 }], 'car4:grand': [{ at: [0.592, 0.351, -2.295], r: [0.108, 0.064], p: 3.6, yaw: 0.52 }],
  'car5:quad': [{ at: [0.668, 0.313, -1.985], r: [0.122, 0.092], p: 3.2, yaw: 0.05, cut: 0.5 }], 'car5:high': [{ at: [0.668, 0.313, -1.985], r: [0.122, 0.092], p: 3.2, yaw: 0.05, cut: 0.5, net: 1 }, { at: [0, 0.588, -2.125], r: [0.158, 0.071], p: 3.4, mat: 'carbon' }],
};
const SIDE: V[] = [[0.89, 0.2, -0.8], [-0.89, 0.2, -0.8]];
/** С обвесом бампер другой: насадки едут за ним */
const shift = <T extends { at: V; r: [number, number]; cut?: number; deep?: number; yaw?: number }>(l: T[] | undefined, id: string, kit = ''): T[] | undefined => !kit ? l : l?.map((t) => { const [x, y, z] = t.at;
  if (id === 'car4') return { ...t, at: [0.632 + (x - 0.594) * 0.93, y - 0.014, z - 0.026], r: [t.r[0] * 0.93, t.r[1] * 0.96], deep: 0.03, yaw: (t.yaw ?? 0) + 0.13 }; // окна труб ближе к колёсам и чуть меньше
  if (id === 'car1') return { ...t, at: [l.length === 1 ? x + 0.05 : x, y - 0.007, z - 0.16] }; // одиночная труба встаёт рядом с крайним ребром, юбка длиннее бампера
  if (id === 'car3') return { ...t, at: [x, y, z - 0.018], cut: Math.min(t.cut ?? 0, 0.1), deep: 0.03 }; // стенка диффузора отвесная
  if (id === 'car2' && z > -2) return { ...t, at: [0.884, 0.272, -0.33], r: [0.062, 0.036], dir: [0.985, 0, -0.17], cut: 0, deep: 0.03 }; // боковая выходит прямо сквозь порог
  return id === 'car2' && z < -2 ? { ...t, at: [x + 0.39 - l.reduce((a, q) => a + q.at[0], 0) / l.length, 0.3, -2.16], dir: undefined, deep: 0.03 } : t; // посередине между рёбрами диффузора
});
/** Где стоят трубы: для пламени и для выхлопа */
export const tipsOf = (id: string, kind: string, kit = ''): V[] => { const [x, y, z] = DIM[id].pipe, l = shift(TIPS[`${id}:${kind}`], id, kit); return kind === 'side' ? SIDE : l ? l.flatMap(({ at: [a, b, c], one }): V[] => (one ? [[a, b, c]] : [[a, b, c], [-a, b, c]])) : id === 'car2' ? [[x, y, z]] : [[x, y, z], [-x, y, z]]; };

export function pipe(b: Body, kind: string): Piece[] {
  const d = DIM[b.id], G: Partial<Record<Skin, THREE.BufferGeometry[]>> = {}, put = (m: Skin, ...g: THREE.BufferGeometry[]) => (G[m] ??= []).push(...g), key = `${b.id}:${kind}`;
  const lathe = (p: [number, number][], n = 40) => new THREE.LatheGeometry(p.map(([a, c]) => new THREE.Vector2(a, c)), n).rotateX(Math.PI / 2);
  /** Насадка: снаружи гильза с завальцованным краем, внутри вторая труба с перфорацией, сзади переход на круглую трубу, шов и хомут. Ось +z — внутрь машины */
  const make = (t: Tip, s: number, sleeve: Skin, place: (g: THREE.BufferGeometry) => THREE.BufferGeometry) => {
    const [rx, ry] = t.r, m = Math.min(rx, ry), l = t.l ?? 0.2, e = Math.min(0.009, m * 0.14), q = 2 / (t.p ?? 2), r0 = m * 0.64, N = t.hex ? 72 : 60, feed = t.feed ?? 0;
    const unit = Array.from({ length: N }, (_, i): [number, number] => { const a = (i / N) * Math.PI * 2, c = Math.cos(a), n = Math.sin(a); if (t.hex) { const k = Math.PI / 3, w = (((a % k) + k) % k) - k / 2, r = Math.min(0.965, Math.cos(k / 2) / Math.cos(w)) / 0.965; return [r * c, (r * n) / 0.8975]; } const y = Math.sign(n) * Math.abs(n) ** q; return [Math.sign(c) * Math.abs(c) ** q * (1 - (t.trap ?? 0) * y), y]; });
    /** Кольцо: o — отступ внутрь или наружу, z — глубина, f — насколько сечение уже своё, а не круглое */
    const ring = (o: number, z: number, f = 1): V[] => unit.map(([u, w], i) => { const a = (i / N) * Math.PI * 2, X = (rx + o) * u * f + r0 * Math.cos(a) * (1 - f), Y = (ry + o) * w * f + r0 * Math.sin(a) * (1 - f); return [s * X, Y, z + ((t.cut ?? 0) * (ry - Y) * Math.max(0, 1 - z / (l * 0.72)) + (t.yaw ?? 0) * X) ]; });
    const w = t.deep ?? l * 0.7, h = Math.min(0.03, w * 0.45), lip = span(0, Math.PI, 9).map((a) => ring(-e / 2 + (Math.cos(a) * e) / 2, e / 2 - (Math.sin(a) * e) / 2)), k = m * 0.27, o = -e - k, mid = (g: THREE.BufferGeometry[]) => g.map(place);
    const mega = kind === 'mega', back = mega ? span(1, 0, 14).map((c) => ring(-(m - r0) * Math.sin((c * Math.PI) / 2) ** 1.6, e + (l - e) * c)) : [[l, 0], [l * 0.95, 0.12], [l * 0.88, 0.5], [l * 0.8, 0.9], [l * 0.73, 1], [e * 1.5, 1]].map(([z, f]) => ring(0, z, f));
    put(sleeve, ...mid([loft([...back, ...lip, ring(-e, h)], true)]));
    put('steel', ...mid([loft([ring(-e, h - 0.002), ring(o + 0.004, h), ring(o + 0.001, h - 0.003), ring(o - 0.002, h - 0.002), ring(o - 0.003, h + 0.004)], true)])); put('mesh', ...mid([loft([ring(o - 0.0025, h + 0.002), ring(o - 0.0025, w)], true)])); put('hole', ...mid([loft([ring(o, w * 0.97), unit.map((): V => [0, 0, w * 0.97 + (t.cut ?? 0) * ry * Math.max(0, 1 - (w * 0.97) / (l * 0.72))])], true)]));
    if (feed) put('steel', ...mid([new THREE.TorusGeometry(r0, 0.0035, 8, 32).translate(0, 0, l), lathe([[r0 * 0.92, l - 0.004], [r0 * 0.92, l + feed]], 24), lathe([[r0 * 0.96, l + 0.03], [r0 * 1.03, l + 0.032], [r0 * 1.03, l + 0.052], [r0 * 0.96, l + 0.054]], 28), ...bolt([0, r0 * 1.03 + 0.004, l + 0.042], [0, 1, 0], 0.006)]));
  };
  /** Ставит насадку срезом в точку at, осью по dir */
  const aim = (at: V, dir: V = [0, 0, -1]) => { const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), new THREE.Vector3(...dir).normalize()); return (g: THREE.BufferGeometry) => g.applyQuaternion(q).translate(...at); };
  const list = (shift(TIPS[key], b.id, b.kit) ?? []).flatMap((t) => (t.one ? [1] : [1, -1]).map((s) => ({ t, s, at: [t.at[0] * s, t.at[1], t.at[2]] as V, dir: t.dir ? ([t.dir[0] * s, t.dir[1], t.dir[2]] as V) : undefined })));
  for (const { t, s, at, dir } of list) make(t, s, t.mat ?? 'chrome', aim(at, dir));
  for (const pl of shift(PLATES[key], b.id, b.kit) ?? []) for (const s of pl.at[0] ? [1, -1] : [1]) { const [cx, cy, cz] = pl.at, un = Array.from({ length: 64 }, (_, i): [number, number] => { const a = (i / 64) * Math.PI * 2, f = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / pl.p); return [f(Math.cos(a)), f(Math.sin(a))]; }), R = (o: number, z: number): V[] => un.map(([u, v]) => { const X = (pl.r[0] + o) * u, Y = (pl.r[1] + o) * v; return [s * (cx + X), cy + Y, cz + z + (pl.yaw ?? 0) * X + (pl.cut ?? 0) * (pl.r[1] - Y)]; }), C = (z: number): V[] => un.map((): V => [s * cx, cy, cz + z + (pl.cut ?? 0) * pl.r[1]]);
    put(pl.mat ?? 'dark', loft([R(0, 0.09), R(0, 0.003), R(-0.003, 0), R(-0.012, 0), R(-0.016, 0.004), R(-0.017, 0.02)], true)); put(pl.net ? 'mesh' : pl.mat ?? 'dark', loft([R(-0.016, 0.018), R(-pl.r[1] * 0.6, 0.018), C(0.018)], true)); }
  if (key === 'car2:can') { // банка под бампером, наружу выходит только насадка: гильза, крышки с заклёпками, хомут
    const { at, dir } = list[0], R = 0.082, put2 = aim(at, dir), z0 = 0.03, z1 = 0.34; put('steel', put2(lathe([[0.04, z0 - 0.006], [R - 0.012, z0], [R - 0.003, z0 + 0.006], [R, z0 + 0.016], [R, z1 - 0.016], [R - 0.003, z1 - 0.006], [R - 0.012, z1], [0.03, z1 + 0.02], [0.03, z1 + 0.5]], 48))); put('chrome', ...[z0 + 0.03, z1 - 0.03].map((z) => put2(lathe([[R + 0.0005, z - 0.008], [R + 0.003, z - 0.006], [R + 0.003, z + 0.006], [R + 0.0005, z + 0.008]], 48)))); put('steel', put2(new THREE.TorusGeometry(0.036, 0.004, 8, 32).translate(0, 0, z0 - 0.004)));
    for (const z of [z0 + 0.03, z1 - 0.03]) for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, g = new THREE.SphereGeometry(0.0035, 8, 6).translate(Math.cos(a) * (R + 0.003), Math.sin(a) * (R + 0.003), z); put('steel', put2(g)); } }
  if (key === 'car2:flank') for (const { s, at, dir } of list) { const v = new THREE.Vector3(...dir!).normalize(), p = (k: number) => new THREE.Vector3(...at).addScaledVector(v, -k), c = new THREE.CatmullRomCurve3([p(0.155), p(0.22), new THREE.Vector3(s * 0.56, 0.2, -0.5), new THREE.Vector3(s * 0.47, 0.205, -0.3), new THREE.Vector3(s * 0.45, 0.205, -0.05)]); put('steel', new THREE.TubeGeometry(c, 40, 0.0245, 20)); }
  if (kind === 'side') {
    const F = new Field(b.parts, (p, m) => (p === 'body' || p.startsWith('door')) && m !== 'glass' && m !== 'interior'), z0 = b.hubs[0].z - b.hubs[0].R - 0.06, z1 = b.hubs[1].z + b.hubs[1].R + 0.1, yy = Math.max(0.105, d.sill - 0.02);
    for (const s of [-1, 1] as const) {
      const xs = [0.2, 0.4, 0.6, 0.8].map((q) => Math.abs(F.hit(0, s, d.sill + 0.07, z0 + (z1 - z0) * q) ?? 0.8)), x = Math.max(...xs) + 0.012, c = new THREE.CatmullRomCurve3([[x - 0.16, yy + 0.05, z0], [x - 0.04, yy + 0.012, z0 - 0.09], [x, yy, z0 - 0.2], [x, yy, z1 + 0.22], [x + 0.004, yy, z1 + 0.09], [x + 0.022, yy, z1]].map(([a, q, e]) => new THREE.Vector3(a * s, q, e)));
      put('chrome', new THREE.TubeGeometry(c, 64, 0.042, 24)); const t = c.getTangent(1), e = c.getPoint(1); make({ at: [0, 0, 0], r: [0.056, 0.056], l: 0.09 }, s, 'chrome', aim([e.x + t.x * 0.05, e.y + t.y * 0.05, e.z + t.z * 0.05], [t.x, t.y, t.z]));
      // теплозащитный экран с прорезями и хомутами
      const za = z0 - 0.26, zz = z1 + 0.3, R = 0.052, arc = span(-0.75, 1.45, 15), pt = (a: number, o: number, k: number): V => [s * (x + Math.cos(a) * o), yy + Math.sin(a) * o, k];
      put('steel', loft([...[[za, R - 0.006], [za - 0.006, R], [zz + 0.006, R], [zz, R - 0.006]].map(([k, o]) => arc.map((a) => pt(a, o, k)))], false, false, [s, 0, 0])); for (const a of [arc[0], arc[14]]) put('steel', loft([[za, zz].map((k) => pt(a, R, k)), [za, zz].map((k) => pt(a, R - 0.008, k))], false, false, [0, a > 0 ? 1 : -1, 0]));
      const ns = Math.round((za - zz - 0.1) / 0.062); for (let i = 0; i <= ns; i++) for (const a of [-0.12, 0.52]) { const k = za - 0.05 - (i / ns) * (za - zz - 0.1), row = (o: number, w: number, l: number) => Array.from({ length: 16 }, (_, j): V => { const v = (j / 16) * Math.PI * 2, u = Math.cos(v), n = Math.sin(v); return pt(a + (Math.sign(n) * Math.abs(n) ** 0.7 * w) / R, R + o, k + Math.sign(u) * Math.abs(u) ** 0.7 * l); }); put('dark', loft([row(0.0008, 0.0065, 0.021), row(0.0009, 0.0001, 0.0001)], true, false, [s, 0, 0])); }
      for (const k of [za - 0.022, (za + zz) / 2, zz + 0.022]) { put('chrome', lathe([[R + 0.0005, -0.007], [R + 0.004, -0.006], [R + 0.004, 0.006], [R + 0.0005, 0.007]], 32).translate(s * x, yy, k)); const a = 0.2; put('steel', ...bolt(pt(a, R + 0.004, k), [s * Math.cos(a), Math.sin(a), 0], 0.0055)); }
    }
  }
  return (Object.entries(G) as [Skin, THREE.BufferGeometry[]][]).map(([mat, l]) => { const geo = done(l, 0.7); if (mat === 'titan') burn(geo, list); return { part: kind === 'side' || kind === 'flank' ? 'body' : 'bumper_rear', geo, mat }; });
}
/** Цвета побежалости: у среза синий, дальше фиолетовый и золотистый, потом чистый титан */
function burn(g: THREE.BufferGeometry, list: { t: Tip; at: V; dir?: V }[]) {
  const p = g.attributes.position, c: number[] = [], k = [[0, 0.16, 0.24, 0.5], [0.035, 0.36, 0.22, 0.42], [0.07, 0.6, 0.38, 0.18], [0.12, 0.5, 0.47, 0.42]], v = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { const { t, at, dir } = list.reduce((a, l) => (Math.abs(p.getX(i) - l.at[0]) < Math.abs(p.getX(i) - a.at[0]) ? l : a)); v.fromBufferAttribute(p, i).sub(n.set(...at)); const d = -v.dot(n.set(...(dir ?? [0, 0, -1] as V)).normalize()), o = (t.cut ?? 0) * (t.r[1] - v.y), L = (t.l ?? 0.2) * 0.72, q = Math.max(0, d < L ? (d - o) / (1 - o / L) : d); let a = 0; while (a < 2 && q > k[a + 1][0]) a++; const f = ease(Math.min(1, (q - k[a][0]) / (k[a + 1][0] - k[a][0]))); c.push(...[1, 2, 3].map((j) => k[a][j] + (k[a + 1][j] - k[a][j]) * f)); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
}
