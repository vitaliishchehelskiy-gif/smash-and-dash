import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/sim.ts';
import { Circuit, HALF, makeRoad } from '../src/circuit.ts';
import { makeRng } from '../src/rng.ts';
import { CARS, T } from '../src/config.ts';
import { onTrack, TASKS } from '../src/tasks.ts';
import { fresh, parse } from '../src/save.ts';
const c = new Circuit(), make = (car = 0) => new Sim(new Circuit(), CARS[car], { handling: 0, nitro: 0, armor: 0 }, makeRng(9));
/** Едет заносом: сбрасывает скорость перед поворотом и держит руль внутрь */
const drift = (s) => {
  const k = c.at(s.s + s.v * 0.55).k; let mk = 0; for (let q = 0; q < s.v * 1.6; q += 4) mk = Math.max(mk, Math.abs(c.at(s.s + q).k));
  const vm = Math.min(40, Math.sqrt(11.5 / Math.max(mk, 0.004))), steer = Math.abs(k) > 0.018 ? Math.sign(k) : 0;
  return { steer, gas: s.v > vm ? 0.25 : 1, brake: s.v > vm + 3 ? 1 : 0, drift: !s.drifting && steer !== 0, nitro: false };
};

test('дрифт-трасса: круг замкнут, курс и точки идут без скачков', () => {
  let p = c.at(0); for (let s = 0.5; s < c.lap * 2.5; s += 0.5) { const f = c.at(s), l = Math.hypot(f.x - p.x, f.z - p.z); assert.ok(l > 0.4 && l < 0.6, `шаг ${l} на ${s}`); assert.ok(Math.abs(f.h - p.h) < 0.06, `курс на ${s}`); p = f; }
  const a = c.at(100), b = c.at(100 + c.lap); assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 1e-6); assert.ok(Math.abs(b.h - a.h - Math.PI * 2) < 1e-6); assert.ok(Math.abs(c.at(60).h) < 0.02, 'гараж стоит на прямой');
});
test('дрифт-трасса: полотно не складывается и соседние участки не налезают', () => {
  const pts = []; for (let s = 0; s < c.lap; s += 2) { const f = c.at(s); assert.ok(Math.abs(f.k) < 1 / (HALF + 1), `радиус ${1 / f.k}`); pts.push(f); }
  for (let i = 0; i < pts.length; i++) for (let j = i + 22; j < pts.length - Math.max(0, 22 - i); j++) assert.ok(Math.hypot(pts[i].x - pts[j].x, pts[i].z - pts[j].z) > HALF * 2 + 2, `${i * 2} и ${j * 2}`);
});
test('дрифт-трасса: каждая машина проходит круг боком, круги считаются, машин и полиции нет', () => {
  for (let car = 0; car < CARS.length; car++) {
    const s = make(car), laps = []; let side = 0; s.score = T.copScore + 1;
    for (let i = 0; i < 135 * 60 && laps.length < 2; i++) { s.ev.length = 0; s.step(drift(s)); if (s.drifting) side += T.dt; for (const e of s.ev) if (e.t === 'lap') laps.push(e); assert.equal(s.traffic.length, 0); assert.ok(Math.abs(s.d) <= s.veh.reach + 1e-9); }
    assert.deepEqual(laps.map((e) => e.n), [1, 2]); assert.ok(laps.every((e) => e.sec > 40 && e.sec < 75), `${laps.map((e) => e.sec)}`); assert.ok(side > s.time * 0.5, `боком ${side}`); assert.equal(s.durability, 100); assert.equal(s.police.on, false);
  }
});
test('дрифт-трасса: газ в пол без тормоза бьёт машину о стенки', () => { const s = make(); for (let i = 0; i < 60 * 30; i++) s.step({ steer: 0, gas: 1, brake: 0, drift: false, nitro: false }); assert.ok(s.durability < 80, `${s.durability}`); assert.ok(Number.isFinite(s.v + s.s + s.d)); });
test('дрифт-трасса: сохранение и задания', () => {
  assert.equal(parse(JSON.stringify({ map: 3, lap: 58300 })).map, 3); assert.equal(parse(JSON.stringify({ map: 3, lap: 58300 })).lap, 58300); assert.equal(parse('{"map":9,"lap":"x"}').map, 0); assert.equal(fresh().lap, 0);
  assert.ok(!onTrack({ k: 'near', l: 0 }) && !onTrack({ k: 'flee', l: 0 }) && onTrack({ k: 'hold', l: 0 })); assert.ok(TASKS.filter((k) => onTrack({ k: k.id, l: 0 })).length >= 5); assert.equal(makeRoad(makeRng(1), 2).lap, 0); assert.ok(makeRoad(makeRng(1), 3).lap > 900);
});
