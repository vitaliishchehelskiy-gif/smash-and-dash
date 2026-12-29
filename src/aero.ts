// Спойлеры: у каждой машины свои. Строятся по замерам крышки, поэтому стоят ровно и без щелей.
import * as THREE from 'three';
import { bolt, box, DIM, done, ease, even, Field, fit, loft, panel, span, type Body, type P2, type Piece, type V } from './kit.ts';
type G = THREE.BufferGeometry;
/** Профиль крыла: сначала верх от носка к хвосту, потом низ; выгнут вниз, как у гоночных */
const foil = (c: number, th: number, a: number): P2[] => { const p: P2[] = [], M = 14; for (const s of [1, -1]) for (let i = 0; i <= M; i++) { if (s < 0 && (i === 0 || i === M)) continue; const j = s > 0 ? i / M : 1 - i / M, q = (1 - Math.cos(j * Math.PI)) / 2, t = (th / c) * 5 * (0.2969 * Math.sqrt(q) - 0.126 * q - 0.3516 * q * q + 0.2843 * q ** 3 - 0.1 * q ** 4) + 0.004, y = c * (t * s - 0.07 * Math.sin(q * Math.PI)), z = -(q - 0.35) * c; p.push([z * Math.cos(a) + y * Math.sin(a), y * Math.cos(a) - z * Math.sin(a)]); } return p; };
/** Точки гуще к краям: скругления выходят ровными */
const fan = (w: number, n = 41) => span(-Math.PI / 2, Math.PI / 2, n).map((a) => Math.sin(a) * w);
const tube = (p: V[], r: number, n = 16) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map((v) => new THREE.Vector3(...v))), Math.max(2, p.length * 8), r, n);

interface Deck { w: number; yAt: (x: number, z: number) => number | null; /** задняя кромка: z и y */ eZ: (x: number) => number; eY: (x: number) => number }
/** Кромка поверхности: от z0 назад до z1 ищем, где она уходит вниз */
function measure(b: Body, z0: number, z1: number, w0: number, parts = /^(trunk|body|top)$/, drop = 0.13, flat = 0.04): Deck {
  const F = new Field(b.parts, (p, m) => parts.test(p) && m === 'paint'), yAt = (x: number, z: number) => { const a = F.hit(1, 1, x, z), c = F.hit(1, 1, -x, z); return a === null ? c : c === null ? a : Math.max(a, c); }, ref = yAt(0, z0) ?? 1;
  let w = w0; const zq = z0 + (z1 - z0) * 0.55, c = yAt(0, zq); while (c !== null && w > 0.4 && (yAt(w, zq) ?? -9) < c - flat) w -= 0.01;
  const xs = span(-w, w, 25), edge = xs.map((x) => { let last: number | null = null; for (let z = z0; z >= z1; z -= 0.01) { const y = yAt(x, z); if (y !== null && y > ref - drop) last = z; } return last; }), eZ = even(xs, edge), eY = even(xs, xs.map((x) => yAt(x, eZ(x) + 0.02))); return { w, yAt, eZ, eY };
}
/** Кромка: плавный подъём от крышки к заднему краю, у концов ниже; низ утоплен в крышку. H — высота, D — длина, pow — вогнутость, strip — накладка по краю */
function lip(d: Deck, H: number, D: number, pow = 1.7, side = 0.2, strip = 0.009): Piece[] {
  const w = d.w, U = [1, 0.8, 0.6, 0.4, 0.2, 0.05], X = fan(w), k = X.map((x) => Math.sqrt(Math.max(0, 1 - Math.max(0, (Math.abs(x / w) - 1 + side) / side) ** 2))), EZ = X.map(d.eZ), EY = X.map(d.eY), h = (i: number) => 0.004 + (H - 0.004) * k[i];
  const len = X.map((_, i) => D * (0.3 + 0.7 * k[i])), at = U.map((u) => X.map((x, i) => { const q = d.yAt(x, EZ[i] + len[i] * u); return q ?? EY[i]; })); // к концам уже
  for (const row of at) { const q = even(X, row); X.forEach((x, i) => (row[i] = q(x))); }
  const g = loft(X.map((x, i): V[] => { const back = EZ[i] - 0.004 - h(i) * 0.35; return [[x, at[0][i] - 0.03, EZ[i] + len[i]], ...U.map((u, m): V => [x, at[m][i] + 0.002 + (h(i) - 0.002) * (1 - u) ** pow, EZ[i] + len[i] * u]), [x, EY[i] + h(i), back], [x, EY[i] + h(i) - 0.008, back - 0.002], [x, EY[i] - 0.004, EZ[i] + 0.004], [x, EY[i] - 0.03, EZ[i] + 0.035]]; }), true, true);
  if (!strip) return [{ part: 'trunk', geo: done([g], 0.7), mat: 'skin' }];
  const bar = X.map((x, i) => ({ x, i })).filter((p) => Math.abs(p.x) < w * 0.985), edge = loft(bar.map(({ x, i }): V[] => { const q = 0.12 + 0.88 * ease((1 - Math.abs(x) / (w * 0.985)) / 0.1), y = EY[i] + h(i), z = EZ[i] - 0.004 - h(i) * 0.35; return [[x, y - 0.012, z + 0.03 * q], [x, y + 0.004 * q, z + 0.018 * q], [x, y + strip * q, z - 0.004 * q], [x, y + strip * q - 0.003, z - 0.007 * q], [x, y - 0.012, z - 0.003 * q]]; }), true, true);
  return [{ part: 'trunk', geo: done([g], 0.7), mat: 'skin' }, { part: 'trunk', geo: done([edge], 0.7), mat: 'carbon' }];
}
/** Козырёк на крыше: продолжает её линию назад. L — вылет, up — насколько хвост поднят над продолжением крыши */
function visor(d: Deck, L: number, up: number, part: string, deck2 = 0): Piece[] {
  const w = d.w, X = fan(w, 45), xs = span(-w, w, 25), D = 0.12, skin: G[] = [], dark: G[] = [], U = [1, 0.75, 0.5, 0.25, 0.06], at = U.map((u) => { const q = even(xs, xs.map((x) => d.yAt(x, d.eZ(x) + D * u))); return X.map(q); });
  /** наклон крыши у кромки и форма хвоста: к краям короче */
  const slope = (d.eY(0) - (d.yAt(0, d.eZ(0) + D) ?? d.eY(0))) / D, len = X.map((x) => L * (0.55 + 0.45 * Math.sqrt(1 - Math.min(1, Math.abs(x / w)) ** 5))), end = X.map((x, i): P2 => [d.eZ(x) - len[i], d.eY(x) + slope * len[i] * 0.55 + up * (len[i] / L)]), th = 0.011;
  skin.push(loft(X.map((x, i): V[] => { const z = d.eZ(x), y = d.eY(x), [tz, ty] = end[i], my = y + 0.013 + (ty - y - 0.013) * 0.42; const e = ease((1 - Math.abs(x) / w) / 0.08); return [[x, at[0][i] - 0.02, z + D], ...U.map((u, m): V => [x, at[m][i] - 0.001 + 0.014 * (1 - u) * (0.3 + 0.7 * e), z + D * u]), [x, my, z - len[i] * 0.5], [x, ty, tz + 0.004], [x, ty - 0.004, tz], [x, ty - th, tz + 0.004], [x, my - th - 0.012, z - len[i] * 0.45], [x, y - 0.035, z + 0.02], [x, y - 0.035, z + 0.05]]; }), true, true));
  if (deck2) { // второй ярус: тонкая полка над первой на трёх рёбрах
    const W = w * 0.97, f = foil(L * 0.95, 0.013, -0.02), zc = d.eZ(0) - L * 0.62, y0 = end[22][1] + deck2, lift = (x: number) => -0.55 * deck2 * ease((Math.abs(x) / W - 0.86) / 0.14), zz = (x: number) => d.eZ(x) - d.eZ(0), yy = (x: number) => d.eY(x) - d.eY(0);
    skin.push(loft(fan(W, 45).map((x): V[] => f.map(([q, v]) => [x, y0 + yy(x) * 0.8 + v + lift(x), zc + zz(x) + q])), true, true));
    for (const x of [-0.72, 0, 0.72].map((q) => q * W)) { const z = d.eZ(x), low = d.eY(x) + slope * L * 0.3; dark.push(panel(x, 0.008, [[z - 0.012, low - 0.004], [z - L * 0.42, y0 + yy(x) * 0.8 - 0.012], [z - L * 0.95, y0 + yy(x) * 0.8 - 0.013], [z - L * 0.86, low - 0.004]], 0.006)); }
  }
  // дополнительный стоп-сигнал под хвостом
  const q = X.map((x, i) => i).filter((i) => Math.abs(X[i]) < 0.15), red = loft(q.map((i): V[] => { const [z, y] = end[i], x = X[i]; return [[x, y - 0.0095, z + 0.012], [x, y - 0.0025, z + 0.012], [x, y - 0.0025, z - 0.0018], [x, y - 0.0095, z + 0.0012]]; }), true, true);
  return [{ part, geo: done(skin, 0.6), mat: 'skin' }, ...(dark.length ? [{ part, geo: done(dark, 0.5), mat: 'carbon' as const }] : []), { part, geo: done([red]), mat: 'belt' }];
}
/** Сплошной мостик на крышке: по краям стоит на ногах, в середине просвет. flap — регулируемый закрылок сверху */
function boot(d: Deck, flap: boolean): Piece[] {
  const w = d.w, H = 0.078, C = 0.17, xf = w * 0.8, skin: G[] = [], dark: G[] = [], steel: G[] = [], X = [...span(-w, -xf, 13), ...span(-xf + 0.0006, xf - 0.0006, 25), ...span(xf, w, 13)];
  const h = (x: number) => 0.012 + (H - 0.012) * ease((1 - Math.abs(x) / w) / 0.24), zt = (x: number) => d.eZ(x) - 0.012, base = (x: number, z: number) => (d.yAt(x, Math.max(z, d.eZ(x) + 0.004)) ?? d.eY(x)) - 0.012;
  skin.push(loft(X.map((x, i): V[] => { const y = d.eY(x) + h(x), z = zt(x), foot = i < 13 || i > 37, lead = z + C + (foot ? 0.05 * ease((Math.abs(x) - xf) / (w - xf)) : 0), Y = (q: number) => y - 0.012 * q - 0.05 * q * q; return [[x, y + 0.004, z + 0.002], [x, Y(0.25) + 0.002, z + C * 0.25], [x, Y(0.55), z + C * 0.55], [x, Math.max(Y(0.85) - 0.004, base(x, lead) + 0.01), z + C * 0.88], [x, foot ? base(x, lead) : Y(1) - 0.012, foot ? lead : z + C], [x, foot ? base(x, z + C * 0.6) : Y(0.7) - 0.024, z + C * 0.6], [x, foot ? base(x, z + 0.01) : y - 0.018, z + 0.01], [x, y - 0.006, z - 0.002]]; }), true, true));
  const q = (x: number) => 0.1 + 0.9 * ease((1 - Math.abs(x) / (w * 0.985)) / 0.08);
  dark.push(loft(fan(w * 0.985, 41).map((x): V[] => { const y = d.eY(x) + h(x), z = zt(x); return [[x, y - 0.004, z + 0.012], [x, y + 0.009 * q(x), z + 0.006], [x, y + 0.014 * q(x), z - 0.006], [x, y + 0.011 * q(x), z - 0.009 * q(x)], [x, y - 0.006, z - 0.004 * q(x)]]; }), true, true)); // резиновая кромка
  if (flap) { const W = w * 0.93, y0 = d.eY(0) + H + 0.048, f = foil(0.125, 0.014, 0.2), z = (x: number) => zt(x) + 0.03, yy = (x: number) => (d.eY(x) - d.eY(0)) * 0.9;
    skin.push(loft(fan(W, 41).map((x): V[] => f.map(([q, v]) => [x, y0 + yy(x) + v, z(x) + q])), true, true));
    for (const x of [-0.78, -0.27, 0.27, 0.78].map((q) => q * W)) { const s = Math.sign(x), y = y0 + yy(x), q = z(x); steel.push(panel(x, 0.007, [[q + 0.05, y - 0.062], [q + 0.05, y - 0.008], [q + 0.02, y - 0.004], [q - 0.045, y + 0.0], [q - 0.03, y - 0.05]], 0.008, [[[q + 0.036, y - 0.026], [q + 0.036, y - 0.018], [q - 0.012, y - 0.014], [q - 0.012, y - 0.022]]])); steel.push(...bolt([x + s * 0.004, y - 0.02, q + 0.012], [s, 0, 0], 0.0055)); } }
  return [{ part: 'trunk', geo: done(skin, 0.6), mat: 'skin' }, { part: 'trunk', geo: done(dark, 0.7), mat: 'dark' }, ...(steel.length ? [{ part: 'trunk', geo: done(steel, 0.6), mat: 'steel' as const }] : [])];
}
/** Плоская стальная лопатка поперёк багажника, как на овальных гонках: стоит под углом на полке с заклёпками и косынками */
function blade(d: Deck): Piece[] {
  const W = d.w, X = fan(W, 49), foot = (x: number) => d.eZ(x) + 0.05, top = (x: number) => 0.108 * Math.min(1, (1 - Math.abs(x) / W) / 0.045) ** 0.5, y0 = (x: number, o = 0) => d.yAt(x, foot(x) + o) ?? d.eY(x), smooth = even(X, X.map((x) => y0(x))), T: P2 = [-0.42, 0.907], skin: G[] = [], dark: G[] = [], steel: G[] = [];
  const at = (x: number, l: number, o: number): V => [x, smooth(x) + T[1] * l + T[0] * o * -1, foot(x) + T[0] * l + T[1] * o]; // вдоль листа и поперёк
  skin.push(loft(X.map((x): V[] => { const h = top(x); return [at(x, -0.012, 0.002), at(x, h * 0.5, 0.002), at(x, h, 0.002), at(x, h + 0.002, 0), at(x, h, -0.002), at(x, h * 0.5, -0.002), at(x, -0.012, -0.002)]; }), true, true));
  dark.push(loft(fan(W * 0.985, 41).map((x): V[] => { const f = foot(x), y = (o: number) => (d.yAt(x, f + o) ?? smooth(x)); return [[x, y(0.045) - 0.004, f + 0.045], [x, y(0.044) + 0.004, f + 0.043], [x, y(0.004) + 0.005, f + 0.004], [x, y(0.004) - 0.005, f + 0.004]]; }), true, true));
  for (const x of [-0.86, -0.6, -0.36, -0.12, 0.12, 0.36, 0.6, 0.86].map((k) => k * W)) { steel.push(...bolt([x, (d.yAt(x, foot(x) + 0.025) ?? smooth(x)) + 0.005, foot(x) + 0.025], [0, 1, 0], 0.0055)); }
  for (const x of [-0.74, -0.25, 0.25, 0.74].map((k) => k * W)) { const y = smooth(x), f = foot(x), [, hy, hz] = at(x, 0.082, 0.001), [, my, mz] = at(x, 0.0, 0.001); dark.push(panel(x, 0.005, [[mz, my - 0.004], [hz, hy], [hz + 0.016, hy], [f + 0.1, y + 0.012], [f + 0.1, y0(x, 0.1) - 0.004]], 0.006)); for (const l of [0.03, 0.068]) steel.push(...bolt(at(x, l, 0.0035), [0, T[0] * -1, T[1]], 0.0045).map((g) => g.translate(x > 0 ? 0.012 : -0.012, 0, 0))); }
  return [{ part: 'trunk', geo: done(skin, 0.5), mat: 'skin' }, { part: 'trunk', geo: done(dark, 0.5), mat: 'dark' }, { part: 'trunk', geo: done(steel), mat: 'steel' }];
}
/** Широкая полка на двух литых стойках: всё одного цвета, концы опущены */
function shelf(d: Deck): Piece[] {
  const W = d.w, H = 0.17, zc = d.eZ(0) + 0.05, y0 = d.eY(0) + H, f = foil(0.215, 0.028, 0.06), R = 0.05, skin: G[] = [], path: [number, number, number, number][] = [];
  for (const x of span(0, W - R, 14)) path.push([x, y0, 0, 1]); for (const a of span(Math.PI / 2, 0.35, 9).slice(1)) path.push([W - R + Math.cos(a) * R, y0 - R + Math.sin(a) * R, Math.cos(a), Math.sin(a)]);
  const all = [...path.slice(1).reverse().map(([x, y, a, c]): [number, number, number, number] => [-x, y, -a, c]), ...path]; skin.push(loft(all.map(([x, y, a, c], i): V[] => { const e = 1 - 0.22 * ease((Math.abs(i - (all.length - 1) / 2) / ((all.length - 1) / 2) - 0.75) / 0.25); return f.map(([q, v]) => [x + a * v, y + c * v, zc + q * e - (1 - e) * 0.05]); }), true, true));
  for (const s of [-1, 1]) { const px = s * W * 0.66, hw = 0.02; // стойка: обтекаемое сечение, внизу шире
    skin.push(loft(span(0, 1, 12).map((t): V[] => { const e = 1 + 0.45 * (1 - t) ** 3 + 0.25 * t ** 4, c = 0.085 * (1 + 0.35 * (1 - t) ** 2), z = zc + 0.075 - 0.06 * t; return Array.from({ length: 24 }, (_, i): V => { const a = (i / 24) * Math.PI * 2, x = px + Math.sin(a) * hw * e * (0.65 + 0.35 * Math.cos(a)), q = z + Math.cos(a) * c, lo = (d.yAt(x, Math.max(q, d.eZ(x) + 0.004)) ?? d.eY(px)) - 0.008; return [x, lo + (y0 - 0.004 - lo) * t, q]; }); }), true, true)); }
  return [{ part: 'trunk', geo: done(skin, 0.7), mat: 'skin' }];
}
/** Крыло для дрэга: длинный плоский лист далеко за кормой, большие щёки и трубчатые подпорки */
function drag(d: Deck): Piece[] {
  const W = 0.74, L = 0.46, H = 0.235, zf = d.eZ(0) + 0.16, y0 = d.eY(0) + H, a = 0.055, skin: G[] = [], dark: G[] = [], steel: G[] = [], Y = (z: number) => y0 + (zf - z) * a;
  const prof: P2[] = [[zf, -0.004], [zf - 0.002, 0.004], [zf - 0.02, 0.009], [zf - 0.12, 0.011], [zf - L + 0.03, 0.006], [zf - L, 0.018], [zf - L - 0.003, 0.016], [zf - L + 0.02, -0.002], [zf - 0.12, -0.006], [zf - 0.02, -0.008]]; skin.push(loft(span(-W, W, 9).map((x): V[] => prof.map(([z, v]) => [x, Y(z) + v, z])), true, true));
  for (const s of [-1, 1]) { const x = s * (W + 0.004); skin.push(panel(x, 0.005, [[zf + 0.03, Y(zf) - 0.05], [zf + 0.02, Y(zf) + 0.05], [zf - 0.1, Y(zf) + 0.085], [zf - L - 0.03, Y(zf - L) + 0.1], [zf - L - 0.035, Y(zf - L) - 0.075], [zf - 0.12, Y(zf) - 0.085]], 0.025));
    for (const k of [0.06, 0.16, 0.26, 0.36, 0.43]) steel.push(...bolt([x + s * 0.003, Y(zf - k) + 0.002, zf - k], [s, 0, 0], 0.005)); }
  for (const x of [-0.56, -0.19, 0.19, 0.56]) for (const k of [0.05, 0.15, 0.25, 0.35, 0.42]) steel.push(new THREE.CylinderGeometry(0.0045, 0.0052, 0.0025, 10).translate(x, Y(zf - k) + (k < 0.09 ? 0.0108 : 0.0125 - (k - 0.12) * 0.019), zf - k)); // заклёпки по рёбрам
  for (const s of [-1, 1]) { const x = s * 0.42, F = (z: number) => (d.yAt(x, z) ?? d.eY(x)), za = d.eZ(x) + 0.26, zb = d.eZ(x) + 0.045, t1 = zf - 0.08, t2 = zf - 0.3; steel.push(tube([[x, F(za) + 0.004, za], [x, Y(t1) - 0.008, t1]], 0.0095), tube([[x, F(zb) + 0.004, zb], [x, Y(t2) - 0.006, t2]], 0.0095), tube([[x, F(za) + 0.02, za - 0.006], [x, Y(t2) - 0.02, t2 + 0.006]], 0.007), tube([[x, F(zb) + 0.012, zb], [s * 0.16, Y(t2) - 0.006, t2]], 0.007));
    for (const z of [za, zb]) { dark.push(new THREE.CylinderGeometry(0.03, 0.032, 0.008, 28).translate(x, F(z) + 0.002, z)); for (const q of [0, 1, 2]) { const w = (q / 3) * Math.PI * 2 + 0.5; steel.push(...bolt([x + Math.cos(w) * 0.022, F(z) + 0.0065, z + Math.sin(w) * 0.022], [0, 1, 0], 0.0038)); } } for (const [tx, tz] of [[x, t1], [x, t2], [s * 0.16, t2]]) dark.push(box([tx - 0.014, Y(tz) - 0.02, tz - 0.018], [tx + 0.014, Y(tz) - 0.004, tz + 0.018])); }
  return [{ part: 'trunk', geo: done(skin, 0.5), mat: 'skin' }, { part: 'trunk', geo: done(steel, 0.8), mat: 'steel' }, { part: 'trunk', geo: done(dark), mat: 'dark' }];
}
/** Выдвижной спойлер: тонкая пластина на двух хромированных штоках над своей нишей */
function active(d: Deck): Piece[] {
  const W = d.w * 0.98, zc = (x: number) => d.eZ(x) + 0.075, H = 0.085, f = foil(0.165, 0.016, 0.2), skin: G[] = [], dark: G[] = [], steel: G[] = [], yy = (x: number) => (d.eY(x) - d.eY(0)) * 0.95, y0 = d.eY(0) + H;
  skin.push(loft(fan(W, 45).map((x): V[] => { const e = Math.sqrt(1 - Math.min(1, Math.abs(x / W)) ** 8) * 0.25 + 0.75; return f.map(([q, v]) => [x, y0 + yy(x) + v, zc(x) + q * e]); }), true, true));
  dark.push(loft(fan(W * 0.97, 61).map((x): V[] => { const z = d.eZ(x), y = (o: number) => (d.yAt(x, z + o) ?? d.eY(x)), k = Math.sqrt(1 - Math.min(1, Math.max(0, (Math.abs(x) / (W * 0.97) - 0.93) / 0.07)) ** 2) * 0.06 + 0.002, m = 0.09; return [[x, y(m + k) - 0.004, z + m + k], [x, y(m + k) + 0.002, z + m + k * 0.98], [x, y(m) + 0.0025, z + m], [x, y(m - k) + 0.002, z + m - k * 0.98], [x, y(m - k) - 0.004, z + m - k]]; }), true, true)); // ниша
  for (const s of [-1, 1]) for (const o of [0.024, -0.024]) { const x = s * W * 0.5, z = zc(x) + o * 0.8 + 0.01, lo = (d.yAt(x, z) ?? d.eY(x)); steel.push(tube([[x + o * s, lo - 0.002, z], [x + o * s, y0 + yy(x) - 0.006 - (o < 0 ? 0 : 0.002), z - 0.012]], 0.007)); dark.push(new THREE.CylinderGeometry(0.013, 0.014, 0.008, 20).translate(x + o * s, lo + 0.004, z)); }
  for (const s of [-1, 1]) { const x = s * W * 0.5, z = zc(x); dark.push(box([x - 0.045, y0 + yy(x) - 0.018, z - 0.03], [x + 0.045, y0 + yy(x) - 0.007, z + 0.032])); }
  return [{ part: 'trunk', geo: done(skin, 0.6), mat: 'skin' }, { part: 'trunk', geo: done(dark, 0.6), mat: 'dark' }, { part: 'trunk', geo: done(steel, 0.8), mat: 'chrome' }];
}
/** Крыло одной дугой: концы стоят на крышке, в хвосте стоп-сигнал */
function arch(d: Deck): Piece[] {
  const W = d.w * 0.93, top = d.eY(0) + 0.13, R = 0.06, ye = d.eY(W), ze = d.eZ(W) + 0.135, zm = d.eZ(0) + 0.1, path: { x: number; y: number; n: P2 }[] = [];
  for (const y of span(ye + 0.02, top - R, 6)) path.push({ x: W, y, n: [1, 0] }); for (const a of span(0, Math.PI / 2, 11).slice(1)) path.push({ x: W - R + Math.cos(a) * R, y: top - R + Math.sin(a) * R, n: [Math.cos(a), Math.sin(a)] }); for (const x of span(W - R, 0, 12).slice(1)) path.push({ x, y: top, n: [0, 1] });
  const full = [...path, ...path.slice(0, -1).reverse().map((p) => ({ x: -p.x, y: p.y, n: [-p.n[0], p.n[1]] as P2 }))], a = foil(0.15, 0.026, 0), legs = [{ ...full[0], y: -9 }, ...full, { ...full[full.length - 1], y: -9 }];
  const g = loft(legs.map((p): V[] => { const k = Math.min(1, Math.abs(p.x) / W) ** 2, z = zm + (ze - zm) * k; return a.map(([q, v]) => [p.x + p.n[0] * v, p.y < 0 ? (d.yAt(p.x + p.n[0] * v, z + q) ?? ye) - 0.012 : p.y + p.n[1] * (v - q * 0.1), z + q] as V); }), true, true), [q, v] = a[14];
  return [{ part: 'trunk', geo: done([g], 0.7), mat: 'skin' }, { part: 'trunk', geo: done([box([-0.17, top + v - q * 0.1 - 0.004, zm + q - 0.003], [0.17, top + v - q * 0.1 + 0.005, zm + q + 0.012])]), mat: 'belt' }];
}
/** Тонкое крыло над кромкой багажника из обвеса «Автобан»: концы опущены, середина на двух ножках */
export function floatWing(b: Body): Piece[] {
  const d = measure(b, ...DIM[b.id].deck), w = d.w, W = w * 1.02, f = foil(0.165, 0.017, 0.1), h = (x: number) => 0.024 + 0.042 * ease((1 - Math.abs(x) / W) / 0.3), z = (x: number) => d.eZ(x) + 0.028, g: G[] = [];
  g.push(loft(span(-W, W, 45).map((x): V[] => f.map(([q, v]) => [x, d.eY(x) + h(x) + v, z(x) + q])), true, true));
  g.push(loft(span(-w * 0.97, w * 0.97, 41).map((x): V[] => { const y = d.eY(x), e = d.eZ(x), at = (o: number) => d.yAt(x, e + o) ?? y; return [[x, at(0.11) - 0.01, e + 0.11], [x, at(0.1) + 0.005, e + 0.1], [x, at(0.05) + 0.007, e + 0.05], [x, y + 0.012, e - 0.004], [x, y + 0.002, e - 0.008], [x, y - 0.015, e + 0.01]]; }), true, true));
  for (const x of [-0.46, 0.46].map((k) => k * w)) { const y = d.eY(x), q = z(x); g.push(panel(x, 0.014, [[q + 0.045, y - 0.004], [q + 0.03, y + h(x) + 0.001], [q - 0.03, y + h(x) - 0.006], [q - 0.02, y - 0.004]], 0.004)); }
  return [{ part: 'trunk', geo: done(g, 0.6), mat: 'skin' }];
}
/** Гоночное крыло. two — второй ярус снизу, neck — держат сверху «лебединой шеей», twist — середина стоит круче концов, plate — форма щеки */
interface Race { H: number; W: number; c: number; dz: number; a: number; px: number; two?: boolean; neck?: boolean; twist?: number; plate: 'race' | 'tall' | 'cup' | 'max' }
export const RACE: Record<string, Race> = {
  'car2:drift': { H: 0.3, W: 0.78, c: 0.27, dz: -0.02, a: 0.12, px: 0.5, twist: 0.13, plate: 'tall' },
  'car3:cup': { H: 0.19, W: 0.72, c: 0.23, dz: 0, a: 0.1, px: 0.6, neck: true, plate: 'cup' },
  'car5:swan': { H: 0.27, W: 0.84, c: 0.27, dz: 0, a: 0.14, px: 0.55, neck: true, plate: 'race' },
  'car5:double': { H: 0.33, W: 0.76, c: 0.27, dz: 0.02, a: 0.16, px: 0.42, two: true, plate: 'race' },
  /* большое крыло из обвеса «Ле-Ман» */ 'car5:max': { H: 0.34, W: 0.9, c: 0.31, dz: -0.07, a: 0.16, px: 0.55, neck: true, plate: 'max' },
};
export function race(b: Body, o: Race): Piece[] {
  const D = measure(b, ...DIM[b.id].deck), w = D.w, zc = D.eZ(0) + o.dz, { H, W, c } = o, g: G[] = [], dark: G[] = [], steel: G[] = [], an = (x: number) => o.a + (o.twist ?? 0) * ease((0.62 - Math.abs(x) / W) / 0.24), rise = (x: number) => (o.twist ? 0.035 * ease((0.62 - Math.abs(x) / W) / 0.24) : 0);
  const yT = D.eY(0) + H, yL = D.eY(0) + H * 0.5, plane = (y: number, ch: number, z: number, a: (x: number) => number, up: (x: number) => number) => g.push(loft(span(-W, W, o.twist ? 61 : 25).map((x): V[] => foil(ch, 0.032, a(x)).map(([q, v]) => [x, y + v + up(x), z + q])), true, true));
  /** Высота поверхности крыла в точке at: s 1 — верх, -1 — низ */
  const face = (y: number, ch: number, a: number, z: number, at: number, s: number) => { const f = foil(ch, 0.032, a), l = s > 0 ? f.slice(0, 15) : [f[0], ...f.slice(15).reverse(), f[14]]; for (let i = 1; i < l.length; i++) { const [z1, y1] = l[i - 1], [z2, y2] = l[i], q = (at - z - z1) / (z2 - z1); if (q >= 0 && q <= 1) return y + y1 + (y2 - y1) * q; } return y; };
  plane(yT, c, zc, an, rise); if (o.two) plane(yL, c * 0.72, zc + 0.03, () => 0.1, () => 0);
  dark.push(loft(span(-W + 0.006, W - 0.006, o.twist ? 61 : 2).map((x): V[] => { const [q, v] = foil(c, 0.032, an(x))[14], y = yT + v + rise(x), z = zc + q; return [[x, y - 0.004, z - 0.002], [x, y + 0.014, z - 0.002], [x, y + 0.014, z + 0.002], [x, y - 0.004, z + 0.002]]; }), true, true)); // закрылок-гребешок по хвосту
  for (const s of [-1, 1]) {
    // боковина: скруглённая пластина с прорезями и болтами
    const x = s * (W + 0.004), top = yT + 0.04, lo = yT - { race: o.two ? H * 0.5 + 0.075 : 0.095, max: 0.15, cup: 0.075, tall: 0.15 }[o.plate], slots = (o.two ? [0, 1, 2, 3] : o.plate === 'tall' ? [] : [0, 1, 2]).map((i): P2[] => { const z = zc - 0.085 - i * 0.026, y = yT - (o.two ? 0.03 : 0.022); return [[z, y], [z - 0.011, y], [z - 0.002, y - 0.036], [z + 0.009, y - 0.036]]; });
    if (o.plate === 'tall') { dark.push(panel(x, 0.008, [[zc + 0.14, yT - 0.05], [zc + 0.13, yT + 0.03], [zc + 0.02, yT + 0.05], [zc - 0.225, yT + 0.085], [zc - 0.225, yT - 0.02], [zc - 0.17, lo], [zc + 0.02, lo], [zc + 0.1, yT - 0.11]], 0.02, [[[zc + 0.03, lo + 0.03], [zc + 0.07, yT - 0.085], [zc - 0.12, yT - 0.085], [zc - 0.15, lo + 0.03]]])); }
    else if (o.plate === 'cup') dark.push(panel(x, 0.008, [[zc + 0.11, yT - 0.01], [zc + 0.05, yT + 0.022], [zc - 0.16, yT + 0.045], [zc - 0.185, yT - 0.03], [zc - 0.13, lo], [zc + 0.06, lo + 0.006]], 0.03, slots.slice(0, 2)));
    else dark.push(panel(x, 0.009, [[zc + 0.125, yT - 0.012], [zc + 0.075, top - 0.006], [zc - 0.19, top + 0.024], [zc - 0.215, top + 0.02], [zc - 0.205, yT - 0.02], [zc - 0.15, lo + 0.014], [zc - 0.05, lo], [zc + 0.1, lo + 0.004], [zc + 0.13, lo + 0.03]], 0.02, slots));
    for (const [y, z] of [[yT + 0.004, zc + 0.05], [yT - 0.018, zc - 0.03], ...(o.two ? [[yL, zc + 0.05], [yL - 0.008, zc - 0.02]] : [])]) steel.push(...bolt([x + s * 0.0045, y, z], [s, 0, 0], 0.006));
    // стойка: «лебединая шея» держит сверху, прямая подпирает снизу
    const px = s * w * o.px, ky = D.eY(px), kz = D.eZ(px), a = kz + 0.05, e = kz + 0.215, pts = span(px - 0.036, px + 0.036, 5).flatMap((x) => span(a - 0.012, e + 0.012, 9).map((z) => [x, z, D.yAt(x, z) ?? ky])), B = (x: number, z: number) => [1, x - px, z - kz, (z - kz) ** 2], pf = fit(pts.map(([x, z]) => B(x, z)), pts.map((p) => p[2])), over = Math.min(0.008, Math.max(...pts.map(([x, z, v]) => v - pf(B(x, z))))), YY = (x: number, z: number) => pf(B(x, z)) + over, Y = (z: number) => YY(px, z), up = (z: number) => face(yT + rise(px), c, an(px), zc, z, 1), un = (z: number) => face(yT + rise(px), c, an(px), zc, z, -1) + 0.003;
    if (o.two) { const ul = (z: number) => face(yL, c * 0.72, 0.1, zc + 0.03, z, -1) + 0.003, o2 = (z: number) => face(yL, c * 0.72, 0.1, zc + 0.03, z, 1) - 0.003;
      dark.push(panel(px, 0.012, [[e, Y(e) - 0.008], [zc + 0.09, ul(zc + 0.09)], [zc - 0.05, ul(zc - 0.05)], [a, Y(a) - 0.008]], 0.006, [[[(e + a) / 2 + 0.035, ky + 0.035], [zc + 0.045, ul(zc) - 0.022], [zc - 0.015, ul(zc) - 0.022], [(e + a) / 2 - 0.04, ky + 0.035]]]), panel(px, 0.012, [[zc + 0.075, o2(zc + 0.075)], [zc + 0.05, un(zc + 0.05)], [zc - 0.06, un(zc - 0.06)], [zc - 0.045, o2(zc - 0.045)]], 0.004));
    } else if (!o.neck) { const h = yT - ky, P = (t: number, z: number) => ky + h * t + (z - z), m = (e + a) / 2; // прямая стойка с треугольными облегчениями
      dark.push(panel(px, 0.012, [[e, Y(e) - 0.008], [zc + 0.085, un(zc + 0.085)], [zc - 0.06, un(zc - 0.06)], [a, Y(a) - 0.008]], 0.006, [[[m + 0.05, P(0.13, 0)], [m + 0.022, P(0.42, 0)], [m - 0.05, P(0.13, 0)]], [[m + 0.008, P(0.5, 0)], [zc + 0.05, P(0.8, 0)], [zc - 0.028, P(0.8, 0)]]])); for (const z of [zc - 0.035, zc + 0.05]) for (const q of [-1, 1]) steel.push(...bolt([px + q * 0.006, un(z) - 0.014, z], [q, 0, 0], 0.005));
    } else { const n = zc + c * 0.35, hi = up(zc + 0.05);
      dark.push(panel(px, 0.012, [[e, Y(e) - 0.008], [n + 0.06, yT - H * 0.35], [n + 0.055, hi + 0.012], [n + 0.005, hi + 0.045], [zc - 0.07, up(zc - 0.07) + 0.026], [zc - 0.08, up(zc - 0.08) - 0.003], [zc - 0.01, up(zc - 0.01) - 0.003], [zc + 0.055, hi - 0.002], [n + 0.014, hi + 0.004], [n + 0.018, yT - 0.012], [n - 0.03, yT - H * 0.5], [a, Y(a) - 0.008]], 0.016, [[[(e + a) / 2 + 0.03, ky + 0.04], [n + 0.02, yT - H * 0.5], [n - 0.008, yT - H * 0.5], [(e + a) / 2 - 0.035, ky + 0.04]]])); for (const z of [zc - 0.055, zc + 0.02]) for (const q of [-1, 1]) steel.push(...bolt([px + q * 0.006, up(z) + 0.012, z], [q, 0, 0], 0.005)); }
    // опорная площадка по форме крышки, четыре болта
    const foot = span(a - 0.012, e + 0.012, 9), wide = 0.034; dark.push(loft(foot.map((z, i): V[] => { const q = i === 0 || i === 8 ? 0.022 : wide, P = (o: number, h: number): V => [px + o, YY(px + o, z) + h, z]; return [P(-q, -0.014), P(-q, 0.003), P(-q + 0.004, 0.006), P(q - 0.004, 0.006), P(q, 0.003), P(q, -0.014)]; }), true, true));
    for (const z of [a + 0.012, e - 0.012]) for (const q of [-1, 1]) steel.push(...bolt([px + q * 0.021, YY(px + q * 0.021, z) + 0.007, z], [0, 1, 0], 0.0065));
  }
  return [{ part: 'trunk', geo: done(g, 0.7), mat: 'skin' }, { part: 'trunk', geo: done(dark, 0.5), mat: 'carbon' }, { part: 'trunk', geo: done(steel), mat: 'steel' }];
}
/** Хвостик на пятой двери под стеклом: клин по форме двери */
function hatch(b: Body): Piece[] {
  const F = new Field(b.parts, (p, m) => /^(trunk|body)$/.test(p) && m === 'paint'), W = 0.56, ya = 0.82, xs = span(-W, W, 25), zAt = (y: number) => even(xs, xs.map((x) => { const a = F.hit(2, -1, x, y), c = F.hit(2, -1, -x, y); const q = Math.min(a ?? 9, c ?? 9); return q < -1.5 ? q : null; })), hi = zAt(ya), lo = zAt(ya - 0.055), k = (x: number) => Math.sqrt(1 - Math.min(1, Math.abs(x / W)) ** 6), out = (x: number) => 0.012 + 0.062 * k(x);
  const X = fan(W, 45), g = loft(X.map((x): V[] => { const t = hi(x) - out(x), e = 0.02 * k(x); return [[x, ya - 0.004, hi(x) + 0.03], [x, ya + 0.004, hi(x) + 0.004], [x, ya + 0.006 + e * 0.3, hi(x) - out(x) * 0.5], [x, ya + 0.008 + e, t], [x, ya + 0.004 + e, t - 0.003], [x, ya - 0.004 + e * 0.6, t + 0.004], [x, ya - 0.03, (lo(x) + t) / 2 + 0.006], [x, ya - 0.055, lo(x) - 0.001], [x, ya - 0.06, lo(x) + 0.03]]; }), true, true);
  return [{ part: 'trunk', geo: done([g], 0.7), mat: 'skin' }];
}
export function wing(b: Body, kind: string): Piece[] {
  const r = RACE[b.id + ':' + kind]; if (r) return race(b, r); if (kind === 'hatch') return hatch(b);
  const [z0, z1, w] = DIM[b.id].deck, at = (q = w) => (b.id === 'car5' ? measure(b, -1.86, z1, q, /^(trunk|body)$/, 0.045, 0.06) : b.id === 'car3' ? measure(b, z0, z1, 0.6, undefined, undefined, 0.09) : measure(b, z0, z1, q, undefined, b.id === 'car2' ? 0.07 : undefined));
  switch (kind) {
    case 'tail': return lip(at(0.86), 0.085, 0.27, 1.9, 0.12, 0);
    case 'blade': return blade(at(0.84));
    case 'shelf': return shelf(at(0.85));
    case 'drag': return drag(at(0.8));
    case 'rim2': return lip(at(), 0.034, 0.085, 1.5, 0.14, 0.006);
    case 'boot': return boot(at(), false);
    case 'evo': return boot(at(), true);
    case 'visor': return visor(at(), 0.13, 0.014, 'trunk');
    case 'visor2': return visor(at(), 0.14, 0.004, 'trunk', 0.052);
    case 'edge': return lip(at(w * 0.88), 0.03, 0.07, 1.4, 0.16, 0.007);
    case 'roof': return visor(measure(b, -1, -1.5, 0.52, /^top$/, 0.16), 0.13, 0.012, 'top');
    case 'active': return active(at(w * 0.94));
    case 'arch': return arch(at());
    case 'gurney': return lip(at(0.72), 0.045, 0.12, 1.7, 0.1, 0.016);
    case 'long': return lip(at(0.76), 0.1, 0.17, 1.9, 0.09, 0.01);
  }
  return [];
}
