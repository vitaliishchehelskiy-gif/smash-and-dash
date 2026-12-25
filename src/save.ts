import { CARS, UPGRADE_MAX } from './config.ts';
import { CATS, cleanPlate, EXTRA, GONE, type Setup } from './parts.ts';
import { sdk } from './sdk.ts';
export interface CarSave { up: { handling: number; nitro: number; armor: number }; color: number; /** тюнинг: товар и цвет по разделам, номер */ tune: Setup }
export interface Save { v: 1; best: number; coins: number; runs: number; car: string; owned: Record<string, CarSave>; quality: number; autoQ: boolean; shake: boolean; cam: 1 | 3; /** руль на экране: 0 — баранка, 1 — стрелки */ pad: 0 | 1; vib: boolean; /** стартовый подарок уже выдан */ gift: boolean; /** карта: 0 — город, 1 — за городом, 2 — серпантин */ map: 0 | 1 | 2; /** купленный тюнинг: 'раздел:товар' */ parts: string[] }
export const fresh = (): Save => ({ v: 1, best: 0, coins: 0, runs: 0, car: CARS[0].id, owned: { [CARS[0].id]: newCar() }, quality: 2, autoQ: true, shake: true, cam: 1, pad: 0, vib: true, gift: false, map: 0, parts: [] });
export const GIFT = 1_000_000;
/** Подарок в версии по ссылке: один раз доводит баланс до миллиона, потраченное потом не возвращает */
export const giveGift = (s: Save) => { if (s.gift) return false; s.gift = true; s.coins = Math.max(s.coins, GIFT); return true; };
export const newCar = (): CarSave => ({ up: { handling: 0, nitro: 0, armor: 0 }, color: 0, tune: { t: {}, c: {}, plate: '' } });
const n = (x: unknown, max = 1e12) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(max, Math.max(0, Math.floor(x))) : 0);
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
    s.best = n(o.best); s.coins = n(o.coins); s.runs = n(o.runs); s.quality = o.quality === undefined ? 2 : n(o.quality, 2); s.autoQ = o.autoQ !== false; s.shake = o.shake !== false; s.cam = o.cam === 3 ? 3 : 1; s.pad = o.pad === 1 ? 1 : 0; s.vib = o.vib !== false; s.gift = o.gift === true; s.map = o.map === 1 ? 1 : o.map === 2 ? 2 : 0;
    const had = new Set([...(Array.isArray(o.parts) ? o.parts : []), ...(Array.isArray(o.rims) ? o.rims.map((r: unknown) => 'rim:' + r) : [])]); // rims — сохранения до большого тюнинга
    s.parts = CATS.flatMap((c) => c.items.map((i) => c.id + ':' + i.id)).filter((k) => had.has(k));
    for (const k in GONE) if (had.has(k)) s.coins += GONE[k];
    for (const c of CARS) { const q = o.owned?.[c.id]; if (q) s.owned[c.id] = { up: { handling: n(q.up?.handling, UPGRADE_MAX), nitro: n(q.up?.nitro, UPGRADE_MAX), armor: n(q.up?.armor, UPGRADE_MAX) }, color: n(q.color, c.colors.length + EXTRA.length - 1), tune: setup(q, s.parts) }; }
    if (s.owned[o.car]) s.car = o.car;
  } catch { /* пустое сохранение */ }
  return s;
}
export const store = (s: Save) => sdk.save(JSON.stringify(s));
