import type { CarDef } from './config.ts';
import { clamp } from './rng.ts';

const G = 9.81, RAD = Math.PI / 180;
/** Кузов на пружинах и амортизаторах: клюёт при торможении, приседает на разгоне, кренится наружу, дрожит на неровностях. Масса качается, поэтому вес перетекает на оси с задержкой и перехлёстом */
export class Susp {
  /** наклон вперёд (+), крен (+ — вправо вниз), просадка вверх (+): рад и м */ pitch = 0; roll = 0; heave = 0; pv = 0; rv = 0; hv = 0;
  /** продольное ускорение, которое сейчас чувствуют пружины: по нему вес делится между осями */ load = 0; /** неровность дороги, м */ rough = 0.004;
  private w: number; private z: number; private soft: number; private stiff: number; private car: CarDef; private x = 0;
  /** sway — во сколько раз больше крен, react — во сколько раз быстрее отклик */
  constructor(car: CarDef, sway: number, react: number) { this.car = car; this.w = car.susp.hz * Math.PI * 2 * Math.sqrt(react); this.z = car.susp.damp; this.soft = sway; this.stiff = Math.sqrt(react); }
  step(ax: number, ay: number, v: number, h: number) {
    const { dive, roll } = this.car.susp, w = this.w, z = this.z, kp = (dive * RAD * this.soft) / G, kr = (roll * RAD * this.soft) / G; this.x += v * h;
    // Дорога под передними, задними, левыми и правыми колёсами чуть разная
    const n = (x: number) => Math.sin(x * 0.83) * 0.45 + Math.sin(x * 2.17 + 1) * 0.3 + Math.sin(x * 0.19 + 2) * 0.7, k = this.rough * clamp(v / 12, 0, 1) * this.stiff, L = this.car.axles[0] + this.car.axles[1], f = n(this.x), r = n(this.x - L), s = Math.sin(this.x * 1.31) * Math.sin(this.x * 0.37);
    const wp = w * 1.15, wr = w * 1.3;
    this.pv += (wp * wp * (clamp(-ax * kp, -0.085, 0.095) + ((r - f) * k * 0.5) / L - this.pitch) - 2 * z * wp * this.pv) * h; this.pitch += this.pv * h;
    this.rv += (wr * wr * (clamp(-ay * kr, -0.15, 0.15) + s * k * 0.9 - this.roll) - 2 * z * wr * this.rv) * h; this.roll += this.rv * h;
    this.hv += (w * w * ((f + r) * 0.5 * k - (this.car.lift * v * v) / (this.car.kg * w * w) - this.heave) - 2 * z * w * this.hv) * h; this.heave += this.hv * h;
    this.load = -(this.pitch + (this.pv * 0.55) / wp) / Math.max(1e-4, kp);
  }
  rest() { this.pv = this.rv = this.hv = 0; }
}
