import { DAMAGE_MULT, LANES, T, TRAFFIC, stageOf, type CarDef, type Drive, type TrafficDef } from './config.ts';
import { approach, clamp, lerp, type Rng } from './rng.ts';
import { Road } from './road.ts';
import { GRID, START } from './circuit.ts';
import { Vehicle } from './vehicle.ts';
import { Police } from './police.ts';

export interface Input { steer: number; /** педали 0..1 */ gas: number; brake: number; drift: boolean; nitro: boolean }
export interface Levels { handling: number; nitro: number; armor: number }
export interface Traffic {
  def: TrafficDef; id: number; s: number; d: number; lane: number; v: number; vd: number; yaw: number; yawV: number;
  minGap: number; touched: boolean; done: boolean; brake: number; knocked: number; color: number; script: number; /** куда перестраивается */ goal: number | null; /** горят стоп-сигналы */ lit: boolean;
}
export type Ev =
  | { t: 'near'; points: number; chain: number; side: number }
  | { t: 'hit'; dmg: number; front: boolean; side: number; from: number; to: number; at: Touch; /** с кем столкнулись и куда попало ему */ other?: Other }
  | { t: 'shift' } | { t: 'nitro' } | { t: 'nitroEnd' } | { t: 'nitroFull' } | { t: 'driftStart' } | { t: 'driftEnd'; points: number }
  | { t: 'scrape'; side: number; at: Touch } | { t: 'chainLost' } | { t: 'dead' } | { t: 'over' }
  | { t: 'police'; n: number } | { t: 'escaped'; points: number } | { t: 'copDown'; points: number; id: number } | { t: 'press'; side: number; at: Touch } | { t: 'busted' } | { t: 'lap'; n: number; sec: number };

/** Место удара в осях машины: x влево, z вперёд; n — куда вдавило */
export interface Touch { x: number; z: number; nx: number; nz: number }
export interface Other { id: number; at: Touch }
interface Box { yaw: number; half: readonly [number, number] }
/** Переводит точку и направление с осей дороги (d вправо, s вперёд) на борт или торец машины */
function onBody({ yaw, half: [hw, hl] }: Box, d: number, s: number, nd: number, ns: number): Touch {
  const c = Math.cos(yaw), q = Math.sin(yaw), x = -(d * c - s * q), z = d * q + s * c, nx = -(nd * c - ns * q), nz = nd * q + ns * c;
  return Math.abs(nz) > Math.abs(nx) ? { x: clamp(x, -hw, hw), z: -Math.sign(nz) * hl, nx, nz } : { x: -Math.sign(nx) * hw, z: clamp(z, -hl, hl), nx, nz };
}
/** Где столкнулись a и b: b на ds впереди и на dd правее. along — нос в корму, иначе боками */
export function touch(a: Box, b: Box, ds: number, dd: number, along: boolean): [Touch, Touch] {
  const span = ({ yaw, half: [w, l] }: Box) => { const c = Math.abs(Math.cos(yaw)), q = Math.abs(Math.sin(yaw)); return [w * c + l * q, w * q + l * c]; }, [ad, as] = span(a), [bd, bs] = span(b);
  const d = (Math.max(-ad, dd - bd) + Math.min(ad, dd + bd)) / 2, s = (Math.max(-as, ds - bs) + Math.min(as, ds + bs)) / 2, nd = along ? 0 : -(Math.sign(dd) || 1), ns = along ? -(Math.sign(ds) || 1) : 0;
  return [onBody(a, d, s, nd, ns), onBody(b, d - dd, s - ds, -nd, -ns)];
}

/** Логика заезда без графики: физика игрока, трафик, очки. Шаг фиксированный. */
export class Sim {
  road: Road; car: CarDef; rng: Rng; first: boolean;
  time = 0; s = 0; d = 1.75; v = 0; vd = 0;
  /** секунды в движении */ moving = 0; private behindT = 1;
  veh: Vehicle; latAcc = 0; longAcc = 0;
  /** yaw — куда смотрит кузов относительно дороги, yawRate — скорость вращения, slip — угол между кузовом и направлением движения, wheelAngle — поворот передних колёс */
  yaw = 0; yawRate = 0; slip = 0; rearSlide = 0; frontSlide = 0; /** буксуют или заблокированы передние колёса, 0..1 */ spinF = 0;
  drifting = false; driftSec = 0; driftPts = 0; private calm = 0;
  score = 0; chain = 0; chainT = 0; nitro = 0; nitroT = 0; durability = 100; invuln = 0;
  dead = false; over = false; deadT = 0; maxSpeed = 0; nearCount = 0;
  traffic: Traffic[] = []; ev: Ev[] = []; police = new Police(); /** догнала полиция */ busted = false;
  /** Для заданий: лучший занос в секундах, лучшая серия, очки за заносы, метры без ударов, сколько раз включали нитро */
  stat = { drift: 0, chain: 0, slide: 0, clean: 0, nitro: 0 }; private cleanFrom = 0;
  /** Дрифт-трасса: номер круга (0 — ещё не проехал старт) и секунды с его начала */ lap = 0; lapTime = 0; private lapAt = 0;
  private nextRow = 95; private freeLane = 2; private tid = 0; private wallT = 0; private scrapeT = 0; private scripted = 0;
  readonly nitroDur: number; readonly dmgK: number;

  constructor(road: Road, car: CarDef, lv: Levels, rng: Rng, first = false, set?: Drive) {
    this.road = road; this.car = car; this.rng = rng; this.first = first;
    this.veh = new Vehicle(car, lv.handling, set);
    this.lapAt = road.lap ? START : 0; if (road.lap) { this.veh.reach = road.half - 0.15; this.veh.tight = true; this.d = GRID[0][1]; }
    this.nitroDur = T.nitroTime * (1 + 0.08 * lv.nitro); this.dmgK = 1 - 0.06 * lv.armor;
    if (first) this.nextRow = 420;
  }
  get stage() { return stageOf(this.durability); }
  get mult() { return DAMAGE_MULT[this.stage]; }
  get coins() { return Math.floor(this.score / T.coinPer); }
  /** Угол курса относительно дороги, рад (+ вправо) */
  get course() { const k = clamp((Math.abs(this.v) - 1) / 2, 0, 1); return k ? lerp(this.yaw, Math.atan(this.vd / this.v), k) : this.yaw; }
  /** Машина сразу едет с этой скоростью: колёса и передача под неё */
  setSpeed(v: number) { this.v = v; this.veh.match(v); }
  get top() { return this.veh.top; }
  get gas() { return this.veh.reverse ? 0 : this.veh.gas; }
  get brake() { return this.veh.brake; }
  get gear() { return this.veh.gear; }
  get rpm() { return this.veh.rpm; }
  get wheelAngle() { return this.veh.delta; }

  step(inp: Input) {
    const dt = T.dt;
    if (this.over) return;
    this.time += dt; if (this.v > 7) this.moving += dt;
    this.player(inp, dt);
    if (this.road.lap) this.laps(dt);
    else {
      this.spawn(dt);
      this.moveTraffic(dt);
      if (!this.dead) this.contacts();
      this.police.step(this, dt);
    }
    if (this.chain && (this.chainT -= dt) <= 0) { this.chain = 0; this.ev.push({ t: 'chainLost' }); }
    this.invuln = Math.max(0, this.invuln - dt);
    if (this.dead && (this.deadT += dt) > 1.6) { this.over = true; this.ev.push({ t: 'over' }); }
  }

  /** Круги дрифт-трассы: время идёт от клетчатой линии до неё же */
  private laps(dt: number) {
    if (this.lap) this.lapTime += dt;
    if (this.dead || this.s < this.lapAt) return; this.lapAt += this.road.lap;
    if (this.lap) { this.score += T.lapPoints * this.mult; this.ev.push({ t: 'lap', n: this.lap, sec: this.lapTime }); }
    this.lap++; this.lapTime = 0;
  }
  private player(inp: Input, dt: number) {
    const want = this.dead ? 0 : clamp(inp.steer, -1, 1), k = this.road.at(this.s).k;
    this.veh.step(this, { steer: want, gas: clamp(inp.gas, 0, 1), brake: clamp(inp.brake, 0, 1), drift: inp.drift, hand: inp.drift && want === 0 && inp.gas < 0.1, nitro: this.nitroT > 0, dead: this.dead }, k, dt);
    if (this.veh.shifted) this.ev.push({ t: 'shift' });
    this.longAcc = lerp(this.longAcc, this.veh.ax, 0.3); this.latAcc = lerp(this.latAcc, this.veh.ay, 0.3);
    this.slip = this.yaw - this.course;
    const moving = clamp(Math.max(Math.abs(this.v), Math.abs(this.veh.wheelV)) / 5, 0, 1);
    this.rearSlide = clamp((this.veh.rearQ - 1.15) * 0.45, 0, 1) * moving; this.spinF = this.veh.spinF; this.frontSlide = Math.max(clamp((this.veh.frontQ - 0.86) * 1.6, 0, 0.6), this.spinF * 0.8) * moving;

    // Занос считается по самой машине: кузов едет боком
    const a = Math.abs(this.slip), side = this.veh.drifting && !this.dead && this.v > 5 && a > 0.14; this.calm = side ? 0 : this.calm + dt;
    if (side && !this.drifting) { this.drifting = true; this.driftSec = 0; this.driftPts = 0; this.ev.push({ t: 'driftStart' }); }
    if (this.drifting && (this.calm > 0.35 || this.dead || !this.veh.loose)) { this.drifting = false; this.ev.push({ t: 'driftEnd', points: Math.round(this.driftPts) }); }

    // Бордюр: удар гасится, колёса трутся, кузов разворачивает вдоль дороги
    this.scrapeT -= dt;
    const lim = this.veh.edge(this.yaw);
    if (Math.abs(this.d) > lim) {
      const e = Math.sign(this.d), hit = this.vd * e; this.d = e * lim;
      if (this.yaw * e > 0) this.yaw -= this.yaw * Math.min(1, dt * 4) * clamp((Math.abs(this.v) + this.gas * 3) / 8, 0, 1);
      if (hit > 0) {
        if (this.road.lap && hit > T.wallHit && this.invuln <= 0 && !this.dead) { this.hurt(T.hit * 0.6 * clamp((hit - T.wallHit) / 9, 0.12, 1), false, e, false, this.wall(e)); this.invuln = 0.6; }
        if (hit > 0.75 && this.scrapeT <= 0) { this.ev.push({ t: 'scrape', side: e, at: this.wall(e) }); this.scrapeT = 0.5; }
        this.vd = -e * hit * 0.12; this.v -= Math.sign(this.v) * Math.min(Math.abs(this.v), hit * 0.25); this.yawRate = this.yawRate * 0.5 - e * Math.min(0.7, hit * 0.09) * clamp(this.v / 15, 0, 1);
      }
    }

    // Нитро
    if (inp.nitro && this.nitro >= 1 && this.nitroT <= 0 && !this.dead) { this.nitro = 0; this.nitroT = this.nitroDur; this.stat.nitro++; this.ev.push({ t: 'nitro' }); }
    if (this.nitroT > 0 && (this.nitroT -= dt) <= 0) { this.nitroT = 0; this.ev.push({ t: 'nitroEnd' }); }

    this.maxSpeed = Math.max(this.maxSpeed, this.v); this.stat.clean = Math.max(this.stat.clean, this.s - this.cleanFrom);

    if (this.dead) return;
    this.score += Math.max(0, this.v) * dt * this.mult;
    if (this.drifting && Math.abs(this.slip) > 0.17) {
      this.driftSec += dt;
      const edge = 1 + Math.abs(this.d) / this.veh.reach, p = T.driftPoints * dt * edge * Math.min(2, 0.7 + this.driftSec * 0.4) * this.mult;
      this.score += p; this.driftPts += p; this.stat.slide += p; this.stat.drift = Math.max(this.stat.drift, this.driftSec);
      this.addNitro(T.driftNitro * dt);
    }
  }
  private addNitro(x: number) { const b = this.nitro; this.nitro = Math.min(1, b + x); if (b < 1 && this.nitro >= 1) this.ev.push({ t: 'nitroFull' }); }

  private make(lane: number, s: number, def?: TrafficDef): Traffic {
    if (!def) {
      let r = this.rng() * TRAFFIC.reduce((a, b) => a + b.weight, 0);
      def = TRAFFIC.find((t) => (r -= t.weight) <= 0) ?? TRAFFIC[0];
    }
    const t: Traffic = { def, id: this.tid++, s, d: LANES[lane] + (this.rng() - 0.5) * 0.5, lane, v: T.trafficSpeed[lane], vd: 0, yaw: 0, yawV: 0, minGap: 9, touched: false, done: false, brake: 0, knocked: 0, goal: null, lit: false, color: Math.floor(this.rng() * 8), script: 0 };
    this.traffic.push(t);
    return t;
  }
  private spawn(dt: number) {
    // Первый запуск: три подстроенных обгона заполняют нитро к 6–7-й секунде
    if (this.first && this.scripted < 3 && this.moving > [0.1, 1.6, 3.1][this.scripted]) {
      const i = this.scripted++, t = this.make(1, this.s + 38, TRAFFIC[i]);
      t.v = 11; t.script = i % 2 ? -1 : 1;
      t.d = this.d + t.script * (this.car.half[0] + t.def.half[0] + 0.45);
    }
    // Игрок едет медленнее потока: машины догоняют его сзади
    if (this.v < 16 && (this.behindT -= dt) <= 0) { this.behindT = 1.8 + this.rng() * 1.6; const l = Math.floor(this.rng() * 4), at = this.s - 80; if (!this.traffic.some((t) => Math.abs(t.d - LANES[l]) < 2 && Math.abs(t.s - at) < 22)) { const t = this.make(l, at); t.done = true; } }
    this.nextRow += T.trafficSpeed[2] * dt;
    while (this.nextRow < this.s + 330) {
      const heat = clamp(this.time / 80, 0, 1), calm = this.road.mountain, p = lerp(0.36, 0.62, heat) * (calm ? 0.6 : 1); // на серпантине машин меньше, занос просит места
      this.freeLane = clamp(this.freeLane + Math.floor(this.rng() * 3) - 1, 0, 3); // свободная полоса сдвигается не больше чем на одну
      for (let l = 0; l < 4; l++) if (l !== this.freeLane && this.rng() < p) this.make(l, this.nextRow + (this.rng() - 0.5) * 10);
      this.nextRow += (lerp(54, 42, heat) + this.rng() * 16) * (calm ? 1.7 : 1);
    }
  }
  private moveTraffic(dt: number) {
    const ts = this.traffic;
    for (const t of ts) {
      let v = t.script ? 11 : T.trafficSpeed[t.lane];
      const v0 = t.v;
      if (t.brake > 0) { t.brake -= dt; v *= 0.62; }
      if (t.knocked > 0) {
        t.knocked -= dt; v *= 0.7; t.s += t.vd * 0; t.d = clamp(t.d + t.vd * dt, -6.2, 6.2);
        t.vd *= Math.exp(-dt * 2.2); t.yaw += t.yawV * dt; t.yawV += (-t.yaw * 30 - t.yawV * 5) * dt;
        t.v += (v - t.v) * dt * 1.4;
      } else {
        t.yaw *= Math.exp(-dt * 6);
        for (const o of ts) if (o !== t && Math.abs(o.d - t.d) < 1.9 && o.s > t.s && o.s - t.s < o.def.half[1] + t.def.half[1] + 6) v = Math.min(v, o.v * 0.92);
        const gap = this.s - t.s - this.car.half[1] - t.def.half[1]; let stuck = false;
        if (!t.script && gap > -2 && gap < 60 && Math.abs(t.d - this.d) < 2.1) { const lim = Math.max(0, this.v + (gap - 4) * 0.5); if (lim < v) { stuck = lim < v * 0.75 && gap < 32; v = lim; } }
        if (stuck && t.goal === null) this.changeLane(t);
        if (t.goal !== null) { const e = t.goal - t.d, st = Math.min(2.6, t.v * 0.25) * dt; t.d += clamp(e, -st, st); t.yaw = clamp(e, -1, 1) * 0.1 * Math.min(1, t.v / 8); if (Math.abs(e) < 0.02) t.goal = null; }
        t.v = approach(t.v, v, (v < t.v ? 11 : 5) * dt);
      }
      if (t.script && t.s - this.s > 11) { // подстроенная машина держит боковой зазор до последнего момента
        const want = this.d + t.script * (this.car.half[0] + t.def.half[0] + 0.4);
        t.d += clamp(want - t.d, -5 * dt, 5 * dt);
      }
      t.lit = t.brake > 0 || t.knocked > 0 || t.v < v0 - 0.02 || t.v < 1; t.s += t.v * dt;
    }
    this.traffic = ts.filter((t) => t.s > this.s - (this.v < 24 ? 100 : 45) && t.s < this.s + 420);
    if ((this.wallT -= dt) <= 0) { this.wallT = 0.25; this.breakWalls(); }
  }
  /** Машина упёрлась в медленного игрока и объезжает его по свободной соседней полосе */
  private changeLane(t: Traffic) {
    for (const l of this.rng() < 0.5 ? [t.lane - 1, t.lane + 1] : [t.lane + 1, t.lane - 1]) {
      if (l < 0 || l > 3 || Math.abs(LANES[l] - this.d) < 2.6) continue;
      if (this.traffic.some((o) => o !== t && Math.abs((o.goal ?? o.d) - LANES[l]) < 2 && o.s - t.s > -16 && o.s - t.s < 13)) continue;
      t.lane = l; t.goal = LANES[l]; return;
    }
  }
  /** Если машины случайно выстроились поперёк всей дороги, задняя притормаживает и открывает проезд. */
  private breakWalls() {
    const a = this.traffic.filter((t) => t.s > this.s + 5).sort((x, y) => x.s - y.s);
    for (let i = 0; i < a.length; i++) {
      const lanes = new Set<number>();
      for (let j = i; j < a.length && a[j].s - a[i].s < 17; j++) lanes.add(LANES.reduce((b, l, n) => (Math.abs(l - a[j].d) < Math.abs(LANES[b] - a[j].d) ? n : b), 0));
      if (lanes.size === 4) { a[i].brake = 1.6; i += 3; }
    }
  }
  private contacts() {
    const [hw, hl] = this.car.half, a = Math.abs(this.yaw), pw = hw * Math.cos(a) + hl * Math.sin(a) * 0.35;
    for (const t of this.traffic) {
      const ds = t.s - this.s, dd = t.d - this.d, L = hl + t.def.half[1], gap = Math.abs(dd) - pw - t.def.half[0];
      if (Math.abs(ds) < L) {
        t.minGap = Math.min(t.minGap, gap);
        if (gap < 0) this.collide(t, ds, dd, L - Math.abs(ds), -gap);
      } else if (ds < -L && !t.done) {
        t.done = true;
        if (!t.touched && t.minGap < T.nearGap) this.near(Math.sign(dd) || 1);
      }
      if (this.dead) return;
    }
  }
  private near(side: number) {
    this.chain = Math.min(T.chainMax, this.chain + 1); this.chainT = T.chainTime; this.nearCount++; this.stat.chain = Math.max(this.stat.chain, this.chain);
    const points = Math.round(T.nearPoints * this.chain * this.mult);
    this.score += points; this.addNitro(T.nearNitro);
    this.ev.push({ t: 'near', points, chain: this.chain, side });
  }
  private collide(t: Traffic, ds: number, dd: number, penS: number, penD: number) {
    const side = Math.sign(dd) || 1, ahead = ds > 0 ? 1 : -1, along = penS < 1.4 && penD > 0.25, front = along && ds > 0;
    t.touched = true;
    const m1 = this.car.mass, m2 = t.def.heavy ? 2.1 : 1.3, km = m1 / (m1 + m2); // доля толчка по массам
    // Удар считается по скорости сближения: лёгкий тычок почти безвреден, полный урон — с 30 км/ч
    const rel = along ? (this.v - t.v) * ahead : Math.abs(this.vd - t.vd), power = along ? clamp((rel - 1.5) / 7, 0, 1) : clamp(0.4 + rel / 5, 0.4, 1);
    if (this.invuln <= 0 && power > 0.05) {
      this.hurt((front && t.def.heavy ? T.hitHeavy : T.hit) * power, front, side, false, this.meet(t, along)); this.invuln = T.invuln;
      if (!along) this.v *= 0.985;
    }
    // Продольный удар: обмен импульсом. Сминаемый кузов забирает часть, поэтому игрок теряет меньше, чем в жёстком ударе
    if (along && rel > 0) { this.v -= ahead * rel * (1 - km) * 0.6; t.v = Math.max(0, t.v + ahead * rel * km * 1.15); }
    // Обе машины расталкиваются, переворотов нет
    t.knocked = 1.2;
    t.goal = null;
    if (along) { t.v = front ? Math.max(t.v, this.v + 3 + 5 * power) : Math.min(t.v, Math.max(0, this.v - 1)); t.s += ahead * penS * 0.7; t.vd = side * (3 + 5 * km) * power; t.yawV = -side * 4 * power; }
    else { t.vd = side * (4 + 6 * km); t.yawV = side * 2.5; }
    const room = side > 0 ? 6.2 - t.d : t.d + 6.2;
    const mine = room < 0.5 ? 1 : 1 - km;
    if (!along) t.d = clamp(t.d + side * penD * (1 - mine), -6.2, 6.2);
    if (along) { if (power < 0.05) return; } else this.d = clamp(this.d - side * penD * mine, -this.veh.reach, this.veh.reach);
    const kick = clamp(this.v / 15, 0, 1); this.vd = -side * (along ? 2 * power : 5) * (1 - km) * kick;
    // Удар раскручивает кузов и на мгновение срывает заднюю ось
    this.yawRate += side * (along ? -1.5 * power : ds > 0 ? -1.1 : 1.3) * (1.3 - km) * kick;
  }
  /** Место касания стенки: занос прикладывает углом, ровный ход — всем бортом */
  wall(e: number): Touch { const [hw, hl] = this.car.half, c = Math.cos(this.yaw), q = Math.sin(this.yaw), nx = e * c, nz = -e * q; return { x: (-e * c < 0 ? -1 : 1) * hw, z: hl * clamp(q * e * 4, -1, 1) * (Math.abs(nz) > Math.abs(nx) ? 1 : 0.86), nx, nz }; }
  /** Место касания с другой машиной */
  meet(t: { id: number; s: number; d: number; yaw: number; def: TrafficDef }, along: boolean): { at: Touch; other: Other } { const [at, b] = touch({ yaw: this.yaw, half: this.car.half }, { yaw: t.yaw, half: t.def.half }, t.s - this.s, t.d - this.d, along); return { at, other: { id: t.id, at: b } }; }
  /** Урон машине игрока; press — долгое трение вместо удара */
  hurt(power: number, front: boolean, side: number, press = false, hit: Touch | { at: Touch; other: Other } = this.wall(side)) {
    if (this.dead || (!press && this.invuln > 0)) return;
    const from = this.durability, dmg = power * this.dmgK; this.durability = Math.max(0, from - dmg); if (this.durability < 0.5) this.durability = 0;
    this.chain = 0; this.cleanFrom = this.s; if (press && stageOf(from) === this.stage) this.ev.push({ t: 'press', side: -side, at: this.wall(-side) }); else this.ev.push({ t: 'hit', dmg, front, side, from: stageOf(from), to: this.stage, ...('at' in hit ? hit : { at: hit }) });
    if (this.durability <= 0) { this.dead = true; this.drifting = false; this.nitroT = 0; this.ev.push({ t: 'dead' }); }
  }
  /** Полиция остановила: заезд окончен */
  bust() { this.busted = this.over = true; this.ev.push({ t: 'busted' }, { t: 'over' }); }
  revive() {
    this.dead = this.over = this.busted = false; this.police.cops = []; this.police.on = false; this.police.caught = 0; this.police.next = Math.max(this.police.next, this.score + 3000);
    this.deadT = 0; this.durability = Math.max(this.durability, T.reviveDurability); this.invuln = 2.5; this.setSpeed(16); this.yaw = this.yawRate = this.vd = this.slip = 0;
    this.traffic = this.traffic.filter((t) => t.s < this.s - 8 || t.s > this.s + 70);
  }
}
