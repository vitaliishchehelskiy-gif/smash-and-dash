import test from 'node:test';
import assert from 'node:assert/strict';
import { GIFTS, giftOf, giftTaken, multAt, needle, SCALE, today } from '../src/offers.ts';
import { fresh, parse, restart } from '../src/save.ts';

test('подарки растут, кончаются и назавтра начинаются заново', () => {
  let g = { day: 0, n: 0 }; const got = [];
  for (let i = 0; i < 5; i++) { got.push(giftOf(g, 100).pay); g = giftTaken(g, 100); }
  assert.deepEqual(got, GIFTS); assert.ok(GIFTS.every((v, i) => !i || v > GIFTS[i - 1])); assert.equal(giftOf(g, 100).pay, 0);
  assert.equal(giftOf(g, 101).pay, GIFTS[0]); assert.deepEqual(giftTaken(g, 101), { day: 101, n: 1 });
});
test('день меняется в местную полночь', () => { assert.equal(today(new Date(2026, 4, 6, 0, 1)) - today(new Date(2026, 4, 5, 23, 59)), 1); assert.equal(today(new Date(2026, 4, 5, 0, 1)), today(new Date(2026, 4, 5, 23, 59))); });
test('бегунок ходит по всей шкале, множители на своих местах', () => {
  assert.ok(Math.abs(SCALE.reduce((a, [, w]) => a + w, 0) - 1) < 1e-9); let lo = 1, hi = 0; const seen = new Set();
  for (let t = 0; t < 5000; t += 4) { const x = needle(t); lo = Math.min(lo, x); hi = Math.max(hi, x); seen.add(multAt(x)); }
  assert.ok(lo < 0.01 && hi > 0.99 && lo >= 0 && hi <= 1); assert.deepEqual([...seen].sort(), [2, 3, 5]); assert.equal(multAt(0), 2); assert.equal(multAt(0.5), 5); assert.equal(multAt(1), 2);
});
test('подарки в сохранении: старое, битое, начало с нуля', () => {
  assert.deepEqual(parse('{"best":5}').gift, { day: 0, n: 0 }); assert.deepEqual(parse('{"gift":true}').gift, { day: 0, n: 0 }); assert.equal(parse('{"gift":{"day":7,"n":99}}').gift.n, GIFTS.length);
  const s = { ...fresh(), gift: { day: 7, n: 5 } }; assert.deepEqual(parse(JSON.stringify(s)).gift, s.gift); assert.deepEqual(restart(s).gift, s.gift);
});
