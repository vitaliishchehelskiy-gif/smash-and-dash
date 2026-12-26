import test from 'node:test';
import assert from 'node:assert/strict';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { LEAN } from '../src/detail.ts';

// У этих машин крутятся колёса из самой модели, у остальных они строятся в коде
for (const id of ['car2', 'car3']) test(`${id}: колёса крутятся ровно, без восьмёрки`, async () => {
  await MeshoptDecoder.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.read(`public/models/${id}.glb`), wheels = doc.getRoot().listNodes().filter((n) => /^wheel_/.test(n.getName())); assert.equal(wheels.length, 4);
  for (const n of wheels) {
    const m = n.getWorldMatrix(), P = [], e = [], a = LEAN[id]?.[n.getName()] ?? 0, C = Math.cos(a), S = Math.sin(a);
    for (const q of n.getMesh().listPrimitives()) { const p = q.getAttribute('POSITION'); for (let i = 0; i < p.getCount(); i++) { p.getElement(i, e); const [x, y, z] = [0, 1, 2].map((k) => m[k] * e[0] + m[4 + k] * e[1] + m[8 + k] * e[2] + m[12 + k]); P.push([x * C - y * S, x * S + y * C, z]); } }
    const mid = [0, 1, 2].map((k) => { let lo = 1e9, hi = -1e9; for (const p of P) { lo = Math.min(lo, p[k]); hi = Math.max(hi, p[k]); } return [(lo + hi) / 2, (hi - lo) / 2]; }), N = 12, side = Array(N).fill(-9);
    for (const p of P) { const y = p[1] - mid[1][0], z = p[2] - mid[2][0]; if (Math.hypot(y, z) < mid[1][1] * 0.7) continue; const s = Math.floor((Math.atan2(z, y) / (Math.PI * 2) + 1) * N) % N; side[s] = Math.max(side[s], p[0]); }
    const run = Math.max(...side) - Math.min(...side); assert.ok(run < 0.003, `${n.getName()}: биение ${(run * 1000).toFixed(1)} мм`);
  }
});
