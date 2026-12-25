import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, fresh } from '../src/save.ts';
import { CATS, cleanPlate } from '../src/parts.ts';
const base = (tune, parts) => JSON.stringify({ ...fresh(), parts, owned: { car1: { up: {}, color: 2, tune } } });
test('тюнинг: купленное сохраняется, чужое и мусор отбрасываются', () => {
  const s = parse(base({ t: { wing: 'gt', neon: 'red', hood: 'zzz' }, c: { wing: 2, vinyl: 99 }, plate: 'ab<b>12345678' }, ['wing:gt', 'нет:такого']));
  assert.deepEqual(s.parts, ['wing:gt']); assert.deepEqual(s.owned.car1.tune.t, { wing: 'gt' }); assert.equal(s.owned.car1.tune.c.wing, 2); assert.ok((s.owned.car1.tune.c.vinyl ?? 0) <= 8); assert.equal(s.owned.car1.tune.plate, 'ABB12345');
});
test('тюнинг: диски из старых сохранений не теряются', () => {
  const rim = CATS.find((c) => c.id === 'rim').items[2].id, s = parse(JSON.stringify({ ...fresh(), parts: undefined, rims: [rim], owned: { car1: { up: {}, color: 0, rim, rimColor: 3 } } }));
  assert.deepEqual(s.parts, ['rim:' + rim]); assert.equal(s.owned.car1.tune.t.rim, rim); assert.equal(s.owned.car1.tune.c.rim, 3);
});
test('тюнинг: названия и цены заданы, полное сохранение меньше 10 КБ', () => {
  const parts = CATS.flatMap((c) => c.items.map((i) => { assert.ok(i.name.ru && i.name.en && i.price > 0, i.id); return c.id + ':' + i.id; })); assert.equal(new Set(parts).size, parts.length);
  const t = Object.fromEntries(CATS.filter((c) => c.items.length).map((c) => [c.id, c.items.at(-1).id])), car = { up: {}, color: 1, tune: { t, c: {}, plate: 'ЖЖЖЖЖЖЖЖ' } };
  const s = parse(JSON.stringify({ ...fresh(), parts, owned: Object.fromEntries([1, 2, 3, 4, 5].map((n) => ['car' + n, car])) })); assert.equal(s.parts.length, parts.length); assert.ok(Buffer.byteLength(JSON.stringify(s)) < 10000, String(Buffer.byteLength(JSON.stringify(s))));
  assert.equal(cleanPlate(null), '');
});
test('тюнинг: «Автобан» только для Барона, сохраняется вместе с отделкой', () => {
  const k = CATS.find((c) => c.id === 'kit'), a = k.items.find((i) => i.id === 'auto'); assert.deepEqual(a.not, ['car1', 'car2', 'car3', 'car5']); assert.deepEqual([...a.skins].sort(), k.colors.map((_, i) => i));
  const s = parse(JSON.stringify({ ...fresh(), parts: ['kit:auto'], owned: { car4: { up: {}, color: 14, tune: { t: { kit: 'auto' }, c: { kit: 2 }, plate: '' } } } })); assert.equal(s.owned.car4.tune.t.kit, 'auto'); assert.equal(s.owned.car4.tune.c.kit, 2); assert.equal(s.owned.car4.color, 14);
});
test('тюнинг: «Дрифт» только для Кирпича', () => {
  const k = CATS.find((c) => c.id === 'kit'), a = k.items.find((i) => i.id === 'drift'); assert.deepEqual(a.not, ['car1', 'car3', 'car4', 'car5']); assert.deepEqual([...a.skins].sort(), k.colors.map((_, i) => i));
});
test('тюнинг: «Ле-Ман» только для Кометы, наклейка «Осколки» тоже', () => {
  const k = CATS.find((c) => c.id === 'kit'), a = k.items.find((i) => i.id === 'lemans'); assert.deepEqual(a.not, ['car1', 'car2', 'car3', 'car4']); assert.deepEqual([...a.skins].sort(), k.colors.map((_, i) => i));
  assert.deepEqual(CATS.find((c) => c.id === 'vinyl').items.find((i) => i.id === 'shards').not, ['car1', 'car2', 'car3', 'car4']);
});
test('тюнинг: «Дайтона» только для Громилы', () => {
  const k = CATS.find((c) => c.id === 'kit'), a = k.items.find((i) => i.id === 'daytona'); assert.deepEqual(a.not, ['car2', 'car3', 'car4', 'car5']); assert.deepEqual([...a.skins].sort(), k.colors.map((_, i) => i));
});
test('тюнинг: «Нюрбург» только для Осы', () => {
  const k = CATS.find((c) => c.id === 'kit'), a = k.items.find((i) => i.id === 'ring'); assert.deepEqual(a.not, ['car1', 'car2', 'car4', 'car5']); assert.deepEqual([...a.skins].sort(), k.colors.map((_, i) => i));
});
test('тюнинг: у каждой машины ровно один обвес и он только её', () => {
  const k = CATS.find((c) => c.id === 'kit').items, ids = ['car1', 'car2', 'car3', 'car4', 'car5'];
  assert.equal(k.length, 5); assert.equal(new Set(ids.map((id) => { const mine = k.filter((i) => !i.not?.includes(id)); assert.equal(mine.length, 1, id); return mine[0].id; })).size, 5);
});
test('тюнинг: за убранные общие обвесы монеты возвращаются один раз', () => {
  const s = parse(JSON.stringify({ ...fresh(), coins: 100, parts: ['kit:wide', 'kit:lip', 'wing:gt'], owned: { car1: { up: {}, color: 0, tune: { t: { kit: 'wide', wing: 'gt' }, c: {}, plate: '' } } } }));
  assert.equal(s.coins, 13600); assert.deepEqual(s.parts, ['wing:gt']); assert.deepEqual(s.owned.car1.tune.t, { wing: 'gt' }); assert.equal(parse(JSON.stringify(s)).coins, 13600);
});
