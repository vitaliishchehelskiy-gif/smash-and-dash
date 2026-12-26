import { LANES, POLICE, T, type TrafficDef } from './config.ts';
import { approach, clamp } from './rng.ts';
import type { Sim, Traffic } from './sim.ts';

/** Полицейская машина. role 0 и 2 — прижимают сбоку с разных сторон, 1 — толкает сзади */
export interface Cop {
  def: TrafficDef; id: number; s: number; d: number; v: number; vd: number; yaw: number; yawV: number; color: number; lit: boolean;
  role: number; side: number; hp: number; mode: 'follow' | 'ram' | 'back'; t: number; hold: number; /** секунд как разбита */ out: number; touch: number;
}
const [CW, CL] = POLICE.half, SPAN = 6.15;

/** Погоня: начинается на большом счёте, машины равняются с игроком и прижимают его к отбойнику */
export class Police {
  cops: Cop[] = []; /** счёт, на котором начнётся погоня */ next = T.copScore; level = 0; on = false; time = 0; away = 0; /** 0..1, игрок стоит рядом с полицией */ caught = 0;
  escaped = 0; wrecked = 0; private id = -1; private turn = 0; private pressT = 0;
  get alive() { return this.cops.filter((c) => c.out === 0); }

  step(sim: Sim, dt: number) {
    if (!this.on && !sim.dead && sim.score >= this.next) this.start(sim);
    this.pressT -= dt; if (this.on) { this.time += dt; this.turn = Math.max(0, this.turn - dt); }
    for (const c of this.cops) if (c.out > 0) this.roll(c, sim, dt); else this.drive(c, sim, dt);
    this.cops = this.cops.filter((c) => c.s > sim.s - 260);
    if (this.on) this.judge(sim, dt);
  }
  private start(sim: Sim) {
    this.on = true; this.time = this.away = this.caught = 0; this.level++; this.turn = 0; const n = Math.min(3, this.level);
    for (let i = 0; i < n; i++) {
      const s = sim.s - 60 - i * 16, lane = LANES.reduce((b, l) => (Math.abs(l - sim.d) < Math.abs(b - sim.d) ? l : b), LANES[0]);
      this.cops.push({ def: POLICE, id: this.id--, s, d: lane, v: Math.max(sim.v + 4, 20), vd: 0, yaw: 0, yawV: 0, color: 0, lit: false, role: i, side: i === 2 ? 1 : -1, hp: 100, mode: 'follow', t: 0, hold: 0, out: 0, touch: 0 });
    }
    sim.ev.push({ t: 'police', n });
  }
  private end(sim: Sim, won: boolean) {
    this.on = false; this.caught = 0; this.next = sim.score + T.copEvery + this.level * 1500; for (const c of this.alive) { c.out = 0.01; c.hold = -1; } // отстают и уезжают
    if (won) { this.escaped++; const points = 800 + 400 * this.level; sim.score += points; this.next += points; sim.ev.push({ t: 'escaped', points }); }
  }
  private judge(sim: Sim, dt: number) {
    if (sim.dead) return this.end(sim, false);
    const a = this.alive, near = a.some((c) => Math.abs(c.s - sim.s) < 12);
    this.away = a.every((c) => sim.s - c.s > 110) ? this.away + dt : 0;
    if (!a.length || this.away > 2 || this.time > T.copTime) return this.end(sim, true);
    this.caught = near && sim.v < 4 ? this.caught + dt / 2.5 : Math.max(0, this.caught - dt);
    if (this.caught >= 1) { this.end(sim, false); sim.bust(); }
  }
  /** Разбитая или отставшая машина катится до остановки */
  private roll(c: Cop, sim: Sim, dt: number) {
    c.out += dt; c.lit = c.hold < 0; c.v = approach(c.v, c.hold < 0 ? 12 : 0, (c.hold < 0 ? 6 : 11) * dt); c.vd *= Math.exp(-dt * 2); c.yawV *= Math.exp(-dt * 1.6); if (c.hold < 0) c.yaw *= Math.exp(-dt * 4);
    c.yaw += c.yawV * dt; c.d = clamp(c.d + c.vd * dt, -SPAN, SPAN); c.s += c.v * dt; void sim;
  }
  private wreck(c: Cop, sim: Sim, kick: number) {
    c.out = 0.01; c.hold = 0; c.yawV = kick * 3.4; c.vd = -kick * 3; this.wrecked++; const points = Math.round(500 * sim.mult); sim.score += points; sim.ev.push({ t: 'copDown', points, id: c.id });
  }

  private drive(c: Cop, sim: Sim, dt: number) {
    const hw = sim.car.half[0], hl = sim.car.half[1], a = Math.abs(sim.yaw), pw = hw * Math.cos(a) + hl * Math.sin(a) * 0.6, W = pw + CW, ds = c.s - sim.s, gap = Math.abs(c.d - sim.d) - W; c.t += dt; c.touch = Math.max(0, c.touch - dt);
    // Прижимать удобнее с той стороны, где больше места: тогда игрока ведёт к ближнему отбойнику
    if (c.mode === 'follow' && c.role !== 1 && (Math.abs(ds) > 8 || SPAN - Math.abs(sim.d + c.side * W) < 0.2)) c.side = (c.role === 0 ? -1 : 1) * (sim.d >= 0 ? 1 : -1); if (c.role !== 1 && SPAN - (sim.d + c.side * W) * c.side < 0.3) c.side = -c.side;
    const tail = c.role === 1, close = Math.abs(ds) < 9;
    let goal = tail ? sim.d : close || c.d * c.side > sim.d * c.side ? sim.d + c.side * (W + (c.mode === 'back' ? 1.8 : 0.75)) : sim.d + c.side * (W + 0.75), rate = 3.6;
    if (c.mode === 'follow' && this.turn <= 0) {
      if (!tail) c.hold = Math.abs(ds) < 1.8 && gap < 1.7 && gap > 0 ? c.hold + dt : 0; else c.hold = ds < 0 && ds > -(hl + CL + 5) && Math.abs(c.d - sim.d) < 0.9 ? c.hold + dt : 0;
      if (c.hold > 0.55) { c.mode = 'ram'; c.t = c.hold = 0; this.turn = tail ? 1.4 : 2.4; }
    } else if (c.mode === 'ram' && c.t > (tail ? 1.2 : 1.5)) { c.mode = 'back'; c.t = 0; } else if (c.mode === 'back' && c.t > 1.5) { c.mode = 'follow'; c.t = 0; }
    if (c.mode === 'ram' && !tail) { goal = sim.d - c.side * 0.5; rate = 5.6; }
    // Держится рядом с игроком: чем дальше отстал, тем сильнее жмёт
    const want = tail ? sim.s - hl - CL - (c.mode === 'ram' ? -1 : c.mode === 'back' ? 11 : 3) : sim.s + 0.5;
    let v = sim.v + clamp((want - c.s) * 0.9, -13, 15); const top = clamp(sim.top * 0.965, 40, 78); v = clamp(v, -9, top); // седан быстрее 280 км/ч не едет
    // Впереди попутка: объехать, не успел — затормозить, совсем не успел — авария
    for (const t of sim.traffic) {
      const gapS = t.s - c.s - CL - t.def.half[1], w = CW + t.def.half[0] + 0.25; if (gapS < -4 || gapS > Math.max(10, (c.v - t.v) * 1.5) || Math.abs(goal - t.d) > w && Math.abs(c.d - t.d) > w) continue;
      if (c.mode !== 'ram') { const e = Math.sign(c.d - t.d) || 1, side = t.d + e * (w + 0.2); goal = Math.abs(side) < SPAN ? side : t.d - e * (w + 0.2); rate = 5; if (Math.abs(c.d - t.d) < w && gapS < (c.v - t.v) * 0.7) v = Math.min(v, t.v + Math.max(0, gapS) * 0.8); }
    }
    for (const o of this.cops) if (o !== c && o.role < c.role && o.out === 0 && Math.abs(o.d - c.d) < 2 && Math.abs(o.s - c.s) < CL * 2 + 1.5) { if (c.s < o.s) v = Math.min(v, o.v - 2); else v = Math.max(v, o.v + 2); }
    c.lit = v < c.v - 1.5; c.v = approach(c.v, v, (v < c.v ? 14 : c.v > 45 ? 5 : 9) * dt); goal = clamp(goal, -SPAN, SPAN);
    const vd = clamp((goal - c.d) * 3, -rate, rate); c.vd = approach(c.vd, vd, 22 * dt); c.d = clamp(c.d + c.vd * dt, -SPAN, SPAN); c.s += c.v * dt; c.yaw = Math.atan2(c.vd, Math.max(c.v, 12));
    this.crash(c, sim); if (c.out === 0 && !sim.dead) this.push(c, sim, W, hl, dt);
  }
  private crash(c: Cop, sim: Sim) {
    for (const t of sim.traffic) {
      const ds = t.s - c.s, dd = t.d - c.d, L = CL + t.def.half[1], pen = CW + t.def.half[0] - Math.abs(dd); if (Math.abs(ds) >= L || pen <= 0) continue;
      const side = Math.sign(dd) || 1, head = pen > 0.4 && L - Math.abs(ds) < 1.8, rel = head ? Math.abs(c.v - t.v) : 0; bumpCar(t, side, head, ds, c.v);
      if (rel > 9) { this.wreck(c, sim, side); return; } if (!head) { c.d = clamp(c.d - side * pen * 0.6, -SPAN, SPAN); t.d = clamp(t.d + side * pen * 0.4, -SPAN, SPAN); } else { c.v = Math.min(c.v, t.v); c.hp -= rel * 3; c.s = t.s - Math.sign(ds) * L; }
    }
    if (c.hp <= 0) this.wreck(c, sim, Math.sign(c.d) || 1);
  }
  /** Касание с игроком: сбоку прижимает к отбойнику, сзади толкает */
  private push(c: Cop, sim: Sim, W: number, hl: number, dt: number) {
    const ds = c.s - sim.s, dd = c.d - sim.d, side = Math.sign(dd) || 1, penS = hl + CL - Math.abs(ds), penD = W - Math.abs(dd); if (penS <= 0 || penD <= 0) return;
    if (penS < 1.3 && penD > 0.4) { // нос в корму
      const rel = ds < 0 ? c.v - sim.v : sim.v - c.v; if (rel > 0) {
        if (c.touch <= 0) { c.touch = 0.7; const p = clamp((rel - 0.5) / 8, 0, 1); if (p > 0.05) sim.hurt((ds < 0 ? 7 : 16) * p, ds > 0, side, false, sim.meet(c, true)); c.hp -= rel * (ds < 0 ? 2 : 6); sim.yawRate += side * -0.9 * p * clamp(sim.v / 15, 0, 1); }
        const m = sim.car.mass / (sim.car.mass + 1.5); if (ds < 0) { sim.v += rel * (1 - m) * 0.7; c.v -= rel * 0.8; c.mode = 'back'; c.t = 0; } else { sim.v -= rel * (1 - m) * 0.8; c.v += rel * m; }
      }
      c.s += Math.sign(ds) * penS * 0.9;
    } else {
      const rel = Math.max(0, (sim.vd - c.vd) * side), edge = sim.veh.edge(sim.yaw), mine = Math.max(0, sim.vd * side), m = sim.car.mass / (sim.car.mass + 1.5);
      if (c.touch <= 0 && rel > 1.2) { c.touch = 0.8; sim.hurt(clamp(rel * 1.1, 2, 7), false, side, false, sim.meet(c, false)); c.hp -= 6 + mine * 9; }
      const v = (sim.vd * m + c.vd * (1 - m)); sim.vd = side > 0 ? Math.min(sim.vd, v) : Math.max(sim.vd, v); c.vd = side > 0 ? Math.max(c.vd, v) : Math.min(c.vd, v);
      const wall = Math.abs(sim.d) > edge - 0.12 && sim.d * side < 0, cw = Math.abs(c.d) > SPAN - 0.1 && c.d * side > 0;
      sim.d = clamp(sim.d - side * penD * (wall ? 0 : cw ? 1 : 1 - m), -T.edge, T.edge); c.d = clamp(c.d + side * penD * (wall ? 1 : cw ? 0 : m), -SPAN, SPAN);
      if (wall && c.mode === 'ram') { sim.v -= 5 * dt; if (this.pressT <= 0) { this.pressT = 0.28; sim.hurt(1.8, false, side, true, sim.meet(c, false)); c.hp -= 3; } } // зажат между полицией и отбойником
      else if (cw && mine >= 0 && sim.veh.steer * side > 0.3) { c.hp -= 42 * dt; if (this.pressT <= 0) { this.pressT = 0.28; sim.ev.push({ t: 'press', side, at: sim.wall(side) }); } } // сам прижал полицию
    }
    if (c.hp <= 0) this.wreck(c, sim, side);
  }
}
/** Полиция задела попутку */
function bumpCar(t: Traffic, side: number, head: boolean, ds: number, v: number) { t.knocked = 1.2; t.goal = null; t.vd = side * (head ? 3 : 5); t.yawV = side * (head ? -3 : 2.5); if (head) t.v = ds > 0 ? Math.max(t.v, (t.v + v) / 2) : t.v; }
