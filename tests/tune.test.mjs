import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { parse, fresh } from '../src/save.ts';
import { CATS, cat, cleanPlate, fits, GONE } from '../src/parts.ts';
const base = (tune, parts) => JSON.stringify({ ...fresh(), parts, owned: { car1: { up: {}, color: 2, tune } } });
const IDS = ['car1', 'car2', 'car3', 'car4', 'car5'], first = (c, car) => cat(c).items.find((i) => i.only === car), old = (o) => parse(JSON.stringify({ ...fresh(), v: 1, ...o }));
test('тюнинг: купленное сохраняется, чужое и мусор отбрасываются', () => {
  const w = first('wing', 'car1').id, s = parse(base({ t: { wing: w, neon: 'red', hood: 'zzz' }, c: { wing: 2, vinyl: 99 }, plate: 'ab<b>12345678' }, ['wing:' + w, 'нет:такого']));
  assert.deepEqual(s.parts, ['wing:' + w]); assert.deepEqual(s.owned.car1.tune.t, { wing: w }); assert.equal(s.owned.car1.tune.c.wing, 2); assert.ok((s.owned.car1.tune.c.vinyl ?? 0) <= 8); assert.equal(s.owned.car1.tune.plate, 'ABB12345');
});
test('тюнинг: у каждой машины свои детали, одинаковых нет', () => {
  for (const c of ['kit', 'wing', 'hood', 'pipe', 'rim', 'vinyl', 'paint']) for (const id of IDS) assert.ok(cat(c).items.filter((i) => i.only === id).length >= (c === 'kit' || c === 'paint' ? 1 : 4), c + ' ' + id);
  for (const c of ['kit', 'wing', 'hood', 'pipe', 'rim', 'vinyl']) assert.deepEqual(cat(c).items.filter((i) => !i.only).map((i) => i.id), [], c);
  for (const id of IDS) { const k = cat('kit').items.filter((i) => fits(i, id)); assert.equal(k.length, 1, id); assert.deepEqual([...k[0].skins].sort(), cat('kit').colors.map((_, i) => i)); }
});
test('тюнинг: модель есть у каждого диска', () => { for (const i of cat('rim').items) assert.ok(existsSync(new URL('../public/models/rims/' + i.id + '.glb', import.meta.url)), i.id); });
test('тюнинг: диски из старых сохранений не теряются, чужие меняются на свои', () => {
  const mine = first('rim', 'car1').id, s = old({ parts: undefined, rims: [mine], owned: { car1: { up: {}, color: 0, rim: mine, rimColor: 3 } } });
  assert.deepEqual(s.parts, ['rim:' + mine]); assert.equal(s.owned.car1.tune.t.rim, mine); assert.equal(s.owned.car1.tune.c.rim, 3);
  const alien = first('rim', 'car5'), z = old({ parts: ['rim:' + alien.id], owned: { car1: { up: {}, color: 0, tune: { t: { rim: alien.id }, c: { rim: 3 }, plate: '' } } } }), got = cat('rim').items.find((i) => i.id === z.owned.car1.tune.t.rim);
  assert.equal(got.only, 'car1'); assert.ok(got.price >= alien.price); assert.deepEqual(z.parts, ['rim:' + got.id]); assert.equal(z.coins, 0); assert.deepEqual(parse(JSON.stringify(z)), z);
});
test('тюнинг: названия и цены заданы, полное сохранение меньше 10 КБ', () => {
  const parts = CATS.flatMap((c) => c.items.map((i) => { assert.ok(i.name.ru && i.name.en && i.price > 0, i.id); return c.id + ':' + i.id; })); assert.equal(new Set(parts).size, parts.length);
  const car = (id) => ({ up: {}, color: 1, tune: { t: Object.fromEntries(CATS.filter((c) => c.items.length).map((c) => [c.id, c.items.filter((i) => fits(i, id)).at(-1).id])), c: {}, plate: 'ЖЖЖЖЖЖЖЖ' } });
  const s = parse(JSON.stringify({ ...fresh(), parts, owned: Object.fromEntries(IDS.map((id) => [id, car(id)])) })); assert.equal(s.parts.length, parts.length); for (const id of IDS) assert.deepEqual(s.owned[id].tune.t, car(id).tune.t); assert.ok(Buffer.byteLength(JSON.stringify(s)) < 10000, String(Buffer.byteLength(JSON.stringify(s))));
  assert.equal(cleanPlate(null), '');
});
test('тюнинг: за убранные товары монеты возвращаются один раз', () => {
  const s = old({ coins: 100, parts: ['kit:wide', 'kit:lip', 'rim:rig'], owned: { car1: { up: {}, color: 0, tune: { t: { kit: 'wide' }, c: {}, plate: '' } } } });
  assert.equal(s.coins, 100 + GONE['kit:wide'] + GONE['kit:lip'] + GONE['rim:rig']); assert.deepEqual(s.parts, []); assert.deepEqual(s.owned.car1.tune.t, {}); assert.deepEqual(parse(JSON.stringify(s)), s);
});
test('тюнинг: убранная деталь, которая стояла на машине, меняется на свою, а не пропадает', () => {
  const s = old({ parts: ['wing:gt'], owned: Object.fromEntries(['car1', 'car4'].map((id) => [id, { up: {}, color: 0, tune: { t: { wing: 'gt' }, c: { wing: 2 }, plate: '' } }])) });
  for (const id of ['car1', 'car4']) { const w = cat('wing').items.find((i) => i.id === s.owned[id].tune.t.wing); assert.equal(w.only, id); assert.ok(s.parts.includes('wing:' + w.id)); assert.equal(s.owned[id].tune.c.wing, 2); }
  assert.equal(s.coins, 0); assert.deepEqual(parse(JSON.stringify(s)), s);
});
test('тюнинг: деталь для машины, которой нет, возвращается монетами', () => {
  const i = first('rim', 'car5'), s = old({ coins: 5, parts: ['rim:' + i.id] }); assert.equal(s.coins, 5 + i.price); assert.deepEqual(s.parts, []); assert.deepEqual(parse(JSON.stringify(s)), s);
});
