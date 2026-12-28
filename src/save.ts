import { CARS, DRIVE, DRIVE_MAX, UPGRADE_MAX, type Drive } from './config.ts';
import { CATS, cleanPlate, EXTRA, GONE, type Setup } from './parts.ts';
import { GIFTS, type Gift } from './offers.ts';
import { sdk } from './sdk.ts';
import { clean, type Task } from './tasks.ts';
export interface CarSave { up: { handling: number; nitro: number; armor: number }; color: number; /** тюнинг: товар и цвет по разделам, номер */ tune: Setup; /** настройка под стиль езды */ set: Drive }
export interface Save { v: 1; best: number; coins: number; runs: number; car: string; owned: Record<string, CarSave>; /** −1 минимальная … 2 высокая */ quality: number; autoQ: boolean; /** сколько запусков не пробовать графику выше: она уже тормозила */ hold: number; shake: boolean; cam: 1 | 3; /** руль на экране: 0 — баранка, 1 — стрелки */ pad: 0 | 1; vib: boolean; /** звуки и музыка, выбор игрока */ snd: boolean; mus: boolean; /** карта: 0 — город, 1 — за городом, 2 — серпантин, 3 — дрифт-трасса */ map: 0 | 1 | 2 | 3; /** лучший круг дрифт-трассы, мс; 0 — ещё нет */ lap: number; /** купленный тюнинг: 'раздел:товар' */ parts: string[]; /** активные задания и сколько выполнено за всё время */ tasks: Task[]; done: number; /** сделано за всё время, для открытия машин: обгоны впритирку, очки в заносах, побеги от полиции */ sum: Sum; /** подарки за рекламу */ gift: Gift }
export interface Sum { near: number; slide: number; flee: number }
export const fresh = (): Save => ({ v: 1, best: 0, coins: 0, runs: 0, car: CARS[0].id, owned: { [CARS[0].id]: newCar() }, quality: 2, autoQ: true, hold: 0, shake: true, cam: 1, pad: 0, vib: true, snd: true, mus: true, map: 0, lap: 0, parts: [], tasks: [], done: 0, sum: { near: 0, slide: 0, flee: 0 }, gift: { day: 0, n: 0 } });
/** Игра с нуля: пропадают машины, монеты и время круга, остаются настройки, выбранная карта, счёт подарков за день и рекорд: его уже знает YouTube, и числа не должны расходиться */
export const restart = ({ best, quality, autoQ, shake, cam, pad, vib, snd, mus, map, gift }: Save): Save => ({ ...fresh(), best, quality, autoQ, shake, cam, pad, vib, snd, mus, map, gift });
export const newCar = (): CarSave => ({ up: { handling: 0, nitro: 0, armor: 0 }, color: 0, tune: { t: {}, c: {}, plate: '' }, set: { ...DRIVE } });
const n = (x: unknown, max = 1e12) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(max, Math.max(0, Math.floor(x))) : 0);
const drive = (x: any): Drive => { const r = { ...DRIVE }; for (const k of ['lock', 'susp', 'tyre'] as const) if (typeof x?.[k] === 'number') r[k] = n(x[k], DRIVE_MAX[k]); return r; };
function setup(q: any, parts: string[]): Setup {
  const r: Setup = { t: {}, c: {}, plate: cleanPlate(q.tune?.plate) }, t = q.tune?.t ?? { rim: q.rim }, c = q.tune?.c ?? { rim: q.rimColor };
  for (const k of CATS) { if (parts.includes(k.id + ':' + t[k.id])) r.t[k.id] = t[k.id]; const v = n(c[k.id], (k.colors?.length ?? 1) - 1); if (v) r.c[k.id] = v; }
  return r;
}
/** Повреждённое или чужое сохранение не ломает запуск */
export function parse(raw: string): Save {
  const s = fresh();
  try {
    const o = JSON.parse(raw); if (!o || typeof o !== 'object') return s;
    s.best = n(o.best); s.coins = n(o.coins); s.runs = n(o.runs); s.quality = o.quality === undefined ? 2 : o.quality === -1 ? -1 : n(o.quality, 2); s.autoQ = o.autoQ !== false; s.hold = n(o.hold, 9); s.shake = o.shake !== false; s.cam = o.cam === 3 ? 3 : 1; s.pad = o.pad === 1 ? 1 : 0; s.vib = o.vib !== false; s.snd = o.snd !== false; s.mus = o.mus !== false; s.map = o.map === 1 ? 1 : o.map === 2 ? 2 : o.map === 3 ? 3 : 0; s.lap = n(o.lap, 36e5);
    const had = new Set([...(Array.isArray(o.parts) ? o.parts : []), ...(Array.isArray(o.rims) ? o.rims.map((r: unknown) => 'rim:' + r) : [])]); // rims — сохранения до большого тюнинга
    s.parts = CATS.flatMap((c) => c.items.map((i) => c.id + ':' + i.id)).filter((k) => had.has(k));
    for (const k in GONE) if (had.has(k)) s.coins += GONE[k];
    for (const c of CARS) { const q = o.owned?.[c.id]; if (q) s.owned[c.id] = { up: { handling: n(q.up?.handling, UPGRADE_MAX), nitro: n(q.up?.nitro, UPGRADE_MAX), armor: n(q.up?.armor, UPGRADE_MAX) }, color: n(q.color, c.colors.length + EXTRA.length - 1), tune: setup(q, s.parts), set: drive(q.set) }; }
    s.tasks = clean(o.tasks); s.done = n(o.done); for (const k of ['near', 'slide', 'flee'] as const) s.sum[k] = n(o.sum?.[k]); s.gift = { day: n(o.gift?.day), n: n(o.gift?.n, GIFTS.length) };
    if (s.owned[o.car]) s.car = o.car;
  } catch { /* пустое сохранение */ }
  return s;
}
export const store = (s: Save) => sdk.save(JSON.stringify(s));
