import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Dents, LIMIT, refine, shift } from '../src/dents.ts';
import { Sim, touch } from '../src/sim.ts';
import { Road } from '../src/road.ts';
import { makeRng } from '../src/rng.ts';
import { CARS } from '../src/config.ts';

const WH = [{ y: 0.33, z: 1.4, R: 0.33 }, { y: 0.33, z: -1.4, R: 0.33 }], nose = (o = {}) => ({ x: 0.2, y: 0.5, z: 2.2, nx: 0, nz: -1, d: 0.25, r: 0.9, ...o });
const box = () => new THREE.BoxGeometry(1.8, 0.8, 4.4).translate(0, 0.6, 0);
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} и ${b}`);

test('вмятина: сминает место удара, не трогает другой конец, крышу и колёса', () => {
  const at = (x, y, z, l = [nose()]) => shift(l, WH, x, y, z);
  assert.ok(at(0.2, 0.5, 2.2)[2] < -0.1, 'нос ушёл назад'); assert.deepEqual(at(0, 0.5, -2.2).map(Math.abs), [0, 0, 0]); assert.deepEqual(at(0, 1.3, 1).map(Math.abs), [0, 0, 0]);
  assert.ok(Math.abs(at(0.2, 0.33, 1.73, [nose({ d: 0.36 })])[2]) < Math.abs(at(0.2, 0.75, 1.73, [nose({ d: 0.36 })])[2]), 'у колеса металл держится');
  const side = shift([{ x: 0.9, y: 0.5, z: 0, nx: -1, nz: 0, d: 0.12, r: 0.8 }], WH, 0.9, 0.5, 0); assert.ok(side[0] < -0.05); assert.ok(Math.abs(side[2]) < 0.05);
});
test('вмятина: сколько ни бей, кузов не сминается дальше предела', () => {
  const l = Array.from({ length: 80 }, (_, i) => nose({ x: Math.sin(i) * 0.8, d: 0.36 }));
  for (let x = -0.9; x <= 0.9; x += 0.3) for (let y = 0.2; y < 1.1; y += 0.2) for (let z = 0; z <= 2.2; z += 0.2) shift(l, WH, x, y, z).forEach((v, i) => assert.ok(Number.isFinite(v) && Math.abs(v) <= LIMIT[i], `${v}`));
});
test('мелкая сетка: рёбра короче предела, щелей нет, форма та же', () => {
  const g = refine(box(), new THREE.Matrix4(), 0.2), p = g.attributes.position, ix = g.index.array, key = (i) => [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v * 1e4)).join(), edges = new Map(); let area = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < ix.length; i += 3) {
    a.fromBufferAttribute(p, ix[i]); b.fromBufferAttribute(p, ix[i + 1]); c.fromBufferAttribute(p, ix[i + 2]); for (const [q, w] of [[a, b], [b, c], [c, a]]) assert.ok(q.distanceTo(w) < 0.21 || Math.min(q.y, w.y) > 0.9, `${q.distanceTo(w)}`);
    area += b.sub(a).cross(c.sub(a)).length() / 2; for (let k = 0; k < 3; k++) { const e = [key(ix[i + k]), key(ix[i + ((k + 1) % 3)])], d = e.join('|'), r = e.reverse().join('|'); if (edges.has(r)) edges.set(r, edges.get(r) - 1); else edges.set(d, (edges.get(d) ?? 0) + 1); }
  }
  near(area, 2 * (1.8 * 0.8 + 1.8 * 4.4 + 0.8 * 4.4), 1e-3); assert.ok([...edges.values()].every((v) => v === 0), 'у каждого ребра два соседа');
});
test('кузов: удар мнёт копию, ремонт возвращает заводской, повтор даёт ту же форму', () => {
  const g = box(), m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ name: 'paint' })), l = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.1).translate(0.6, 0.6, 2.2), new THREE.MeshStandardMaterial({ name: 'lights' })), D = new Dents(WH), was = g.attributes.position.array.slice(), I = () => new THREE.Matrix4();
  D.add(nose()); assert.equal(D.list.length, 0, 'до подготовки удары не считаются'); D.prepare([[m, I()], [l, I()]]); assert.notEqual(m.geometry, g); D.add(nose()); let n = 0; while (D.busy && n++ < 1e4) D.run(0.5); assert.ok(!D.busy);
  const hurt = m.geometry.attributes.position.array.slice(), flat = refine(g, I(), 0.11).attributes.position.array; assert.ok(hurt.some((v, i) => Math.abs(v - flat[i]) > 0.1)); assert.ok(hurt.every(Number.isFinite)); assert.deepEqual(g.attributes.position.array, was, 'заводская сетка цела');
  const N = m.geometry.attributes.normal; for (let i = 0; i < N.count; i++) near(Math.hypot(N.getX(i), N.getY(i), N.getZ(i)), 1, 1e-4);
  D.smash(8); assert.equal(D.dark, 8); assert.ok(l.geometry.attributes.hurt.getX(0) === 1); const list = D.list, dark = D.dark; D.heal(); assert.equal(m.geometry, g); assert.equal(D.dark, 0); assert.equal(D.list.length, 0);
  D.prepare([[m, I()], [l, I()]]); assert.ok(m.geometry.attributes.position.array.every((v, i) => Math.abs(v - flat[i]) < 1e-5)); assert.equal(l.geometry.attributes.hurt.getX(0), 0); D.replay(list, dark); assert.ok(m.geometry.attributes.position.array.every((v, i) => Math.abs(v - hurt[i]) < 1e-5)); assert.equal(D.dark, 8); D.dispose(); assert.equal(m.geometry, g);
});
test('место удара: нос в корму, борт в борт, стенка в заносе', () => {
  const a = { yaw: 0, half: [0.9, 2.2] }, b = { yaw: 0, half: [0.85, 2.1] };
  let [p, q] = touch(a, b, 4.2, 0.6, true); assert.deepEqual([p.z, p.nz, q.z, q.nz], [2.2, -1, -2.1, 1]); assert.ok(p.x < 0 && q.x > 0, 'он правее: у меня правый угол, у него левый');
  [p, q] = touch(a, b, 0.5, -1.7, false); assert.deepEqual([p.x, p.nx, q.x, q.nx].map((v) => +v.toFixed(6)), [0.9, -1, -0.85, 1], 'он слева: мой левый борт, его правый'); assert.ok(Math.abs(p.z) <= 2.2);
  const s = new Sim(new Road(makeRng(3)), CARS[0], { handling: 0, nitro: 0, armor: 0 }, makeRng(4), false);
  s.yaw = 0; let w = s.wall(1); assert.ok(w.x < 0 && w.nx > 0, 'правая стенка бьёт в правый борт'); w = s.wall(-1); assert.ok(w.x > 0 && w.nx < 0);
  s.yaw = 0.4; assert.ok(s.wall(1).z > 0, 'носом к стенке — бьётся нос'); s.yaw = -0.4; assert.ok(s.wall(1).z < 0, 'кормой к стенке — бьётся корма');
});
test('машина потока: копия делается по частям, удар и разбитая фара дожидаются её', () => {
  const part = () => new THREE.Mesh(box(), new THREE.MeshStandardMaterial({ name: 'paint' })), all = [part(), part(), new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.1).translate(0.6, 0.6, 2.2), new THREE.MeshStandardMaterial({ name: 'lights' }))], list = () => all.map((m) => [m, new THREE.Matrix4()]), D = new Dents(WH), orig = all.map((m) => m.geometry);
  D.soon(list()); D.add(nose()); D.smash(8); assert.ok(D.busy && !D.ready); assert.equal(D.dark, 8); D.run(0); assert.ok(!D.ready, 'за один короткий кадр — одна деталь'); let n = 0; while (D.busy && n++ < 1e4) D.run(0); assert.ok(D.ready && !D.busy); assert.equal(D.list.length, 1); assert.equal(all[2].geometry.attributes.hurt.getX(0), 1);
  const now = new Dents(WH), twin = part(); now.prepare([[twin, new THREE.Matrix4()]]); now.add(nose()); now.run(1e9); assert.deepEqual(all[0].geometry.attributes.position.array, twin.geometry.attributes.position.array);
  D.heal(); all.forEach((m, i) => assert.equal(m.geometry, orig[i])); D.soon(list()); D.add(nose()); D.run(0); D.heal(); assert.ok(!D.busy && !D.ready); all.forEach((m, i) => assert.equal(m.geometry, orig[i], 'машина уехала раньше, чем её доделали'));
});
test('разогрев: заканчивается сам и не меняет настоящие вмятины', () => {
  const hit = () => { const m = new THREE.Mesh(box(), new THREE.MeshBasicMaterial({ name: 'paint' })), D = new Dents(WH, 0.2); D.prepare([[m, new THREE.Matrix4()]]); D.add(nose()); D.run(1e9); return [...m.geometry.attributes.position.array]; };
  const before = hit(); let n = 0; while (Dents.warm(5)) assert.ok(++n < 2000, 'разогрев не кончается'); assert.ok(n > 3); assert.equal(Dents.warm(5), false); assert.deepEqual(hit(), before);
});
