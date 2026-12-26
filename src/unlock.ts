// Машины открываются за победы: у каждой две цели. Выполнены обе — машина достаётся бесплатно; за монеты можно взять и раньше.
import { CARS } from './config.ts';
import { clock, lang, num } from './i18n.ts';
import { newCar, type Save } from './save.ts';

/** done — заданий выполнено, slide — очков в заносах, near — обгонов впритирку, flee — побегов от полиции (всё за всё время); lap — круг дрифт-трассы, секунд */
export interface Goal { k: 'done' | 'slide' | 'near' | 'flee' | 'lap'; n: number }
export const GOALS: Record<string, [Goal, Goal]> = {
  car2: [{ k: 'done', n: 3 }, { k: 'slide', n: 5000 }],
  car3: [{ k: 'done', n: 8 }, { k: 'near', n: 60 }],
  car4: [{ k: 'done', n: 15 }, { k: 'flee', n: 4 }],
  car5: [{ k: 'done', n: 25 }, { k: 'lap', n: 62 }],
};
const TEXT: Record<Goal['k'], [ru: string, en: string]> = {
  done: ['Выполни заданий', 'Complete tasks'], slide: ['Набери очков в заносах', 'Score drift points'], near: ['Обгони впритирку', 'Pass cars closely'], flee: ['Уйди от полиции', 'Escape the police'], lap: ['Круг дрифт-трассы быстрее', 'Drift track lap under'],
};
type Progress = Pick<Save, 'done' | 'lap' | 'sum' | 'owned'>;
const value = (g: Goal, s: Progress) => (g.k === 'done' ? s.done : g.k === 'lap' ? s.lap / 1000 : s.sum[g.k]);
export const reached = (g: Goal, s: Progress) => (g.k === 'lap' ? s.lap > 0 && s.lap <= g.n * 1000 : value(g, s) >= g.n);
export interface GoalRow { text: string; now: string; k: number; ok: boolean }
/** Цели машины для показа: текст, сколько сделано и доля 0..1 */
export const goalRows = (car: string, s: Progress): GoalRow[] => (GOALS[car] ?? []).map((g) => {
  const v = value(g, s), ok = reached(g, s), text = TEXT[g.k][lang() === 'ru' ? 0 : 1];
  return g.k === 'lap' ? { text: `${text} ${clock(g.n)}`, now: s.lap ? clock(v) : '–', k: v ? Math.min(1, g.n / v) : 0, ok } : { text, now: `${num(Math.min(v, g.n))} / ${num(g.n)}`, k: Math.min(1, v / g.n), ok };
});
/** Ближайшая ещё не открытая машина */
export const nextCar = (s: Progress) => CARS.find((c) => !s.owned[c.id])?.id ?? '';
/** Отдаёт машины, у которых выполнены обе цели; возвращает только что открытые */
export function award(s: Progress): string[] {
  const won = CARS.filter((c) => !s.owned[c.id] && GOALS[c.id]?.every((g) => reached(g, s))).map((c) => c.id); for (const id of won) s.owned[id] = newCar(); return won;
}
