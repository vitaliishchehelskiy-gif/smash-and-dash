import * as THREE from 'three';
import './style.css';
import { CARS, T, UPGRADE_MAX, upgradeCost, type UpgradeId } from './config.ts';
import { inYT, sdk } from './sdk.ts';
import { setLang, t } from './i18n.ts';
import { giveGift, newCar, parse, store, type Save } from './save.ts';
import { clamp, lerp, makeRng } from './rng.ts';
import { Road, type Frame } from './road.ts';
import { Sim, type Input, type Traffic } from './sim.ts';
import { makeSky, World } from './world.ts';
import { carDef, CarView, loadModel, TrafficView } from './cars.ts';
import { Fx } from './fx.ts';
import { Sound } from './audio.ts';
import { UI } from './ui.ts';
import { pedal, TouchWheel } from './controls.ts';
import { Post } from './post.ts';

type Mode = 'load' | 'run' | 'pause' | 'result' | 'garage';
const $ = <E extends HTMLElement>(id: string) => document.getElementById(id) as E;
const canvas = $<HTMLCanvasElement>('view'), cracks = $<HTMLCanvasElement>('cracks');

let save: Save = parse('');
let mode: Mode = 'load', held = false; // held — YouTube попросил остановиться
let sim: Sim, view: CarView;
let gIndex = 0, revived = false, counted = false, bonus = 0, banked = 0, runsSinceAd = 0, adBusy = false, settingsFrom: Mode = 'garage', dialog: 'none' | 'settings' | 'credits' = 'none';
let recordBefore = 0;

const sound = new Sound();
const ui = new UI($('ui'), action);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(70, 1, 0.06, 900);
let renderer: THREE.WebGLRenderer, world: World, fx: Fx, traffic: TrafficView, env: THREE.Texture, post: Post | null = null;

/* ---------- ввод ---------- */
const keys = new Set<string>(), sides = new Map<number, number>();
let nitroTap = false;
// Педали и стрелки: палец можно вести с кнопки на кнопку. Мышью газ и дрифт включаются щелчком, чтобы хватало одного указателя
const pads = new Map<number, string>(), latch = new Set<string>(), fine = matchMedia('(hover:hover) and (pointer:fine)');
const wheel = new TouchWheel(), force = new Map<number, number>(); // force — сила нажатия педали по пальцам
const padAt = (x: number, y: number) => document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-pad]');
const press = (e: PointerEvent, el: HTMLElement) => { pads.set(e.pointerId, el.dataset.pad!); force.set(e.pointerId, ui.touch ? pedal(e.clientY, el.getBoundingClientRect()) : 1); };
const forceOf = (p: string) => { let k = 0; for (const [id, v] of pads) if (v === p) k = Math.max(k, force.get(id) ?? 1); return k; };
const buzz = (ms: number) => { if (ui.touch && save.vib && navigator.userActivation?.hasBeenActive) try { navigator.vibrate?.(ms); } catch { /* нет вибромотора */ } };
/** Раскладка: на телефоне руль и педали, на компьютере кнопки с клавишами. Ноутбук с сенсором переключается сам */
function layout(touch: boolean) { if (ui.touch === touch && ui.arrows === !!save.pad) return; ui.layout(touch, !!save.pad); if (mode === 'run' || mode === 'pause') { ui.hud(); const k = hintK; if (k) ui.hint(k as Parameters<UI['hint']>[0]); } }
const held1 = (p: string) => { for (const v of pads.values()) if (v === p) return true; return false; };
addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch') layout(true); if (mode !== 'run' || e.button) return;
  const w = (e.target as HTMLElement).closest?.<HTMLElement>('[data-wheel]'); if (w) { wheel.grab(e, w); buzz(6); return; }
  const el = (e.target as HTMLElement).closest?.<HTMLElement>('[data-pad]'), p = el?.dataset.pad; if (!el || !p) return; buzz(p === 'nitro' || p === 'drift' ? 18 : 8);
  if (p === 'nitro') nitroTap = true;
  if (e.pointerType === 'mouse' && (p === 'gas' || p === 'drift')) { if (!latch.delete(p)) latch.add(p); return; }
  if (p === 'brake') latch.delete('gas'); press(e, el);
});
addEventListener('pointermove', (e) => { wheel.move(e, ui.wheel); const was = pads.get(e.pointerId); if (!was) return; const el = padAt(e.clientX, e.clientY); if (el) { press(e, el); if (el.dataset.pad !== was) { buzz(8); if (el.dataset.pad === 'nitro') nitroTap = true; } } });
for (const n of ['pointerup', 'pointercancel'] as const) addEventListener(n, (e) => { pads.delete(e.pointerId); force.delete(e.pointerId); wheel.drop(e.pointerId); });
const sideOf = (x: number) => (x < innerWidth / 2 ? -1 : 1);
canvas.addEventListener('pointerdown', (e) => { sound.unlock(); if (e.button === 0 && e.pointerType === 'mouse') { sides.set(e.pointerId, sideOf(e.clientX)); try { canvas.setPointerCapture(e.pointerId); } catch { /* указатель уже отпущен */ } } });
canvas.addEventListener('pointermove', (e) => { if (sides.has(e.pointerId)) sides.set(e.pointerId, sideOf(e.clientX)); });
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) canvas.addEventListener(n, (e) => sides.delete(e.pointerId));
addEventListener('pointerdown', () => sound.unlock(), true);
for (const n of ['contextmenu', 'gesturestart', 'selectstart']) document.addEventListener(n, (e) => e.preventDefault());
document.addEventListener('touchmove', (e) => { if (!(e.target as HTMLElement).closest?.('.dlg')) e.preventDefault(); }, { passive: false });
addEventListener('keydown', (e) => {
  if (e.code === 'Escape') { if (!e.repeat) escape(); return; } // без preventDefault: Esc нужен YouTube
  if (/^(Arrow|Space)/.test(e.code) && mode === 'run') e.preventDefault();
  sound.unlock(); keys.add(e.code); if (fine.matches && !e.repeat && /^(Key[WASD]|Arrow|Space|Shift)/.test(e.code)) layout(false);
  if (e.repeat) return;
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') nitroTap = true;
  if (e.code === 'KeyC' && mode === 'run') void action('cam');
  if (e.code === 'KeyP') { if (mode === 'run') pause(); else if (mode === 'pause' && dialog === 'none') action('resume'); }
  if (mode === 'garage' && dialog === 'none') { if (e.code === 'ArrowLeft') action('prev'); if (e.code === 'ArrowRight') action('next'); }
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', resetInput);
function resetInput() { keys.clear(); sides.clear(); pads.clear(); force.clear(); wheel.reset(); latch.clear(); nitroTap = false; }
function readInput(): Input {
  let s = 0; for (const v of sides.values()) s += v;
  if (keys.has('KeyA') || keys.has('ArrowLeft') || held1('left')) s -= 1; if (keys.has('KeyD') || keys.has('ArrowRight') || held1('right')) s += 1;
  wheel.step(T.dt); s += wheel.steer;
  // Пальцем дрифт и нитро держат газ сами: большой палец один на все педали
  const drift = held1('drift') || latch.has('drift') || keys.has('Space'), gas = keys.has('KeyW') || keys.has('ArrowUp') || latch.has('gas') || held1('drift') || held1('nitro') ? 1 : forceOf('gas');
  const inp = { steer: clamp(s, -1, 1), gas, brake: keys.has('KeyS') || keys.has('ArrowDown') ? 1 : forceOf('brake'), drift, nitro: nitroTap }; nitroTap = false; return inp;
}

/* ---------- экраны ---------- */
async function setCar(id: string) {
  const src = await loadModel(id), color = save.owned[id]?.color ?? 0;
  if (view?.def.id !== id) { view?.dispose(); view = new CarView(carDef(id), src, scene); }
  view.repair(); view.setColor(color);
}
function startRun() {
  const seed = (Math.random() * 1e9) | 0, road = new Road(makeRng(seed));
  sim = new Sim(road, carDef(save.car), save.owned[save.car].up, makeRng(seed + 7), save.runs === 0);
  world.setRoad(road, seed); view.repair(); fx.clear(); revived = counted = false; bonus = banked = 0; recordBefore = save.best;
  shake = 0; stand = 0; acc = 0; pitch = roll = 0; susp.pv = susp.rv = susp.y = susp.yv = 0; chaseReady = false; camYaw = camSide = 0; hintT = 0; hintK = null; crackLevel = 0; drawCracks(); resetInput();
  ui.close(); ui.hud(); mode = 'run';
}
function pause() { if (mode !== 'run') return; mode = 'pause'; resetInput(); ui.pause(); }
/** Засчитывает заезд: монеты, рекорд, счётчик. После продолжения добавляет только разницу. */
function settle() {
  const total = Math.floor(sim.score); save.coins += sim.coins - banked; banked = sim.coins;
  if (!counted) { counted = true; save.runs++; }
  if (total > save.best) { save.best = total; sdk.score(total); }
  store(save);
}
function finish() { mode = 'result'; resetInput(); settle(); showResult(); }
const showResult = () => ui.result({ score: sim.score, best: Math.max(recordBefore, save.best), record: Math.floor(sim.score) > recordBefore, coins: banked + bonus, passes: sim.nearCount, top: sim.maxSpeed * 3.6, canContinue: !revived, canDouble: !bonus });
async function toGarage() { mode = 'garage'; ui.close(); cracks.style.display = 'none'; world.setRoad(garageRoad, 4); traffic.sync([], () => {}); fx.clear(); gIndex = CARS.findIndex((c) => c.id === save.car); await showCar(0); }
let carReq = 0;
async function showCar(step: number) {
  gIndex = (gIndex + step + CARS.length) % CARS.length; const id = CARS[gIndex].id, req = ++carReq;
  ui.garage(gIndex, save);
  try { await loadModel(id); } catch { sdk.warn(); if (req === carReq) ui.toast('loadFail'); return; }
  if (req !== carReq || mode !== 'garage') return;
  await setCar(id); if (save.owned[id]) save.car = id;
}
/** Межстраничная реклама: после заезда, не чаще 1 раза в 3 заезда и не после первого */
async function betweenRuns() { runsSinceAd++; if (save.runs > 1 && runsSinceAd >= 3) { runsSinceAd = 0; await sdk.interstitial(); } }
async function ad(id: string, ok: () => void) { const won = await sdk.rewarded(id); if (won) ok(); else ui.toast('adFail'); }

async function action(a: string) {
  if (adBusy) return; const [k, v] = a.split(':'); sound.click(); adBusy = true;
  try {
    switch (k) {
      case 'pause': pause(); break;
      case 'resume': ui.close(); mode = 'run'; last = performance.now(); break;
      case 'again': await betweenRuns(); await setCar(save.car); startRun(); break;
      case 'garage': if (mode === 'pause') settle(); else if (mode === 'result') await betweenRuns(); await toGarage(); break;
      case 'start': { const id = CARS[gIndex].id; if (!save.owned[id]) break; await setCar(id); save.car = id; store(save); startRun(); break; }
      case 'continue': await ad('continue-run', () => { revived = true; sim.revive(); ui.close(); crackLevel = 2; drawCracks(); mode = 'run'; last = performance.now(); }); break;
      case 'double': await ad('double-coins', () => { bonus = banked; save.coins += bonus; store(save); sound.buy(); showResult(); }); break;
      case 'prev': await showCar(-1); break;
      case 'next': await showCar(1); break;
      case 'color': { const id = CARS[gIndex].id; view.setColor(+v); if (save.owned[id]) { save.owned[id].color = +v; store(save); ui.garage(gIndex, save); } break; }
      case 'up': { const o = save.owned[CARS[gIndex].id], u = v as UpgradeId, c = upgradeCost(o.up[u]); if (o.up[u] >= UPGRADE_MAX) break; if (save.coins < c) { sound.deny(); ui.toast('noCoins'); break; } save.coins -= c; o.up[u]++; store(save); sound.buy(); ui.garage(gIndex, save); break; }
      case 'buy': { const c = CARS[gIndex]; if (save.coins < c.price) { sound.deny(); ui.toast('noCoins'); break; } save.coins -= c.price; save.owned[c.id] = newCar(); save.car = c.id; store(save); sound.buy(); ui.garage(gIndex, save); break; }
      case 'settings': settingsFrom = mode; dialog = 'settings'; ui.settings(save); break;
      case 'credits': dialog = 'credits'; ui.credits(); break;
      case 'back': back(); break;
      case 'q': save.quality = +v; save.autoQ = false; applyQuality(); store(save); ui.settings(save); break;
      case 'cam': save.cam = v === undefined ? (save.cam === 3 ? 1 : 3) : v === '1' ? 3 : 1; chaseReady = false; showCracks(); store(save); if (v !== undefined) ui.settings(save); break;
      case 'pad': save.pad = v === '1' ? 1 : 0; layout(ui.touch); store(save); ui.settings(save); break;
      case 'vib': save.vib = v === '0'; store(save); buzz(30); ui.settings(save); break;
      case 'shake': save.shake = v === '0'; store(save); ui.settings(save); break;
    }
  } catch (e) { console.error(e); sdk.error(); } finally { adBusy = false; }
}
function back() { if (dialog === 'credits') { dialog = 'settings'; ui.settings(save); } else if (dialog === 'settings') { dialog = 'none'; if (settingsFrom === 'pause') ui.pause(); else ui.close(); } }
function escape() { if (dialog !== 'none') back(); else if (mode === 'pause') void action('resume'); }

/* ---------- графика ---------- */
function applyQuality() {
  const q = save.quality;
  renderer.setPixelRatio(Math.min(devicePixelRatio, [0.85, 1.15, 1.5][q]));
  scene.environment = q === 0 ? null : env; renderer.shadowMap.enabled = q > 0; world.quality(q);
  scene.traverse((o) => { const m = (o as THREE.Mesh).material; if (m) for (const x of Array.isArray(m) ? m : [m]) x.needsUpdate = true; });
  if (q === 2 && !post) post = new Post(renderer, scene, camera);
  (scene.fog as THREE.Fog).far = q === 0 ? 255 : 370;
  if (sim && mode !== 'load') world.setRoad(mode === 'garage' ? garageRoad : sim.road, world.seed);
  resize();
}
function resize() {
  const w = innerWidth, h = innerHeight; if (!w || !h) return;
  renderer.setSize(w, h, false); camera.aspect = w / h; const d = Math.min(devicePixelRatio, 2); cracks.width = w * d; cracks.height = h * d;
  post?.size(w, h, renderer.getPixelRatio());
  fx.height(h * renderer.getPixelRatio()); drawCracks();
}
let crackLevel = 0;
const showCracks = () => { cracks.style.display = crackLevel && save.cam === 1 && mode !== 'garage' ? 'block' : 'none'; };
function drawCracks() {
  const c = cracks.getContext('2d')!, w = cracks.width, h = cracks.height; c.clearRect(0, 0, w, h); showCracks();
  const r = makeRng(42), hits = [[0.76, 0.3], [0.2, 0.2], [0.6, 0.12], [0.9, 0.5]], U = Math.min(w, h);
  c.lineCap = 'round';
  for (let i = 0; i < Math.min(crackLevel, 3) + (crackLevel > 2 ? 1 : 0); i++) {
    const [px, py] = hits[i], X = px * w, Y = py * h, n = 11, R = U * (0.16 + i * 0.03), ang = Array.from({ length: n }, (_, k) => ((k + r() * 0.7) / n) * Math.PI * 2), rays = ang.map((a) => { let x = X, y = Y, b = a; const L = R * (0.6 + r() * 0.9), p = [[x, y]]; for (let s = 0; s < 5; s++) { b += (r() - 0.5) * 0.5; x += (Math.cos(b) * L) / 5; y += (Math.sin(b) * L) / 5; p.push([x, y]); } return p; });
    for (const [st, lw, off] of [['rgba(15,20,26,.55)', 2.6, 1.5], ['rgba(240,250,255,.8)', 1.3, 0]] as const) {
      c.strokeStyle = st; c.lineWidth = (lw * U) / 700; c.beginPath();
      for (const p of rays) p.forEach(([x, y], k) => (k ? c.lineTo(x + off, y + off) : c.moveTo(x + off, y + off)));
      for (const ring of [1, 2, 3]) rays.forEach((p, k) => { const q = rays[(k + 1) % n]; if ((k * 7 + ring * 3) % 5 > 1) { c.moveTo(p[ring][0] + off, p[ring][1] + off); c.lineTo(q[ring][0] + off, q[ring][1] + off); } });
      c.stroke();
    }
    const g = c.createRadialGradient(X, Y, 0, X, Y, R * 0.28); g.addColorStop(0, 'rgba(235,245,250,.5)'); g.addColorStop(1, 'rgba(235,245,250,0)'); c.fillStyle = g; c.fillRect(X - R, Y - R, R * 2, R * 2);
  }
}

const garageRoad = new Road(makeRng(4));
const F: Frame = { x: 0, z: 0, h: 0, k: 0 }, F2: Frame = { x: 0, z: 0, h: 0, k: 0 }, vel = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), qRoot = new THREE.Quaternion(), qCam = new THREE.Quaternion(), eul = new THREE.Euler(0, 0, 0, 'YXZ'), right = new THREE.Vector3();
let camYaw = 0, camSide = 0, fov = 70, shake = 0, stand = 0, acc = 0, last = 0, pitch = 0, roll = 0, bump = 0, smokeT = 0;
let hintT = 0, hintK: string | null = null;
const steerView = { v: 0 };
// Подвеска: кузов — груз на пружинах, поэтому кренится с запаздыванием и раскачивается
const susp = { pv: 0, rv: 0, y: 0, yv: 0 };
let chaseReady = false, chaseYaw = 0, chaseDist = 6, chaseD = 0;

/** Ставит модель на дорогу; heading — курс относительно оси */
function place(o: THREE.Object3D, s: number, d: number, yaw: number) { const f = world && sim.road.at(s, F2); o.position.set(f.x + Math.cos(f.h) * d, 0, f.z + Math.sin(f.h) * d); o.rotation.set(0, Math.PI - f.h - yaw, 0); }

function events() {
  for (const e of sim.ev) switch (e.t) {
    case 'near': ui.pop(`${t('near')} +${e.points}`); ui.flash('#fff'); sound.near(e.chain); break;
    case 'hit': {
      sound.hit(e.front); buzz(e.front ? 70 : 35); ui.flash('#ff3a20'); ui.pop(t('hit'), 'r'); shake = Math.max(shake, e.front ? 1 : 0.6); pitch += e.front ? 0.09 : 0.02; roll += e.side * 0.05;
      v1.set(e.side * -0.8, 0.5, e.front ? view.def.half[1] : 0.4).applyMatrix4(view.root.matrixWorld); fx.sparks(v1, vel, 34);
      view.detach(e.from, e.to, vel);
      if (e.to > e.from) { crackLevel = Math.min(e.to, 3); drawCracks(); if (save.runs === 0 && e.from === 0) hint('hintWreck', 2.2); }
      break;
    }
    case 'scrape': sound.scrape(); shake = Math.max(shake, 0.25); v1.set(-e.side * 0.95, 0.3, 1).applyMatrix4(view.root.matrixWorld); fx.sparks(v1, vel, 14); break;
    case 'shift': sound.shift(); susp.pv += 0.12; break;
    case 'nitro': sound.nitro(); buzz(40); ui.flash('#39b8ff'); if (hintK === 'hintNitro') hint(null); break;
    case 'nitroFull': sound.full(); if (save.runs === 0 && sim.time < 25) hint('hintNitro', 4); break;
    case 'driftEnd': if (e.points > 20) ui.pop(`${t('driftPts')} +${e.points}`, 'b'); break;
    case 'dead': for (let i = 0; i < 12; i++) { v1.set(0, 0.8, 1.6).applyMatrix4(view.root.matrixWorld); fx.smoke(v1, vel, true, 1.2); } shake = 1; break;
    case 'over': finish(); break;
  }
  sim.ev.length = 0;
}
function hint(k: Parameters<UI['hint']>[0], sec = 0, arrows = false) { hintK = k; hintT = sec; ui.hint(k, arrows); }
function tutorial() {
  // Стоим и не едем: подсказать про газ. В первый заезд сразу, потом с паузой
  if (sim.v < 1 && !sim.dead) { stand += T.dt; if (stand > (save.runs ? 1.2 : 0.2) && hintK === null) hint(ui.touch ? 'hintGas' : 'hintKeys', 60); } else { if (hintK === 'hintGas' || hintK === 'hintKeys') { if (sim.v > 6) hint(null); } stand = 0; }
  if (save.runs > 0 || revived) return; const q = sim.moving;
  const once = (a: number, b: number) => q >= a && q < b;
  if (once(0.1, 0.13) && ui.touch) hint(save.pad ? 'hintSteer' : 'hintWheel', 2.2, !!save.pad); else if (once(2.15, 2.18)) hint('hintNear', 2.2);
  else { const c = sim.road.nextCurve(sim.s); if (c && !driftShown && sim.s > c.a - 25 && q > 5) { driftShown = true; hint(ui.touch ? 'hintHand' : 'hintDrift', 4.5); } }
}
let driftShown = false;

const gearName = () => (sim.v < -0.1 ? 'R' : sim.v < 0.1 ? 'N' : String(sim.gear));
function drawRun(dt: number, active: boolean) {
  // Экран обновляется чаще или реже физики: рисуем положение на момент кадра, иначе машина дёргается
  const ah = acc, S = sim.s + sim.v * ah, D = clamp(sim.d + sim.vd * ah, -T.edge, T.edge);
  const f = sim.road.at(S, F), slip = sim.slip, def = view.def;
  world.update(sim.s); world.life.update(sim.road, sim.s, active ? dt : 0); world.light(f.x, f.z, f.h);
  place(view.root, S, D, sim.yaw + (sim.yawRate - f.k * sim.v) * ah);
  // Руль и колёса показывают настоящий угол из физики, в заносе это контрруление
  steerView.v += (clamp(sim.wheelAngle * 2.6, -2.4, 2.4) - steerView.v) * Math.min(1, dt * 14);
  view.setSteer(steerView.v, sim.wheelAngle); if (active) view.roll(sim.v * dt, sim.veh.wheelV * dt);
  const inside = save.cam === 1 ? 0.55 : 1, st = Math.min(dt, 0.05);
  susp.pv += ((clamp(-sim.longAcc * 0.0056, -0.05, 0.062) - pitch) * 90 - susp.pv * 9) * st; pitch += susp.pv * st;
  susp.rv += ((clamp(-sim.latAcc * 0.0082, -0.1, 0.1) - roll) * 80 - susp.rv * 7) * st; roll += susp.rv * st;
  bump += dt * sim.v; const road = Math.sin(bump * 0.9) * 0.5 + Math.sin(bump * 2.3) * 0.3 + Math.sin(bump * 0.21) * 0.6;
  susp.yv += ((road * 0.009 - susp.y) * 160 - susp.yv * 11) * st; susp.y += susp.yv * st;
  view.chassis.rotation.set(pitch * inside, 0, roll * inside); view.chassis.position.y = susp.y;
  view.root.updateMatrixWorld(true);
  const h = f.h + sim.course; vel.set(Math.sin(h) * sim.v, 0, -Math.cos(h) * sim.v); right.set(Math.cos(h + slip), 0, Math.sin(h + slip));
  view.update(active ? dt : 0, vel);
  // Дым и следы
  const sliding = !sim.dead && sim.rearSlide > 0.12; smokeT += active ? dt : 0;
  for (const i of [0, 1]) { v1.set(i ? 0.72 : -0.72, 0.1, -def.half[1] * 0.56).applyMatrix4(view.root.matrixWorld); fx.mark(i, v1, right, sliding); if (sliding && smokeT > 0.028) for (let q = 0; q < 5; q++) fx.tyre(v1, v2.copy(vel).multiplyScalar(0.22), clamp(Math.max(Math.abs(slip) / 0.6, sim.rearSlide * 0.7), 0.25, 1)); }
  if (sim.stage >= 3 && smokeT > 0.03) { v1.set((Math.random() - 0.5) * 0.7, 0.85, def.half[1] * 0.62).applyMatrix4(view.root.matrixWorld); fx.smoke(v1, v2.copy(vel).multiplyScalar(0.8), true, save.cam === 1 ? 0.32 : 0.5); if (Math.random() < 0.12) fx.sparks(v1, vel, 3); }
  if (smokeT > 0.03) smokeT = 0;
  // Трафик и свечение огней
  fx.glows.length = 0;
  traffic.sync(sim.traffic, (o: Traffic, v) => {
    place(v.root, o.s + o.v * ah, o.d, o.yaw); if (active) for (const w of v.wheels) w.rotation.x += (o.v * dt) / 0.32;
    if (save.quality > 0 && o.s > sim.s - 8 && o.s < sim.s + 220) { const b = o.lit; v.root.updateMatrixWorld(); for (const x of [-0.7, 0.7]) { v1.set(x, o.def.h * 0.52, -o.def.half[1] - 0.04).applyMatrix4(v.root.matrixWorld); fx.glows.push({ x: v1.x, y: v1.y, z: v1.z, size: b ? 1.5 : 0.7, r: 1, g: 0.1, b: 0.05, a: b ? 1 : 0.5 }); } }
  });
  if (save.quality > 0 && save.cam === 3) for (const x of [-0.62, 0.62]) { v1.set(x, 0.62, def.half[1]).applyMatrix4(view.root.matrixWorld); fx.glows.push({ x: v1.x, y: v1.y, z: v1.z, size: 1.1, r: 1, g: 0.95, b: 0.8, a: 0.7 }); }

  // Камера
  shake = Math.max(0, shake - dt * 1.9); const sh = save.shake ? shake * shake : 0;
  if (save.quality > 0 && save.cam === 3) for (const x of [-0.6, 0.6]) { const b = sim.brake > 0; v1.set(x, 0.68, -def.half[1] - 0.03).applyMatrix4(view.root.matrixWorld); fx.glows.push({ x: v1.x, y: v1.y, z: v1.z, size: b ? 1.1 : 0.55, r: 1, g: 0.1, b: 0.05, a: b ? 0.9 : 0.45 }); }
  if (sim.nitroT > 0 && save.cam === 3) for (const x of [-0.45, 0.45]) for (let i = 0; i < 3; i++) { v1.set(x, 0.3, -def.half[1] - 0.15 - i * 0.28).applyMatrix4(view.root.matrixWorld); fx.glows.push({ x: v1.x, y: v1.y, z: v1.z, size: (0.75 - i * 0.18) * (0.8 + Math.random() * 0.4), r: 0.35, g: 0.65, b: 1, a: 1 }); }
  document.body.classList.toggle('cabin', save.cam === 1 && !!def.cabin);
  if (save.cam === 3) { chase(dt, f.h, slip, sh, D); return; }
  view.setInside(true); view.drive({ kmh: sim.v * 3.6, rpm: sim.rpm, gear: gearName(), nitro: sim.nitroT > 0 ? sim.nitroT / sim.nitroDur : sim.nitro, nitroOn: sim.nitroT > 0, damage: 1 - sim.durability / 100, brake: sim.brake > 0.05, hand: sim.veh.hand > 0 || sim.drifting, steer: steerView.v }, dt);
  // Голова частично смотрит по ходу движения, а не туда, куда развернуло кузов
  camYaw += (-slip * 0.62 - sim.course * 0.45 + clamp(f.k * 22, -0.12, 0.12) - camYaw) * Math.min(1, dt * 9);
  camSide += (clamp(-sim.latAcc * 0.002, -0.05, 0.05) - camSide) * Math.min(1, dt * 5);
  const portrait = clamp((1.15 - camera.aspect) / 0.5, 0, 1), sp = clamp((sim.v - 28) / 33, 0, 1), nit = sim.nitroT > 0 ? 1 : 0;
  // В портрете камера ближе к центру и выше, чтобы дорога занимала большую часть кадра
  const [ex, ey, ez] = def.eye; v1.set(lerp(ex, ex * 0.55, portrait) - camSide, ey + portrait * 0.02, lerp(ez + (def.cabin ? 0 : clamp(slip, 0, 0.6) * 0.65), def.pz, portrait) - nit * 0.05);
  v1.applyMatrix4(view.chassis.matrixWorld); camera.position.copy(v1); if (sh) camera.position.y += Math.sin(performance.now() * 0.09) * 0.035 * sh;
  view.chassis.getWorldQuaternion(qRoot); eul.set(-def.pitch - (def.cabin ? portrait * 0.1 : 0) + (sh ? Math.sin(performance.now() * 0.071) * 0.03 * sh : 0), Math.PI - camYaw, (sh ? Math.sin(performance.now() * 0.057) * 0.035 * sh : 0) + slip * 0.1); camera.quaternion.copy(qRoot).multiply(qCam.setFromEuler(eul));
  const want = lerp(64, 88, portrait) + sp * 7 + nit * 11; fov += (want - fov) * Math.min(1, dt * 5); camera.fov = fov; camera.updateProjectionMatrix();
  // Сдвиг кадра: горизонт выше центра экрана, приборная панель внизу
  camera.projectionMatrix.elements[9] = lerp(-0.02, -0.1, portrait); camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}
/** Камера сзади: держится направления движения, а не кузова, поэтому в заносе машину видно боком */
function chase(dt: number, h: number, slip: number, sh: number, d: number) {
  view.setInside(false); const portrait = clamp((1.15 - camera.aspect) / 0.5, 0, 1), nit = sim.nitroT > 0 ? 1 : 0, sp = clamp((sim.v - 28) / 33, 0, 1), half = view.def.half[1];
  const yaw = h + sim.course * 0.45 + slip * 0.12, dist = half + lerp(3.7, 6.2, portrait) + sp * 0.5 + nit * 0.9;
  if (!chaseReady) { chaseReady = true; chaseYaw = yaw; chaseDist = dist; chaseD = d; fov = 60; }
  chaseD += (d - chaseD) * Math.min(1, dt * 7); const lag = clamp(chaseD - d, -1.3, 1.3), lx = Math.cos(h) * lag, lz = Math.sin(h) * lag; // машина в кадре смещается раньше камеры
  chaseYaw += (yaw - chaseYaw) * Math.min(1, dt * 7); chaseDist += (dist - chaseDist) * Math.min(1, dt * 3);
  const p = view.root.position, sx = Math.sin(chaseYaw), sz = -Math.cos(chaseYaw), n = performance.now();
  // Цель чуть впереди машины; при повороте кузов смещается в кадре
  camera.position.set(p.x + lx - sx * chaseDist, lerp(1.95, 2.9, portrait) + susp.y * 0.5 + Math.sin(n * 0.09) * 0.07 * sh, p.z + lz - sz * chaseDist); camera.up.set(Math.cos(chaseYaw) * roll * 0.25, 1, Math.sin(chaseYaw) * roll * 0.25);
  camera.lookAt(p.x + lx + sx * 5, lerp(0.95, 0.7, portrait) + Math.sin(n * 0.07) * 0.06 * sh, p.z + lz + sz * 5); camera.up.set(0, 1, 0);
  const want = lerp(58, 72, portrait) + sp * 8 + nit * 11; fov += (want - fov) * Math.min(1, dt * 5); camera.fov = fov; camera.updateProjectionMatrix();
}
let orbit = 0.7;
function drawGarage(dt: number) {
  orbit += dt * 0.12; world.update(60); world.life.update(garageRoad, 60, dt); const f = garageRoad.at(60, F); world.light(f.x, f.z, f.h);
  view.root.position.set(f.x, 0, f.z); view.root.rotation.set(0, Math.PI, 0); view.chassis.rotation.set(0, 0, 0); view.chassis.position.y = 0; view.setInside(false); view.setSteer(0.7, 0.3); view.update(dt, vel.set(0, 0, 0)); fx.glows.length = 0;
  const p = camera.aspect < 1, a = Math.PI + Math.sin(orbit) * 0.75, r = p ? 8.6 : 6.4; camera.position.set(f.x + Math.sin(a) * r, 1.75, f.z + Math.cos(a) * r); camera.fov = p ? 50 : 42; camera.lookAt(f.x, 0.6, f.z); camera.updateProjectionMatrix();
  camera.projectionMatrix.elements[8] = p ? 0 : -0.26; camera.projectionMatrix.elements[9] = p ? 0.28 : 0.02; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}

/* ---------- цикл ---------- */
let slowT = 0;
function autoQuality(dt: number) { // на слабом устройстве качество снижается само, пока игрок не выбрал его вручную
  if (!save.autoQ || save.quality === 0 || document.hidden || !document.hasFocus()) return; // окну без фокуса браузер сам режет частоту, это не слабое устройство
  slowT = clamp(slowT + (dt > (save.quality === 2 ? 1 / 48 : 1 / 36) ? dt : -dt * 2), 0, 9);
  if (slowT > 2.5) { slowT = 0; save.quality--; applyQuality(); }
}
/** Какие кнопки подсветить */
const lit = () => [sim.gas > 0 && 'gas', sim.brake > 0 && 'brake', (held1('drift') || latch.has('drift') || keys.has('Space')) && 'drift', (sim.nitroT > 0 || held1('nitro')) && 'nitro', wheel.id >= 0 && 'wheel', held1('left') && 'left', held1('right') && 'right'].filter(Boolean).join(' ');
function frame(now: number) {
  requestAnimationFrame(frame);
  if (held || !view) { last = now; return; }
  // Кадр раз в четверть секунды и реже — это фоновая вкладка, а не слабое устройство
  if (mode === 'run' && now - last < 250) autoQuality((now - last) / 1000);
  tick(now, true);
}
function tick(now: number, draw: boolean) {
  const real = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
  if (mode === 'run') {
    acc += real;
    while (acc >= T.dt && mode === 'run') { acc -= T.dt; sim.step(readInput()); events(); }
    if ((mode as Mode) === 'run') { tutorial(); if (hintT > 0 && (hintT -= real) <= 0) hint(null); }
    ui.update({ score: sim.score, mult: sim.mult, chain: sim.chain, durability: sim.durability, nitro: sim.nitroT > 0 ? sim.nitroT / sim.nitroDur : sim.nitro, nitroOn: sim.nitroT > 0, kmh: sim.v * 3.6, gear: gearName(), on: lit(), wheel: wheel.angle || clamp(steerView.v, -1, 1) * 0.6 });
  }
  const active = mode === 'run', dt = active ? real : 0;
  if (mode === 'garage') drawGarage(real); else if (mode !== 'load') drawRun(active ? real : 0, active);
  fx.update(dt, active ? clamp((sim.nitroT > 0 ? 1 : 0) + clamp((sim.v - 48) / 60, 0, 0.3), 0, 1) : 0, sim.v, save.quality > 0);
  sound.drive(active, sim.rpm, sim.gas, Math.abs(sim.v) * 3.6, Math.min(1, Math.max(sim.rearSlide * 0.9, sim.frontSlide)), sim.nitroT > 0 ? 1 : 0);
  if (draw) { if (save.cam === 1 && mode !== 'garage' && view.cabin) view.cabin.reflect(renderer, scene, view.root, save.quality > 0);
    if (save.quality === 2 && post) post.render(real, mode === 'run' ? clamp((sim.v - 40) / 70, 0, 0.35) + (sim.nitroT > 0 ? 0.65 : 0) : 0); else renderer.render(scene, camera); }
}

async function boot() {
  const [raw, lang] = await Promise.all([sdk.load(), sdk.language()]);
  save = parse(raw); if (!inYT && giveGift(save)) store(save); // на YouTube экономика обычная
  if (save.autoQ && save.quality < 2) save.quality++; // сниженное автоматически качество каждый запуск пробует подняться на ступень
  ui.layout(!fine.matches, !!save.pad); setLang(lang); document.title = lang.startsWith('ru') ? 'Разваливайся и гони' : 'Smash & Dash'; ui.loading();
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch { ui.fatal('glErr'); sdk.error(); return; }
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12; renderer.shadowMap.type = THREE.PCFShadowMap;
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (mode === 'run') pause(); });
  const sky = makeSky(renderer); env = sky.env; scene.background = sky.background; scene.environment = env; scene.add(camera);
  world = new World(scene); fx = new Fx(scene, camera); traffic = new TrafficView(scene);
  world.setRoad(garageRoad, 4); resize(); addEventListener('resize', resize);
  sdk.lifecycle(() => { held = true; sound.hold(true); if (mode === 'run') pause(); }, () => { held = false; sound.hold(false); last = performance.now(); });
  sdk.audio((on) => sound.setEnabled(on));
  renderer.setClearColor(0x10121a); camera.lookAt(0, 0.3, -1); renderer.render(scene, camera); sdk.firstFrame();
  // Для старта нужны одна машина и три вида трафика, остальное догружается в фоне
  await Promise.all([setCar(save.car), traffic.load(['sedan', 'minivan', 'pickup'])]);
  startRun(); applyQuality(); drawRun(0.016, false); renderer.compile(scene, camera); last = performance.now(); requestAnimationFrame(frame); sdk.ready();
  void traffic.load(['hatchback', 'wagon', 'suv']).then(() => Promise.all(CARS.map((c) => loadModel(c.id)))).catch(() => sdk.warn());
}
if (import.meta.env.DEV) Object.assign(window, { G: { get sim() { return sim; }, get view() { return view; }, get save() { return save; }, get mode() { return mode; }, get r() { return renderer; }, camera, scene, get world() { return world; }, action, play: (sec: number, stop?: () => boolean) => { for (let i = 0; i < sec * 60; i++) { tick(last + 1000 / 60, false); if (stop?.()) break; } tick(last + 1, true); last = performance.now(); }, keys } });
boot().catch((e) => { console.error(e); sdk.error(); ui.fatal('glErr'); });
