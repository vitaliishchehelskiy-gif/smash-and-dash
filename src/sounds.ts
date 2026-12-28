/** Список записей из public/snd: откуда они и как сделаны — tools/prep-sounds.py */
/** Петли: где в файле начало и сколько длится, секунды (печатает tools/prep-sounds.py) */
export const LOOPS: Record<string, [number, number]> = { idle: [0.12, 2.582109], mid: [0.12, 3.30712], load: [0.12, 1.700091], rub: [0.12, 1.4], skid: [0.12, 2.750045], wind: [0.12, 3.599977], jet: [0.12, 2.7], siren: [0.12, 3.03], garage: [0.12, 64], race: [0.12, 80] };
export const SHOTS = ['crash1', 'crash2', 'hit1', 'hit2', 'bump', 'glass1', 'glass2', 'scrape', 'gear', 'pop', 'blow', 'boost', 'near', 'police', 'task', 'full', 'click', 'buy', 'deny'];
export const TRACKS = ['garage', 'race'] as const;
export type Track = (typeof TRACKS)[number];
export type Bufs = Record<string, AudioBuffer>;
/** Запись, готовая к запуску: петля крутится между своими границами */
export function source(c: BaseAudioContext, bufs: Bufs, name: string) { const s = c.createBufferSource(), l = LOOPS[name]; s.buffer = bufs[name]; if (l) { s.loop = true; s.loopStart = l[0]; s.loopEnd = l[0] + l[1]; } return s; }
