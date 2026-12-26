// Предложения за рекламу: подарки дня и множитель монет. Здесь только расчёты, кнопки — в ui.ts, награды — в main.ts

/** Подарки за один день: каждый следующий больше, назавтра всё сначала */
export const GIFTS = [400, 600, 1000, 1500, 2500];
export interface Gift { /** номер дня */ day: number; /** сколько забрано за этот день */ n: number }
export const today = (d = new Date()) => Math.floor((d.getTime() - d.getTimezoneOffset() * 6e4) / 864e5);
/** Ближайший подарок: который по счёту, сколько монет в нём и в следующем; pay = 0 — на сегодня всё */
export function giftOf(g: Gift, day = today()) { const i = g.day === day ? g.n : 0; return { i, pay: GIFTS[i] ?? 0, next: GIFTS[i + 1] ?? 0 }; }
export const giftTaken = (g: Gift, day = today()): Gift => ({ day, n: giftOf(g, day).i + 1 });

/** Шкала множителя: во сколько раз и какую долю шкалы занимает */
export const SCALE: [k: number, w: number][] = [[2, 0.27], [3, 0.17], [5, 0.12], [3, 0.17], [2, 0.27]];
const SWEEP = 1150; // мс от края до края
/** Где бегунок, 0..1: ходит туда и обратно */
export const needle = (ms: number) => { const q = (Math.max(0, ms) / SWEEP) % 2; return q > 1 ? 2 - q : q; };
/** Множитель под бегунком */
export function multAt(x: number) { let e = 0; for (const [k, w] of SCALE) if (x < (e += w)) return k; return SCALE[SCALE.length - 1][0]; }
