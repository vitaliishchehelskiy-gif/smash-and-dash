import * as THREE from 'three';

/** Уровень графики: −1 — минимальная, 0 — низкая, 1 — средняя, 2 — высокая */
export const tier = { q: 2 };
/** Рисует текстуру: на низкой графике вдвое мельче. draw всегда рисует в размере w × h. Когда графику поднимают, картинки перерисовываются в полный размер */
export function sketch(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const paint = (k: number) => { const c = document.createElement('canvas'); c.width = w * k; c.height = h * k; const x = c.getContext('2d')!; x.scale(k, k); draw(x); return c; }, small = tier.q < 1 && w * h > 40000, t = new THREE.CanvasTexture(paint(small ? 0.5 : 1));
  t.colorSpace = THREE.SRGBColorSpace; if (small) halves.push(() => { t.dispose(); t.image = paint(1); t.needsUpdate = true; }); return t;
}
const halves: (() => void)[] = [];
export const sharpen = () => { for (const f of halves.splice(0)) f(); };
/** Крошка на рисованных текстурах: [сколько, во сколько раз крупнее]. На мелкой картинке хватает четверти */
export const dust = (n: number): [number, number] => (tier.q < 1 ? [n / 4, 2] : [n, 1]);
/** Готовая картинка из файла: на низкой графике крупные уменьшаются вдвое, памяти уходит вчетверо меньше */
export function shrink(t: THREE.Texture | null) {
  const i = t?.image as (CanvasImageSource & { width: number; height: number }) | undefined; if (!t || !i || tier.q > 0 || i.width * i.height < 1e6) return;
  const c = document.createElement('canvas'); c.width = i.width / 2; c.height = i.height / 2; const x = c.getContext('2d')!; x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, c.width, c.height);
  t.image = c; t.needsUpdate = true; halves.push(() => { t.dispose(); t.image = i; t.needsUpdate = true; });
}
/** Чёткость картинки под острым углом: на низкой графике попроще, она стоит много чтений текстуры */
export function slant(t: THREE.Texture, full: number, low: number) { t.anisotropy = tier.q < 1 ? low : full; if (tier.q < 1 && low < full) halves.push(() => { t.anisotropy = full; t.needsUpdate = true; }); }
/** Считается при первом обращении */
export const later = <T>(f: () => T) => { let v: T | undefined; return () => (v ??= f()); };

// Двустороннее прозрачное three рисует в два захода и каждый кадр дважды перебирает для этого шейдеры. Разница видна только на высокой графике
const once = new WeakSet<THREE.Material>();
Object.defineProperty(THREE.Material.prototype, 'forceSinglePass', { configurable: true, get(this: THREE.Material) { return tier.q < 1 || once.has(this); }, set(this: THREE.Material, v: boolean) { if (v) once.add(this); else once.delete(this); } });

/** С какой графики начинать на этом устройстве. Незнакомый чип не ограничиваем: не потянет — качество снизится само */
export function rank(gpu: string, memory = 8, phone = false): number {
  const n = (re: RegExp) => +(gpu.match(re)?.[1] ?? NaN), adreno = n(/Adreno[^\d]*(\d+)/i), g = n(/Mali-G(\d+)/i); let q = 2;
  if (/SwiftShader|llvmpipe|Software|Basic Render|Mali-[T4]|PowerVR.*(GE8|SGX|BXE|G6)|VideoCore|Tegra/i.test(gpu)) q = -1;
  else if (adreno) q = adreno < 508 ? -1 : adreno < 530 || adreno === 610 || adreno === 702 ? 0 : adreno < 640 ? 1 : 2;
  else if (g) q = g < 52 ? -1 : g < 68 || g === 310 ? 0 : g < 77 || g === 510 || g === 610 || g === 615 ? 1 : 2;
  else if (/PowerVR/i.test(gpu)) q = 0; else if (/Intel.*HD Graphics/i.test(gpu)) q = 1;
  return phone && memory <= 2 ? -1 : phone && memory <= 3 ? Math.min(q, 0) : q;
}
export function guess(gl: WebGLRenderingContext | WebGL2RenderingContext): number {
  const x = gl.getExtension('WEBGL_debug_renderer_info'); return rank(String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)), (navigator as { deviceMemory?: number }).deviceMemory, matchMedia('(pointer: coarse)').matches);
}
