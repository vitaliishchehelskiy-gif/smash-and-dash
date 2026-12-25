import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/sim.ts';
import { Road } from '../src/road.ts';
import { makeRng } from '../src/rng.ts';
import { CARS, PRESETS, T } from '../src/config.ts';
import { TASKS, clean, goalOf, met, payOf, refill } from '../src/tasks.ts';
const lv = { handling: 0, nitro: 0, armor: 0 }, idle = { steer: 0, gas: 1, brake: 0, drift: false, nitro: false };
const make = (o = {}) => new Sim(new Road(makeRng(o.seed ?? 3), o.mountain), CARS[o.car ?? 0], lv, makeRng(9), false, o.set);
const empty = (s) => { s.traffic = []; s.nextRow = 1e9; };

test('серпантин: дуги крутые, дорога не приближается сама к себе', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const r = new Road(makeRng(seed), true), pts = []; let kmax = 0, turns = 0, prev = 0;
    for (let s = 0; s < 8000; s += 10) { const f = r.at(s); pts.push([f.x, f.z]); kmax = Math.max(kmax, Math.abs(f.k)); assert.ok(Math.abs(f.h) < 1.15, `курс ${f.h}`); const g = Math.abs(f.k) > 0.004 ? Math.sign(f.k) : 0; if (g && g !== prev) { turns++; prev = g; } }
    assert.ok(kmax > 1 / 145 && kmax < 1 / 85, `кривизна ${kmax}`); assert.ok(turns > 18, `поворотов ${turns}`);
    for (let i = 0; i < pts.length; i++) for (let j = i + 16; j < Math.min(pts.length, i + 90); j++) assert.ok(Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]) > 90, `близко: ${i} и ${j}`);
  }
});
/** Дуга серпантина: газ, тычок тормоза, руль внутрь */
const slide = (set, car) => {
  const s = make({ mountain: true, seed: 5, set, car }), q = s.road.nextCurve(0), g = Math.sign(q.k); s.setSpeed(30); let ang = 0, sec = 0;
  while (s.s < q.a + 30) { empty(s); s.step({ ...idle, gas: s.v > 30 ? 0 : 1 }); }
  for (let i = 0; i < 300; i++) { empty(s); s.step({ ...idle, steer: g, brake: i < 12 ? 1 : 0 }); if (s.drifting) sec += T.dt; ang = Math.max(ang, Math.abs(s.slip)); }
  return { ang: ang * 57.3, sec };
};
test('настройка: на дрифтовой угол больше, на гоночной машина цепче и разгоняется быстрее', () => {
  for (const car of [0, 2, 4]) { const d = slide(PRESETS.drift, car), r = slide(PRESETS.race, car); assert.ok(d.ang > r.ang + 6, `${d.ang} и ${r.ang}`); assert.ok(d.sec > 2.5, `занос ${d.sec}`); }
  const time = (set) => { const s = make({ set }); let t = 0; while (s.v < 27.8 && t < 20) { empty(s); s.step(idle); t += T.dt; } return t; };
  assert.ok(time(PRESETS.race) < time(PRESETS.drift) - 0.2);
});
test('полиция: приезжает на счёте, уводит погоню на скорости, после неё пауза', () => {
  const s = make(); s.setSpeed(30); empty(s); s.step(idle); assert.equal(s.police.on, false); s.score = T.copScore; s.ev.length = 0; s.step(idle);
  assert.ok(s.ev.some((e) => e.t === 'police')); assert.equal(s.police.alive.length, 1); assert.ok(s.police.alive[0].s < s.s);
  let near = 1e9, won = false; for (let i = 0; i < 60 * 60 && !won && !s.dead; i++) { empty(s); s.ev.length = 0; s.durability = 100; s.step({ ...idle, gas: s.v > 30 ? 0 : 1 }); for (const c of s.police.alive) near = Math.min(near, Math.abs(c.s - s.s)); won = s.ev.some((e) => e.t === 'escaped'); }
  assert.ok(near < 3, `подъехала на ${near} м`); assert.ok(won); assert.equal(s.police.escaped, 1); assert.ok(s.police.next > s.score + 3000); assert.equal(s.police.alive.length, 0);
});
test('полиция: прижимает к отбойнику и снимает прочность', () => {
  const s = make({ car: 2 }); s.setSpeed(32); s.score = T.copScore; s.police.level = 2; let press = 0; // сразу три машины
  for (let i = 0; i < 40 * 60 && !s.over && s.police.level < 4; i++) { empty(s); s.ev.length = 0; s.step({ ...idle, gas: s.v > 32 ? 0 : 1 }); press += s.ev.filter((e) => e.t === 'press' || e.t === 'hit').length; for (const c of s.police.cops) assert.ok(Math.abs(c.d) < 7 && Number.isFinite(c.s)); assert.ok(Math.abs(s.d) <= T.edge + 0.01); }
  assert.ok(press > 3, `касаний ${press}`); assert.ok(s.durability < 90, `прочность ${s.durability}`);
});
test('полиция: остановился рядом — догнали, продолжить можно без погони', () => {
  const s = make(); s.setSpeed(20); s.score = T.copScore; let i = 0; for (; i < 60 * 60 && !s.over; i++) { empty(s); s.durability = 100; s.step({ ...idle, gas: 0, brake: 1 }); } // и задним ходом не уехать
  assert.ok(s.over && s.busted); s.revive(); assert.ok(!s.over && !s.busted && !s.police.on && s.police.cops.length === 0); assert.ok(s.police.next > s.score);
});
test('задания: три разных, растут, мусор из сохранения отбрасывается', () => {
  const a = refill([], 0, true); assert.deepEqual(a.map((t) => t.k), ['hold', 'near', 'speed']); assert.equal(goalOf(a[0]), 3);
  for (let done = 0; done < 60; done++) { const l = refill(a.slice(0, 2), done, false); assert.equal(new Set(l.map((t) => t.k)).size, 3); assert.ok(l.every((t) => payOf(t) > 0)); }
  assert.ok(refill([], 30, false).some((t) => t.l > 0)); for (const k of TASKS) { assert.ok(k.goal[0] < k.goal[2] && k.pay[0] < k.pay[2]); assert.ok(k.text.every((x) => x.includes('{n}'))); }
  assert.deepEqual(clean([{ k: 'hold', l: 1 }, { k: 'hold', l: 2 }, { k: 'zzz', l: 0 }, null, { k: 'near', l: 9 }]), [{ k: 'hold', l: 1 }]); assert.deepEqual(clean('x'), []);
});
test('задания: занос на серпантине засчитывается', () => {
  const s = make({ mountain: true, seed: 5, set: PRESETS.drift }), q = s.road.nextCurve(0), g = Math.sign(q.k); s.setSpeed(30); assert.ok(!met({ k: 'hold', l: 0 }, s));
  while (s.s < q.a + 30) { empty(s); s.step({ ...idle, gas: s.v > 30 ? 0 : 1 }); } for (let i = 0; i < 300; i++) { empty(s); s.step({ ...idle, steer: g, brake: i < 12 ? 1 : 0 }); }
  assert.ok(met({ k: 'hold', l: 0 }, s), String(s.stat.drift));
});

test('сохранение: настройка своя у каждой машины, мусор чистится, старые сохранения читаются', async () => {
  const { parse, fresh, newCar } = await import('../src/save.ts'), { CATS } = await import('../src/parts.ts'), { TASKS } = await import('../src/tasks.ts'), { CARS, DRIVE } = await import('../src/config.ts');
  const old = JSON.parse(JSON.stringify(fresh())); delete old.tasks; delete old.done; for (const o of Object.values(old.owned)) delete o.set;
  const p = parse(JSON.stringify(old)); assert.deepEqual(p.owned[p.car].set, DRIVE); assert.deepEqual(p.tasks, []); assert.equal(p.done, 0);
  const s = fresh(), [a, b] = CARS; s.owned[a.id] = newCar(); s.owned[b.id] = newCar(); s.owned[a.id].set = { lock: 4, susp: 1, tyre: 0 }; const q = parse(JSON.stringify(s)); assert.deepEqual(q.owned[a.id].set, { lock: 4, susp: 1, tyre: 0 }); assert.deepEqual(q.owned[b.id].set, DRIVE);
  s.owned[a.id].set = { lock: 99, susp: -5, tyre: 'x' }; s.tasks = [{ k: 'zzz', l: 1 }, 5, null, { k: TASKS[0].k ?? TASKS[0].id, l: 1e9 }]; const w = parse(JSON.stringify(s)), d = w.owned[a.id].set; assert.ok(d.lock <= 4 && d.susp >= 0 && d.tyre >= 0 && d.tyre <= 2); assert.ok(w.tasks.length <= 1);
  // Всё куплено и надето — всё равно меньше 10 КБ
  for (const c of CARS) { const o = newCar(); for (const k of CATS) if (k.items.length) { o.tune.t[k.id] = k.items.at(-1).id; o.tune.c[k.id] = 9; } o.tune.plate = 'АБВГДЕЖЗ'; s.owned[c.id] = o; } s.parts = CATS.flatMap((k) => k.items.map((i) => k.id + ':' + i.id)); assert.ok(new TextEncoder().encode(JSON.stringify(s)).length < 10240);
});
