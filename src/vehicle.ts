import { T, type CarDef } from './config.ts';
import { approach, clamp, lerp } from './rng.ts';

const G = 9.81, SUB = 8, GRIP = 1.4; // GRIP — запас тяги ведущих колёс при разгоне
/** Скольжение, при котором шина держит сильнее всего: продольное (доля скорости) и боковое (тангенс увода, ~7,5°) */
const PX = 0.1, PY = 0.13, C = 1.45, B = 1.885;
/** Доля сцепления по приведённому скольжению: растёт до 1, за пиком падает до ~0,77 — шина сорвалась */
const curve = (q: number) => Math.sin(C * Math.atan(B * q));
/** Какое скольжение даёт нужную долю сцепления (до пика) */
const inverse = (f: number) => Math.tan(Math.asin(clamp(f, 0, 0.98)) / C) / B;

export interface Pedals { steer: number; gas: number; brake: number; /** ручник с рулём: занос */ drift: boolean; /** ручник на прямой */ hand: boolean; nitro: boolean; dead: boolean }
/** Положение на дороге: v — вдоль, vd — поперёк, yaw — куда смотрит кузов, yawRate — вращение в мире */
export interface Body { v: number; vd: number; yaw: number; yawRate: number; d: number; s: number }

/**
 * Заднеприводная машина на двух осях, настоящие единицы: кг, Н, м/с.
 * Скорость и занос получаются только из сил на шинах. «Водитель» крутит руль и сам ловит машину, но сил не добавляет.
 */
export class Vehicle {
  car: CarDef; mu: number; private side: number; private lat: number; private slide = false;
  gas = 0; brake = 0; hand = 0; steer = 0;
  /** скорость поверхности задних колёс, м/с; поворот передних колёс, рад */
  wheelV = 0; delta = 0;
  gear = 1; rpm = 0.15; shifted = false; reverse = false;
  ax = 0; ay = 0; private load = 0;
  /** во сколько раз превышен пик сцепления: >1 — ось скользит */
  rearQ = 0; frontQ = 0;
  private nitro = false; private shiftT = 0; private stopT = 0; private drag: number;
  constructor(car: CarDef, handling: number) {
    this.car = car; this.side = car.side * (1 + 0.03 * handling); this.lat = car.lat * (1 + 0.05 * handling); this.mu = car.mu * (1 + 0.02 * handling);
    const top = T.topSpeed * car.speed; this.drag = (car.power - T.roll * car.kg * top) / top ** 3; // на максимальной скорости вся мощность уходит на воздух
  }
  get top() { return T.topSpeed * this.car.speed; }
  /** Скорость машины на отсечке в этой передаче */
  private limit(g: number) { return T.gears[g - 1] * this.top; }

  /** Тяга двигателя на колёсах, Н */
  private engine() {
    const lim = this.limit(this.gear) * (this.reverse ? 0.45 : 1), turn = Math.abs(this.wheelV) / lim, rpm = Math.max(turn, this.gas > 0.1 ? 0.34 : 0.14); // на старте сцепление буксует
    // Кривая момента: полка в середине, спад к отсечке
    const x = clamp(rpm, 0, this.nitro ? 0.97 : 1.06), torque = 0.72 + 1.1 * x - 0.82 * x * x - Math.max(0, x - 0.99) * 35;
    if (this.shiftT > 0) return 0;
    const peak = this.car.power / (lim * 0.86); // мощность достигается около 86% отсечки
    return this.gas * peak * Math.max(0, torque) * (this.reverse ? -0.4 : 1) - (1 - this.gas) * Math.sign(this.wheelV) * peak * 0.13 * Math.min(1, turn * 2);
  }
  private gearbox(speed: number, dt: number) {
    this.shiftT -= dt; this.shifted = false; if (this.reverse) { this.gear = 1; return; }
    const w = this.hand > 0 ? speed : lerp(speed, Math.abs(this.wheelV), 0.3); if (this.shiftT > 0) return; // пробуксовка не должна дёргать коробку
    if (this.gear < T.gears.length && w > this.limit(this.gear) * lerp(0.62, 0.96, this.gas)) { this.gear++; this.shiftT = T.shiftTime; this.shifted = this.gas > 0.4; }
    else if (this.gear > 1 && w < this.limit(this.gear - 1) * lerp(0.45, 0.76, this.gas)) { this.gear--; this.shiftT = T.shiftTime * 0.7; }
  }

  step(o: Body, inp: Pedals, k: number, dt: number) {
    const { car, mu } = this, my = this.side * (1 + 0.5 * clamp(o.v / 90, 0, 1) ** 2), // на скорости машину прижимает воздухом
      m = car.kg, a = car.axles[0], b = car.axles[1], L = a + b, I = m * a * b * 0.75, h = dt / SUB;
    // Педали и руль двигаются с человеческой скоростью
    const back = inp.brake > 0 && o.v < 0.4; this.stopT = back ? this.stopT + dt : 0;
    if (o.v > 0.4 || inp.gas > 0) this.reverse = false; else if (this.stopT > 0.35) this.reverse = true;
    const gasTo = inp.dead ? 0 : this.reverse ? inp.brake : inp.nitro ? 1 : inp.brake > 0 && !inp.drift ? 0 : inp.gas, brakeTo = inp.dead ? 1 : this.reverse ? 0 : inp.gas > 0 && o.v < -0.3 ? 1 : inp.brake;
    this.gas = approach(this.gas, gasTo, dt / 0.14); this.brake = approach(this.brake, brakeTo, dt / 0.13); this.steer = approach(this.steer, inp.dead ? 0 : inp.steer, dt / T.steerTime);

    let u = o.v * Math.cos(o.yaw) + o.vd * Math.sin(o.yaw), w = -o.v * Math.sin(o.yaw) + o.vd * Math.cos(o.yaw), r = o.yawRate, yaw = o.yaw, { d, s } = o, X = 0, Y = 0, vs = o.v, vd = o.vd;
    this.nitro = inp.nitro; this.gearbox(Math.abs(u), dt);
    const u0 = u, sliding = inp.drift && !inp.dead;
    let ax = 0, ay = 0;
    for (let i = 0; i < SUB; i++) {
      const V = Math.hypot(u, w), slip = V > 1.5 ? Math.atan2(-w, Math.abs(u)) : 0;
      // Вес уходит назад при разгоне и вперёд при торможении, с запаздыванием подвески
      this.load += (this.ax - this.load) * Math.min(1, h * 11);
      const shift = clamp((m * this.load * car.cg) / L, -0.35 * m * G, 0.35 * m * G), Nf = (m * G * b) / L - shift, Nr = (m * G * a) / L + shift;
      const vf = w + a * r, vr = w - b * r;

      // Задняя ось
      const syR = -vr / Math.max(Math.abs(u), 3), qy = syR / PY;
      const rear = (wv: number) => { const sx = (wv - u) / Math.max(Math.abs(u), Math.abs(wv), 3), qx = sx / PX, q = Math.hypot(qx, qy); return { q, f: q > 1e-6 ? (Nr * curve(q)) / q : Nr * C * B, qx }; };
      let R = rear(this.wheelV); const FyR = my * R.f * qy;

      /* --- водитель --- */
      const room = T.edge - 0.05 - Math.abs(d), grip = my * G, need = k * vs * vs, quick = V > 1 ? 1 / V : 1;
      const q = Math.max(0, room - Math.max(0, vd * Math.sign(d)) * 0.12), edge = (x: number) => (x * d > 0 ? Math.sign(x) * Math.min(Math.abs(x), Math.sqrt(14 * q), q * 4) : x);
      const vdTo = edge(this.steer * Math.min(this.lat, Math.abs(vs) * 0.5));
      // Занос начинается ручником или ударом и кончается, когда машина поймана
      this.slide = !inp.dead && V > 5 && u > 0 && (sliding || (this.slide ? Math.abs(slip) > 0.07 : Math.abs(slip) > 0.24));
      this.hand = !this.slide && inp.hand && !inp.dead && u > 0 ? 1 : 0; // ручник на прямой просто блокирует зад
      if (this.slide) {
        // Скольжение: угол задаёт руль, газ его увеличивает, а траекторию игрок ведёт сам. Боком машина теряет скорость
        const want = sliding ? this.steer * T.driftMaxAngle * car.slide * (0.7 + 0.3 * this.gas) : 0;
        const rr = clamp((want - slip) * (sliding ? 62 : 95) - (r - k * vs) * (sliding ? 13 : 17), -19, 19);
        r += rr * h;
        const lim = grip * 0.8, al = clamp(need + (vdTo * (sliding ? 0.8 : 1) - vd) * 5.5, -lim, lim), sn = Math.abs(Math.sin(slip));
        const pull = Math.min(Math.max(0, this.engine()) / m, 0.8 * mu * G), as = pull * 0.85 - sn * 6.5 - this.brake * mu * G * 0.7 - this.drag * V * V / m - T.roll + (inp.nitro && V < this.top * T.nitroBoost ? T.nitroAccel : 0);
        vs += as * h; vd += (al - need) * h; yaw += (r - k * vs) * h;
        const c = Math.cos(yaw), n = Math.sin(yaw); u = vs * c + vd * n; w = -vs * n + vd * c;
        this.delta = approach(this.delta, clamp(Math.atan2(w + a * r, u) + (want - slip) * 0.25, -T.lock, T.lock), h * 9);
        this.wheelV += (u * (1 + sn * (0.15 + this.gas * 0.35)) - this.wheelV) * Math.min(1, h * 14);
        this.rearQ = 1 + sn * 5; this.frontQ = 0.7; this.ax = as * c + al * n; this.ay = al * c - as * n; ax += this.ax / SUB; ay += this.ay / SUB;
        s += (vs / (1 - k * d)) * h; d += vd * h; continue;
      }
      const lim = grip * 0.93 * Math.sqrt(1 - 0.4 * this.brake * this.brake), ayTo = clamp(need + (vdTo - vd) * 7, -lim, lim);
      // Резкий тормоз в повороте разгружает зад, и его немного выносит
      const tail = this.steer * 0.1 * clamp(this.brake * 2 - 1, 0, 1) * clamp((V - 12) / 14, 0, 1);
      // Кузов ставится ровно под тот увод шин, который даёт нужную боковую силу: без запаздывания и раскачки
      const hold = Math.atan(inverse(Math.abs(ayTo) / grip) * PY) * Math.sign(ayTo) - Math.atan2(b * r, Math.max(V, 5));
      const rdot = (hold + tail - slip) * 150 - (r - ayTo * quick) * 22;
      if (V > 3) {
        const Ff = clamp((I * rdot + b * FyR) / a, -my * Nf * 0.97, my * Nf * 0.97), al = Math.atan(inverse(Math.abs(Ff) / (my * Nf)) * PY) * Math.sign(Ff);
        const to = u > 0 ? Math.atan2(vf, u) + al : -this.steer * 0.3;
        this.delta = approach(this.delta, clamp(to, -T.lock, T.lock), h * 14);
      } else this.delta = approach(this.delta, clamp((this.steer * 0.42 - yaw) * 3, -T.lock, T.lock) * (this.reverse || u < -0.1 ? -1 : 1), h * 4);
      if (inp.dead) this.delta = approach(this.delta, 0, h * 4);

      // Передняя ось: качение, поворот, тормоз с ABS (держит скольжение у пика)
      const cs = Math.cos(this.delta), sn = Math.sin(this.delta), uf = u * cs + vf * sn, lf = -u * sn + vf * cs, sl = clamp(Math.abs(uf) / 2, 0, 1);
      const fy = -lf / Math.max(Math.abs(uf), 3) / PY, fx = -Math.sign(uf) * this.brake * sl * Math.sqrt(1 - 0.6 * Math.min(1, fy * fy)), qf = Math.hypot(fx, fy);
      const kf = qf > 1e-6 ? (Nf * curve(qf)) / qf : 0, FxF = mu * kf * fx, FyF = my * kf * fy; this.frontQ = qf;

      // Колёса ведущей оси: ручник блокирует, тормоз держит у пика, иначе крутит двигатель
      if (this.hand > 0) this.wheelV += (0 - this.wheelV) * Math.min(1, h * 28);
      else if (this.brake > 0.02 && this.gas < 0.05) this.wheelV += (u * (1 - PX * 0.8 * this.brake * Math.sqrt(1 - 0.7 * Math.min(1, qy * qy))) - this.wheelV) * Math.min(1, h * 60);
      else {
        let F = this.engine();
        // Вне заноса водитель дозирует газ: колёса чуть шлифуют на старте, но зад в повороте не срывает
        { const cap = mu * GRIP * Nr * Math.sqrt(Math.max(0.05, 1 - (FyR / (my * Nr)) ** 2)) * (V < 9 && Math.abs(this.steer) < 0.2 ? 1.04 : 0.93); F = clamp(F, -cap, cap); }
        const ratio = T.redline / this.limit(this.gear), J = 26 + 0.17 * ratio * ratio, slope = (mu * Nr * C * B) / (PX * Math.max(Math.abs(u), Math.abs(this.wheelV), 3));
        this.wheelV += ((F - mu * GRIP * R.f * R.qx) * h) / (J + slope * h);
      }
      R = rear(this.wheelV); this.rearQ = R.q; const FxR = mu * (R.qx > 0 && u >= 0 ? GRIP : 1) * R.f * R.qx, FyR2 = my * R.f * qy;

      // Силы на кузов
      X = FxF * cs - FyF * sn + FxR - this.drag * u * V - T.roll * m * clamp(u, -1, 1); if (inp.nitro && !inp.dead && V < this.top * T.nitroBoost) X += T.nitroAccel * m * (this.gas);
      Y = FxF * sn + FyF * cs + FyR2 - this.drag * w * V;
      const M = a * (FxF * sn + FyF * cs) - b * FyR2;
      ax += X / m / SUB; this.ax = X / m; this.ay = Y / m; ay += this.ay / SUB;
      const du = X / m + w * r, dw = Y / m - u * r; u += du * h; w += dw * h; r += (M / I) * h;
      // Страховка: поперёк дороги машина не остаётся
      if (Math.abs(yaw) > 1) r -= (Math.sign(yaw) * (Math.abs(yaw) - 1) * 60 + r * 8) * h;
      yaw += r * h; vs = u * Math.cos(yaw) - w * Math.sin(yaw); vd = u * Math.sin(yaw) + w * Math.cos(yaw);
      const sd = vs / (1 - k * d); yaw -= k * sd * h; s += sd * h; d += vd * h;
    }
    // Остановка: дальше держит трение покоя
    const idle = this.gas < 0.02, slow = Math.hypot(u, w) < 0.35;
    if ((slow && idle) || (this.brake > 0.5 && u0 * u <= 0)) { u = w = r = 0; this.wheelV = 0; vs = vd = 0; ax = ay = 0; }
    const rpm = this.shiftT > 0 ? this.rpm - 0.05 : clamp(Math.max(Math.abs(this.wheelV) / this.limit(this.gear), 0.14 + (Math.abs(u) < 6 ? this.gas * 0.3 : 0)), 0.14, 1.03);
    this.rpm += (rpm - this.rpm) * Math.min(1, dt * 16);
    Object.assign(o, { v: vs, vd, yaw, yawRate: r, d, s }); this.ax = ax; this.ay = ay;
  }
}
