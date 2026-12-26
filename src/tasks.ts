import { makeRng } from './rng.ts';
import type { Sim } from './sim.ts';

/** Задание на заезд: вид и уровень сложности 0..2 */
export interface Task { k: string; l: number }
interface Kind { id: string; goal: number[]; pay: number[]; text: [ru: string, en: string]; /** сколько сделано в этом заезде */ of: (s: Sim) => number }
/** {n} в тексте — цель */
export const TASKS: Kind[] = [
  { id: 'hold', goal: [3, 5, 8], pay: [300, 700, 1500], text: ['Продержи занос {n} с', 'Hold a drift for {n} s'], of: (s) => s.stat.drift },
  { id: 'near', goal: [6, 10, 20], pay: [300, 700, 1500], text: ['Обгони {n} машин впритирку', 'Pass {n} cars closely'], of: (s) => s.nearCount },
  { id: 'chain', goal: [3, 4, 5], pay: [250, 600, 1200], text: ['Собери серию обгонов ×{n}', 'Reach a ×{n} pass chain'], of: (s) => s.stat.chain },
  { id: 'slide', goal: [600, 1500, 4000], pay: [300, 700, 1600], text: ['Набери {n} очков в заносах', 'Score {n} drift points'], of: (s) => s.stat.slide },
  { id: 'speed', goal: [160, 185, 230], pay: [200, 450, 1200], text: ['Разгонись до {n} км/ч', 'Reach {n} km/h'], of: (s) => s.maxSpeed * 3.6 },
  { id: 'clean', goal: [1000, 2000, 4000], pay: [300, 800, 2000], text: ['Проедь {n} м без ударов', 'Drive {n} m without a crash'], of: (s) => s.stat.clean },
  { id: 'dist', goal: [2000, 4000, 7000], pay: [250, 600, 1400], text: ['Проедь {n} м за заезд', 'Drive {n} m in one run'], of: (s) => s.s },
  { id: 'nitro', goal: [2, 4, 7], pay: [200, 500, 1100], text: ['Включи нитро, раз: {n}', 'Fire nitro, times: {n}'], of: (s) => s.stat.nitro },
  { id: 'score', goal: [4000, 9000, 20000], pay: [300, 800, 2000], text: ['Набери {n} очков', 'Score {n} points'], of: (s) => s.score },
  { id: 'flee', goal: [1, 2, 3], pay: [1000, 2200, 4000], text: ['Уйди от полиции: {n}', 'Escape the police: {n}'], of: (s) => s.police.escaped },
  { id: 'cops', goal: [1, 2, 4], pay: [900, 2000, 4500], text: ['Разбей полицейских: {n}', 'Wreck police cars: {n}'], of: (s) => s.police.wrecked },
];
export const kindOf = (t: Task) => TASKS.find((k) => k.id === t.k)!;
export const goalOf = (t: Task) => kindOf(t).goal[t.l];
export const payOf = (t: Task) => kindOf(t).pay[t.l];
const COP = ['flee', 'cops']; // про полицию — не больше одного сразу
/** Заменяет выполненные и негодные задания новыми; done — сколько выполнено за всё время, от него растёт сложность */
export function refill(list: Task[], done: number, first: boolean): Task[] {
  if (first && !list.length) return [{ k: 'hold', l: 0 }, { k: 'near', l: 0 }, { k: 'speed', l: 0 }];
  const out = list.slice(0, 3), r = makeRng(done * 7919 + out.length * 101 + 17);
  while (out.length < 3) { const free = TASKS.filter((k) => !out.some((t) => t.k === k.id || (COP.includes(t.k) && COP.includes(k.id)))), k = free[Math.floor(r() * free.length)]; out.push({ k: k.id, l: Math.min(2, Math.floor((done / 10) * (0.6 + r() * 0.8))) }); }
  return out;
}
/** На дрифт-трассе нет машин, полиции и длинных прямых: эти задания ждут другой карты */
export const onTrack = (t: Task) => !['near', 'chain', 'speed', ...COP].includes(t.k);
/** Выполнено ли задание в этом заезде */
export const met = (t: Task, s: Sim) => kindOf(t).of(s) >= goalOf(t);
/** Текст задания и сделанное: 0..1 и строкой */
export const label = (t: Task, ru: boolean) => kindOf(t).text[ru ? 0 : 1].replace('{n}', goalOf(t).toLocaleString(ru ? 'ru-RU' : 'en-US'));
export const part = (t: Task, s: Sim) => Math.max(0, Math.min(1, kindOf(t).of(s) / goalOf(t)));
export function clean(x: unknown): Task[] {
  const out: Task[] = []; if (Array.isArray(x)) for (const t of x) if (TASKS.some((k) => k.id === t?.k) && [0, 1, 2].includes(t.l) && !out.some((o) => o.k === t.k) && out.length < 3) out.push({ k: t.k, l: t.l }); return out;
}
