import { source, type Bufs } from './sounds.ts';
/** Голоса моторов. Звук — три записи настоящих двигателей (холостые, ровный ход, разгон под газом), у каждой машины свой тон, сведение и выхлоп.
 *  Тон считается по вспышкам: за два оборота вала срабатывают все цилиндры, поэтому V8 на тех же оборотах звучит выше четвёрки. */
interface Voice {
  idle: number; red: number; /** цилиндров */ fire: number; /** громкость записи октавой ниже: рокот двух рядов цилиндров */ sub: number;
  /** перегруз, гул корпуса: частота и подъём в дБ, верх среза на холостых и на максимуме, громкость */ drive: number; body: [number, number]; cut: [number, number]; vol: number;
  /** неровность холостых, сброс турбины, стрельба при сбросе газа */ lump: number; turbo: number; pops: number;
}
export const VOICES: Record<string, Voice> = {
  car1: { idle: 720, red: 6300, fire: 8, sub: 1, drive: 2.4, body: [115, 7], cut: [900, 2300], vol: 1, lump: 0.3, turbo: 0, pops: 1 }, // большой V8: бурлит
  car2: { idle: 830, red: 7200, fire: 6, sub: 0.25, drive: 1.6, body: [260, 4], cut: [1000, 2700], vol: 1, lump: 0.1, turbo: 0, pops: 0.7 }, // рядная шестёрка: ровный рык
  car3: { idle: 900, red: 6800, fire: 4, sub: 0.2, drive: 2.6, body: [330, 5], cut: [1100, 2900], vol: 1, lump: 0.14, turbo: 1, pops: 0.8 }, // злая четвёрка с турбиной
  car4: { idle: 640, red: 6700, fire: 8, sub: 0.75, drive: 1.5, body: [85, 8], cut: [700, 1800], vol: 1, lump: 0.16, turbo: 0.55, pops: 0.45 }, // V8 с двумя турбинами: низко и глухо
  car5: { idle: 950, red: 7800, fire: 10, sub: 0.9, drive: 1.5, body: [300, 4], cut: [800, 1700], vol: 1, lump: 0.08, turbo: 0, pops: 0.6 }, // V10: выше всех, но без писка
};
/** Выравнивает моторы по громкости; подобрано измерением */
const LEVEL: Record<string, number> = { car1: 1.05, car2: 1.6, car3: 1.2, car4: 1.35, car5: 1.15 };
/** Тон записей, Гц */
const TONE = { idle: 51, run: 240 };
const step = (x: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Engine {
  private c: BaseAudioContext; private v: Voice; private b: Bufs; private src: AudioScheduledSourceNode[] = []; private lay: Record<'idle' | 'mid' | 'load' | 'sub', { s: AudioBufferSourceNode; g: GainNode }>;
  private pre: GainNode; private lp: BiquadFilterNode; private out: GainNode; private cutG: GainNode; private lfo: OscillatorNode; private lump: GainNode; private level: number;
  private boost = 0; private load = 0;
  constructor(c: BaseAudioContext, id: string, bufs: Bufs, to: AudioNode) {
    const v = (this.v = VOICES[id] ?? VOICES.car1); this.c = c; this.b = bufs; this.level = LEVEL[id] ?? 1;
    const sh = c.createWaveShaper(), n = 1024, cv = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; cv[i] = (Math.tanh((x + 0.12) * v.drive) - Math.tanh(0.12 * v.drive)) / Math.tanh(v.drive); } sh.curve = cv; sh.oversample = '2x'; // несимметричный перегруз, как у выхлопа
    this.pre = c.createGain(); const lumpG = c.createGain(); this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.Q.value = 0.6; const bd = c.createBiquadFilter(); bd.type = 'peaking'; bd.frequency.value = v.body[0]; bd.gain.value = v.body[1]; bd.Q.value = 0.9; const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 32;
    this.out = c.createGain(); this.out.gain.value = 0; this.cutG = c.createGain();
    const layer = (name: 'idle' | 'mid' | 'load', at: number) => { const s = source(c, bufs, name), g = c.createGain(); g.gain.value = 0; if (name === 'idle') { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 380; f.Q.value = 0.4; s.connect(f).connect(g); } else s.connect(g); g.connect(this.pre); s.start(0, s.loopStart + at); this.src.push(s); return { s, g }; };
    this.lay = { idle: layer('idle', 0), mid: layer('mid', 0), load: layer('load', 0), sub: layer('mid', 1.3) };
    this.lfo = c.createOscillator(); this.lfo.frequency.value = 3; this.lump = c.createGain(); this.lump.gain.value = 0; this.lfo.connect(this.lump).connect(lumpG.gain); this.lfo.start(); this.src.push(this.lfo); // холостые чуть плавают
    this.pre.connect(sh).connect(lumpG).connect(bd).connect(this.lp).connect(hp).connect(this.cutG).connect(this.out).connect(to);
  }
  /** rpm 0..1, load 0..1, t — момент времени */
  set(on: boolean, rpm: number, load: number, nitro: number, dt: number, t = this.c.currentTime) {
    const v = this.v, r = Math.max(0, (rpm - 0.14) / 0.86), rev = v.idle + (v.red - v.idle) * Math.min(1.05, r), hz = (rev / 120) * v.fire, set = (p: AudioParam, x: number, k = 0.035) => p.setTargetAtTime(x, t, k), L = this.lay;
    this.boost += (load * Math.min(1, r * 1.8) - this.boost) * Math.min(1, dt * (load > 0.5 ? 2.2 : 6));
    const run = step(r, 0.02, 0.3), pull = 0.12 + 0.88 * load;
    set(L.idle.s.playbackRate, Math.min(2.4, hz / TONE.idle)); for (const k of ['mid', 'load'] as const) set(L[k].s.playbackRate, hz / TONE.run); set(L.sub.s.playbackRate, hz / TONE.run / 2);
    set(L.idle.g.gain, 2.2 * Math.min(1.3, (v.idle * v.fire) / 5760) * (1 - run)); set(L.mid.g.gain, run * (0.95 - 0.6 * load)); set(L.load.g.gain, (0.25 + 0.75 * run) * pull); set(L.sub.g.gain, v.sub * (0.35 + 0.65 * run));
    set(this.lfo.frequency, rev / 240); set(this.lump.gain, v.lump * 0.5 * Math.max(0, 1 - r * 2.4));
    set(this.pre.gain, 0.8 + load * 0.75); set(this.lp.frequency, v.cut[0] + (v.cut[1] - v.cut[0]) * r * (0.35 + 0.65 * load) + load * 350 + nitro * 400);
    set(this.out.gain, on ? this.level * v.vol * (0.24 - r * 0.02 + load * 0.08 + nitro * 0.04) : 0, 0.05);
    const lift = this.load > 0.6 && load < 0.15 && r > 0.4; this.load = lift || load > this.load ? load : this.load + (load - this.load) * Math.min(1, dt * 12); if (!lift || !on) return; // бросили газ
    if (v.turbo && this.boost > 0.45) this.one('blow', t, 2.2 * v.turbo * this.boost, 1); if (v.pops) for (let i = 0, n = 2 + Math.floor(Math.random() * 4 * v.pops), at = t + 0.09; i < n; i++, at += 0.05 + Math.random() * 0.13) this.pop(at, v.pops * (0.5 + Math.random() * 0.5));
  }
  /** Переключение: на миг пропадает тяга */
  shift(t = this.c.currentTime) { const g = this.cutG.gain; g.cancelScheduledValues(t); g.setValueAtTime(1, t); g.linearRampToValueAtTime(0.3, t + 0.03); g.linearRampToValueAtTime(1, t + 0.13); if (this.v.pops > 0.65) this.pop(t + 0.06, this.v.pops * 0.55); }
  private one(name: 'pop' | 'blow', t: number, vol: number, rate: number) { const s = source(this.c, this.b, name), g = this.c.createGain(); s.playbackRate.value = rate; g.gain.value = vol; s.connect(g).connect(this.out); s.start(t); }
  private pop(t: number, k: number) { this.one('pop', t, 2.6 * k, 0.75 + Math.random() * 0.4); }
  stop() { const t = this.c.currentTime; this.out.gain.setTargetAtTime(0, t, 0.03); for (const s of this.src) s.stop(t + 0.25); setTimeout(() => this.out.disconnect(), 400); }
}
