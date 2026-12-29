import test from 'node:test';
import assert from 'node:assert/strict';
import { CARS } from '../src/config.ts';
import { fresh, newCar, parse, restart } from '../src/save.ts';
import { refill } from '../src/tasks.ts';
import { award, goalRows, GOALS, nextCar } from '../src/unlock.ts';

test('новый игрок: одна машина и ноль монет, у остальных по две цели, и они растут', () => {
  const s = parse(''); assert.deepEqual(Object.keys(s.owned), ['car1']); assert.equal(s.coins, 0); assert.equal(nextCar(s), 'car2'); assert.deepEqual(award(s), []);
  const locked = CARS.slice(1); let was = 0; for (const c of locked) { const [a, b] = GOALS[c.id]; assert.equal(a.k, 'done'); assert.ok(a.n > was); was = a.n; assert.notEqual(b.k, 'done'); assert.equal(goalRows(c.id, s).length, 2); assert.ok(goalRows(c.id, s).every((g) => !g.ok && g.k === 0)); } assert.deepEqual(goalRows('', s), []);
});
test('машина открывается, только когда выполнены обе цели, и один раз', () => {
  const s = fresh(); s.done = 3; assert.deepEqual(award(s), []); s.sum.slide = 4999; assert.deepEqual(award(s), []); s.sum.slide = 5000; assert.deepEqual(award(s), ['car2']); assert.ok(s.owned.car2); assert.deepEqual(award(s), []); assert.equal(nextCar(s), 'car3');
  s.done = 25; s.lap = 62001; assert.deepEqual(award(s), []); s.lap = 62000; assert.deepEqual(award(s), ['car5']); s.sum.near = 60; s.sum.flee = 4; assert.deepEqual(award(s), ['car3', 'car4']); assert.equal(nextCar(s), '');
});
test('купленная машина и её тюнинг не перезаписываются наградой', () => { const s = fresh(); s.owned.car2 = { ...newCar(), color: 3 }; s.done = 99; s.sum.slide = 1e6; award(s); assert.equal(s.owned.car2.color, 3); });
test('старое сохранение ничего не теряет, счётчики читаются безопасно', () => {
  const s = parse(JSON.stringify({ v: 1, coins: 987654, gift: true, done: 9, owned: { car1: {}, car5: { color: 2 } }, car: 'car5' })); assert.equal(s.coins, 987654); assert.equal(s.car, 'car5'); assert.equal(s.owned.car5.color, 2); assert.deepEqual(s.sum, { near: 0, slide: 0, flee: 0 });
  assert.deepEqual(parse('{"sum":{"near":"x","slide":-4,"flee":2.9}}').sum, { near: 0, slide: 0, flee: 2 }); const q = fresh(); q.sum.near = 12; assert.deepEqual(parse(JSON.stringify(q)).sum, q.sum);
});
test('игра с нуля сбрасывает успехи и оставляет настройки', () => {
  const s = parse(JSON.stringify({ coins: 5e5, best: 9, runs: 4, done: 7, lap: 60000, owned: { car1: {}, car4: {} }, car: 'car4', parts: ['rim:' + 'x'], quality: 0, autoQ: false, cam: 3, pad: 2, vib: false, shake: false, map: 2 })), r = restart(s);
  assert.deepEqual(r, { ...fresh(), best: 9, quality: 0, autoQ: false, cam: 3, pad: 2, vib: false, shake: false, map: 2 });
});
test('задания: первые лёгкие, сложность растёт плавно', () => {
  const avg = (done) => { let n = 0; for (let i = 0; i < 40; i++) n += refill([], done + i % 3, false).reduce((a, t) => a + t.l, 0) / 3; return n / 40; }; assert.ok(refill([], 0, true).every((t) => t.l === 0)); assert.equal(avg(1), 0); assert.ok(avg(10) < avg(18) && avg(18) <= avg(40)); assert.equal(avg(40), 2);
});

test('рулят стрелками, пока игрок сам не выберет руль', () => {
  for (const [was, now] of [[undefined, 1], [0, 1], [1, 1], [2, 2]]) assert.equal(parse(JSON.stringify({ pad: was })).pad, now);
  assert.equal(parse('').pad, 1);
});
