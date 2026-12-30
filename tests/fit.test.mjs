import test from 'node:test';
import assert from 'node:assert/strict';
import { strips } from '../src/fit.ts';
test('Вырез камеры: полосу, которую браузер отрезал сам, второй раз не отступаем', () => {
  assert.deepEqual(strips(805, 368, 932, 0, 59), [0, 59], 'панель слева, браузер отрезал полосу справа');
  assert.deepEqual(strips(814, 430, 932, 59, 59), [59, 59], 'отрезаны обе стороны');
  assert.deepEqual(strips(932, 430, 932, 59, 59), [0, 0], 'страница на весь экран: отступы нужны');
  assert.deepEqual(strips(864, 368, 932, 0, 59), [0, 0], 'панель слева, но справа страница идёт до края');
  assert.deepEqual(strips(805, 368, 932, 0, 0), [0, 0], 'о вырезе не сообщили');
  assert.deepEqual(strips(430, 740, 932, 0, 0), [0, 0], 'телефон стоит');
});
