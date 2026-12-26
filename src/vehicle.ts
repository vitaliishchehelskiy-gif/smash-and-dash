import { DRIVE, T, TUNE, type CarDef, type Drive } from './config.ts';
import { approach, clamp, lerp } from './rng.ts';

const G = 9.81, SUB = 8, GRIP = 1.4; // GRIP — запас тяги ведущих колёс при разгоне
/** Скольжение, при котором шина держит сильнее всего: продольное (доля скорости) и боковое (тангенс увода, ~7,5°) */
const PX = 0.1, PY = 0.13, C = 1.45, B = 1.885;
/** Доля сцепления по приведённому скольжению: растёт до 1, за пиком падает до ~0,77 — шина сорвалась */
const curve = (q: number) => Math.sin(C * Math.atan(B * q));
/** Какое скольжение даёт нужную долю сцепления (до пика) */
const inverse = (f: number) => Math.tan(Math.asin(clamp(f, 0, 0.98)) / C) / B;

export interface Pedals { steer: number; gas: number; brake: number; /** ручник вместе с рулём */ drift: boolean; /** ручник на прямой */ hand: boolean; nitro: boolean; dead: boolean }
/** Положение на дороге: v — вдоль, vd — поперёк, yaw — куда смотрит кузов, yawRate — вращение в мире */
export interface Body { v: number; vd: number; yaw: number; yawRate: number; d: number; s: number }

/**
 * Заднеприводная машина на двух осях, настоящие единицы: кг, Н, м/с.
 * Два состояния. Зацеп: шины держат, «водитель» ставит колёса под нужный увод и бережёт тягу.
 * Срыв: задние колёса скользят и буксуют, кузов вращают только силы шин, руль сам уходит в контрруление.
 * Угол заноса копится, а не ставится рулём: руль внутрь добавляет, контрруль снимает и перекладывает, газ держит.
 * С отпущенным рулём машина в повороте едет боком сама, на прямой плавно выравнивается.
 * Зад срывается, как в жизни:
 *  — газ в пол и руль дольше, чем терпят шины (чем выше скорость, тем меньше тяги и тем дольше);
 *  — короткий тормоз: вес уходит на перёд, зад пустеет, дальше руль и газ срывают его сразу;
 *  — ручник с рулём;
 *  — удар.
 */
export class Vehicle {
  car: CarDef; mu: number; private side: number; private lat: number; /** зад сорван; drifting — сорвал сам игрок, а не удар */ loose = false; drifting = false;
  gas = 0; brake = 0; hand = 0; steer = 0;
  /** скорость поверхности задних колёс, м/с; поворот передних колёс, рад */
  wheelV = 0; delta = 0;
  gear = 1; rpm = 0.15; shifted = false; reverse = false;
  ax = 0; ay = 0; private load = 0;
  /** насколько центр машины может уйти от оси дороги; tight — трасса с крутыми поворотами: внутри дуги дорога короче, и поворачивать надо резче */
  reach = T.edge; tight = false;
  /** во сколько раз превышен пик сцепления: >1 — ось скользит */
  rearQ = 0; frontQ = 0;
  /** угол, который сейчас держит водитель: копится и гаснет постепенно */ private hold = 0; private nitro = false; private strain = 0; private light = 0; private kick = 0; private braked = 0; private onGas = 0; private shiftT = 0; private stopT = 0; private drag: number; private set: Drive;
  constructor(car: CarDef, handling: number, set: Drive = DRIVE) {
    this.set = set;
    this.car = car; this.side = car.side * (1 + 0.03 * handling) * TUNE.side[set.tyre]; this.lat = car.lat * (1 + 0.05 * handling) * TUNE.react[set.susp]; this.mu = car.mu * (1 + 0.02 * handling) * TUNE.mu[set.tyre];
    const top = T.topSpeed * car.speed; this.drag = (car.power - T.roll * car.kg * top) / top ** 3; // на максимальной скорости вся мощность уходит на воздух
  }
  get top() { return T.topSpeed * this.car.speed; }
  /** Докуда может дойти центр машины: боком она шире, и нос с хвостом не должны пройти сквозь отбойник */
  edge(yaw: number) { const [hw, hl] = this.car.half, a = Math.min(Math.abs(yaw), 1.4); return this.reach - Math.max(0, hl * Math.sin(a) - hw * (1 - Math.cos(a)) - 0.05); }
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

  /** Когда зад срывается и когда снова цепляется */
  private breakaway(o: Body, inp: Pedals, V: number, slip: number, dt: number) {
    const hard = Math.abs(inp.steer) > 0.6 && Math.abs(this.steer) > 0.5 && inp.steer * this.steer > 0, floor = inp.gas > 0.7 || inp.nitro, room = this.reach - o.d * Math.sign(inp.steer);
    this.kick = Math.max(0, this.kick - dt / 0.45);
    // light — насколько разгружен зад после тормоза: вес возвращается не сразу. Считается только короткий тычок с газа:
    // долгое торможение перед чужой машиной и объезд зад не срывают
    this.onGas = floor ? 0.3 : this.onGas - dt; const pedal = inp.brake > 0.3; if (!pedal) this.braked = 0; else if (this.braked > 0 || this.onGas > 0) this.braked += dt; else this.braked = 9;
    this.light = pedal && this.braked < T.dabMax && V > 8 && !this.reverse ? Math.min(1, this.light + dt / 0.07) : Math.max(0, this.light - dt / (T.dabTime * TUNE.dab[this.set.susp]));
    if (pedal && this.braked >= T.dabMax) this.light = 0;
    if (!hard || !floor) this.strain = Math.max(0, this.strain - dt * 4);
    else this.strain += dt / (this.light > 0.05 ? 0.13 : lerp(T.breakTime[0], T.breakTime[1], clamp((V - 12) / 45, 0, 1)) * TUNE.patience[this.set.tyre] * (this.tight ? 0.55 : 1));
    if (inp.dead || V < 4 || o.v < 3) { this.loose = this.drifting = false; this.strain = 0; return; }
    if (!this.loose) {
      const pull = hard && floor && this.strain >= 1 && V > T.driftMinSpeed && room > 2, hand = inp.drift && inp.steer !== 0 && V > T.driftMinSpeed;
      if (pull || hand) { this.loose = this.drifting = true; this.kick = 1; this.hold = slip; } else if (Math.abs(slip) > 0.24 && Math.abs(slip + Math.atan((this.car.axles[1] * o.yawRate) / Math.max(V, 5))) > 0.2) { this.loose = true; this.drifting = false; }
      return;
    }
    if (!this.drifting && ((hard && floor) || (inp.drift && inp.steer !== 0)) && (this.strain >= 1 || inp.drift)) { this.drifting = true; this.hold = slip; }
    const still = Math.abs(slip) < 0.06 && Math.abs(o.yawRate) < 0.6, held = this.drifting && inp.steer !== 0 && (inp.gas > 0.2 || inp.drift);
    if (still && !held) { this.loose = this.drifting = false; this.strain = 0; }
  }

  step(o: Body, inp: Pedals, bend: number, dt: number) {
    const k = this.tight ? bend / (1 - bend * o.d) : bend;
    const { car, mu } = this, my = this.side * (1 + 0.5 * clamp(o.v / 90, 0, 1) ** 2), // на скорости машину прижимает воздухом
      m = car.kg, a = car.axles[0], b = car.axles[1], L = a + b, I = m * a * b * 0.75, h = dt / SUB;
    // Педали и руль двигаются с человеческой скоростью
    const back = inp.brake > 0 && o.v < 0.4; this.stopT = back ? this.stopT + dt : 0;
    if (o.v > 0.4 || inp.gas > 0) this.reverse = false; else if (this.stopT > 0.35) this.reverse = true;
    const gasTo = inp.dead ? 0 : this.reverse ? inp.brake : inp.nitro ? 1 : inp.brake > 0 && !inp.drift && !this.loose ? 0 : inp.gas, brakeTo = inp.dead ? 1 : this.reverse ? 0 : inp.gas > 0 && o.v < -0.3 ? 1 : inp.brake;
    this.gas = approach(this.gas, gasTo, dt / 0.14); this.brake = approach(this.brake, brakeTo, dt / 0.13); this.steer = approach(this.steer, inp.dead ? 0 : inp.steer, dt / T.steerTime);

    let u = o.v * Math.cos(o.yaw) + o.vd * Math.sin(o.yaw), w = -o.v * Math.sin(o.yaw) + o.vd * Math.cos(o.yaw), r = o.yawRate, yaw = o.yaw, { d, s } = o, X = 0, Y = 0, vs = o.v, vd = o.vd;
    this.nitro = inp.nitro; this.gearbox(Math.abs(u), dt);
    const u0 = u; this.breakaway(o, inp, Math.hypot(u, w), u > 0 ? Math.atan2(-w, Math.max(u, 1)) : 0, dt);
    let ax = 0, ay = 0;
    for (let i = 0; i < SUB; i++) {
      const V = Math.hypot(u, w), slip = V > 1.5 ? Math.atan2(-w, Math.abs(u)) : 0;
      // Вес уходит назад при разгоне и вперёд при торможении, с запаздыванием подвески
      this.load += (this.ax - this.load) * Math.min(1, h * TUNE.load[this.set.susp]);
      const shift = clamp((m * this.load * car.cg) / L, -0.35 * m * G, 0.35 * m * G), Nf = (m * G * b) / L - shift, Nr = (m * G * a) / L + shift;
      const vf = w + a * r, vr = w - b * r;

      // Задняя ось
      const syR = -vr / Math.max(Math.abs(u), 3), qy = syR / PY;
      const rear = (wv: number) => { const sx = (wv - u) / Math.max(Math.abs(u), Math.abs(wv), 3), qx = sx / PX, q = Math.hypot(qx, qy); return { q, f: q > 1e-6 ? (Nr * curve(q)) / q : Nr * C * B, qx }; };
      let R = rear(this.wheelV); const FyR = my * R.f * qy;

      /* --- водитель --- */
      const room = this.edge(yaw) - 0.05 - Math.abs(d), grip = my * G, need = k * vs * vs, quick = V > 1 ? 1 / V : 1;
      const q = Math.max(0, room - Math.max(0, vd * Math.sign(d)) * 0.12), edge = (x: number) => (x * d > 0 ? Math.sign(x) * Math.min(Math.abs(x), Math.sqrt(14 * q), q * 4) : x);
      const vdTo = edge(this.steer * Math.min(this.lat, Math.abs(vs) * 0.5));
      this.hand = !this.loose && inp.hand && !inp.dead && u > 0 ? 1 : 0; // ручник на прямой просто блокирует зад
      if (this.loose) {
        // Угол держит газ: руль задаёт сторону и размах. Сбросил газ — зад цепляется и машина выпрямляется
        const power = clamp(Math.max(this.gas, inp.drift ? 1 : 0, this.brake * 0.45), 0, 1), into = (this.steer || this.hold) * d > 0 ? clamp(0.55 + room * 0.3, 0.55, 1) : 1;
const most = T.driftMaxAngle * car.slide * TUNE.angle[this.set.lock] * into * (inp.drift ? 1.12 : 1) * lerp(1, 0.8, clamp((V - 25) / 40, 0, 1)) * power, turn = Math.abs(this.steer);
        if (!this.drifting) this.hold = 0;
        else if (turn > 0.08) { // руль: внутрь — угол растёт, наружу — быстро снимается и уходит на другую сторону
          const to = this.steer * most, back = this.steer * this.hold < 0, grow = Math.abs(to) > Math.abs(this.hold);
          this.hold = approach(this.hold, to, h * (back ? T.driftFlick : grow ? T.driftGrow * (inp.drift ? 1.5 : 1) : 1.6) * lerp(0.45, 1, turn));
        } else { // руль отпущен: в дуге угол держится сам, на прямой гаснет; без газа — быстрее
          const hug = clamp((Math.abs(k) - 0.004) * 110, 0, 1) * clamp((V - 6) / 6, 0, 1), keep = this.hold * k > 0 && hug > 0.3 ? most * 0.72 * hug : 0, over = Math.abs(this.hold) - keep;
          if (over > 0) this.hold = approach(this.hold, Math.sign(this.hold) * keep, h * (0.42 + over * 1.6 + (1 - power) * 0.9));
        }
        const want = this.hold;
        // Задняя шина скользит: трение направлено против скольжения пятна, поэтому буксование отнимает боковую силу
        const sx = this.wheelV - u, sy = -vr, sq = Math.hypot(sx, sy), full = Nr * mu * T.slideGrip, grab = full / (sq + 0.8);
        const locked = inp.drift && this.gas < 0.3, FxR = grab * sx, FyS = grab * sy * (this.drifting && power > 0.5 ? 0.84 : 1.35);
        const ratio = T.redline / this.limit(this.gear), J = 26 + 0.17 * ratio * ratio, push = this.engine() * (1 + this.kick * 1.6); // первый миг помогает маховик
        this.wheelV = locked || inp.dead ? this.wheelV * (1 - Math.min(1, h * 20)) : this.wheelV + ((push - this.brake * full * 0.5 - FxR) * h) / (J + grab * h);
        this.wheelV = clamp(this.wheelV, 0, Math.max(u, this.limit(this.gear) * 1.02));
        // Водитель держит угол передними колёсами, но сильнее, чем держат шины, кузов не повернуть
        const rel = r - k * vs, stiff = this.drifting && want * slip > 0 && Math.abs(want) > Math.abs(slip) ? 26 : this.drifting && this.steer === 0 && this.gas > 0.5 ? 33 : 44, top = my * Nf * 0.95;
        const Ff = clamp((I * ((want - slip) * stiff - rel * 10) + b * FyS) / a, -top, top), M = a * Ff - b * FyS; r += (M / I) * h;
        const al = Math.atan(inverse(Math.abs(Ff) / (my * Nf)) * PY) * Math.sign(Ff);
        this.delta = approach(this.delta, clamp(Math.atan2(vf, Math.max(u, 1)) + al, -T.lock * TUNE.wheel[this.set.lock], T.lock * TUNE.wheel[this.set.lock]), h * 9);
        // Вдоль дороги: тяга буксующих колёс минус всё, что съедает боковое скольжение
        const sn = Math.sin(slip), cn = Math.cos(slip), scrub = (Math.abs(FyS) + Math.abs(Ff) * 0.6) * Math.abs(sn);
        const as = (FxR * cn - scrub - this.brake * mu * Nf * 0.75) / m - (this.drag * V * V) / m - T.roll + (inp.nitro && V < this.top * T.nitroBoost ? T.nitroAccel : 0);
        // В крутой дуге сцепление уходит на сам поворот: занос внутрь ведёт машину вдоль дуги, а не срезает её
        const tuck = 1 - 0.72 * clamp((Math.abs(k) - 0.004) * 170, 0, 1), along = (x: number) => (k * x > 0 ? x * tuck : x);
        // Поперёк: машину тянет туда, куда смотрит нос, рулём её можно подвинуть; сильнее предела шин не выйдет
        const vt = edge(this.drifting ? along(V * sn * T.driftPull * lerp(k * sn > 0 ? 0.3 : 0.7, 1, turn)) + along(this.steer * this.lat * 0.3) : vdTo), hold = grip * 0.62, ac = clamp(need + (vt - vd) * 2.9, -hold, hold);
        vs += as * h; vd += (ac - need) * h; yaw += rel * h;
        const c = Math.cos(yaw), n = Math.sin(yaw); u = vs * c + vd * n; w = -vs * n + vd * c;
        // Страховка: поперёк дороги машина не остаётся
        if (Math.abs(yaw) > 1) r -= (Math.sign(yaw) * (Math.abs(yaw) - 1) * 60 + (r - k * vs) * 8) * h;
        this.rearQ = 1 + Math.min(5, sq * 0.22); this.frontQ = Math.min(1, Math.abs(Ff) / (my * Nf)) * 0.85; this.ax = as * c + ac * n; this.ay = ac * c - as * n; ax += this.ax / SUB; ay += this.ay / SUB;
        s += (vs / (1 - bend * d)) * h; d += vd * h; continue;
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
      const sd = vs / (1 - bend * d); yaw -= bend * sd * h; s += sd * h; d += vd * h;
    }
    // Остановка: дальше держит трение покоя
    const idle = this.gas < 0.02, slow = Math.hypot(u, w) < 0.35;
    if ((slow && idle) || (this.brake > 0.5 && u0 * u <= 0)) { u = w = r = 0; this.wheelV = 0; vs = vd = 0; ax = ay = 0; }
    const rpm = this.shiftT > 0 ? this.rpm - 0.05 : clamp(Math.max(Math.abs(this.wheelV) / this.limit(this.gear), 0.14 + (Math.abs(u) < 6 ? this.gas * 0.3 : 0)), 0.14, 1.03);
    this.rpm += (rpm - this.rpm) * Math.min(1, dt * 16);
    Object.assign(o, { v: vs, vd, yaw, yawRate: r, d, s }); this.ax = ax; this.ay = ay;
  }
}
