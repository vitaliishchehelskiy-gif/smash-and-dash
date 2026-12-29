import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { coarsen } from '../src/hull.ts';

const run = (g, cell, spans = [{ from: 0, count: g.index.count }]) => {
  const n = g.attributes.position.count, r = coarsen(g.attributes.position.array, g.attributes.normal.array, new Float32Array(n * 3).fill(1), [...g.index.array], spans, cell); return { ...r, spans };
};
test('упрощение: мелкий болт почти исчезает, крупная коробка остаётся как была', () => {
  const bolt = new THREE.SphereGeometry(0.006, 16, 12), b = run(bolt, 0.01); assert.ok(b.idx.length < bolt.index.count * 0.15, `${b.idx.length / 3} из ${bolt.index.count / 3}`);
  const box = new THREE.BoxGeometry(1, 1, 1), k = run(box, 0.01); assert.equal(k.idx.length, box.index.count); assert.deepEqual([...k.pos], [...box.attributes.position.array]);
});
test('упрощение: точки сдвигаются не дальше клетки, рёбра остаются острыми', () => {
  const g = new THREE.CylinderGeometry(0.3, 0.3, 0.2, 200), r = run(g, 0.015), P = g.attributes.position.array; assert.ok(r.idx.length < g.index.count);
  for (const v of r.idx) assert.ok(Math.hypot(r.pos[v * 3] - P[v * 3], r.pos[v * 3 + 1] - P[v * 3 + 1], r.pos[v * 3 + 2] - P[v * 3 + 2]) < 0.015 * 1.75);
  const N = g.attributes.normal.array, top = new Set(r.idx.filter((v) => N[v * 3 + 1] > 0.9)), side = new Set(r.idx.filter((v) => Math.abs(N[v * 3 + 1]) < 0.1)); assert.ok(top.size > 3 && side.size > 3, 'крышка и бок не слиплись');
});
test('упрощение: отрезки деталей идут подряд и не смешиваются', () => {
  const a = new THREE.SphereGeometry(0.05, 24, 16), n = a.index.count, spans = [{ from: 0, count: n / 2 - ((n / 2) % 3) }, { from: n / 2 - ((n / 2) % 3), count: n - (n / 2 - ((n / 2) % 3)) }], r = run(a, 0.02, spans);
  assert.equal(spans[0].from, 0); assert.equal(spans[1].from, spans[0].count); assert.equal(spans[0].count + spans[1].count, r.idx.length); assert.ok(spans.every((s) => s.count % 3 === 0));
});
