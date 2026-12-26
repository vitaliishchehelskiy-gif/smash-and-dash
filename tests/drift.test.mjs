import test from 'node:test';
import assert from 'node:assert/strict';
import { Vehicle } from '../src/vehicle.ts';
import { CARS } from '../src/config.ts';

/** Машина на широкой площадке: k — кривизна дороги */
const pad = (car, k = 0, v = 22) => {
  const veh = new Vehicle(car, 0), o = { v, vd: 0, yaw: 0, yawRate: 0, d: 0, s: 0 }; veh.reach = 60; veh.wheelV = v; veh.gas = 1; veh.gear = 3;
  const slip = () => Math.atan2(o.v * Math.sin(o.yaw) - o.vd * Math.cos(o.yaw), Math.hypot(o.v, o.vd));
  const go = (steer, sec, inp = {}) => { const a = []; for (let i = 0; i < Math.round(sec * 60); i++) { veh.step(o, { steer, gas: 1, brake: 0, drift: false, hand: false, nitro: false, dead: false, ...inp }, k, 1 / 60); a.push(slip()); } return a; };
  go(1, 0.3, { drift: true }); return { veh, o, slip, go };
};
test('занос: короткие нажатия руля набирают и держат угол', () => {
  for (const car of CARS) { const p = pad(car); const was = p.slip(); for (let i = 0; i < 4; i++) { p.go(1, 0.15); p.go(0, 0.15); } assert.ok(p.slip() > was + 0.25, `${car.id} угол растёт ${was} → ${p.slip()}`);
    const a = []; for (let i = 0; i < 6; i++) a.push(...p.go(1, 0.15), ...p.go(0, 0.15)); assert.ok(Math.min(...a) > 0.3 && Math.max(...a) < 0.65, `${car.id} ${Math.min(...a)}…${Math.max(...a)}`); }
});
test('занос: в дуге машина держит угол с отпущенным рулём, на прямой плавно выравнивается', () => {
  for (const car of CARS) { const p = pad(car, 0.025); p.go(1, 1); const a = p.go(0, 2.5); assert.ok(p.veh.drifting && Math.min(...a) > 0.3, `${car.id} дуга ${Math.min(...a)}`); }
  for (const car of CARS) { const p = pad(car); p.go(1, 1); const full = p.slip(); p.go(0, 0.35); assert.ok(p.slip() > full * 0.6, `${car.id} не падает сразу`); const a = p.go(0, 1.4); assert.ok(Math.abs(p.slip()) < 0.06 && Math.min(...a) > -0.1, `${car.id} ${p.slip()}`); }
});
test('занос: контрруль снимает угол быстрее, чем отпущенный руль, и перекладывает без рывка', () => {
  for (const car of CARS) { const f = (st) => { const p = pad(car); p.go(1, 1); return p.go(st, 1.2); }, free = f(0), back = f(-1), t = (a) => a.findIndex((x) => x < 0.1); assert.ok(t(back) < t(free) * 0.75, `${car.id} ${t(back)} и ${t(free)}`);
    assert.ok(back.at(-1) < -0.3, `${car.id} другая сторона ${back.at(-1)}`); for (let i = 1; i < back.length; i++) assert.ok(Math.abs(back[i] - back[i - 1]) < 0.08, 'рывок'); }
});
