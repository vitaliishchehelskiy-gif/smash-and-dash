import * as THREE from 'three';
import './style.css';
import { CARS, DRIVE_MAX, PRESETS, T, UPGRADE_MAX, upgradeCost, type UpgradeId } from './config.ts';
import { inYT, PG, sdk } from './sdk.ts';
import { clock, lang as language, num, setLang, t } from './i18n.ts';
import { bought, cat, CATS, cleanPlate, type Cat } from './parts.ts';
import { newCar, parse, restart, store, type Save, type Sum } from './save.ts';
import { award, goalRows, nextCar } from './unlock.ts';
import { clamp, lerp, makeRng } from './rng.ts';
import type { Frame, Road } from './road.ts';
import { makeRoad } from './circuit.ts';
import { Sim, type Input, type Touch, type Traffic } from './sim.ts';
import { grassMap } from './surface.ts';
import { woods } from './trees.ts';
import { makeSky, World } from './world.ts';
import { photosReady, skyReady } from './tex.ts';
import { airCube, shineCube, skyBox } from './air.ts';
import { guess, sharpen, tier } from './tier.ts';
import { carDef, CarView, glowColor, loadModel, loadRim, TrafficView } from './cars.ts';
import { Fx } from './fx.ts';
import { shine } from './lamps.ts';
import { Sound } from './audio.ts';
import { UI, type TaskRow } from './ui.ts';
import { label, met, onTrack, part, payOf, refill, type Task } from './tasks.ts';
import { giftOf, giftTaken } from './offers.ts';
import { pedal, TouchWheel } from './controls.ts';
import { Post } from './post.ts';
import { backward, develop, lens, LOOKS, Shot } from './photo.ts';
import { fit } from './fit.ts';

type Mode = 'load' | 'run' | 'pause' | 'result' | 'garage';
const $ = <E extends HTMLElement>(id: string) => document.getElementById(id) as E;
const canvas = $<HTMLCanvasElement>('view'), cracks = $<HTMLCanvasElement>('cracks');

let save: Save = parse('');
let mode: Mode = 'load', held = false; // held — YouTube попросил остановиться
let sim: Sim, view: CarView;
let gIndex = 0, revived = false, counted = false, bonus = 0, banked = 0, runsSinceAd = 0, adBusy = false, settingsFrom: Mode = 'garage', dialog: 'none' | 'settings' | 'credits' | 'maps' | 'wipe' | 'short' | 'photo' | 'shot' = 'none';
/** Чужая машина на один заезд, взятая за рекламу; пусто — едем на своей */
let ride = '';
let recordBefore = 0;
/** Задания этого заезда; выполненное остаётся в списке до конца, в сохранении его уже сменило новое */
let runTasks: { task: Task; done: boolean }[] = [];
const rows = (live: boolean): TaskRow[] => (live ? runTasks : save.tasks.map((task) => ({ task, done: false }))).map((r) => ({ text: label(r.task, language() === 'ru'), pay: payOf(r.task), k: live ? part(r.task, sim) : 0, done: r.done }));
function checkTasks() {
  runTasks.forEach((r, i) => { if (r.done || !met(r.task, sim)) return; r.done = true; const pay = payOf(r.task); save.coins += pay; save.done++; save.tasks = save.tasks.filter((x) => x.k !== r.task.k); store(save); sound.task(); buzz(40); ui.task(i, label(r.task, language() === 'ru'), pay); });
}
const newTasks = () => { save.tasks = refill(save.tasks, save.done, save.done === 0); };

const sound = new Sound();
const ui = new UI($('ui'), action);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(70, 1, 0.06, 900);
let renderer: THREE.WebGLRenderer, world: World, fx: Fx, traffic: TrafficView, post: Post | null = null;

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
/** Стрелки или баранка */
const arrows = () => save.pad !== 2;
/** Раскладка: на телефоне стрелки и педали, на компьютере кнопки с клавишами. Ноутбук с сенсором переключается сам */
const desk = () => !(sdk.touch() ?? !fine.matches);
function layout(touch: boolean) { if (ui.touch === touch && ui.arrows === arrows()) return; ui.layout(touch, arrows()); if (mode === 'run' || mode === 'pause') { ui.hud(rows(true)); const k = hintK; if (k) ui.hint(k as Parameters<UI['hint']>[0]); } }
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
// Гараж и тюнинг: машину крутят пальцем или мышью, щипок и колёсико приближают, двойной щелчок возвращает вид
const spin = { yaw: 0, pitch: 0, zoom: 1, vy: 0, on: false, key: '' }, grips = new Map<number, [number, number]>();
const unspin = () => { spin.yaw = spin.pitch = spin.vy = 0; spin.zoom = 1; spin.on = false; };
const zoomBy = (k: number) => { spin.zoom = clamp(spin.zoom * k, 0.5, 1.5); spin.on = true; }, gap = () => { const [a, b] = [...grips.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
// Фоторежим: те же движения, но камера ходит свободно; двумя пальцами или правой кнопкой мыши кадр ещё и сдвигается
const orbits = () => (mode === 'garage' && dialog === 'none') || dialog === 'photo';
canvas.addEventListener('pointerdown', (e) => { if (!orbits() || (e.button && dialog !== 'photo') || grips.size > 1) return; (document.activeElement as HTMLElement | null)?.blur?.(); grips.set(e.pointerId, [e.clientX, e.clientY]); spin.vy = 0; });
canvas.addEventListener('pointermove', (e) => {
  const g = grips.get(e.pointerId); if (!g || !orbits()) return; const two = grips.size > 1, was = two ? gap() : 0, k = 4.2 / Math.min(innerWidth, innerHeight) / grips.size, dx = (e.clientX - g[0]) * k, dy = (e.clientY - g[1]) * k; g[0] = e.clientX; g[1] = e.clientY;
  if (dialog === 'photo') { if (dx || dy) document.body.classList.add('spun'); if (two || e.buttons & 2) { shot.slide(dx, dy); if (two) shot.zoom(was / Math.max(20, gap())); } else shot.turn(dx, dy); return; }
  spin.yaw -= dx; spin.pitch += dy; spin.vy = spin.vy * 0.6 - dx * 0.4; if (dx || dy) { spin.on = true; document.body.classList.add('spun'); } if (two) zoomBy(was / Math.max(20, gap()));
});
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) canvas.addEventListener(n, (e) => { grips.delete(e.pointerId); });
canvas.addEventListener('wheel', (e) => { if (!orbits()) return; e.preventDefault(); const k = Math.exp(clamp(e.deltaY, -120, 120) * 0.0012); if (dialog === 'photo') shot.zoom(k); else zoomBy(k); }, { passive: false });
canvas.addEventListener('dblclick', () => { if (dialog === 'photo') shot.open(camera.aspect < 1); else if (mode === 'garage') unspin(); });
addEventListener('pointerdown', () => sound.unlock(), true);
for (const n of ['contextmenu', 'gesturestart', 'selectstart']) document.addEventListener(n, (e) => { if (!(e.target instanceof HTMLImageElement)) e.preventDefault(); }); // готовый снимок можно сохранить и долгим нажатием
document.addEventListener('touchmove', (e) => { if (!(e.target as HTMLElement).closest?.('.dlg,.scroll')) e.preventDefault(); }, { passive: false });
addEventListener('keydown', (e) => {
  if (held) return; // площадка попросила паузу
  if (e.target instanceof HTMLInputElement) { if (e.code === 'Enter' || (!PG && e.code === 'Escape')) e.target.blur(); return; } // печатают номер
  if (!PG && e.code === 'Escape') { if (!e.repeat) escape(); return; } // без preventDefault: Esc нужен YouTube; в Playgama он занят выходом из полного экрана
  if (/^(Arrow|Space)/.test(e.code) && mode === 'run') e.preventDefault();
  sound.unlock(); keys.add(e.code); if (desk() && !e.repeat && /^(Key[WASD]|Arrow|Space|Shift)/.test(e.code)) layout(false);
  if (e.repeat) return;
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') nitroTap = true;
  if (e.code === 'KeyC' && mode === 'run') void action('cam');
  if (e.code === 'KeyP') { if (mode === 'run') pause(); else if (mode === 'pause' && dialog === 'none') action('resume'); }
  if (mode === 'garage' && dialog === 'none' && tune === null) { if (e.code === 'ArrowLeft') action('prev'); if (e.code === 'ArrowRight') action('next'); }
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
  const src = await loadModel(id), own = save.owned[id] ?? newCar(), rim = own.tune.t.rim ? await loadRim(own.tune.t.rim).catch(() => null) : null;
  if (view?.def.id !== id || view.src !== src || (view.cabin && view.sparse !== save.quality < 1)) { view?.dispose(); view = new CarView(carDef(id), src, scene); }
  view.repair(); view.tune(own.tune, own.color, rim);
}
/** Тюнинг: null — закрыт, '' — список разделов, иначе открытый раздел; tryId — что сейчас примеряют */
let tune: Cat | '' | null = null, tryId = '';
const mine = () => save.owned[CARS[gIndex].id];
const has = (c: Cat, id: string) => !id || save.parts.includes(bought(c, id, CARS[gIndex].id));
/** Ставит товар на машину: купленный остаётся, остальное только примеряется */
async function fitItem(id: string) {
  const car = CARS[gIndex].id, own = mine(), c = tune; if (!own || !c) return; tryId = id; const s = { ...own.tune, t: { ...own.tune.t, [c]: id } };
  if (has(c, id)) { if (id) own.tune.t[c] = id; else delete own.tune.t[c]; store(save); } ui.tab(car, save, c, id);
  let rim = view.rim; if (c === 'rim') { rim = null; if (id) try { rim = await loadRim(id); } catch { sdk.warn(); ui.toast('rimFail'); return; } }
  if (tune === c && tryId === id && mode === 'garage' && view.def.id === car) view.tune(s, own.color, rim);
}
async function openTab(c: Cat) { await toMenu(); tune = c; const id = mine().tune.t[c] ?? ''; if (c === 'plate') { ui.plate(save, view.def.id, setPlate); return; } await fitItem(id); }
/** Возврат к списку разделов: непокупленная примерка снимается */
async function toMenu() { setting = false; tune = ''; tryId = ''; fx.clear(); await setCar(CARS[gIndex].id); ui.tuning(CARS[gIndex].id, save); }
function setPlate(text: string) { const o = mine(); if (!o || tune !== 'plate') return; o.tune.plate = cleanPlate(text).trim(); store(save); view.tune(o.tune, o.color, view.rim); }
function startRun() {
  const seed = (Math.random() * 1e9) | 0, road = makeRoad(makeRng(seed), save.map), id = ride || save.car, own = save.owned[id] ?? newCar();
  sim = new Sim(road, carDef(id), own.up, makeRng(seed + 7), save.runs === 0, own.set); newTasks(); runTasks = save.tasks.filter((x) => !road.lap || onTrack(x)).map((task) => ({ task, done: false })); sound.engine(id);
  world.setRoad(road, seed); view.repair(); view.ready(); fx.clear(); revived = counted = false; bonus = banked = 0; recordBefore = save.best; sumWas = { ...save.sum }; won = [];
  shake = 0; stand = 0; acc = 0; pitch = roll = heave = 0; sim.veh.susp.rough = ROUGH[save.map] ?? 0.004; chaseReady = false; camYaw = camSide = 0; hintT = 0; hintK = null; crackLevel = 0; drawCracks(); resetInput();
  ui.close(); ui.hud(rows(true)); mode = 'run'; sound.play('race'); sdk.level('started');
}
const loud = () => save.snd || save.mus, showPause = () => ui.pause(rows(true), loud());
function pause() { if (mode !== 'run') return; mode = 'pause'; resetInput(); showPause(); sdk.level('paused'); }
/** Сделано до заезда: заезд может засчитаться дважды, если его продолжили. won — машины, открытые в нём */
let sumWas: Sum = { near: 0, slide: 0, flee: 0 }, won: string[] = [];
/** Засчитывает заезд: монеты, рекорд, счётчик. После продолжения добавляет только разницу. ended — заезд кончился, а не прерван площадкой */
function settle(ended = true) {
  const total = Math.floor(sim.score); save.coins += sim.coins - banked; banked = sim.coins;
  if (ended && !counted) { counted = true; save.runs++; }
  const w = sumWas; save.sum = { near: w.near + sim.nearCount, slide: w.slide + Math.floor(sim.stat.slide), flee: w.flee + sim.police.escaped }; const got = award(save); if (got.length) { won.push(...got); sound.buy(); sdk.joy(); }
  if (total > save.best) { save.best = total; sdk.score(total); }
  store(save);
}
function finish() { mode = 'result'; resetInput(); hint(null); settle(); adSeen = false; ui.spin(); showResult(); sdk.level('failed'); if (Math.floor(sim.score) > recordBefore) sdk.joy(); }
const showResult = () => ui.result({ score: sim.score, best: Math.max(recordBefore, save.best), record: Math.floor(sim.score) > recordBefore, coins: banked + bonus, passes: sim.nearCount, top: sim.maxSpeed * 3.6, canContinue: !revived, canMult: !bonus, ride, busted: sim.busted, tasks: rows(true), won, next: ride && !save.owned[ride] ? ride : nextCar(save), goals: goalRows(ride && !save.owned[ride] ? ride : nextCar(save), save) });
async function toGarage() { sound.play('garage'); const shown = ride; ride = ''; newTasks(); store(save); mode = 'garage'; tune = null; ui.close(); cracks.style.display = 'none'; world.setRoad(garageRoad, 4); traffic.sync([], () => {}); fx.clear(); const id = won.at(-1); if (id) { save.car = id; ui.toast('newCar', ': ' + carDef(id).name[language()]); } won = []; gIndex = CARS.findIndex((c) => c.id === (id || shown || save.car)); await showCar(0); }
/** Открыта страница «Настройка» */
let setting = false;
let carReq = 0;
async function showCar(step: number) {
  gIndex = (gIndex + step + CARS.length) % CARS.length; const id = CARS[gIndex].id, req = ++carReq;
  ui.garage(gIndex, save, rows(false));
  try { await loadModel(id); } catch { sdk.warn(); if (req === carReq) ui.toast('loadFail'); return; }
  if (req !== carReq || mode !== 'garage') return;
  await setCar(id); if (save.owned[id]) save.car = id;
}
/** Межстраничная реклама: после заезда, не чаще 1 раза в 3 заезда и не после первого. В Playgama паузы между роликами считает сама площадка, поэтому там спрашиваем каждый раз, кроме экрана, где только что смотрели ролик за награду */
let adSeen = false;
async function betweenRuns() { if (PG) { if (save.runs > 1 && !adSeen) await sdk.interstitial(); adSeen = false; return; } runsSinceAd++; if (save.runs > 1 && runsSinceAd >= 3) { runsSinceAd = 0; await sdk.interstitial(); } }
async function ad(id: string, ok: () => void) { const won = await sdk.rewarded(id); if (!won) return ui.toast('adFail'); runsSinceAd = 0; adSeen = true; ok(); } // после ролика за награду обычная реклама подождёт
/** Рисует гараж или открытую страницу тюнинга заново: изменились монеты */
async function redraw() { if (setting) ui.setup(CARS[gIndex].id, save); else if (tune === 'plate') ui.plate(save, view.def.id, setPlate); else if (tune) await fitItem(tryId); else if (tune === '') ui.tuning(CARS[gIndex].id, save); else ui.garage(gIndex, save, rows(false)); }
/** Не хватает монет: вместо отказа предлагает подарок, а у закрытой машины — и поездку. need — цена */
let need = 0;
function shortOf(price: number) { need = price; sound.deny(); const car = CARS[gIndex], more = price - save.coins, free = tune === null && !save.owned[car.id] ? car.id : ''; if (!ui.ads || (!giftOf(save.gift).pay && !free)) { ui.toast('noCoins'); return; } dialog = 'short'; ui.short(more, save, free); }

async function action(a: string) {
  if (adBusy || held) return; const [k, v] = a.split(':'); sound.click(); adBusy = true;
  try {
    switch (k) {
      case 'pause': pause(); break;
      case 'resume': ui.close(); mode = 'run'; last = performance.now(); sdk.level('resumed'); break;
      case 'again': await betweenRuns(); ride = ''; await setCar(save.car); startRun(); break;
      case 'garage': if (mode === 'pause') { settle(); adSeen = false; if (PG) await betweenRuns(); } else if (mode === 'result') await betweenRuns(); await toGarage(); break;
      case 'start': { if (dialog === 'maps') back(); const id = CARS[gIndex].id; if (!save.owned[id]) break; ride = ''; await setCar(id); save.car = id; store(save); startRun(); break; }
      case 'continue': await ad('continue-run', () => { revived = true; sim.revive(); ui.close(); crackLevel = 2; drawCracks(); mode = 'run'; last = performance.now(); sdk.level('started'); }); break;
      case 'mult': { const k = ui.stop(); if (bonus || k < 2) break; await ad('multiply-coins', () => { bonus = banked * (k - 1); save.coins += bonus; store(save); sound.buy(); showResult(); }); break; }
      case 'gift': { const g = giftOf(save.gift); if (mode !== 'garage' || !g.pay) break; let got = false; await ad('daily-gift', () => { got = true; save.gift = giftTaken(save.gift); save.coins += g.pay; store(save); sound.buy(); ui.toast('gotCoins', ': ' + num(g.pay)); }); if (!got) break; await redraw(); if (dialog === 'short') { if (save.coins >= need) back(); else shortOf(need); } break; }
      case 'ride': { const id = CARS[gIndex].id; if (mode !== 'garage' || save.owned[id]) break; await ad('test-drive', () => { ride = id; }); if (!ride) break; if (dialog === 'short') back(); await setCar(id); startRun(); break; }
      case 'prev': await showCar(-1); break;
      case 'next': await showCar(1); break;
      case 'color': { const id = CARS[gIndex].id, o = save.owned[id]; if (!o) { view.setColor(+v); break; } o.color = +v; store(save); if (tune !== null) await fitItem(tryId); else { view.tune(o.tune, o.color, view.rim); ui.garage(gIndex, save, rows(false)); } break; }
      case 'up': { const o = save.owned[CARS[gIndex].id], u = v as UpgradeId, c = upgradeCost(o.up[u]); if (o.up[u] >= UPGRADE_MAX) break; if (save.coins < c) { shortOf(c); break; } save.coins -= c; o.up[u]++; store(save); sound.buy(); ui.garage(gIndex, save, rows(false)); break; }
      case 'buy': { const c = CARS[gIndex]; if (save.coins < c.price) { shortOf(c.price); break; } save.coins -= c.price; save.owned[c.id] = newCar(); save.car = c.id; store(save); sound.buy(); ui.garage(gIndex, save, rows(false)); if (!nextCar(save)) ui.toast('allCars'); break; }
      case 'map': save.map = v === '1' ? 1 : v === '2' ? 2 : v === '3' ? 3 : 0; store(save); ui.maps(save, !!save.owned[CARS[gIndex].id]); break; // сама карта строится, когда выбор закрыт
      case 'maps': if (mode === 'garage' && tune === null) { dialog = 'maps'; mapWas = save.map; ui.maps(save, !!save.owned[CARS[gIndex].id]); } break;
      case 'tune': if (mine()) await toMenu(); break;
      case 'setup': if (tune === '' && mine()) { setting = true; ui.setup(CARS[gIndex].id, save); } break;
      case 'preset': case 'knob': case 'tyre': {
        const o = mine(); if (!setting || !o) break; if (k === 'preset') { const p = PRESETS[v as keyof typeof PRESETS]; if (p) o.set = { ...p }; } else if (k === 'tyre') o.set.tyre = clamp(+v, 0, 2); else { const n = v.slice(0, -1) as 'lock' | 'susp'; if (n === 'lock' || n === 'susp') o.set[n] = clamp(o.set[n] + (v.endsWith('+') ? 1 : -1), 0, DRIVE_MAX[n]); }
        store(save); ui.setup(CARS[gIndex].id, save); break;
      }
      case 'tab': if (tune === '' && CATS.some((c) => c.id === v)) await openTab(v as Cat); break;
      case 'item': if (tune) void fitItem(v ?? ''); break; // диски догружаются в фоне, «Купить» работает сразу
      case 'itemcolor': { const o = mine(); if (!tune || !o) break; o.tune.c[tune] = +v; store(save); await fitItem(tryId); break; }
      case 'itembuy': { const r = tune ? cat(tune).items.find((x) => x.id === tryId) : null; if (!tune || !r || has(tune, r.id)) break; if (save.coins < r.price) { shortOf(r.price); break; } save.coins -= r.price; save.parts.push(bought(tune, r.id, CARS[gIndex].id)); sound.buy(); void fitItem(r.id); break; }
      case 'platereset': setPlate(''); ui.plate(save, view.def.id, setPlate); break;
      case 'tuneback': if (tune || setting) await toMenu(); else { tune = null; ui.garage(gIndex, save, rows(false)); } break;
      case 'settings': settingsFrom = mode; dialog = 'settings'; openSettings(); break;
      case 'wipe': if (settingsFrom === 'garage') { dialog = 'wipe'; ui.wipe(); } break;
      case 'wipeyes': if (dialog !== 'wipe') break; dialog = 'none'; save = restart(save); won = []; driftShown = false; store(save); await toGarage(); break;
      case 'photo': openPhoto(); break;
      case 'look': if (dialog === 'photo') { shot.look = clamp(+v | 0, 0, LOOKS.length - 1); showPhoto(); } break;
      case 'dof': if (dialog === 'photo') { shot.dof = !shot.dof; showPhoto(); } break;
      case 'snap': snap(); break;
      case 'savepic': if (FILES) savePic(); break;
      case 'share': if (FILES && pic) void navigator.share({ files: [pic] }).catch(() => { /* игрок передумал */ }); break;
      case 'credits': dialog = 'credits'; ui.credits(); break;
      case 'back': back(); break;
      case 'q': save.quality = +v - 1; save.autoQ = false; applyQuality(); store(save); openSettings(); break;
      case 'cam': save.cam = v === undefined ? (save.cam === 3 ? 1 : 3) : v === '1' ? 3 : 1; chaseReady = false; showCracks(); store(save); if (v !== undefined) openSettings(); break;
      case 'pad': save.pad = v === '1' ? 2 : 1; layout(ui.touch); store(save); openSettings(); break;
      case 'vib': save.vib = !save.vib; store(save); buzz(30); openSettings(); break;
      case 'snd': case 'mus': save[k] = !save[k]; tone(); openSettings(); break;
      case 'mute': save.snd = save.mus = !loud(); tone(); if (mode === 'pause') showPause(); break;
      case 'shake': save.shake = !save.shake; store(save); openSettings(); break;
    }
  } catch (e) { console.error(e); sdk.error(); } finally { adBusy = false; }
}
/** Выбор игрока, что слышно */
const tone = () => { sound.prefs(save.snd, save.mus); store(save); };
const openSettings = () => ui.settings(save, settingsFrom === 'garage');
let mapWas = 0;
function back() { if (dialog === 'shot') { drop(); showPhoto(); } else if (dialog === 'photo') closePhoto(); else if (dialog === 'short') { dialog = 'none'; ui.close(); } else if (dialog === 'maps') { dialog = 'none'; ui.close(); if (save.map !== mapWas) applyMap(); ui.garage(gIndex, save, rows(false)); } else if (dialog === 'credits' || dialog === 'wipe') { dialog = 'settings'; openSettings(); } else if (dialog === 'settings') { dialog = 'none'; if (settingsFrom === 'pause') showPause(); else ui.close(); } }
function escape() { if (adBusy) return; if (dialog !== 'none') back(); else if (tune !== null) void action('tuneback'); else if (mode === 'pause') void action('resume'); }

/* ---------- фото ---------- */
const shot = new Shot(), glass = document.createElement('div'); glass.id = 'lens'; $('ui').before(glass);
/** Площадки не дают игре сохранять файлы и предлагать поделиться: там кнопки просто прячутся, снимок делает телефон */
const FILES = !inYT && !PG;
let pic: File | null = null, picUrl = '', picReq = 0;
const drop = () => { if (picUrl) URL.revokeObjectURL(picUrl); picUrl = ''; pic = null; picReq++; };
const showPhoto = () => { dialog = 'photo'; glass.innerHTML = lens(shot.look); ui.photo(shot.look, post && save.quality === 2 ? shot.dof : null); };
function openPhoto() { if (dialog !== 'none' || (mode !== 'pause' && mode !== 'garage')) return; grips.clear(); shot.open(camera.aspect < 1); document.body.classList.remove('spun'); document.body.classList.add('photo'); showPhoto(); }
function closePhoto() { drop(); grips.clear(); glass.innerHTML = ''; dialog = 'none'; document.body.classList.remove('photo'); chaseReady = false; if (mode === 'pause') showPause(); else ui.close(); }
/** Снимок крупнее экрана: кадр рисуется отдельно и сразу забирается с холста */
function snap() {
  if (dialog !== 'photo') return; if (!FILES) { dialog = 'shot'; ui.clean(); return; }
  drop(); const id = picReq, keep = renderer.getPixelRatio(); renderer.setPixelRatio(Math.max(keep, (save.quality < 1 ? 1440 : 2160) / Math.max(innerWidth, innerHeight))); resize(); tick(last, true);
  const c = develop(canvas, shot.look, document.title); renderer.setPixelRatio(keep); resize(); tick(last, true); ui.flash('#fff');
  c.toBlob((b) => { if (!b || id !== picReq || dialog !== 'photo') return; pic = new File([b], `smash-and-dash-${Date.now().toString(36)}.jpg`, { type: b.type }); picUrl = URL.createObjectURL(b); dialog = 'shot'; glass.innerHTML = ''; ui.shot(picUrl, !!navigator.canShare?.({ files: [pic] })); }, 'image/jpeg', 0.93);
}
function savePic() { if (!pic) return; const a = document.createElement('a'); a.href = picUrl; a.download = pic.name; a.click(); }

/* ---------- графика ---------- */
/** Дымка прячет край мира; на серпантине дорога петляет, поэтому край ближе */
const fogFar = () => { (scene.fog as THREE.Fog).far = save.quality < 0 ? 215 : save.quality === 0 ? 255 : save.map === 3 ? 520 : save.map === 2 ? 340 : 370; };
let sky: (ReturnType<typeof makeSky> & { map: number; rich: boolean }) | null = null;
/** Небо занимает десятки мегабайт, поэтому хранится только для выбранной карты. На низкой графике отражений нет, и картинка неба меньше */
function applySky() {
  const map = save.map, rich = save.quality > 0; if (sky && sky.map === map && sky.rich === rich) return;
  sky?.dispose(); sky = { ...makeSky(renderer, map, rich), map, rich }; airCube.value = sky.background; shineCube.value = sky.shine; scene.environment = sky.env;
}
/** Город или загород: своё небо, отражения и окружение */
function applyMap() {
  applySky();
  world.setMap(save.map); world.setRoad((garageRoad = makeRoad(makeRng(4), save.map)), 4); fogFar();
}
function applyQuality() {
  const q = (tier.q = save.quality);
  renderer.setPixelRatio(Math.min(devicePixelRatio, [0.75, 0.85, 1.15, 1.5][q + 1]) * (q < 0 ? sharp : 1)); document.body.classList.toggle('lite', q < 1);
  applySky(); if (q > 0) sharpen(); renderer.shadowMap.enabled = q > 0; world.quality(q); traffic.quality(q); view?.quality();
  scene.traverse((o) => { const m = (o as THREE.Mesh).material; if (m) for (const x of Array.isArray(m) ? m : [m]) x.needsUpdate = true; });
  if (q === 2 && !post) post = new Post(renderer, scene, camera);
  fogFar();
  if (sim && mode !== 'load') world.setRoad(mode === 'garage' ? garageRoad : sim.road, world.seed);
  resize();
}
let wide = 0, high = 0;
/** Экран повернули или растянули */
const turned = () => { if (innerWidth !== wide || innerHeight !== high) { resize(); jump = true; } };
function resize() {
  const h = innerHeight; if (!innerWidth || !h) return; wide = innerWidth; high = h; const w = fit(wide, h); ui.fit();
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

let garageRoad: Road = makeRoad(makeRng(4), 0);
const F: Frame = { x: 0, z: 0, h: 0, k: 0 }, F2: Frame = { x: 0, z: 0, h: 0, k: 0 }, vel = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), qRoot = new THREE.Quaternion(), qCam = new THREE.Quaternion(), eul = new THREE.Euler(0, 0, 0, 'YXZ'), right = new THREE.Vector3();
/** Экран повернули: камера встаёт на место сразу, а не доплывает; на паузе она и не доплыла бы */
let jump = false;
let camYaw = 0, camSide = 0, fov = 70, shake = 0, stand = 0, acc = 0, last = 0, pitch = 0, roll = 0, heave = 0, smokeT = 0;
let gasWas = 0, popT = 0;
let hintT = 0, hintK: string | null = null;
const steerView = { v: 0 };
// Подвеска: кузов — груз на пружинах, поэтому кренится с запаздыванием и раскачивается
/** Неровность дороги, м: город, просёлок, серпантин, трасса */
const ROUGH = [0.004, 0.008, 0.006, 0.0025];
let chaseReady = false, chaseYaw = 0, chaseDist = 6, chaseD = 0;

/** Ставит модель на дорогу; heading — курс относительно оси */
function place(o: THREE.Object3D, s: number, d: number, yaw: number) { const f = world && sim.road.at(s, F2); o.position.set(f.x + Math.cos(f.h) * d, 0, f.z + Math.sin(f.h) * d); o.rotation.set(0, Math.PI - f.h - yaw, 0); }

/** Огонь из труб: конус от яркого ядра к цветному хвосту */
function jets(hex: string, k: number) {
  const [r, g, b] = glowColor(hex), side = view.tips[0]?.[2] > -1.5;
  for (const [x, y, z] of view.tips) for (let i = 0; i < 12; i++) { const l = i * 0.07 * k, w = i / 11; v1.set(x + (side ? Math.sign(x) * (0.06 + l * 0.6) : 0), y + view.drop, z - 0.05 - l * (side ? 0.8 : 1)).applyMatrix4(view.root.matrixWorld); fx.glows.push({ x: v1.x, y: v1.y, z: v1.z, size: (0.3 - w * 0.13) * (0.75 + Math.random() * 0.5) * (0.5 + k * 0.5), r: lerp(r, 1, (1 - w) * 0.45), g: lerp(g, 1, (1 - w) * 0.45), b: lerp(b, 1, (1 - w) * 0.45), a: 0.62 - w * 0.4 }); }
}
const RED = [1, 0.05, 0.025], WARM = [1, 0.95, 0.82];
/** Свет фар и фонарей своей машины: привязан к кузову, поэтому кренится и приседает вместе с ним */
function carGlow(front: number, stop: boolean) {
  const m = view.chassis; m.updateWorldMatrix(true, false); const eye = camera.getWorldPosition(v2), c = view.lamp2 ? glowColor(view.lamp2) : WARM;
  const off = view.dents.dark; shine(fx.glows, view.lamps.front, m.matrixWorld, eye, c, front, 0.75, off); shine(fx.glows, view.lamps.rear, m.matrixWorld, eye, RED, stop ? 0.62 : 0.18, stop ? 1.1 : 0.8, off);
}
/** Вминает кузов и бьёт фары: свои и у того, с кем столкнулись */
function crumple(at: Touch, dmg: number, other?: { id: number; at: Touch }) {
  for (const p of view.hit(at, dmg)) { v1.copy(p).applyMatrix4(view.root.matrixWorld); fx.shards(v1, vel, p.z < 0); sound.glass(); } if (!other) return;
  const o = [...sim.traffic, ...sim.police.cops].find((x) => x.id === other.id), hit = o && traffic.hit(o.id, other.at, Math.max(dmg, 8) * 1.15, o.def.half); if (hit) for (const p of hit.glass) fx.shards(v1.copy(p).applyMatrix4(hit.root.matrixWorld), vel, p.z < 0);
}

function events() {
  for (const e of sim.ev) switch (e.t) {
    case 'near': ui.pop(`${t('near')} +${e.points}`); ui.flash('#fff'); sound.near(e.chain); break;
    case 'hit': {
      sound.hit(e.front); buzz(e.front ? 70 : 35); ui.flash('#ff3a20'); ui.pop(t('hit'), 'r'); shake = Math.max(shake, e.front ? 1 : 0.6); sim.veh.susp.pv += e.front ? 1 : 0.2; sim.veh.susp.rv += e.side * 0.7;
      v1.set(e.at.x, 0.5, e.at.z).applyMatrix4(view.root.matrixWorld); fx.sparks(v1, vel, 34);
      crumple(e.at, e.dmg, e.other); view.detach(e.from, e.to, vel, e.at);
      if (e.to > e.from) { crackLevel = Math.min(e.to, 3); drawCracks(); if (save.runs === 0 && e.from === 0) hint('hintWreck', 2.2); }
      break;
    }
    case 'scrape': sound.scrape(); shake = Math.max(shake, 0.25); v1.set(e.at.x, 0.3, e.at.z).applyMatrix4(view.root.matrixWorld); fx.sparks(v1, vel, 14); crumple(e.at, 0); break;
    case 'shift': sound.shift(); break;
    case 'nitro': sound.nitro(); buzz(40); ui.flash('#39b8ff'); if (hintK === 'hintNitro') hint(null); break;
    case 'nitroFull': sound.full(); if (save.runs === 0 && sim.time < 25) hint('hintNitro', 4); break;
    case 'driftEnd': if (e.points > 20) ui.pop(`${t('driftPts')} +${e.points}`, 'b'); break;
    case 'dead': for (let i = 0; i < 12; i++) { v1.set(0, 0.8, 1.6).applyMatrix4(view.root.matrixWorld); fx.smoke(v1, vel, true, 1.2); } shake = 1; break;
    case 'over': finish(); break;
    case 'police': sound.police(); hint('police', 3); ui.flash('#3a6bff'); break;
    case 'escaped': ui.pop(`${t('escaped')} +${e.points}`, 'g'); sound.full(); if (hintK === 'police') hint(null); break;
    case 'copDown': { const c = sim.police.cops.find((x) => x.id === e.id); if (c) traffic.hit(c.id, { x: 0.35, z: c.def.half[1], nx: 0, nz: -1 }, 40, c.def.half); } ui.pop(`${t('copDown')} +${e.points}`, 'b'); sound.hit(true); shake = Math.max(shake, 0.6); break;
    case 'press': sound.scrape(); shake = Math.max(shake, 0.3); v1.set(e.at.x, 0.4, e.at.z).applyMatrix4(view.root.matrixWorld); fx.sparks(v1, vel, 12); crumple(e.at, 1.5); break;
    case 'lap': { const ms = Math.round(e.sec * 1000), best = !save.lap || ms < save.lap; if (best) { save.lap = ms; store(save); } ui.pop(`${t('lap')} ${e.n} · ${clock(e.sec)}`, 'b'); if (best) ui.pop(t('bestLap'), 'g'); ui.flash('#fff'); sound.full(); break; }
    case 'busted': sound.deny(); break;
  }
  sim.ev.length = 0;
}
function hint(k: Parameters<UI['hint']>[0], sec = 0, arrows = false) { hintK = k; hintT = sec; ui.hint(k, arrows); }
function tutorial() {
  // Стоим и не едем: подсказать про газ. В первый заезд сразу, потом с паузой
  if (sim.v < 1 && !sim.dead) { stand += T.dt; if (stand > (save.runs ? 1.2 : 0.2) && hintK === null) hint(ui.touch ? 'hintGas' : 'hintKeys', 60); } else { if (hintK === 'hintGas' || hintK === 'hintKeys') { if (sim.v > 6) hint(null); } stand = 0; }
  if (save.runs > 0 || revived) return; const q = sim.moving;
  const once = (a: number, b: number) => q >= a && q < b;
  if (once(0.1, 0.13) && ui.touch) hint(arrows() ? 'hintSteer' : 'hintWheel', 2.2, arrows()); else if (once(2.15, 2.18) && !sim.road.lap) hint('hintNear', 2.2);
  else { const c = sim.road.nextCurve(sim.s); if (c && !driftShown && sim.s > c.a - 25 && q > 5) { driftShown = true; hint(ui.touch ? 'hintHand' : 'hintDrift', 4.5); } }
}
let driftShown = false, blink = 0;

const gearName = () => (sim.v < -0.1 ? 'R' : sim.v < 0.1 ? 'N' : String(sim.gear));
function drawRun(dt: number, active: boolean) {
  // Экран обновляется чаще или реже физики: рисуем положение на момент кадра, иначе машина дёргается
  const ah = acc, near = 1 - sim.road.at(sim.s, F).k * sim.d, S = sim.s + (sim.v / near) * ah, D = clamp(sim.d + sim.vd * ah, -sim.veh.reach, sim.veh.reach); // внутри дуги отметка дороги бежит быстрее машины
  const f = sim.road.at(S, F), slip = sim.slip, def = view.def;
  world.update(sim.s, dialog === 'photo' || dialog === 'shot' ? backward(camera, f.h) : 0); world.life.update(sim.road, sim.s, active ? dt : 0); world.light(f.x, f.z, f.h);
  place(view.root, S, D, sim.yaw + (sim.yawRate - (f.k * sim.v) / near) * ah);
  // Руль и колёса показывают настоящий угол из физики, в заносе это контрруление
  steerView.v += (clamp(sim.wheelAngle * 2.6, -2.4, 2.4) - steerView.v) * Math.min(1, dt * 14);
  view.setSteer(steerView.v, sim.wheelAngle); if (active) view.roll(sim.veh.frontV * dt, sim.veh.wheelV * dt);
  // Кузов качается на пружинах из физики
  const inside = save.cam === 1 ? 0.55 : 1, body = sim.veh.susp; pitch = body.pitch + body.pv * ah; roll = body.roll + body.rv * ah; heave = body.heave + body.hv * ah;
  view.chassis.rotation.set(pitch * inside, 0, roll * inside); view.chassis.position.y = heave + view.drop;
  view.root.updateMatrixWorld(true);
  const h = f.h + sim.course; vel.set(Math.sin(h) * sim.v, 0, -Math.cos(h) * sim.v); right.set(Math.cos(h + slip), 0, Math.sin(h + slip));
  view.update(active ? dt : 0, vel); for (const p of view.drag) if (sim.v > 4 && Math.random() < 0.5) fx.sparks(p, v2.copy(vel).multiplyScalar(0.6), 2);
  // Дым и следы
  const sliding = !sim.dead && sim.rearSlide > 0.12; smokeT += active ? dt : 0;
  for (const i of [0, 1]) { v1.set(i ? 0.72 : -0.72, 0.1, -def.axles[1]).applyMatrix4(view.root.matrixWorld); fx.mark(i, v1, right, sliding); if (sliding && smokeT > 0.028) for (let q = 0; q < 2; q++) fx.tyre(v1, v2.copy(vel).multiplyScalar(0.22), clamp(Math.max(Math.abs(slip) / 0.6, sim.rearSlide * 0.7), 0.25, 1), view.smoke ? glowColor(view.smoke) : undefined); }
  // Передний и полный привод буксуют и передними, без ABS они же блокируются при торможении
  const front = !sim.dead && sim.spinF > 0.25 && Math.abs(sim.v) + Math.abs(sim.veh.frontV) > 3;
  for (const i of [0, 1]) { v1.set(i ? 0.72 : -0.72, 0.1, def.axles[0]).applyMatrix4(view.root.matrixWorld); fx.mark(i + 2, v1, right, front); if (front && smokeT > 0.028) fx.tyre(v1, v2.copy(vel).multiplyScalar(0.22), clamp(sim.spinF * 0.6, 0.2, 0.6), view.smoke ? glowColor(view.smoke) : undefined); }
  if (sim.stage >= 3 && smokeT > 0.03) { v1.set((Math.random() - 0.5) * 0.7, 0.85, def.half[1] * 0.62).applyMatrix4(view.root.matrixWorld); fx.smoke(v1, v2.copy(vel).multiplyScalar(0.8), true, save.cam === 1 ? 0.32 : 0.5); if (Math.random() < 0.12) fx.sparks(v1, vel, 3); }
  if (smokeT > 0.03) smokeT = 0;
  // Трафик и свечение огней
  traffic.settle();
  fx.glows.length = 0;
  blink += dt; const cops = sim.police.cops, flash = (blink * 5.5) % 2 < 1;
  traffic.sync(cops.length ? [...sim.traffic, ...cops] : sim.traffic, (o: Traffic & { out?: number; hold?: number }, v) => {
    place(v.root, o.s + o.v * ah, o.d, o.yaw); if (active) for (const w of v.wheels) w.rotation.x += (o.v * dt) / 0.32;
    if (save.quality > 0 && o.s > sim.s - 8 && o.s < sim.s + 220) { v.root.updateMatrixWorld(); shine(fx.glows, v.lamps.rear, v.root.matrixWorld, camera.position, RED, o.lit ? 0.7 : 0.2, o.lit ? 1.25 : 0.8, v.dents?.dark); }
    if (!v.bar) return; const dead = o.out! > 0 && o.hold! >= 0, [, , red, blue] = v.bar.children as THREE.Mesh[]; (red.material as THREE.MeshBasicMaterial).color.set(!dead && flash ? 0xff3a2a : 0x5a0d0a); (blue.material as THREE.MeshBasicMaterial).color.set(!dead && !flash ? 0x3a78ff : 0x0b1c5a);
    if (dead) { if (active && o.out! < 4 && Math.random() < 0.35) { v.root.updateMatrixWorld(); v1.set((Math.random() - 0.5) * 0.8, 0.8, o.def.half[1] * 0.8).applyMatrix4(v.root.matrixWorld); fx.smoke(v1, v2.set(0, 0.6, 0), true, 0.8); } return; }
    if (save.quality > 0) { v.root.updateMatrixWorld(); v1.set(flash ? 0.33 : -0.33, 1.46, -0.12).applyMatrix4(v.root.matrixWorld); fx.glows.push({ x: v1.x, y: v1.y, z: v1.z, size: 1.9, r: flash ? 1 : 0.12, g: flash ? 0.1 : 0.3, b: flash ? 0.06 : 1, a: 0.8 }); shine(fx.glows, v.lamps.front, v.root.matrixWorld, camera.position, WARM, 0.32, 0.75, v.dents?.dark); }
  }, camera, (scene.fog as THREE.Fog).far + 4);

  if (posing()) { view.setInside(false); view.brake(sim.brake > 0); if (sim.nitroT > 0) jets(view.flame, 1); pose(f); return; }
  // Камера
  view.brake(sim.brake > 0); shake = Math.max(0, shake - dt * 1.9); const sh = save.shake ? shake * shake : 0;
  if (save.cam === 3) {
    if (sim.nitroT > 0) jets(view.flame, 1);
    // Отстрел: с тюнингованным выхлопом при сбросе газа из труб вырывается огонь
    if (gasWas > 0.5 && sim.gas < 0.1 && sim.v > 14 && view.custom && sim.rpm > 0.5) popT = 0.32; gasWas = sim.gas; if (popT > 0) { popT -= dt; if (Math.random() < 0.6) jets('#ff8a2a', 0.55); }
  }
  document.body.classList.toggle('cabin', save.cam === 1 && !!def.cabin);
  if (save.cam === 3) { chase(dt, f.h, slip, sh, D); return; }
  view.setInside(true); view.drive({ kmh: sim.v * 3.6, rpm: sim.rpm, gear: gearName(), nitro: sim.nitroT > 0 ? sim.nitroT / sim.nitroDur : sim.nitro, nitroOn: sim.nitroT > 0, damage: 1 - sim.durability / 100, brake: sim.brake > 0.05, hand: sim.veh.hand > 0 || sim.drifting, steer: steerView.v }, dt);
  // Голова частично смотрит по ходу движения, а не туда, куда развернуло кузов
  camYaw += (-slip * 0.62 - sim.course * 0.45 + clamp(f.k * 22, -0.12, 0.12) - camYaw) * Math.min(1, dt * 9);
  camSide += (clamp(-sim.latAcc * 0.002, -0.05, 0.05) - camSide) * Math.min(1, dt * 5);
  const portrait = clamp((1.15 - camera.aspect) / 0.5, 0, 1), sp = clamp((sim.v - 28) / 33, 0, 1), nit = sim.nitroT > 0 ? 1 : 0;
  // На стоящем телефоне камера ближе к центру, а дорога — в середине экрана: сверху показатели, снизу кнопки
  const [ex, ey, ez] = def.eye; v1.set(lerp(ex, ex * 0.55, portrait) - camSide, ey, lerp(ez + (def.cabin ? 0 : clamp(slip, 0, 0.6) * 0.65), def.pz + 0.03, portrait) - nit * 0.05);
  v1.applyMatrix4(view.chassis.matrixWorld); camera.position.copy(v1); if (sh) camera.position.y += Math.sin(performance.now() * 0.09) * 0.035 * sh;
  view.chassis.getWorldQuaternion(qRoot); eul.set(-def.pitch - (def.cabin ? portrait * 0.1 : 0) + (sh ? Math.sin(performance.now() * 0.071) * 0.03 * sh : 0), Math.PI - camYaw, (sh ? Math.sin(performance.now() * 0.057) * 0.035 * sh : 0) + slip * 0.1); camera.quaternion.copy(qRoot).multiply(qCam.setFromEuler(eul));
  const want = lerp(64, 86, portrait) + sp * 7 + nit * 11; fov += (want - fov) * (jump ? 1 : Math.min(1, dt * 5)); jump = false; camera.fov = fov; camera.updateProjectionMatrix();
  camera.projectionMatrix.elements[9] = lerp(-0.02, 0.02, portrait); camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}
const posing = () => dialog === 'photo' || dialog === 'shot';
/** Сколько метров вбок от середины дороги свободно: дальше дома, отбойник или скала */
const SIDE = [12, 13, 8.2, 13.2];
/** Ставит камеру фоторежима; дальше неё до машины — расстояние резкости */
let focus = 0;
function pose(f: Frame) { focus = shot.frame(camera, view.root, view.def.half, f, SIDE[save.map]); }
/** Камера сзади: держится направления движения, а не кузова, поэтому в заносе машину видно боком */
function chase(dt: number, h: number, slip: number, sh: number, d: number) {
  view.setInside(false); const portrait = clamp((1.15 - camera.aspect) / 0.5, 0, 1), nit = sim.nitroT > 0 ? 1 : 0, sp = clamp((sim.v - 28) / 33, 0, 1), half = view.def.half[1];
  const yaw = h + sim.course * 0.45 + slip * 0.12, dist = half + lerp(3.7, 6.2, portrait) + sp * 0.5 + nit * 0.9;
  if (jump) chaseDist = dist; if (!chaseReady) { chaseReady = true; chaseYaw = yaw; chaseDist = dist; chaseD = d; fov = 60; }
  chaseD += (d - chaseD) * Math.min(1, dt * 7); const lag = clamp(chaseD - d, -1.3, 1.3), lx = Math.cos(h) * lag, lz = Math.sin(h) * lag; // машина в кадре смещается раньше камеры
  chaseYaw += (yaw - chaseYaw) * Math.min(1, dt * 7); chaseDist += (dist - chaseDist) * Math.min(1, dt * 3);
  const p = view.root.position, sx = Math.sin(chaseYaw), sz = -Math.cos(chaseYaw), n = performance.now();
  // Цель чуть впереди машины; при повороте кузов смещается в кадре
  camera.position.set(p.x + lx - sx * chaseDist, lerp(1.95, 2.9, portrait) + heave * 0.5 + Math.sin(n * 0.09) * 0.07 * sh, p.z + lz - sz * chaseDist); camera.up.set(Math.cos(chaseYaw) * roll * 0.25, 1, Math.sin(chaseYaw) * roll * 0.25);
  camera.lookAt(p.x + lx + sx * 5, lerp(0.95, 0.7, portrait) + Math.sin(n * 0.07) * 0.06 * sh, p.z + lz + sz * 5); camera.up.set(0, 1, 0);
  const want = lerp(58, 72, portrait) + sp * 8 + nit * 11; fov += (want - fov) * (jump ? 1 : Math.min(1, dt * 5)); jump = false; camera.fov = fov; camera.updateProjectionMatrix();
}
/** Откуда и куда смотрит камера в разделах тюнинга, в осях машины; третье — сдвиг цели в портрете */
const SHOT: Record<string, [number[], number[], number]> = { wheel: [[-3.6, 0.8, 1.9], [-0.5, 0.42, 0.55], 1.7], side: [[-4.7, 0.75, 1.9], [0, 0.55, 0.15], 1], sill: [[-3.5, 0.8, -2.3], [-0.6, 0.4, -0.35], 1], whole: [[-4.2, 1.7, 3.6], [0, 0.55, 0.1], 1], front: [[-2.5, 1.25, 4.9], [0, 0.6, 1.2], 1], rear: [[-2.5, 1.15, -4.9], [0, 0.6, -1.2], 1] };
/** На стоящем телефоне машина встаёт в просвет между списком и кнопками: lift — его середина, доля высоты; tight — во сколько раз отъехать, чтобы поместиться */
let orbit = 0.7, lift = -1, tight = 1;
/** Поворот от руки поверх вида раздела: цель плавно уходит к центру машины, камера не заходит в кузов и под дорогу */
function turnCar(dt: number, at: THREE.Vector3) {
  if (!grips.size) { spin.yaw += spin.vy; spin.vy *= Math.exp(-dt * 5); if (Math.abs(spin.vy) < 1e-4) spin.vy = 0; } if (!spin.on) return;
  const o = view.root.position, d = v1.copy(camera.position).sub(at), r = d.length(), a0 = Math.atan2(d.x, d.z), e0 = Math.asin(clamp(d.y / r, -1, 1)), a = a0 + spin.yaw, e = clamp(e0 + spin.pitch, 0.03, 1.35); spin.pitch = e - e0;
  const k = Math.min(1, (1 - Math.cos(spin.yaw)) * 1.5), c = Math.cos(e); at.x += (o.x - at.x) * k; at.z += (o.z - at.z) * k; const h = view.def.half, near = c / Math.hypot(Math.sin(a) / h[0], Math.cos(a) / h[1]) + 0.9 + Math.hypot(at.x - o.x, at.z - o.z);
  const R = Math.max(Math.min(r * spin.zoom, Math.max(r, 9)), near, 2.3); camera.position.set(at.x + Math.sin(a) * c * R, Math.max(0.3, at.y + Math.sin(e) * R), at.z + Math.cos(a) * c * R); camera.lookAt(at);
}
function drawGarage(dt: number) {
  const eye = tune ? cat(tune).items.find((i) => i.id === tryId)?.view ?? cat(tune).view : 'whole', key = tune ? eye : 'all'; if (key !== spin.key) { spin.key = key; unspin(); } if (!spin.on && !posing()) orbit += dt * 0.12; world.update(60, backward(camera, garageRoad.at(60, F).h)); world.life.update(garageRoad, 60, dt); const f = garageRoad.at(60, F); world.light(f.x, f.z, f.h, true);
  view.root.position.set(f.x, 0, f.z); view.root.rotation.set(0, Math.PI, 0); view.chassis.rotation.set(0, 0, 0); view.chassis.position.y = view.drop; view.setInside(false); view.setSteer(0.7, 0.3); view.brake(false); view.update(dt, vel.set(0, 0, 0)); fx.glows.length = 0; if (posing()) { pose(f); return; }
  const p = camera.aspect < 1, a = Math.PI + Math.sin(orbit) * 0.75; if (p) { const [top, low] = ui.free(), k = lift < 0 ? 1 : Math.min(1, dt * 6); lift += ((top + low) / 2 - lift) * k; tight += (Math.max(1, 0.2 / Math.max(0.1, low - top)) - tight) * k; } else lift = -1;
  const r = p ? 9.1 * tight : 6.4 * clamp(1.9 / camera.aspect, 1, 1.3); camera.position.set(f.x + Math.sin(a) * r, 1.75, f.z + Math.cos(a) * r); camera.fov = p ? 50 : 42; camera.lookAt(f.x, 0.6, f.z); camera.updateProjectionMatrix(); if (!tune) turnCar(dt, v2.set(f.x, 0.6, f.z));
  if (tune) { // камера показывает то, что меняют
    const [from, to, z] = SHOT[eye], s = Math.sin(orbit * 2) * 0.35, k = p ? (tune === 'wing' ? 1.9 : 1.7) * tight : tune === 'wing' ? 1.12 : 1; view.root.updateMatrixWorld(true); v2.set(to[0], to[1], to[2] * (p ? z : 1)); v1.set(from[0], from[1], from[2] + s).sub(v2).multiplyScalar(k).add(v2); if (tune === 'wing' || tune === 'hood') v1.y += 0.55; v1.applyMatrix4(view.root.matrixWorld); v2.applyMatrix4(view.root.matrixWorld);
    view.setSteer(0, eye === 'wheel' ? -0.3 : 0); camera.position.copy(v1); camera.fov = p ? 46 : 38; camera.lookAt(v2); camera.updateProjectionMatrix(); turnCar(dt, v2);
    if (tune === 'flame') jets(view.flame, 1); if (tune === 'pipe' && tryId) { popT = popT < -1.6 ? 0.35 : popT - dt; if (popT > 0 && Math.random() < 0.6) jets('#ff8a2a', 0.55); }
    if (tune === 'smoke') { view.roll(0, dt * 14); smokeT += dt; if (smokeT > 0.09) { smokeT = 0; for (const x of [-0.75, 0.75]) { v1.set(x, 0.1, -view.def.axles[1]).applyMatrix4(view.root.matrixWorld); fx.tyre(v1, v2.set(0, 0, 1.6), 0.35, view.smoke ? glowColor(view.smoke) : undefined); } } }
  }
  camera.projectionMatrix.elements[8] = p ? 0 : -0.26; camera.projectionMatrix.elements[9] = p ? lift * 2 - 1 : 0.02 + clamp((1.9 / camera.aspect - 1) * 0.6, 0, 0.3); camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); // на почти квадратном экране машина ниже: сбоку кнопки, снизу пусто
}

/* ---------- цикл ---------- */
let slowT = 0, /** чёткость картинки на минимальной графике: последнее, чем ещё можно пожертвовать */ sharp = 1;
function autoQuality(dt: number) { // на слабом устройстве качество снижается само, пока игрок не выбрал его вручную
  if (!save.autoQ || (save.quality < 0 && sharp < 0.7) || sdk.away()) return; // окну без фокуса браузер сам режет частоту, это не слабое устройство
  slowT = clamp(slowT + (dt > 1 / 20 ? dt * 2 : dt > (save.quality === 2 ? 1 / 48 : 1 / 36) ? dt : -dt * 2), 0, 9);
  if (slowT > 2.5) { slowT = 0; if (save.quality < 0) sharp -= 0.17; else { save.quality--; save.hold = 5; store(save); } applyQuality(); }
}
/** Какие кнопки подсветить */
const lit = () => [sim.gas > 0 && 'gas', sim.brake > 0 && 'brake', (held1('drift') || latch.has('drift') || keys.has('Space')) && 'drift', (sim.nitroT > 0 || held1('nitro')) && 'nitro', wheel.id >= 0 && 'wheel', held1('left') && 'left', held1('right') && 'right'].filter(Boolean).join(' ');
/** Кадры идут, только пока площадка не просит паузу: на паузе цикл останавливается совсем, а не крутится вхолостую */
let loop = 0, begun = false;
const wake = () => { if (!loop && begun && !held) { last = performance.now(); loop = requestAnimationFrame(frame); } };
const halt = () => { cancelAnimationFrame(loop); loop = 0; };
/** Ждёт конца паузы: на ней нельзя ничего качать */
let waiting: (() => void)[] = [];
const awake = () => (held ? new Promise<void>((r) => waiting.push(r)) : Promise.resolve());
/** Пауза и продолжение от площадки. На паузе стоит всё: кадры, звук, анимации, кнопки, загрузка; прогресс заезда сохраняется, потому что игра может и не продолжиться */
function suspend() { if (held) return; held = true; halt(); sound.hold(true); document.body.inert = true; document.body.classList.add('held'); pause(); if (mode === 'pause') settle(false); else store(save); }
function resume() { if (!held) return; held = false; document.body.inert = false; document.body.classList.remove('held'); sound.hold(false); wake(); const w = waiting; waiting = []; w.forEach((f) => f()); }
function frame(now: number) {
  loop = requestAnimationFrame(frame);
  if (!view) { last = now; return; }
  // Кадр раз в четверть секунды и реже — это фоновая вкладка, а не слабое устройство
  if (mode === 'run' && now - last < 250) autoQuality((now - last) / 1000);
  tick(now, true);
}
function tick(now: number, draw: boolean) {
  const real = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
  if (mode === 'run') {
    acc += real;
    while (acc >= T.dt && mode === 'run') { acc -= T.dt; sim.step(readInput()); events(); } checkTasks();
    if ((mode as Mode) === 'run') { tutorial(); if (hintT > 0 && (hintT -= real) <= 0) hint(null); }
    ui.update({ score: sim.score, mult: sim.mult, chain: sim.chain, durability: sim.durability, nitro: sim.nitroT > 0 ? sim.nitroT / sim.nitroDur : sim.nitro, nitroOn: sim.nitroT > 0, kmh: sim.v * 3.6, gear: gearName(), on: lit(), wheel: wheel.angle || clamp(steerView.v, -1, 1) * 0.6, tasks: runTasks.map((r) => (r.done ? 1 : part(r.task, sim))), chase: sim.police.on ? Math.max(0, T.copTime - sim.police.time) : -1, caught: sim.police.caught, lap: sim.road.lap ? sim.lap : -1, lapTime: sim.lapTime });
  }
  if (mode === 'result' && draw) ui.swing(now);
  const active = mode === 'run', dt = active ? real : 0;
  if (mode === 'garage') drawGarage(real); else if (mode !== 'load') drawRun(active ? real : 0, active);
  if (save.quality > 0 && (mode === 'garage' || save.cam === 3 || posing())) carGlow(mode === 'garage' && tune !== 'lamp' ? 0.2 : view.lamp2 ? 0.5 : 0.3, mode !== 'garage' && sim.brake > 0);
  fx.car(view.root, camera, view.def.half, mode === 'run' && save.cam === 1, save.quality === 2 && !!post); fx.update(mode === 'garage' ? real : dt, active ? clamp((sim.nitroT > 0 ? 1 : 0) + clamp((sim.v - 48) / 60, 0, 0.3), 0, 1) : 0, sim.v, save.quality > 0);
  sound.drive(active, sim.rpm, sim.gas, Math.abs(sim.v) * 3.6, Math.min(1, Math.max(sim.rearSlide * 0.9, sim.frontSlide)), sim.nitroT > 0 ? 1 : 0);
  { let near = 1e9; if (active && sim.police.on) for (const c of sim.police.alive) near = Math.min(near, Math.abs(c.s - sim.s)); sound.siren(clamp(1.1 - near / 90, 0, 1)); }
  if (draw) { if (save.cam === 1 && mode !== 'garage' && !posing() && view.cabin) view.cabin.reflect(renderer, scene, view.root, save.quality > 0);
    if (save.quality === 2 && post) post.render(real, mode === 'run' ? clamp((sim.v - 40) / 70, 0, 0.35) + (sim.nitroT > 0 ? 0.65 : 0) : 0, posing() && shot.dof ? focus : 0); else renderer.render(scene, camera); }
}

const START = ['sedan', 'minivan', 'pickup'];
async function boot() {
  const lang = await sdk.language(); let got = 0; const all = 7, part1 = <V>(p: Promise<V>) => p.then((v) => { const k = 0.1 + (0.9 * ++got) / all; ui.loading(k); sdk.progress(k); return v; });
  setLang(lang); document.documentElement.lang = language(); document.title = language() === 'ru' && !PG ? 'Разваливайся и гони' : 'Smash & Dash'; ui.loading(0.1);
  const sky = part1(skyReady()); save = parse(await part1(sdk.load())); ui.layout(!desk(), arrows()); ui.ads = sdk.canReward(); sound.prefs(save.snd, save.mus);
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch { ui.fatal('glErr'); sdk.error(); return; }
  if (save.autoQ) { // сниженная автоматически графика через несколько запусков пробует подняться на ступень, но не выше, чем потянет видеочип
    const top = guess(renderer.getContext()); if (save.quality < top) { if (save.hold) save.hold--; else save.quality++; } else save.quality = top;
  }
  tier.q = save.quality;
  // Для старта нужны одна машина и три вида трафика, остальное догружается в фоне. Качаются вместе с небом, до постройки мира: иначе сеть всё это время простаивает
  const own = save.owned[save.car]?.tune.t.rim, cars = Promise.all([part1(loadModel(save.car)), part1<unknown>(own ? loadRim(own).catch(() => null) : Promise.resolve()), part1(Promise.all(START.map((id) => loadModel('traffic/' + id))))]); cars.catch(() => { /* ошибку покажет ожидание ниже */ }); woods(); grassMap();
  renderer.toneMapping = THREE.CustomToneMapping; renderer.toneMappingExposure = 1.12; renderer.shadowMap.type = THREE.PCFShadowMap;
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (mode === 'run') pause(); });
  scene.add(camera, skyBox()); await sky;
  world = new World(scene); fx = new Fx(scene, camera); traffic = new TrafficView(scene);
  applyMap(); resize(); addEventListener('resize', turned); new ResizeObserver(turned).observe(canvas); // Safari при повороте сообщает новый размер с опозданием
  addEventListener('orientationchange', () => setTimeout(resize, 400)); // телефон перевернули другим боком: размер тот же, а вырез камеры теперь с другой стороны
  sdk.lifecycle(suspend, resume); sdk.audio((on) => sound.setEnabled(on));
  renderer.setClearColor(0x10121a); camera.lookAt(0, 0.3, -1); renderer.render(scene, camera); sdk.firstFrame();
  await Promise.all([cars, part1(photosReady())]); await traffic.load(START); await part1(setCar(save.car));
  startRun(); applyQuality(); if (save.quality < 1) traffic.warm(); drawRun(0.016, false); view.compile(() => renderer.compile(scene, camera)); begun = true; wake(); if (inYT) sound.unlock(); sdk.ready(); if (save.best) sdk.score(save.best); // на YouTube звук включается сразу, без первого касания
  // На слабом телефоне остальные машины только скачиваются: разбирать их посреди заезда — рывки и лишняя память
  void (async () => {
    await sound.load(awake);
    for (const id of ['hatchback', 'wagon', 'suv']) { await awake(); await traffic.load([id]); }
    for (const { id } of CARS) { await awake(); await (save.quality > 0 ? loadModel(id) : fetch(`./models/${id}.glb`).then((r) => r.blob())); }
  })().catch(() => sdk.warn());
}
if (import.meta.env.DEV) Object.assign(window, { G: { get sim() { return sim; }, get view() { return view; }, get save() { return save; }, get mode() { return mode; }, get r() { return renderer; }, camera, scene, get world() { return world; }, action, play: (sec: number, stop?: () => boolean) => { for (let i = 0; i < sec * 60; i++) { tick(last + 1000 / 60, false); if (stop?.()) break; } tick(last + 1, true); last = performance.now(); }, keys } });
boot().catch((e) => { console.error(e); sdk.error(); ui.fatal('glErr'); });
