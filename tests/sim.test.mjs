import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/sim.ts';
import { Road } from '../src/road.ts';
import { makeRng } from '../src/rng.ts';
import { CARS, LANES, T, upgradeCost } from '../src/config.ts';

const L0 = { handling: 0, nitro: 0, armor: 0 };
const mk = (seed, first = false, car = CARS[0], lv = L0) => new Sim(new Road(makeRng(seed)), car, lv, makeRng(seed + 1), first);
const idle = { steer: 0, gas: 1, brake: 0, drift: false, nitro: false };
/** Простой «водитель»: едет в полосу, где дальше всего до машины. */
const bot = (sim) => {
  const room = (d) => { let m = 140; for (const t of sim.traffic) if (t.s > sim.s - 6 && Math.abs(t.d - d) < 2.1) m = Math.min(m, Math.max(0, t.s - sim.s)); return m; };
  let best = 0, bs = -1e9;
  LANES.forEach((l, i) => { let r = room(l); for (let x = Math.min(l, sim.d); x < Math.max(l, sim.d); x += 1) if (room(x) < 9) r -= 80; r -= Math.abs(l - sim.d) * 4; if (r > bs) { bs = r; best = i; } });
  const e = LANES[best] - sim.d - sim.vd * 0.12;
  const near = room(sim.d), safe = 24 + Math.max(0, near - 6) * 0.75, slow = sim.v > safe;
  return { steer: Math.abs(e) < 0.25 ? 0 : Math.max(-1, Math.min(1, e)), gas: slow ? 0 : 1, brake: slow ? 1 : 0, drift: false, nitro: false };
};
const run = (sim, drive, sec) => { const evs = []; for (let i = 0; i < sec * 60 && !sim.over; i++) { sim.step(drive(sim)); evs.push(...sim.ev.map((e) => ({ ...e, at: sim.time }))); sim.ev.length = 0; } return evs; };

test('газ и тормоз: сама машина не едет, разгон, торможение, задний ход', () => {
  for (const car of CARS) {
    const free = (s, inp, sec) => { let t = 0; for (; t < sec * 60; t++) { s.traffic = []; s.nextRow = 1e9; s.step({ ...idle, gas: 0, ...inp }); s.ev.length = 0; } return s.v * 3.6; };
    const s = mk(1, false, car); assert.equal(free(s, {}, 5), 0); assert.equal(s.s, 0);
    let t100 = 0; while (s.v * 3.6 < 100 && t100 < 15) { free(s, { gas: 1 }, 1 / 60); t100 += 1 / 60; }
    const q = mk(1, false, car); q.setSpeed(100 / 3.6); const q0 = q.s; let qt = 0; while (q.v > 0 && qt++ < 300) free(q, { brake: 1 }, 1 / 60); const stop = q.s - q0;
    const b = free(s, { gas: 1 }, 40); console.log('  ', car.id, '0–100:', t100.toFixed(1), 'с; 100–0:', stop.toFixed(0), 'м; максимум:', b | 0);
    assert.ok(t100 > 3.5 && t100 < 5.6, '0–100 ' + t100); assert.ok(q.v === 0 && stop > 28 && stop < 40, '100–0 ' + stop);
    assert.ok(b > 205 && b < 245, 'максимум ' + b); assert.equal(s.gear, 5);
    const coast = free(s, {}, 1); assert.ok(coast < b - 3 && coast > b - 25, 'накат ' + coast);
    free(s, { brake: 1 }, 6); assert.ok(s.v <= 0.01, 'остановился ' + s.v);
    const r = free(s, { brake: 1 }, 3); assert.ok(r < -10 && r > -35, 'задний ход ' + r);
    assert.ok(free(s, { gas: 1 }, 4) > 35); for (const k of ['s', 'd', 'v', 'vd', 'slip', 'yaw', 'score']) assert.ok(Number.isFinite(s[k]), k);
  }
});
test('стоящая машина не поворачивается на месте и не ползёт вбок', () => {
  const s = mk(2); for (let i = 0; i < 200; i++) { s.traffic = []; s.nextRow = 1e9; s.step({ ...idle, gas: 0, steer: 1 }); }
  assert.equal(s.d, 1.75); assert.equal(s.yaw, 0);
});
test('поток не врезается в стоящего игрока: тормозит и объезжает', () => {
  for (let seed = 1; seed < 12; seed++) { const s = mk(seed); let seen = 0; const ids = new Set(); for (let i = 0; i < 60 * 60; i++) { s.step({ ...idle, gas: 0 }); for (const e of s.ev) assert.notEqual(e.t, 'hit', 'seed ' + seed + ' t ' + s.time); s.ev.length = 0; for (const t of s.traffic) if (t.s > s.s + 10 && t.done) ids.add(t.id); } seen = ids.size; assert.ok(seen > 8, 'объехали ' + seen); }
});

test('первый запуск: обгоны заряжают нитро к 5–8-й секунде, даже если ничего не нажимать', () => {
  for (let seed = 1; seed < 20; seed++) {
    const ev = run(mk(seed, true), () => idle, 13), near = ev.filter((e) => e.t === 'near'), full = ev.find((e) => e.t === 'nitroFull');
    assert.ok(near[0]?.at > 3 && near[0].at < 8, `первый обгон ${near[0]?.at}`);
    assert.ok(full && full.at > 5 && full.at < 11, `нитро ${full?.at}`);
    assert.ok(!ev.some((e) => e.t === 'hit'), 'без столкновений');
  }
});

test('первый поворот попадает на 8–12-ю секунду, дорога не закручивается', () => {
  for (let seed = 1; seed < 30; seed++) {
    const r = new Road(makeRng(seed)); assert.equal(r.nextCurve(0).a, 300);
    for (let s = 0; s < 12000; s += 50) assert.ok(Math.abs(r.at(s).h) < 1.7, 'курс ' + r.at(s).h);
  }
});

test('у водителя-бота всегда есть проезд: заезды длятся десятки секунд', () => {
  const times = []; for (let seed = 1; seed <= 24; seed++) { const s = mk(seed); run(s, bot, 180); times.push(s.time); }
  times.sort((a, b) => a - b); console.log('  длительность заезда бота, с:', times.map((x) => x | 0).join(' '));
  assert.ok(times[12] > 45, 'медиана ' + times[12]);
});

test('дрифт: ручник срывает зад, угол держится, нитро +10%/с, после отпускания машина выпрямляется', () => {
  const s = mk(3); s.traffic = []; s.d = -5; s.setSpeed(28); s.nextRow = 1e9; let i = 0; s.invuln = 1e9;
  const ev = run(s, () => ({ ...idle, steer: 1, drift: true }), 1.1), v = s.v;
  assert.ok(ev.some((e) => e.t === 'driftStart')); assert.ok(s.slip > 0.45 && s.slip < 0.8, 'угол ' + s.slip); assert.ok(v < 30.5 && v > 22, 'занос не разгоняет ' + v);
  assert.ok(s.nitro > 0.05 && s.nitro < 0.13, 'нитро ' + s.nitro);
  const ev2 = []; while (Math.abs(s.slip) > 0.08 && i++ < 100) { s.step(idle); ev2.push(...s.ev); s.ev.length = 0; }
  assert.ok(i / 60 > 0.15 && i / 60 < 0.8, 'выравнивание ' + i / 60); ev2.push(...run(s, () => idle, 0.4)); assert.ok(ev2.some((e) => e.t === 'driftEnd'));
});
test('ручник без руля: зад заблокирован, машина тормозит прямо, но хуже, чем педалью', () => {
  const s = mk(3); s.setSpeed(100 / 3.6); const a = s.s; let i = 0; while (s.v > 0 && i++ < 900) { s.traffic = []; s.nextRow = 1e9; s.step({ ...idle, gas: 0, drift: true }); }
  assert.ok(s.s - a > 60 && s.s - a < 130, 'путь ' + (s.s - a)); assert.ok(Math.abs(s.d - 1.75) < 0.5);
});
test('шины не держат больше своего предела, машину нельзя оставить поперёк дороги', () => {
  for (const car of CARS) { const s = mk(9, false, car), rng = makeRng(77); s.invuln = 1e9; let inp = idle, far = 0;
    for (let i = 0; i < 60 * 90; i++) { if (i % 25 === 0) inp = { steer: Math.floor(rng() * 3) - 1, gas: +(rng() < 0.7), brake: +(rng() < 0.2), drift: rng() < 0.5, nitro: rng() < 0.1 }; s.traffic = []; s.nextRow = 1e9; s.step(inp); s.ev.length = 0;
      assert.ok(Number.isFinite(s.v + s.vd + s.yaw + s.d) && Math.abs(s.d) <= T.edge + 0.6, 'd ' + s.d); assert.ok(Math.abs(s.veh.ay) < car.side * 1.5 * 9.81 * 1.12, 'боковое ' + s.veh.ay); far = Math.max(far, Math.abs(s.yaw)); }
    assert.ok(far < 1.6, car.id + ' разворот ' + far); s.invuln = 1e9; for (let i = 0; i < 300; i++) { s.traffic = []; s.step(idle); } assert.ok(Math.abs(s.yaw) < 0.06 && s.v > 15, 'поехала дальше ' + s.yaw + ' ' + s.v); }
});

test('урон: 25% за касание, 50% за лобовое в крупную, неуязвимость 1 с, конец на 0%', () => {
  const put = (s, type, ds) => { s.traffic = []; s.nextRow = 1e9; const t = s.make(2, s.s + ds); Object.assign(t, { d: s.d, v: 10, def: type }); return t; };
  const heavy = { id: 'suv', heavy: true, half: [0.98, 2.3], h: 1.7, weight: 1 }, light = { ...heavy, id: 'sedan', heavy: false };
  let s = mk(5); s.setSpeed(28); put(s, heavy, 8); let ev = run(s, () => idle, 1); assert.equal(s.durability, 50); assert.equal(ev.filter((e) => e.t === 'hit').length, 1); assert.equal(s.mult, 2);
  s = mk(5); s.setSpeed(28); put(s, light, 8); run(s, () => idle, 1); assert.equal(s.durability, 75); assert.equal(s.mult, 1.5);
  s = mk(5); for (let k = 0; k < 4 && !s.over; k++) { s.setSpeed(28); s.d = 1.75; put(s, light, 8); run(s, () => idle, 1.8); }
  assert.equal(s.durability, 0); assert.ok(s.over); s.revive(); assert.equal(s.durability, 50); assert.ok(!s.over);
});

test('нитро: только полная шкала, 3 с, +40%', () => {
  const s = mk(7); s.nextRow = 1e9; s.setSpeed(s.top); s.nitro = 0.9; s.step({ ...idle, nitro: true }); assert.equal(s.nitroT, 0);
  s.nitro = 1; s.step({ ...idle, nitro: true }); run(s, () => idle, 2); assert.ok(s.v / s.top > 1.2);
  run(s, () => idle, 1.1); assert.equal(s.nitroT, 0);
});

test('цены апгрейдов', () => assert.deepEqual([0, 1, 2, 3, 4].map(upgradeCost), [500, 750, 1130, 1690, 2530]));

test('занос физичный: угол нарастает с инерцией, передние колёса смотрят в контрруление, перекладка проходит через ноль', () => {
  for (const car of CARS) for (const sec of [0, 45, 90]) {
    const s = mk(3, false, car); s.traffic = []; s.nextRow = 1e9; s.invuln = 1e9; s.time = sec; s.setSpeed(28 + sec / 3); s.d = -5;
    const go = (steer, n) => { const o = []; for (let i = 0; i < n; i++) { s.step({ ...idle, steer, drift: true }); s.ev.length = 0; o.push(s.slip); } return o; };
    const a = go(1, 60); assert.ok(a[5] < 0.12, 'не мгновенно ' + a[5]); assert.ok(a[59] > 0.38, car.id + ' угол ' + a[59]);
    assert.ok(s.wheelAngle < -0.12, car.id + ' контрруль ' + s.wheelAngle);
    const b = go(-1, 80); assert.ok(b[8] > 0.1, 'перекладка с инерцией ' + b[8]); assert.ok(Math.min(...b) < -0.3, 'другая сторона ' + b[79]);
  }
});
test('обычная езда устойчива: перестроение без раскачки и сноса', () => {
  for (const car of CARS) for (const sec of [0, 90]) {
    const s = mk(3, false, car); s.traffic = []; s.nextRow = 1e9; s.time = sec; s.setSpeed(28 + sec / 3); s.d = -2; const d0 = s.d;
    for (let i = 0; i < 30; i++) s.step({ ...idle, steer: 1 });
    assert.ok(s.d - d0 > 1.2 && s.d - d0 < 3.5, car.id + ' сдвиг ' + (s.d - d0)); assert.ok(Math.abs(s.slip) < 0.15);
    for (let i = 0; i < 60; i++) s.step(idle); assert.ok(Math.abs(s.vd) < 0.6 && Math.abs(s.yaw) < 0.05, `${car.id} ${sec} vd ${s.vd} yaw ${s.yaw}`);
  }
});

test('без кнопки дрифта машину не заносит: руль туда-сюда на любой скорости, с нитро и без', () => {
  for (const car of CARS) for (const sec of [0, 45, 90]) for (const nitro of [false, true]) for (const hold of [20, 45, 90]) {
    const s = mk(3, false, car); s.time = sec; s.setSpeed(28 + sec / 3); s.invuln = 1e9; let kerb = 0;
    for (let i = 0; i < 1200; i++) {
      s.traffic = []; s.nextRow = 1e9; if (nitro) s.nitro = 1;
      s.step({ ...idle, gas: i % 400 < 250 ? 1 : 0, brake: i % 400 > 330 ? 1 : 0, steer: Math.floor(i / hold) % 2 ? 1 : -1, nitro }); s.ev.length = 0; if (Math.abs(s.d) > T.edge - 0.01) kerb = 30; if (kerb-- > 0) continue; // удар о бордюр может сорвать зад
      assert.ok(Math.abs(s.slip) < (s.brake > 0 || s.v < 15 ? 0.17 : 0.14) && s.rearSlide < (s.brake > 0 ? 0.15 : 0.05), car.id + ' снос ' + s.slip);
    }
  }
});
