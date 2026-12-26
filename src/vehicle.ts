import { DRIVE, T, TUNE, type CarDef, type Drive } from './config.ts';
import { Power, torque } from './power.ts';
import { Susp } from './susp.ts';
import { approach, clamp, lerp } from './rng.ts';

const G = 9.81, SUB = 8;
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
 * Машина на двух осях, настоящие единицы: кг, Н, м/с. Мотор и коробка — в Power, пружины и перетекание веса — в Susp.
 * Привод у каждой свой: задний, передний или полный. Ведущая ось тратит на тягу часть сцепления, поэтому передний привод под газом распрямляет дугу,
 * задний без электроники буксует на старте, полный стартует без пробуксовки.
 * Два состояния. Зацеп: шины держат, «водитель» ставит колёса под нужный увод и бережёт тягу; если дуга круче, чем держат шины, машину несёт наружу.
 * Срыв: задние колёса скользят, кузов вращают только силы шин, руль сам уходит в контрруление.
 * Угол заноса копится, а не ставится рулём: руль внутрь добавляет, контрруль снимает и перекладывает, газ держит.
 * С отпущенным рулём машина в повороте едет боком сама, на прямой плавно выравнивается.
 * Зад срывается, как в жизни:
 *  — газ в пол и руль дольше, чем терпят шины (чем выше скорость, тем меньше тяги и тем дольше); с передним приводом так не бывает;
 *  — короткий тормоз: вес уходит на перёд, зад пустеет, дальше руль и газ срывают его сразу;
 *  — ручник с рулём;
 *  — удар.
 */
export class Vehicle {
  car: CarDef; mu: number; private side: number; private lat: number; /** зад сорван; drifting — сорвал сам игрок, а не удар */ loose = false; drifting = false;
  gas = 0; brake = 0; hand = 0; steer = 0; readonly power: Power; readonly susp: Susp;
  /** скорость поверхности задних и передних колёс, м/с; поворот передних колёс, рад */
  wheelV = 0; frontV = 0; delta = 0;
  reverse = false;
  ax = 0; ay = 0;
  /** насколько центр машины может уйти от оси дороги; tight — трасса с крутыми поворотами: внутри дуги дорога короче, и поворачивать надо резче */
  reach = T.edge; tight = false;
  /** во сколько раз превышен пик сцепления: >1 — ось скользит; spinF — буксуют или заблокированы передние колёса, 0..1 */
  rearQ = 0; frontQ = 0; spinF = 0;
  /** угол, который сейчас держит водитель: копится и гаснет постепенно */ private hold = 0; private strain = 0; private light = 0; private kick = 0; private braked = 0; private onGas = 0; private stopT = 0; private lockT = 0; private set: Drive;
  constructor(car: CarDef, handling: number, set: Drive = DRIVE) {
    this.set = set;
    this.car = car; this.side = car.side * (1 + 0.03 * handling) * TUNE.side[set.tyre]; this.lat = car.lat * (1 + 0.05 * handling) * TUNE.react[set.susp]; this.mu = car.mu * (1 + 0.02 * handling) * TUNE.mu[set.tyre];
    this.power = new Power(car, car.drag, T.roll); this.susp = new Susp(car, TUNE.sway[set.susp], TUNE.load[set.susp] / TUNE.load[2]);
  }
  get top() { return this.power.top; }
  get gear() { return this.power.gear; }
  get rpm() { return this.power.rpm; }
  get shifted() { return this.power.shifted; }
  /** Докуда хватает нитро */
  get rush() { return Math.min(this.top * T.nitroBoost, Math.max(this.top * 1.12, 98)); }
  /** Сразу едет с этой скоростью */
  match(v: number) { this.wheelV = this.frontV = v; this.power.match(v); this.hand = this.delta = 0; }
  /** Докуда может дойти центр машины: боком она шире, и нос с хвостом не должны пройти сквозь отбойник */
  edge(yaw: number) { const [hw, hl] = this.car.half, a = Math.min(Math.abs(yaw), 1.4); return this.reach - Math.max(0, hl * Math.sin(a) - hw * (1 - Math.cos(a)) - 0.05); }

  /** Когда зад срывается и когда снова цепляется */
  private breakaway(o: Body, inp: Pedals, V: number, slip: number, dt: number) {
    const hard = Math.abs(inp.steer) > 0.6 && Math.abs(this.steer) > 0.5 && inp.steer * this.steer > 0, floor = inp.gas > 0.7 || inp.nitro, room = this.reach - o.d * Math.sign(inp.steer);
    this.kick = Math.max(0, this.kick - dt / 0.45);
    // light — насколько разгружен зад после тормоза: вес возвращается не сразу. Считается только короткий тычок с газа:
    // долгое торможение перед чужой машиной и объезд зад не срывают
    this.onGas = floor ? 0.3 : this.onGas - dt; const pedal = inp.brake > 0.3; if (!pedal) this.braked = 0; else if (this.braked > 0 || this.onGas > 0) this.braked += dt; else this.braked = 9;
    this.light = pedal && this.braked < T.dabMax && V > 8 && !this.reverse ? Math.min(1, this.light + dt / 0.07) : Math.max(0, this.light - dt / (T.dabTime * TUNE.dab[this.set.susp]));
    if (pedal && this.braked >= T.dabMax) this.light = 0;
    const easy = this.light > 0.05; // передний привод одним газом зад не срывает, полный терпит дольше
    if (!hard || !floor || (!easy && !this.car.rear)) this.strain = Math.max(0, this.strain - dt * 4);
    else this.strain += dt / (easy ? 0.13 : lerp(T.breakTime[0], T.breakTime[1], clamp((V - 12) / 45, 0, 1)) * TUNE.patience[this.set.tyre] * (this.tight ? 0.55 : 1) * (this.car.rear < 1 ? 1.3 : 1));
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
    const { car, mu, power, susp } = this, m = car.kg, press = 1 + (car.lift * o.v * o.v) / (m * G), my = this.side * press * (1 + 0.16 * clamp(o.v / 60, 0, 1) ** 2), // на скорости машину прижимает воздухом, а водитель собраннее
      a = car.axles[0], b = car.axles[1], L = a + b, I = m * a * b * 0.75, h = dt / SUB, share = car.rear, driven = share > 0 ? 0 : 1, air = car.drag;
    // Педали и руль двигаются с человеческой скоростью
    const back = inp.brake > 0 && o.v < 0.4; this.stopT = back ? this.stopT + dt : 0;
    if (o.v > 0.4 || inp.gas > 0) this.reverse = false; else if (this.stopT > 0.35) this.reverse = true;
    const gasTo = inp.dead ? 0 : this.reverse ? inp.brake : inp.nitro ? 1 : inp.brake > 0 && !inp.drift && !this.loose ? 0 : inp.gas, brakeTo = inp.dead ? 1 : this.reverse ? 0 : inp.gas > 0 && o.v < -0.3 ? 1 : inp.brake;
    this.gas = approach(this.gas, gasTo, dt / 0.14); this.brake = approach(this.brake, brakeTo, dt / 0.13); this.steer = approach(this.steer, inp.dead ? 0 : inp.steer, dt / T.steerTime);

    let u = o.v * Math.cos(o.yaw) + o.vd * Math.sin(o.yaw), w = -o.v * Math.sin(o.yaw) + o.vd * Math.cos(o.yaw), r = o.yawRate, yaw = o.yaw, { d, s } = o, X = 0, Y = 0, vs = o.v, vd = o.vd;
    power.step(Math.abs(u), driven ? this.frontV : this.wheelV, this.gas, this.reverse, this.hand > 0, dt);
    const u0 = u; this.breakaway(o, inp, Math.hypot(u, w), u > 0 ? Math.atan2(-w, Math.max(u, 1)) : 0, dt);
    // Без ABS передние колёса при тормозе в пол и прямом руле блокируются
    this.lockT = !car.abs && this.brake > 0.9 && Math.abs(this.steer) < 0.3 && Math.abs(u) > 4 && !this.loose ? this.lockT + dt : 0; const locked = this.lockT > 0.3;
    // Приведённая инерция: колёса и вал мотора
    const gear = power.ratio(this.reverse), Je = car.engine.inertia * gear * gear, Jr = 26 + Je * share, Jf = 26 + Je * (1 - share), boost = inp.nitro && !inp.dead ? T.nitroAccel * clamp((this.rush - o.v) / 5, 0, 1) : 0;
    let ax = 0, ay = 0, spin = 0;
    for (let i = 0; i < SUB; i++) {
      const V = Math.hypot(u, w), slip = V > 1.5 ? Math.atan2(-w, Math.abs(u)) : 0;
      // Вес уходит назад при разгоне и вперёд при торможении, следом за пружинами
      susp.step(this.ax, this.ay, Math.abs(vs), h);
      const shift = clamp((m * susp.load * car.cg) / L, -0.35 * m * G, 0.35 * m * G), Nf = (m * G * b) / L - shift, Nr = (m * G * a) / L + shift;
      const vf = w + a * r, vr = w - b * r;

      // Задняя ось
      const syR = -vr / Math.max(Math.abs(u), 3), qy = syR / PY;
      const rear = (wv: number) => { const sx = (wv - u) / Math.max(Math.abs(u), Math.abs(wv), 3), qx = sx / PX, q = Math.hypot(qx, qy); return { q, f: q > 1e-6 ? (Nr * curve(q)) / q : Nr * C * B, qx }; };
      let R = rear(this.wheelV); const FyR = my * R.f * qy;

      /* --- водитель --- */
      const room = this.edge(yaw) - 0.05 - Math.abs(d), grip = my * G, need = k * vs * vs, quick = V > 1 ? 1 / V : 1;
      const q = Math.max(0, room - Math.max(0, vd * Math.sign(d)) * 0.12), edge = (x: number) => (x * d > 0 ? Math.sign(x) * Math.min(Math.abs(x), Math.sqrt(11 * q), q * 4) : x);
      const vdTo = edge(this.steer * Math.min(this.lat, Math.abs(vs) * 0.5));
      this.hand = !this.loose && inp.hand && !inp.dead && u > 0 ? 1 : 0; // ручник на прямой просто блокирует зад
      const F = power.drive(driven ? this.frontV : this.wheelV, this.gas, this.reverse, boost > 0);
      if (this.loose) {
        // Угол держит газ: руль задаёт сторону и размах. Сбросил газ — зад цепляется и машина выпрямляется
        const pow = clamp(Math.max(this.gas, inp.drift ? 1 : 0, this.brake * 0.45), 0, 1), into = (this.steer || this.hold) * d > 0 ? clamp(0.55 + room * 0.3, 0.55, 1) : 1;
        const most = T.driftMaxAngle * car.slide * TUNE.angle[this.set.lock] * into * (inp.drift ? 1.12 : 1) * lerp(1, 0.8, clamp((V - 25) / 40, 0, 1)) * lerp(0.72, 1, clamp((V - 9) / 7, 0, 1)) * pow, turn = Math.abs(this.steer);
        if (!this.drifting) this.hold = 0;
        else if (turn > 0.08) { // руль: внутрь — угол растёт, наружу — быстро снимается и уходит на другую сторону
          const to = this.steer * most, back = this.steer * this.hold < 0, grow = Math.abs(to) > Math.abs(this.hold);
          this.hold = approach(this.hold, to, h * (back ? T.driftFlick : grow ? T.driftGrow * (inp.drift ? 1.5 : 1) : 1.6) * lerp(0.45, 1, turn));
        } else { // руль отпущен: в дуге угол держится сам, на прямой гаснет; без газа — быстрее
          const hug = clamp((Math.abs(k) - 0.004) * 110, 0, 1) * clamp((V - 6) / 6, 0, 1), keep = this.hold * k > 0 && hug > 0.3 ? most * 0.72 * hug : 0, over = Math.abs(this.hold) - keep;
          if (over > 0) this.hold = approach(this.hold, Math.sign(this.hold) * keep, h * (0.42 + over * 1.6 + (1 - pow) * 0.9));
        }
        const want = this.hold;
        // Задняя шина скользит: трение направлено против скольжения пятна, поэтому буксование отнимает боковую силу. Без тяги сзади колёса просто катятся боком
        const sx = this.wheelV - u, sy = -vr, sq = Math.hypot(sx, sy), full = Nr * mu * T.slideGrip, grab = full / (sq + 0.8);
        const jam = inp.drift && this.gas < 0.3, FxR = grab * sx, FyS = grab * sy * (this.drifting && pow > 0.5 ? 0.84 : 1.35);
        const push = F * share * (1 + this.kick * 1.6); // первый миг помогает маховик
        this.wheelV = jam || inp.dead ? this.wheelV * (1 - Math.min(1, h * 20)) : this.wheelV + ((push - this.brake * full * 0.5 - FxR) * h) / (Jr + grab * h);
        this.wheelV = clamp(this.wheelV, 0, Math.max(u, power.limit(power.gear) * 1.02));
        // Водитель держит угол передними колёсами, но сильнее, чем держат шины, кузов не повернуть
        const rel = r - k * vs, stiff = this.drifting && want * slip > 0 && Math.abs(want) > Math.abs(slip) ? 26 : this.drifting && this.steer === 0 && this.gas > 0.5 ? 33 : 44, top = Math.max(1.5, my) * Nf * 0.95;
        const Ff = clamp((I * ((want - slip) * stiff - rel * 10) + b * FyS) / a, -top, top), M = a * Ff - b * FyS; r += (M / I) * h;
        const al = Math.atan(inverse(Math.abs(Ff) / top) * PY) * Math.sign(Ff);
        this.delta = approach(this.delta, clamp(Math.atan2(vf, Math.max(u, 1)) + al, -T.lock * TUNE.wheel[this.set.lock], T.lock * TUNE.wheel[this.set.lock]), h * 9);
        // Передние ведущие колёса тянут туда, куда повёрнуты: полный и передний привод вытягивают машину из заноса
        const pullTo = F * (1 - share), pull = clamp(pullTo, -mu * Nf * 0.7, mu * Nf * 0.7); this.frontV = u / Math.max(0.5, Math.cos(this.delta)) + (pullTo > pull ? 3 : 0);
        // Вдоль дороги: тяга буксующих колёс минус всё, что съедает боковое скольжение
        const sn = Math.sin(slip), cn = Math.cos(slip), scrub = (Math.abs(FyS) + Math.abs(Ff) * 0.6) * Math.abs(sn);
        const as = (FxR * cn + pull - scrub - this.brake * mu * Nf * 0.75) / m - (air * V * V) / m - T.roll + boost;
        // В крутой дуге сцепление уходит на сам поворот: занос внутрь ведёт машину вдоль дуги, а не срезает её
        const tuck = 1 - 0.72 * clamp((Math.abs(k) - 0.004) * 170, 0, 1), along = (x: number) => (k * x > 0 ? x * tuck : x);
        // Поперёк: машину тянет туда, куда смотрит нос, рулём её можно подвинуть; сильнее предела шин не выйдет
        const vt = edge(this.drifting ? along(V * sn * T.driftPull * lerp(k * sn > 0 ? 0.3 : 0.7, 1, turn)) + along(this.steer * this.lat * 0.3) : vdTo), hold = grip * 0.8, ac = clamp(need + (vt - vd) * 2.9, -hold, hold);
        vs += as * h; vd += (ac - need) * h; yaw += rel * h;
        const c = Math.cos(yaw), n = Math.sin(yaw); u = vs * c + vd * n; w = -vs * n + vd * c;
        // Страховка: поперёк дороги машина не остаётся
        if (Math.abs(yaw) > 1) r -= (Math.sign(yaw) * (Math.abs(yaw) - 1) * 60 + (r - k * vs) * 8) * h;
        this.rearQ = 1 + Math.min(5, sq * 0.22); this.frontQ = Math.min(1, Math.abs(Ff) / top) * 0.85; spin += (pullTo > pull ? 0.7 : 0) / SUB; this.ax = as * c + ac * n; this.ay = ac * c - as * n; ax += this.ax / SUB; ay += this.ay / SUB;
        s += (vs / (1 - bend * d)) * h; d += vd * h; continue;
      }
      // Тяга и тормоз занимают часть сцепления, на поворот остаётся меньше
      const Fa = F * (1 - share), Fb = F * share, busy = clamp(Fa / (mu * Nf), -1, 1), lim = grip * 0.93 * Math.sqrt(1 - 0.4 * this.brake * this.brake) * (locked ? 0.45 : 1) * Math.sqrt(1 - (driven ? 0.42 : 0.12) * busy * busy), ayTo = clamp(need + (vdTo - vd) * 7, -lim, lim);
      // Дуга круче, чем держат шины: перёд скользит наружу и тормозит машину
      const wide = clamp((Math.abs(need) - lim * 0.97) / grip, 0, 1);
      // Резкий тормоз в повороте разгружает зад, и его немного выносит
      const tail = this.steer * 0.1 * clamp(this.brake * 2 - 1, 0, 1) * clamp((V - 12) / 14, 0, 1);
      // Кузов ставится под тот увод шин, который даёт нужную боковую силу; тяжёлая машина делает это медленнее
      const hold = Math.atan(inverse(Math.abs(ayTo) / grip) * PY) * Math.sign(ayTo) - Math.atan2(b * r, Math.max(V, 5)), st = 130 * car.turn;
      const rdot = (hold + tail - slip) * st - (r - ayTo * quick) * 1.75 * Math.sqrt(st);
      if (V > 3) {
        const Ff = clamp((I * rdot + b * FyR) / a, -my * Nf * 0.97, my * Nf * 0.97), al = Math.atan(inverse(Math.abs(Ff) / (my * Nf)) * PY) * Math.sign(Ff);
        const to = u > 0 ? Math.atan2(vf, u) + al * (1 + wide * 1.5) : -this.steer * 0.3;
        this.delta = approach(this.delta, clamp(to, -T.lock, T.lock), h * 14);
      } else this.delta = approach(this.delta, clamp((this.steer * 0.42 - yaw) * 3, -T.lock, T.lock) * (this.reverse || u < -0.1 ? -1 : 1), h * 4);
      if (inp.dead) this.delta = approach(this.delta, 0, h * 4);

      // Передняя ось: качение, поворот, тормоз (с ABS держит скольжение у пика, без него колёса встают), у переднего и полного привода — тяга
      const cs = Math.cos(this.delta), sn = Math.sin(this.delta), uf = u * cs + vf * sn, lf = -u * sn + vf * cs, sl = clamp(Math.abs(uf) / 2, 0, 1);
      const fy = -lf / Math.max(Math.abs(uf), 3) / PY, stop = this.brake * car.brakes, easy = (f: number, N: number, use: number) => { // водитель и электроника дозируют тягу
        const cap = mu * N * Math.sqrt(Math.max(0.05, 1 - use * use)) * (car.tc ? 1 : lerp(1.3, 0.95, clamp(Math.max((V - 5) / 6, Math.abs(this.steer) * 2), 0, 1))); return clamp(f, -cap, cap); };
      let fx = -Math.sign(uf) * stop * sl * (locked ? 5 : 1) * Math.sqrt(1 - 0.6 * Math.min(1, fy * fy));
      if (share < 1 && this.brake < 0.02) { const drive = easy(Fa, Nf, Math.min(1, Math.abs(fy) * 0.8)), max = Math.max(Math.abs(uf), Math.abs(this.frontV), 3), sx = (this.frontV - uf) / max / PX, z = Math.hypot(sx, fy), g = z > 1e-6 ? curve(z) / z : C * B; this.frontV += ((drive - mu * Nf * g * sx) * h) / (Jf + ((mu * Nf * C * B) / (PX * max)) * h); fx = (this.frontV - uf) / Math.max(Math.abs(uf), Math.abs(this.frontV), 3) / PX; }
      else this.frontV += (uf * (locked ? 0 : 1 - PX * 0.8 * this.brake) - this.frontV) * Math.min(1, h * (locked ? 22 : 60));
      const qf = Math.hypot(fx, fy), kf = qf > 1e-6 ? (Nf * curve(qf)) / qf : 0, FxF = mu * kf * fx, FyF = my * kf * fy; this.frontQ = Math.max(qf, wide > 0 ? 1 + wide * 1.6 : 0); spin += (clamp((Math.abs(this.frontV - uf) / 3 - 0.35) * 0.8, 0, 1) * clamp(V / 4 + (Fa > 0 ? 1 : 0), 0, 1)) / SUB;

      // Задние колёса: ручник блокирует, тормоз держит у пика, иначе крутит двигатель
      if (this.hand > 0) this.wheelV += (0 - this.wheelV) * Math.min(1, h * 28);
      else if (this.brake > 0.02 && this.gas < 0.05) this.wheelV += (u * (1 - PX * 0.8 * stop * Math.sqrt(1 - 0.7 * Math.min(1, qy * qy))) - this.wheelV) * Math.min(1, h * 60);
      else { const f = easy(Fb, Nr, FyR / (my * Nr)), slope = (mu * Nr * C * B) / (PX * Math.max(Math.abs(u), Math.abs(this.wheelV), 3)); this.wheelV += ((f - mu * R.f * R.qx) * h) / (Jr + slope * h); }
      R = rear(this.wheelV); this.rearQ = R.q; const FxR = mu * R.f * R.qx, FyR2 = my * R.f * qy;

      // Силы на кузов
      X = FxF * cs - FyF * sn + FxR - air * u * V - T.roll * m * clamp(u, -1, 1) + boost * m * this.gas - Math.sign(u) * wide * m * 3.2;
      Y = FxF * sn + FyF * cs + FyR2 - air * w * V;
      const M = a * (FxF * sn + FyF * cs) - b * FyR2;
      ax += X / m / SUB; this.ax = X / m; this.ay = Y / m; ay += this.ay / SUB;
      const du = X / m + w * r, dw = Y / m - u * r; u += du * h; w += dw * h; r += (M / I) * h;
      // Страховка: поперёк дороги машина не остаётся
      if (Math.abs(yaw) > 1) r -= (Math.sign(yaw) * (Math.abs(yaw) - 1) * 60 + r * 8) * h;
      yaw += r * h; vs = u * Math.cos(yaw) - w * Math.sin(yaw); vd = u * Math.sin(yaw) + w * Math.cos(yaw);
      const sd = vs / (1 - bend * d); yaw -= bend * sd * h; s += sd * h; d += vd * h;
    }
    // Остановка: дальше держит трение покоя
    const idle = this.gas < 0.02, slow = Math.hypot(u, w) < 0.35; this.spinF = spin;
    if ((slow && idle) || (this.brake > 0.5 && u0 * u <= 0)) { u = w = r = 0; this.wheelV = this.frontV = 0; vs = vd = 0; ax = ay = 0; }
    power.spin(driven ? this.frontV : this.wheelV, Math.abs(u) < 6 ? 1 : 0, this.gas, dt);
    Object.assign(o, { v: vs, vd, yaw, yawRate: r, d, s }); this.ax = ax; this.ay = ay;
  }
}

const known = new Map<string, { hp: number; top: number; t100: number }>();
/** Паспортные данные: мощность, максимальная скорость, разгон до 100 — измерены самой физикой */
export function specs(car: CarDef) {
  let r = known.get(car.id); if (r) return r;
  const veh = new Vehicle(car, 0), o: Body = { v: 0, vd: 0, yaw: 0, yawRate: 0, d: 0, s: 0 }, inp: Pedals = { steer: 0, gas: 1, brake: 0, drift: false, hand: false, nitro: false, dead: false }; let t = 0, hp = 0;
  while (o.v < 100 / 3.6 && t < 15) { veh.step(o, inp, 0, T.dt); t += T.dt; } for (let n = 1000; n <= car.engine.red; n += 100) hp = Math.max(hp, (torque(car, n) * n) / 7024);
  known.set(car.id, (r = { hp: Math.round(hp / 5) * 5, top: Math.round((veh.top * 3.6) / 5) * 5, t100: t })); return r;
}
