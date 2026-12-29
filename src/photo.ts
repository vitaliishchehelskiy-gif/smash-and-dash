import type { Camera, Object3D, PerspectiveCamera } from 'three';
import { clamp } from './rng.ts';
/** Слой поверх кадра. Способы смешивания у страницы и у холста одни и те же, поэтому на экране и в готовом снимке цвет одинаковый. edge — затемнение от этого радиуса к углам */
interface Layer { mix: 'multiply' | 'soft-light' | 'saturation' | 'screen'; color: string; a: number; edge?: number }
export const LOOKS = ['plain', 'warm', 'cold', 'film', 'mono'] as const;
const EDGE: Layer = { mix: 'multiply', color: '#05060a', a: 0.6, edge: 0.45 };
const LAYERS: Record<(typeof LOOKS)[number], Layer[]> = {
  plain: [], warm: [{ mix: 'soft-light', color: '#ff9a3c', a: 0.3 }, { mix: 'multiply', color: '#fff5e4', a: 1 }], cold: [{ mix: 'soft-light', color: '#3f90ff', a: 0.3 }, { mix: 'multiply', color: '#ecf4ff', a: 1 }],
  film: [{ mix: 'saturation', color: '#808080', a: 0.28 }, { mix: 'screen', color: '#0b2230', a: 0.75 }, { mix: 'soft-light', color: '#ffb060', a: 0.3 }, EDGE], mono: [{ mix: 'saturation', color: '#808080', a: 1 }, { mix: 'soft-light', color: '#808080', a: 0.2 }, EDGE],
};
/** Слои для экрана: лежат между холстом игры и кнопками */
export const lens = (look: number) => LAYERS[LOOKS[look]].map((l) => `<i style="mix-blend-mode:${l.mix};opacity:${l.a};background:${l.edge === undefined ? l.color : `radial-gradient(farthest-corner,${l.color}00 ${l.edge * 100}%,${l.color}40 ${l.edge * 50 + 50}%,${l.color})`}"></i>`).join('');
/** Готовый снимок: кадр игры, те же слои и маленькая подпись */
export function develop(view: HTMLCanvasElement, look: number, name: string): HTMLCanvasElement {
  const c = document.createElement('canvas'), w = (c.width = view.width), h = (c.height = view.height), x = c.getContext('2d')!; x.drawImage(view, 0, 0);
  for (const l of LAYERS[LOOKS[look]]) {
    x.save(); x.globalCompositeOperation = l.mix; x.globalAlpha = l.a; x.fillStyle = l.color;
    if (l.edge !== undefined) { x.translate(w / 2, h / 2); x.scale(w * Math.SQRT1_2, h * Math.SQRT1_2); const g = x.createRadialGradient(0, 0, l.edge, 0, 0, 1); g.addColorStop(0, l.color + '00'); g.addColorStop(0.5, l.color + '40'); g.addColorStop(1, l.color); x.fillStyle = g; x.fillRect(-1, -1, 2, 2); } else x.fillRect(0, 0, w, h);
    x.restore();
  }
  const u = Math.min(w, h) * 0.034; x.font = `italic 800 ${u}px "Roboto","Segoe UI",system-ui,Arial,sans-serif`; x.textAlign = 'right'; x.shadowColor = '#000a'; x.shadowBlur = u * 0.4; x.fillStyle = '#ffffffd0'; x.fillText(name, w - u, h - u); return c;
}

/** Камера фоторежима: ходит вокруг машины. yaw 0 — точно спереди */
export class Shot {
  yaw = 0; pitch = 0; dist = 6; side = 0; up = 0; look = 0; /** размывать фон, есть только на высокой графике */ dof = true;
  /** Начинаем с самого красивого вида: спереди сбоку и снизу */
  open(tall: boolean) { this.yaw = tall ? 0.5 : 0.62; this.pitch = 0.1; this.dist = tall ? 10.6 : 5.9; this.side = this.up = 0; }
  turn(dx: number, dy: number) { this.yaw -= dx; this.pitch = clamp(this.pitch + dy, -0.12, 1.3); }
  /** Двумя пальцами кадр сдвигают, чтобы машина стояла не только в центре */
  slide(dx: number, dy: number) { this.side = clamp(this.side - dx * this.dist * 0.3, -2.6, 2.6); this.up = clamp(this.up + dy * this.dist * 0.3, -0.9, 1.8); }
  zoom(k: number) { this.dist = clamp(this.dist * k, 2.2, 15); }
  /** at — ось дороги у машины: дальше lim метров вбок начинаются стены и деревья */
  frame(cam: PerspectiveCamera, car: Object3D, half: readonly number[], at: { x: number; z: number; h: number }, lim: number) {
    const o = car.position, a = car.rotation.y + this.yaw, c = Math.cos(this.pitch), rx = Math.cos(a), rz = -Math.sin(a), tx = o.x + rx * this.side, tz = o.z + rz * this.side, ty = 0.62 + this.up;
    const near = c / Math.hypot(Math.sin(this.yaw) / half[0], Math.cos(this.yaw) / half[1]) + 0.75 + Math.abs(this.side); let r = Math.max(this.dist, near); // камера не заходит в кузов
    const nx = Math.cos(at.h), nz = Math.sin(at.h), d0 = (tx - at.x) * nx + (tz - at.z) * nz, dd = (Math.sin(a) * nx + Math.cos(a) * nz) * c, top = dd > 0 ? lim - d0 : lim + d0; if (Math.abs(dd) * r > top) r = Math.max(near, top / Math.abs(dd));
    cam.up.set(0, 1, 0); cam.position.set(tx + Math.sin(a) * c * r, Math.max(0.22, ty + Math.sin(this.pitch) * r), tz + Math.cos(a) * c * r); cam.lookAt(tx, ty, tz); cam.fov = Math.min(78, Math.atan(Math.tan((cam.aspect < 1 ? 25 : 21) / 57.3) * Math.max(1, this.dist / r)) * 114.6); // стена не пустила — кадр держит объектив пошире
     cam.updateProjectionMatrix(); return r;
  }
}
/** Насколько камера смотрит назад по дороге, 0…1: туда и достраивается город */
export const backward = (cam: Camera, h: number) => { const e = cam.matrixWorld.elements, fx = -e[8], fz = -e[10], n = Math.hypot(fx, fz) || 1; return (1 - (fx * Math.sin(h) - fz * Math.cos(h)) / n) / 2; };
