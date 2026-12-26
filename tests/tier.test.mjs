import test from 'node:test';
import assert from 'node:assert/strict';
import { dust, rank, tier } from '../src/tier.ts';

test('слабые чипы сразу получают минимальную графику', () => {
  for (const g of ['Adreno (TM) 306', 'ANGLE (Qualcomm, Adreno (TM) 505, OpenGL ES 3.2)', 'Mali-T830', 'Mali-400 MP', 'Mali-G31 MC2', 'Mali-G51', 'PowerVR Rogue GE8320', 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)']) assert.equal(rank(g), -1, g);
});
test('средние чипы — низкую или среднюю, сильные и незнакомые — высокую', () => {
  for (const g of ['Adreno (TM) 509', 'Adreno (TM) 610', 'Mali-G52 MC2', 'Mali-G57 MC2']) assert.equal(rank(g), 0, g);
  for (const g of ['Adreno (TM) 618', 'Mali-G68 MC4', 'Mali-G76', 'Intel(R) UHD Graphics']) assert.ok(rank(g) >= 1, g);
  for (const g of ['Adreno (TM) 650', 'Adreno (TM) 740', 'Mali-G78', 'Mali-G710', 'Apple GPU', 'NVIDIA GeForce RTX 3060', '']) assert.equal(rank(g), 2, g);
});
test('мало памяти в телефоне — графика не выше низкой, на компьютере память не мешает', () => {
  assert.equal(rank('Adreno (TM) 650', 2, true), -1); assert.equal(rank('Adreno (TM) 650', 3, true), 0); assert.equal(rank('Adreno (TM) 505', 3, true), -1); assert.equal(rank('Adreno (TM) 650', 4, true), 2); assert.equal(rank('Apple GPU', undefined, true), 2); assert.equal(rank('NVIDIA GeForce', 2, false), 2);
});
test('крошки на мелкой текстуре вчетверо меньше, зато она вдвое крупнее', () => {
  tier.q = 0; assert.deepEqual(dust(400), [100, 2]); tier.q = 2; assert.deepEqual(dust(400), [400, 1]);
});
