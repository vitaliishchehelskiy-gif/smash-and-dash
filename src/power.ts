import type { CarDef } from './config.ts';
import { clamp, lerp } from './rng.ts';

const RPM = Math.PI / 30;
/** Момент двигателя по точкам кривой, Н·м */
export function torque(car: CarDef, rpm: number) {
  const c = car.engine.curve; if (rpm <= c[0][0]) return c[0][1];
  for (let i = 1; i < c.length; i++) if (rpm < c[i][0]) return lerp(c[i - 1][1], c[i][1], (rpm - c[i - 1][0]) / (c[i][0] - c[i - 1][0]));
  return c[c.length - 1][1];
}

/** Двигатель с коробкой: настоящая кривая момента, передаточные числа, наддув с задержкой, отсечка. Скорости — у обода колеса, м/с */
export class Power {
  gear = 1; /** обороты в долях красной зоны */ rpm = 0.15; shifted = false; shiftT = 0;
  readonly gears: number; /** максимальная скорость, м/с */ readonly top: number; private boost = 0; private car: CarDef;
  constructor(car: CarDef, drag: number, roll: number) {
    this.car = car; this.gears = car.box.ratios.length; let top = 20;
    for (let v = 20; v < 120; v += 0.25) { let f = 0; for (let g = 1; g <= this.gears; g++) if (v <= this.limit(g)) f = Math.max(f, this.force(g, v)); if (f < drag * v * v + roll * car.kg) break; top = v; }
    this.top = Math.min(top, car.vmax ?? 999);
  }
  /** Скорость на отсечке в этой передаче */
  limit(g: number) { const { box, engine } = this.car; return (engine.red * RPM * box.tyre) / (box.ratios[g - 1] * box.final); }
  /** Сколько радиан поворачивает вал на метр пути: через это число инерция мотора приводится к колесу */
  ratio(rev = false) { return (this.car.engine.red * RPM) / (this.limit(this.gear) * (rev ? 0.8 : 1)); }
  /** Полная тяга на колёсах, Н */
  force(g: number, v: number, floor = 0) { const { box, engine } = this.car; return (torque(this.car, Math.max(floor, v / this.limit(g)) * engine.red) * box.ratios[g - 1] * box.final * 0.87) / box.tyre; }

  /** Тяга с учётом педали. wheel — скорость обода ведущих колёс */
  drive(wheel: number, gas: number, reverse: boolean, free = false) {
    if (this.shiftT > 0) return 0;
    const { engine } = this.car, lim = this.limit(this.gear) * (reverse ? 0.8 : 1), turn = Math.abs(wheel) / lim, cut = free ? 1 : clamp((1.02 - turn) * 40, 0, 1) * clamp(((reverse ? 9 : this.top + 0.4) - Math.abs(wheel)) * 1.2, 0, 1);
    const push = this.force(this.gear, turn * this.limit(this.gear), gas > 0.1 ? 0.4 : engine.idle / engine.red) * (engine.turbo ? lerp(1 - engine.turbo, 1, this.boost) : 1); // на старте сцепление буксует
    const hold = this.force(this.gear, this.limit(this.gear) * 0.5) * 0.11 * Math.min(1, turn * 2); // торможение двигателем
    return gas * push * cut * (reverse ? -0.5 : 1) - (1 - gas) * Math.sign(wheel) * hold;
  }
  /** Автомат: разгон до отсечки, при спокойном газе переключается раньше, газ в пол включает передачу ниже. speed — ход машины, wheel — ведущие колёса */
  step(speed: number, wheel: number, gas: number, reverse: boolean, locked: boolean, dt: number) {
    this.shiftT -= dt; this.shifted = false; this.boost += (Math.min(1, gas * (0.35 + this.rpm * 1.6)) - this.boost) * Math.min(1, dt * (gas > this.boost ? 3.2 : 7));
    if (reverse) { this.gear = 1; return; } if (this.shiftT > 0) return;
    const w = locked ? speed : lerp(speed, Math.abs(wheel), 0.3), t = this.car.box.shift; // пробуксовка не должна дёргать коробку
    if (this.gear < this.gears && w > this.limit(this.gear) * lerp(0.5, 0.965, gas)) { this.gear++; this.shiftT = t; this.shifted = gas > 0.4; }
    else if (this.gear > 1 && w < this.limit(this.gear - 1) * lerp(0.36, 0.78, gas)) { this.gear--; this.shiftT = t * 0.7; }
  }
  /** Стрелка тахометра */
  spin(wheel: number, slow: number, gas: number, dt: number) {
    const idle = this.car.engine.idle / this.car.engine.red, to = this.shiftT > 0 ? this.rpm - 0.05 : clamp(Math.max(Math.abs(wheel) / this.limit(this.gear), idle + slow * gas * 0.3), idle, 1.03); this.rpm += (to - this.rpm) * Math.min(1, dt * 16);
  }
  /** Передача под скорость */
  match(v: number) { this.gear = 1; while (this.gear < this.gears && v > this.limit(this.gear) * 0.9) this.gear++; this.shiftT = 0; }
}
