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
  const text = (g: C, t: string, x: number, y: number, h: number, flip: boolean, rot = 0) => { g.save(); g.translate(x, y); g.rotate(rot); g.scale(flip ? -h / 100 : h / 100, -h / 100); g.font = '900 130px "Arial Black", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 0, 6); g.restore(); };
  let seed = 7; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.fillStyle = color;
  if (kind === 'stripes') top((g) => { for (const q of [-1, 1]) { g.fillRect(0, q * 0.17 - 0.1, L, 0.2); g.fillRect(0, q * 0.3 - 0.008, L, 0.016); } });
  if (kind === 'offset') top((g) => { g.fillRect(0, 0.2, L, 0.24); g.fillRect(0, 0.13, L, 0.035); g.fillRect(0, 0.07, L, 0.014); });
  if (kind === 'side') sides((g) => { poly(g, [0, s.lo + 0.1, L, s.lo + 0.2, L, s.lo + 0.02, 0, s.lo + 0.05]); poly(g, [0, s.lo + 0.13, L, s.lo + 0.24, L, s.lo + 0.222, 0, s.lo + 0.118]); });
  if (kind === 'two') sides((g) => { const y = s.lo + (s.hi - s.lo) * 0.52; g.beginPath(); g.moveTo(0, y - 0.02); g.bezierCurveTo(L * 0.3, y + 0.04, L * 0.6, y - 0.05, L, y + 0.06); g.lineTo(L, 0); g.lineTo(0, 0); g.fill(); g.strokeStyle = light; g.lineWidth = 0.012; g.beginPath(); g.moveTo(0, y + 0.01); g.bezierCurveTo(L * 0.3, y + 0.07, L * 0.6, y - 0.02, L, y + 0.09); g.stroke(); });
  if (kind === 'number') {
    const ink = new THREE.Color(color).getHSL({ h: 0, s: 0, l: 0 }).l > 0.6 ? '#101114' : '#f4f4f4', y = (s.lo + s.hi) / 2 + 0.01, r = (s.hi - s.lo) * 0.43;
    top((g) => { g.fillRect(0, -0.24, L, 0.48); });
    sides((g, flip) => { poly(g, [0, y - 0.07, L, y - 0.07, L, y + 0.07, 0, y + 0.07]); g.fillStyle = ink; g.beginPath(); g.ellipse(dz, y, r * 1.06, r * 1.06, 0, 0, 7); g.fill(); g.fillStyle = color; g.beginPath(); g.ellipse(dz, y, r, r, 0, 0, 7); g.fill(); g.fillStyle = ink; text(g, digits, dz, y, r * (digits.length > 2 ? 0.78 : 1.05), flip); });
    top((g) => { g.fillStyle = ink; const z = L * 0.17; g.beginPath(); g.ellipse(z, 0, 0.27, 0.27, 0, 0, 7); g.fill(); g.fillStyle = color; g.beginPath(); g.ellipse(z, 0, 0.25, 0.25, 0, 0, 7); g.fill(); g.fillStyle = ink; g.save(); g.translate(z, 0); g.rotate(Math.PI / 2); g.scale(-1, -1); text(g, digits, 0, 0, digits.length > 2 ? 0.2 : 0.27, true); g.restore(); });
  }
  if (kind === 'checker') sides((g) => { const n = 0.085, y0 = s.lo + 0.08; for (let i = 0; i * n < L; i++) for (let j = 0; j < 4; j++) { const q = i * n / L, k = Math.min(1, Math.max(0, (q - 0.12) / 0.75)), z = n * (0.15 + 0.85 * k); if ((i + j) % 2) continue; g.fillRect(i * n + (n - z) / 2, y0 + j * n + (n - z) / 2, z, z); } });
  if (kind === 'checker') top((g) => { const n = 0.105; for (let i = 0; i < 6; i++) for (let j = -10; j < 10; j++) if ((i + j) % 2 === 0) g.fillRect(L * 0.37 - i * n, j * n, n, n); });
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
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
