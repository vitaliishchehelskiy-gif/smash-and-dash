import { CARS, DRIVE, DRIVE_MAX, UPGRADE_MAX, type CarDef, type Drive } from './config.ts';
import { bought, cat, CATS, cleanPlate, EXTRA, fits, GONE, insteadOf, type Setup } from './parts.ts';
import { GIFTS, type Gift } from './offers.ts';
import { sdk } from './sdk.ts';
import { clean, type Task } from './tasks.ts';
export interface CarSave { up: { handling: number; nitro: number; armor: number }; color: number; /** тюнинг: товар и цвет по разделам, номер */ tune: Setup; /** настройка под стиль езды */ set: Drive }
export interface Save { /** 2 — тюнинг у каждой машины свой */ v: 2; best: number; coins: number; runs: number; car: string; owned: Record<string, CarSave>; /** −1 минимальная … 2 высокая */ quality: number; autoQ: boolean; /** сколько запусков не пробовать графику выше: она уже тормозила */ hold: number; shake: boolean; cam: 1 | 3; /** чем рулить на экране: 1 — стрелки, 2 — баранка. 0 в старых сохранениях был баранкой по умолчанию, а не выбором игрока */ pad: 1 | 2; vib: boolean; /** звуки и музыка, выбор игрока */ snd: boolean; mus: boolean; /** карта: 0 — город, 1 — за городом, 2 — серпантин, 3 — дрифт-трасса */ map: 0 | 1 | 2 | 3; /** лучший круг дрифт-трассы, мс; 0 — ещё нет */ lap: number; /** купленный тюнинг: 'раздел:товар' */ parts: string[]; /** активные задания и сколько выполнено за всё время */ tasks: Task[]; done: number; /** сделано за всё время, для открытия машин: обгоны впритирку, очки в заносах, побеги от полиции */ sum: Sum; /** подарки за рекламу */ gift: Gift }
export interface Sum { near: number; slide: number; flee: number }
export const fresh = (): Save => ({ v: 2, best: 0, coins: 0, runs: 0, car: CARS[0].id, owned: { [CARS[0].id]: newCar() }, quality: 2, autoQ: true, hold: 0, shake: true, cam: 1, pad: 1, vib: true, snd: true, mus: true, map: 0, lap: 0, parts: [], tasks: [], done: 0, sum: { near: 0, slide: 0, flee: 0 }, gift: { day: 0, n: 0 } });
/** Игра с нуля: пропадают машины, монеты и время круга, остаются настройки, выбранная карта, счёт подарков за день и рекорд: его уже знает YouTube, и числа не должны расходиться */
export const restart = ({ best, quality, autoQ, shake, cam, pad, vib, snd, mus, map, gift }: Save): Save => ({ ...fresh(), best, quality, autoQ, shake, cam, pad, vib, snd, mus, map, gift });
export const newCar = (): CarSave => ({ up: { handling: 0, nitro: 0, armor: 0 }, color: 0, tune: { t: {}, c: {}, plate: '' }, set: { ...DRIVE } });
const n = (x: unknown, max = 1e12) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(max, Math.max(0, Math.floor(x))) : 0);
const drive = (x: any): Drive => { const r = { ...DRIVE }; for (const k of ['lock', 'susp', 'tyre'] as const) if (typeof x?.[k] === 'number') r[k] = n(x[k], DRIVE_MAX[k]); return r; };
/** Дополнительные цвета раньше были общими: берём самый похожий из своих */
const OLD = ['#ff7a14', '#ff4f9a', '#7fd6ff', '#0f5c3a', '#6b1230', '#8d6b3f', '#9aa1aa', '#b7e021', '#ada096', '#2f3fd0'], rgb = (h: string) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
const recolor = (c: CarDef, i: number) => { const h = OLD[i - c.colors.length]; if (!h) return i; const a = rgb(h), d = [...c.colors, ...EXTRA[c.id]].map((x) => rgb(x).reduce((q, v, k) => q + (v - a[k]) ** 2, 0)); return d.indexOf(Math.min(...d)); };
/** had — всё купленное, вместе с тем, чего в каталоге больше нет. Чужая деталь на машине меняется на свою, она уже оплачена; used — что так обменяли */
function setup(car: string, q: any, had: Set<unknown>, parts: Set<string>, used: Set<string>): Setup {
  const r: Setup = { t: {}, c: {}, plate: cleanPlate(q.tune?.plate) }, t = q.tune?.t ?? { rim: q.rim }, c = q.tune?.c ?? { rim: q.rimColor };
  for (const k of CATS) {
    const key = k.id + ':' + t[k.id], i = had.has(key) || had.has(bought(k.id, t[k.id], car)) ? k.items.find((x) => x.id === t[k.id]) : undefined; if (i && fits(i, car)) r.t[k.id] = i.id;
    else if (i || (had.has(key) && key in GONE && k.id !== 'kit')) { const x = insteadOf(k, i?.price ?? GONE[key], car); r.t[k.id] = x.id; parts.add(bought(k.id, x.id, car)); used.add(key); }
    const v = n(c[k.id], (k.colors?.length ?? 1) - 1); if (v) r.c[k.id] = v;
  }
  return r;
}
/** Повреждённое или чужое сохранение не ломает запуск */
export function parse(raw: string): Save {
  const s = fresh();
  try {
    const o = JSON.parse(raw); if (!o || typeof o !== 'object') return s;
    s.best = n(o.best); s.coins = n(o.coins); s.runs = n(o.runs); s.quality = o.quality === undefined ? 2 : o.quality === -1 ? -1 : n(o.quality, 2); s.autoQ = o.autoQ !== false; s.hold = n(o.hold, 9); s.shake = o.shake !== false; s.cam = o.cam === 3 ? 3 : 1; s.pad = o.pad === 2 ? 2 : 1; s.vib = o.vib !== false; s.snd = o.snd !== false; s.mus = o.mus !== false; s.map = o.map === 1 ? 1 : o.map === 2 ? 2 : o.map === 3 ? 3 : 0; s.lap = n(o.lap, 36e5);
    const had = new Set([...(Array.isArray(o.parts) ? o.parts : []), ...(Array.isArray(o.rims) ? o.rims.map((r: unknown) => 'rim:' + r) : [])]); // rims — сохранения до большого тюнинга
    const parts = new Set<string>(), used = new Set<string>();
    for (const c of CARS) { const q = o.owned?.[c.id]; if (q) s.owned[c.id] = { up: { handling: n(q.up?.handling, UPGRADE_MAX), nitro: n(q.up?.nitro, UPGRADE_MAX), armor: n(q.up?.armor, UPGRADE_MAX) }, color: o.v === 2 ? n(q.color, c.colors.length + EXTRA[c.id].length - 1) : recolor(c, n(q.color, 15)), tune: setup(c.id, q, had, parts, used), set: drive(q.set) }; }
    for (const c of CATS) if (c.id !== 'rim') for (const i of c.items) { const k = c.id + ':' + i.id; if (!had.has(k)) continue; if (!i.only || s.owned[i.only]) parts.add(k); else if (!used.has(k)) s.coins += i.price; } // деталь для машины, которой у игрока нет, возвращается монетами
    for (const i of cat('rim').items) for (const { id } of CARS) { const k = bought('rim', i.id, id); if (s.owned[id] && (had.has(k) || had.has('rim:' + i.id))) parts.add(k); else if (had.has(k)) s.coins += i.price; } // раньше диск был один на все машины: он остаётся на каждой, что уже есть
    for (const k in GONE) if (had.has(k) && !used.has(k)) s.coins += GONE[k];
    s.parts = CATS.flatMap((c) => c.items.flatMap((i) => [...new Set(CARS.map((q) => bought(c.id, i.id, q.id)))])).filter((k) => parts.has(k));
    s.tasks = clean(o.tasks); s.done = n(o.done); for (const k of ['near', 'slide', 'flee'] as const) s.sum[k] = n(o.sum?.[k]); s.gift = { day: n(o.gift?.day), n: n(o.gift?.n, GIFTS.length) };
    if (s.owned[o.car]) s.car = o.car;
  } catch { /* пустое сохранение */ }
  return s;
}
export const store = (s: Save) => sdk.save(JSON.stringify(s));
