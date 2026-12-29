// Наклейки: одна картинка на машину — левый борт, правый борт и вид сверху. Шейдер краски накладывает её на кузов под лак.
import * as THREE from 'three';
import type { CarDef } from './config.ts';
const W = 2048, H = 1024, SIDE = 340, TOP = 344; // высота борта 1.5 м, ширина сверху 2.1 м
type C = CanvasRenderingContext2D;
/** Середина двери (z), низ и верх бортов по машинам */
const SPOT: Record<string, { door: number; lo: number; hi: number }> = { car1: { door: 0.15, lo: 0.3, hi: 0.86 }, car2: { door: 0.2, lo: 0.3, hi: 0.84 }, car3: { door: 0.08, lo: 0.24, hi: 0.76 }, car4: { door: 0.36, lo: 0.3, hi: 0.9 }, car5: { door: 0.28, lo: 0.26, hi: 0.8 } };
const mix = (a: string, b: string, k: number) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();
export function vinyl(def: CarDef, kind: string, color: string, digits: string): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!, half = def.half[1], px = W / (2 * half), py = SIDE / 1.5, s = SPOT[def.id];
  g.lineJoin = 'round'; const light = mix(color, '#ffffff', 0.45), dark = mix(color, '#000000', 0.55);
  /** Рисует оба борта: z от носа (0) к корме, y вверх, в метрах. flip — отразить надпись на правом борту */
  const sides = (f: (g: C, flip: boolean) => void) => [0, 1].forEach((k) => { g.save(); g.beginPath(); g.rect(0, k * SIDE, W, SIDE); g.clip(); g.translate(0, (k + 1) * SIDE); g.scale(px, -py); f(g, k === 1); g.restore(); });
  /** Вид сверху: z от носа, x от оси */
  const top = (f: (g: C) => void) => { g.save(); g.beginPath(); g.rect(0, 2 * SIDE, W, TOP); g.clip(); g.translate(0, 2 * SIDE + TOP / 2); g.scale(px, TOP / 2.1); f(g); g.restore(); };
  const L = 2 * half, dz = half - s.door, poly = (g: C, p: number[]) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g[i ? 'lineTo' : 'moveTo'](p[i], p[i + 1]); g.closePath(); g.fill(); };
  const text = (g: C, t: string, x: number, y: number, h: number, flip: boolean, lean = 0) => { g.save(); g.translate(x, y); g.scale(flip ? -h / 100 : h / 100, -h / 100); g.transform(1, 0, -lean, 1, 0, 0); g.font = '900 130px "Arial Black", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 0, 6); g.restore(); };
  let seed = 7; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pale = new THREE.Color(color).getHSL({ h: 0, s: 0, l: 0 }).l > 0.6, ink = pale ? '#101114' : '#f4f4f4';
  /** Фигура в метрах нужным цветом */
  const P = (g: C, col: string, ...p: number[]) => { g.fillStyle = col; poly(g, p); };
  /** Полоса поперёк машины: борта и верх совпадают по z */
  const band = (a: number, b: number) => { sides((g) => g.fillRect(a, 0, b - a, 1.5)); top((g) => g.fillRect(a, -1.05, b - a, 2.1)); };
  /** Номер на крыше или капоте: читается спереди */
  const topNum = (g: C, z: number, h: number, back = false) => { g.save(); g.translate(z, 0); g.rotate(back ? -Math.PI / 2 : Math.PI / 2); g.scale(-1, -1); text(g, digits, 0, 0, h, true); g.restore(); };
  g.fillStyle = color;
  if (kind === 'stripes') top((g) => { for (const q of [-1, 1]) { g.fillRect(0, q * 0.17 - 0.1, L, 0.2); g.fillRect(0, q * 0.3 - 0.008, L, 0.016); } });
  if (kind === 'offset') top((g) => { g.fillRect(0, 0.2, L, 0.24); g.fillRect(0, 0.13, L, 0.035); g.fillRect(0, 0.07, L, 0.014); });
  if (kind === 'side') sides((g) => { poly(g, [0, s.lo + 0.1, L, s.lo + 0.2, L, s.lo + 0.02, 0, s.lo + 0.05]); poly(g, [0, s.lo + 0.13, L, s.lo + 0.24, L, s.lo + 0.222, 0, s.lo + 0.118]); });
  if (kind === 'two') sides((g) => { const y = s.lo + (s.hi - s.lo) * 0.52; g.beginPath(); g.moveTo(0, y - 0.02); g.bezierCurveTo(L * 0.3, y + 0.04, L * 0.6, y - 0.05, L, y + 0.06); g.lineTo(L, 0); g.lineTo(0, 0); g.fill(); g.strokeStyle = light; g.lineWidth = 0.012; g.beginPath(); g.moveTo(0, y + 0.01); g.bezierCurveTo(L * 0.3, y + 0.07, L * 0.6, y - 0.02, L, y + 0.09); g.stroke(); });
  if (kind === 'number') {
    const y = (s.lo + s.hi) / 2 + 0.01, r = (s.hi - s.lo) * 0.43;
    top((g) => { g.fillRect(0, -0.24, L, 0.48); });
    sides((g, flip) => { poly(g, [0, y - 0.07, L, y - 0.07, L, y + 0.07, 0, y + 0.07]); g.fillStyle = ink; g.beginPath(); g.ellipse(dz, y, r * 1.06, r * 1.06, 0, 0, 7); g.fill(); g.fillStyle = color; g.beginPath(); g.ellipse(dz, y, r, r, 0, 0, 7); g.fill(); g.fillStyle = ink; text(g, digits, dz, y, r * (digits.length > 2 ? 0.78 : 1.05), flip); });
    top((g) => { g.fillStyle = ink; const z = L * 0.17; g.beginPath(); g.ellipse(z, 0, 0.27, 0.27, 0, 0, 7); g.fill(); g.fillStyle = color; g.beginPath(); g.ellipse(z, 0, 0.25, 0.25, 0, 0, 7); g.fill(); g.fillStyle = ink; g.save(); g.translate(z, 0); g.rotate(Math.PI / 2); g.scale(-1, -1); text(g, digits, 0, 0, digits.length > 2 ? 0.2 : 0.27, true); g.restore(); });
  }
  if (kind === 'checker') {
    const n = 0.082, y0 = 0.605; // лента над молдингом и такая же через крышу
    sides((g) => { for (let i = 0; i * n < L; i++) for (let k = 0; k < 3; k++) if ((i + k) % 2) g.fillRect(i * n, y0 + k * n, n, n); g.fillRect(0, y0 - 0.022, L, 0.012); g.fillRect(0, y0 + 3 * n + 0.01, L, 0.012); });
    top((g) => { for (let i = 0; i * n < L; i++) for (let k = -3; k < 3; k++) if ((i + k + 99) % 2) g.fillRect(i * n, k * n, n, n); for (const q of [-1, 1]) g.fillRect(0, q * (3 * n + 0.016) - 0.006, L, 0.012); });
  }
  if (kind === 'claws') sides((g) => { for (let i = 0; i < 4; i++) { const z = dz - 0.05 + i * 0.2, k = [0.8, 1, 0.95, 0.7][i], y = s.hi + 0.02 - (1 - k) * 0.1, b = s.hi - (s.hi - s.lo) * k; g.beginPath(); g.moveTo(z - 0.16, y); g.quadraticCurveTo(z + 0.12, (y + b) / 2 + 0.1, z + 0.36, b); g.quadraticCurveTo(z + 0.02, (y + b) / 2 + 0.02, z - 0.16, y); g.fill(); g.beginPath(); g.moveTo(z - 0.09, y - 0.1); g.lineTo(z + 0.0, y - 0.14); g.lineTo(z - 0.02, y - 0.1); g.fill(); } });
  if (kind === 'bolt') { const y = (s.lo + s.hi) / 2; const b = (g: C, o: number, k: number) => poly(g, [0.1, y + 0.02 * k, dz - 0.35, y + 0.15 * k + o, dz - 0.42, y + 0.02 + o, dz + 0.35, y + 0.17 * k + o, dz + 0.25, y + 0.03 + o, L - 0.05, y + 0.13 + o, dz + 0.5, y - 0.12 * k + o, dz + 0.55, y + 0.0 + o, dz - 0.2, y - 0.16 * k + o, dz - 0.12, y - 0.04 + o]); sides((g) => { g.fillStyle = dark; b(g, -0.025, 1.12); g.fillStyle = color; b(g, 0, 1); }); }
  if (kind === 'flames') {
    const tongue = (g: C, z: number, y: number, l: number, h: number) => { g.moveTo(z, y - h); g.bezierCurveTo(z + l * 0.35, y - h * 1.1, z + l * 0.5, y + h * 0.5, z + l, y + h * 0.35); g.bezierCurveTo(z + l * 0.55, y + h * 1.3, z + l * 0.3, y + h * 0.4, z, y + h); };
    const fire = (g: C, y0: number, y1: number, len: number) => { const n = 5, h = (y1 - y0) / n / 1.35; for (const [k, col] of [[1, dark], [0.86, color], [0.55, light]] as const) { g.fillStyle = col; g.beginPath(); for (let i = 0; i < n; i++) { const y = y0 + ((i + 0.5) / n) * (y1 - y0); tongue(g, -0.02, y, len * k * [0.72, 1, 0.8, 0.95, 0.62][i], h * (0.6 + 0.4 * k)); } g.fill('nonzero'); g.fillRect(-0.02, y0, len * k * 0.22, y1 - y0); } };
    sides((g) => fire(g, s.lo - 0.02, s.hi + 0.04, L * 0.56)); top((g) => fire(g, -0.95, 0.95, L * 0.3));
  }
  if (kind === 'camo') { const blob = (g: C, w: number, h0: number, h1: number, col: string, n: number) => { g.fillStyle = col; for (let i = 0; i < n; i++) { const x = R() * w, y = h0 + R() * (h1 - h0); g.beginPath(); for (let k = 0; k < 9; k++) { const a = (k / 9) * 6.283, r = 0.07 + R() * 0.16; g[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r * 1.7, y + Math.sin(a) * r * 0.8); } g.closePath(); g.fill(); } }; const all = (g: C, a: number, b: number, n: number) => { blob(g, L, a, b, color, n); blob(g, L, a, b, dark, n * 0.6); blob(g, L, a, b, light, n * 0.35); }; sides((g) => { all(g, 0, 1.5, 70); }); top((g) => all(g, -1.05, 1.05, 90)); }
  if (kind === 'shards') { // угловатые куски двух цветов: крылья, задние бока, низ дверей, углы бамперов
    const grey = '#4b4c51', m = s.lo, h = s.hi - s.lo, Y = (k: number) => m + h * k, B = (g: C, col: string, p: number[]) => { g.fillStyle = col; poly(g, p.map((v, i) => (i % 2 ? Y(v) : v * L))); };
    sides((g) => {
      B(g, color, [0.03, 1.3, 0.2, 0.86, 0.33, 0.8, 0.4, 1.02, 0.4, 1.4, 0.03, 1.4]); B(g, grey, [0.33, 0.8, 0.4, 1.02, 0.4, 1.4, 0.445, 1.4, 0.425, 0.92, 0.36, 0.62]); // над передним колесом
      B(g, grey, [0, 0.72, 0.13, 0.8, 0.12, 0.6, 0, 0.3]); B(g, color, [0, 0.3, 0.075, 0.5, 0.1, -0.5, 0, -0.5]); // угол переднего бампера
      B(g, grey, [0.3, 0.12, 0.5, 0.2, 0.56, 0.0, 0.52, -0.5, 0.3, -0.5]); B(g, color, [0.46, 0.18, 0.585, 0.3, 0.72, -0.02, 0.72, -0.5, 0.52, -0.5]); // низ двери
      B(g, grey, [0.61, 1.12, 0.7, 1.9, 0.79, 1.9, 0.72, 0.9, 0.735, 0.35, 0.69, 0.6]); B(g, color, [0.63, 2.4, 0.76, 2.4, 0.9, 0.98, 0.86, 0.72, 0.72, 0.66, 0.735, 1.1]); // задний бок
      B(g, color, [0.9, 0.42, 1, 0.52, 1, 0.2, 0.93, -0.1, 0.87, -0.5, 0.87, 0.2]); B(g, grey, [0.93, -0.1, 1, 0.2, 1, -0.5, 0.9, -0.5]);
    });
    top((g) => { for (const q of [-1, 1]) { const A = (col: string, p: number[]) => { g.fillStyle = col; poly(g, p.map((v, i) => (i % 2 ? v * q : v * L))); };
      A(color, [0, 0.3, 0.02, 0.36, 0.34, 0.7, 0.38, 0.62, 0.41, 1.1, 0, 1.1]); A(grey, [0.34, 0.7, 0.38, 0.62, 0.45, 0.66, 0.44, 1.1, 0.38, 1.1]);
      A(color, [0.6, 0.36, 0.67, 0.3, 0.88, 0.62, 0.92, 1.1, 0.74, 1.1, 0.7, 0.74]); A(grey, [0.67, 0.6, 0.7, 0.74, 0.74, 1.1, 0.68, 1.1, 0.64, 0.8]); A(color, [0.975, 0.55, 1, 0.5, 1, 1.1, 0.95, 1.1]); } });
  }
  /* ---------- Громила ---------- */
  if (kind === 'bee') { band(4.4, 4.47); band(4.52, 4.86); band(4.91, 4.98); }
  if (kind === 'hockey') { // клюшка: тонкая ручка по плечу, крюк уходит на багажник
    sides((g) => { poly(g, [0.42, 0.79, 3.9, 0.765, 4.47, 0.765, 4.66, 0.9, 4.66, 1.5, 4.3, 1.5, 4.3, 0.93, 4.2, 0.845, 3.9, 0.835, 0.42, 0.812]); poly(g, [0.5, 0.768, 3.9, 0.737, 4.5, 0.737, 4.72, 0.888, 4.72, 1.5, 4.703, 1.5, 4.703, 0.896, 4.492, 0.752, 3.9, 0.75, 0.5, 0.777]); });
    top((g) => { g.fillRect(4.3, -1.05, 0.36, 2.1); g.fillRect(4.703, -1.05, 0.017, 2.1); });
  }
  if (kind === 'drag') { // перед другого цвета, край стекает к заднему колесу
    const edge = (g: C, col: string, d: number) => { g.fillStyle = col; g.beginPath(); g.moveTo(-0.1, -0.1); g.lineTo(-0.1, 1.6); g.lineTo(1.5 + d, 1.6); g.lineTo(1.5 + d, 0.9); g.bezierCurveTo(1.62 + d, 0.62, 2.2 + d, 0.52 + d * 0.15, 3.66 + d * 1.6, 0.4 + d * 0.1); g.bezierCurveTo(2.6 + d, 0.42 - d * 0.2, 2.1 + d, 0.36 - d * 0.4, 1.7 + d, -0.1); g.fill(); };
    sides((g) => { edge(g, light, 0.13); g.save(); g.globalCompositeOperation = 'destination-out'; edge(g, '#000', 0.1); g.restore(); edge(g, dark, 0.055); edge(g, color, 0); });
    top((g) => { P(g, light, 0, -1.05, 1.63, -1.05, 1.63, 1.05, 0, 1.05); g.clearRect(0, -1.05, 1.6, 2.1); P(g, dark, 0, -1.05, 1.555, -1.05, 1.555, 1.05, 0, 1.05); P(g, color, 0, -1.05, 1.5, -1.05, 1.5, 1.05, 0, 1.05); P(g, dark, 1.7, -0.3, 5.0, -0.02, 5.0, 0.02, 1.7, 0.3); P(g, color, 1.7, -0.26, 4.6, -0.012, 4.6, 0.012, 1.7, 0.26); });
  }
  /* ---------- Кирпич ---------- */
  if (kind === 'tri') { // три ленты веером: у носа узкие, к корме шире
    const col = [dark, color, light];
    sides((g) => col.forEach((c, i) => { const a = 0.034, b = 0.082, y = 0.605; P(g, c, 0, y + a * i, L, y + b * i, L, y + b * (i + 1) + 0.001, 0, y + a * (i + 1) + 0.001); }));
    top((g) => col.forEach((c, i) => { const a = 0.06, b = 0.17, k = i - 1.5; P(g, c, 0, a * k, L, b * k, L, b * (k + 1) + 0.001, 0, a * (k + 1) + 0.001); }));
  }
  if (kind === 'drift') { // корма цветная, вперёд уходят косые ленты
    const cut = (g: C, a: number, b: number, col: string) => P(g, col, a - 0.42, 0, b - 0.42, 0, b + 0.42, 1.2, b + 0.42, 1.5, a + 0.42, 1.5, a + 0.42, 1.2);
    sides((g, flip) => { cut(g, 2.86, 5.4, color); cut(g, 2.66, 2.8, color); cut(g, 2.52, 2.58, light); g.fillStyle = color; text(g, 'DRIFT', 1.72, 0.725, 0.17, flip, 0.22); });
    top((g) => { const v = (a: number, b: number, col: string, d: number, w: number) => { for (const q of [-1, 1]) P(g, col, a, 0, b, 0, b - d * w, q * w, a - d * w, q * w); }; g.fillStyle = color; g.fillRect(3.4, -1.05, 1, 2.1); for (const [z, w] of [[0.34, 0.5], [2.02, 0.56]]) { v(z, z + 0.05, light, -0.45, w); v(z + 0.1, z + 0.22, color, -0.45, w); v(z + 0.27, z + 0.52, color, -0.45, w); } });
  }
  /* ---------- Оса ---------- */
  if (kind === 'hive') { // соты: у кормы крупные, к носу тают
    const w = 0.074, dx = w * 1.5, dy = w * Math.sqrt(3), hex = (g: C, x: number, y: number, r: number) => { g.beginPath(); for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3; g[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); g.fill(); };
    const comb = (g: C, a: number, b: number) => { for (let i = 0; i * dx < L + w; i++) for (let j = Math.floor(a / dy); j * dy < b + dy; j++) { const x = i * dx, y = (j + (i % 2) / 2) * dy, k = Math.min(1, Math.max(0, (x / L - 0.22) / 0.42)), q = R(); if (k < 0.12) continue; g.fillStyle = q < 0.13 ? light : q > 0.85 ? dark : color; hex(g, x, y, w * 0.92 * k); } };
    sides((g) => comb(g, 0, 1.5)); top((g) => comb(g, -1.05, 1.05));
  }
  if (kind === 'wasp') { // жало: полосатое брюшко сзади, остриё на переднем крыле
    sides((g) => { const y = 0.57, W = (x: number) => 0.012 + 0.15 * Math.min(1, Math.max(0, (x - 1.0) / 2.5)) ** 1.5, seg = (a: number, b: number, col: string) => { const p: number[] = [], n = 14; for (let i = 0; i <= n; i++) { const x = a + ((b - a) * i) / n; p.push(x + W(x) * 0.6, y + W(x)); } for (let i = n; i >= 0; i--) { const x = a + ((b - a) * i) / n; p.push(x - W(x) * 0.9, y - W(x)); } P(g, col, ...p); };
      P(g, color, 0.62, y, 1.0, y + 0.014, 1.0, y - 0.014); seg(0.98, 1.95, color); [[1.99, 0.3], [2.35, 0.3], [2.71, 0.3], [3.07, 0.3], [3.43, 1.2]].forEach(([a, w], i) => seg(a, a + w, i % 2 ? color : dark)); });
    top((g) => { const v = (a: number, w: number, h: number, col: string) => { for (const q of [-1, 1]) P(g, col, a, 0, a + w, 0, a + w + h * 0.45, q * h, a + h * 0.45, q * h); }; P(g, color, 0.1, 0, 1.3, -0.05, 1.3, 0.05); [0, 1, 2, 3, 4].forEach((i) => v(1.86 + i * 0.36, 0.3, 0.13 + i * 0.13, i % 2 ? dark : color)); });
  }
  if (kind === 'ring') { // кольцевая гонка: косые блоки спереди и сзади, клетка по порогу, номер на двери и крыше
    const slab = (g: C, a: number, b: number, col: string, k = 0.45) => P(g, col, a, 0, b, 0, b + 1.5 * k, 1.5, a + 1.5 * k, 1.5), n = 0.062;
    sides((g, flip) => { slab(g, -1, 0.92, color); slab(g, 0.97, 1.02, dark); slab(g, 3.02, 6, color); slab(g, 2.9, 2.96, dark); for (let i = 0; i * n < L; i++) for (let k = 0; k < 2; k++) { g.fillStyle = (i + k) % 2 ? color : dark; g.fillRect(i * n, 0.16 + k * n, n + 0.001, n); }
      const z = dz + 0.02, y = 0.55, r = 0.205; g.fillStyle = dark; g.beginPath(); g.roundRect(z - r * 1.2 - 0.014, y - r - 0.014, r * 2.4 + 0.028, r * 2 + 0.028, 0.05); g.fill(); g.fillStyle = '#f4f4f4'; g.beginPath(); g.roundRect(z - r * 1.2, y - r, r * 2.4, r * 2, 0.04); g.fill(); g.fillStyle = '#101114'; text(g, digits, z, y, digits.length > 2 ? 0.18 : 0.24, flip); });
    top((g) => { const v = (a: number, b: number, d: number, col: string) => { for (const q of [-1, 1]) P(g, col, a, 0, b, 0, b + d, q * 1.05, a + d, q * 1.05); }; v(-1, 0.62, 0.62, color); v(0.67, 0.72, 0.62, dark); g.fillStyle = color; g.fillRect(3.42, -1.05, 1.2, 2.1); g.fillStyle = dark; g.fillRect(3.32, -1.05, 0.055, 2.1); g.fillStyle = '#f4f4f4'; g.beginPath(); g.roundRect(2.28, -0.36, 0.6, 0.72, 0.06); g.fill(); g.fillStyle = '#101114'; topNum(g, 2.58, digits.length > 2 ? 0.27 : 0.38); });
  }
  /* ---------- Барон ---------- */
  if (kind === 'split') { // одна косая линия через борт и крышу
    const k = 0.52, X = (y: number) => 2.34 + y * k, line = (g: C, a: number, b: number) => poly(g, [X(0) + a, 0, X(0) + b, 0, X(1.5) + b, 1.5, X(1.5) + a, 1.5]), roof = X(1.33), belt = X(0.97);
    sides((g) => { line(g, 0, 5); line(g, -0.1, -0.045); line(g, -0.17, -0.145); });
    top((g) => { for (const [a, b] of [[0, 5], [-0.1, -0.045], [-0.17, -0.145]]) { g.fillRect(roof + a, -0.7, b - a, 1.4); for (const q of [-1.05, 0.7]) g.fillRect(belt + a, q, b - a, 0.35); } });
  }
  if (kind === 'proto') { // плёнка, под которой прячут опытные машины: завитки двух цветов
    const other = pale ? '#17181b' : '#eceef0', curls = (g: C, a: number, b: number, n: number) => { g.fillStyle = other; g.fillRect(0, a, L, b - a); for (let i = 0; i < n; i++) { const x = R() * L, y = a + R() * (b - a), r = 0.055 + R() * 0.075, w = 0.0185; for (let q = r, k = 0; q > 0.004; q -= w, k++) { g.fillStyle = k % 2 ? other : color; g.beginPath(); g.ellipse(x, y, q, q, 0, 0, 7); g.fill(); } } };
    sides((g) => curls(g, 0, 1.5, 1500)); top((g) => curls(g, -1.05, 1.05, 2100));
  }
  if (kind === 'sprint') { // экспресс: лента от носа к корме с косыми просветами
    const k = 0.6, y0 = 0.4, y1 = 0.62, bar = (g: C, a: number, b: number, lo: number, hi: number, col = color) => P(g, col, a + (lo - y0) * k, lo, b + (lo - y0) * k, lo, b + (hi - y0) * k, hi, a + (hi - y0) * k, hi);
    sides((g) => { P(g, color, 0.1, y0 + 0.08, 1.4, y0, 2.62, y0, 2.62 + 0.22 * k, y1, 1.4, y1); bar(g, 2.72, 2.94, y0, y1); bar(g, 3.02, 3.17, y0, y1); bar(g, 3.25, 3.33, y0, y1); bar(g, 3.41, 6, y0, y1); P(g, dark, 0.3, y1 + 0.022, 1.4, y1 + 0.026, L, y1 + 0.026, L, y1 + 0.05, 1.4, y1 + 0.05); P(g, dark, 1.0, y0 - 0.05, L, y0 - 0.05, L, y0 - 0.026, 1.0, y0 - 0.026); });
    top((g) => { for (const q of [-1, 1]) { P(g, color, 0, q * 0.12, 1.5, q * 0.3, L, q * 0.3, L, q * 0.52, 1.5, q * 0.52, 0, q * 0.24); P(g, dark, 0, q * 0.27, 1.5, q * 0.56, L, q * 0.56, L, q * 0.585, 1.5, q * 0.585, 0, q * 0.285); } });
  }
  /* ---------- Комета ---------- */
  if (kind === 'spear') { // тонкое копьё по борту и по оси
    sides((g) => { P(g, color, 0.35, 0.655, 1.6, 0.705, 3.4, 0.755, 4.4, 0.77, 4.4, 0.66, 3.4, 0.64, 1.6, 0.645); P(g, color, 1.1, 0.618, 3.4, 0.607, 4.4, 0.622, 4.4, 0.605, 3.4, 0.59, 1.1, 0.612); });
    top((g) => { P(g, color, 0.06, 0, 1.5, -0.15, 2.8, -0.19, 4.4, -0.12, 4.4, 0.12, 2.8, 0.19, 1.5, 0.15); for (const q of [-1, 1]) P(g, color, 0.45, q * 0.075, 1.5, q * 0.182, 2.8, q * 0.225, 4.4, q * 0.15, 4.4, q * 0.166, 2.8, q * 0.243, 1.5, q * 0.196); });
  }
  if (kind === 'speed') { // линии скорости: из кормы вперёд, концы срезаны
    const rows = (g: C, a: number, b: number, n: number, q0: number, q1: number) => { const h = (b - a) / n; for (let i = 0; i < n; i++) { const y = a + i * h, t = h * [0.78, 0.4, 0.62, 0.28][i % 4], x = L * (q0 + (q1 - q0) * R()); g.fillStyle = [color, light, color, dark][i % 4]; poly(g, [x, y, L + 0.1, y, L + 0.1, y + t, x + t * 1.4, y + t]); if (R() > 0.45) { const x1 = x - 0.08 - R() * 0.12, w = 0.1 + R() * 0.22; poly(g, [x1 - w, y, x1, y, x1 + t * 1.4, y + t, x1 - w + t * 1.4, y + t]); } } };
    sides((g) => rows(g, 0.2, 0.94, 14, 0.24, 0.6)); top((g) => { rows(g, -1.02, 1.02, 34, 0.38, 0.6); });
  }
  if (kind === 'lm') { // суточная гонка: волна трёх тонов, номера на двери и капоте
    const wave = (g: C, col: string, a: number, b: number) => { const f = (d: number, back: boolean) => (back ? g.bezierCurveTo(2.9, 0.1 + d, 2.1, 0.62 + d, -0.1, 0.66 + d) : g.bezierCurveTo(2.1, 0.62 + d, 2.9, 0.1 + d, 4.5, 0.74 + d)); g.fillStyle = col; g.beginPath(); g.moveTo(-0.1, 0.66 + a); f(a, false); g.lineTo(4.5, 0.74 + b); f(b, true); g.fill(); };
    sides((g, flip) => { wave(g, color, -1.6, -0.075); wave(g, light, -0.05, 0.0); wave(g, dark, 0.025, 0.05); const z = 1.95, y = 0.62, r = 0.17; g.fillStyle = '#101114'; g.fillRect(z - r * 1.35, y - r, r * 2.7, r * 2); g.fillStyle = '#f4f4f4'; text(g, digits, z, y, digits.length > 2 ? 0.17 : 0.22, flip); });
    top((g) => { const strip = (a: number, b: number, col: string) => { g.fillStyle = col; g.fillRect(0, a, L, b - a); }; for (const q of [-1, 1]) { const S = (a: number, b: number, col: string) => (q > 0 ? strip(a, b, col) : strip(-b, -a, col)); S(0.3, 0.52, color); S(0.545, 0.595, light); S(0.62, 0.645, dark); } g.fillStyle = '#101114'; g.fillRect(0.62, -0.26, 0.4, 0.52); g.fillStyle = '#f4f4f4'; topNum(g, 0.82, digits.length > 2 ? 0.21 : 0.28); });
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
