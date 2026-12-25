// Голоса моторов. Основа — цикл двигателя: за два оборота вала срабатывают все цилиндры, поэтому у V8 главная гармоника 8-я, у рядной шестёрки 6-я.
interface Voice {
  idle: number; red: number; /** гармоники цикла: номер и сила */ h: Record<number, number>;
  /** перегруз, хрип выхлопа, гул корпуса: частота и подъём в дБ, верх среза на холостых и на максимуме, громкость */ drive: number; rasp: number; body: [number, number]; cut: [number, number]; vol: number;
  /** неровность холостых, свист турбины, стрельба при сбросе газа */ lump: number; turbo: number; pops: number;
}
export const VOICES: Record<string, Voice> = {
  car1: { idle: 720, red: 6300, h: { 1: 0.06, 2: 0.14, 3: 0.3, 4: 0.5, 5: 0.34, 6: 0.2, 7: 0.2, 8: 1, 9: 0.24, 11: 0.22, 12: 0.4, 13: 0.18, 16: 0.62, 20: 0.22, 24: 0.32, 32: 0.18, 40: 0.1 }, drive: 2.6, rasp: 0.32, body: [115, 7], cut: [720, 3400], vol: 1, lump: 0.3, turbo: 0, pops: 1 }, // большой V8: бурлит
  car2: { idle: 830, red: 7200, h: { 3: 0.26, 6: 1, 9: 0.2, 12: 0.72, 15: 0.16, 18: 0.46, 24: 0.28, 30: 0.18, 36: 0.12, 48: 0.06 }, drive: 1.9, rasp: 0.22, body: [260, 5], cut: [780, 4400], vol: 1, lump: 0.1, turbo: 0, pops: 0.7 }, // рядная шестёрка: ровный металлический рык
  car3: { idle: 900, red: 6800, h: { 2: 0.42, 4: 1, 6: 0.34, 8: 0.78, 10: 0.18, 12: 0.5, 16: 0.38, 20: 0.24, 24: 0.16, 32: 0.1, 44: 0.06 }, drive: 2.3, rasp: 0.3, body: [330, 6], cut: [860, 3900], vol: 1, lump: 0.14, turbo: 1, pops: 0.8 }, // злая четвёрка с турбиной
  car4: { idle: 640, red: 6700, h: { 2: 0.1, 3: 0.1, 4: 0.42, 5: 0.12, 6: 0.14, 8: 1, 10: 0.1, 12: 0.3, 16: 0.5, 24: 0.2, 32: 0.08 }, drive: 1.7, rasp: 0.16, body: [85, 8], cut: [580, 2600], vol: 1, lump: 0.16, turbo: 0.55, pops: 0.45 }, // V8 с двумя турбинами: низко и глухо
  car5: { idle: 950, red: 8800, h: { 3: 0.05, 5: 0.42, 7: 0.06, 10: 1, 13: 0.05, 15: 0.4, 20: 0.86, 25: 0.26, 30: 0.55, 40: 0.32, 50: 0.16, 60: 0.08 }, drive: 1.6, rasp: 0.18, body: [720, 6], cut: [700, 7200], vol: 1, lump: 0.08, turbo: 0, pops: 0.6 }, // V10: визжит на верхах
};
/** Выравнивает моторы по громкости; подобрано измерением */
const LEVEL: Record<string, number> = { car1: 1.08, car2: 1, car3: 0.95, car4: 1.12, car5: 0.68 };

export class Engine {
  private c: BaseAudioContext; private v: Voice; private noise: AudioBuffer; private oscs: OscillatorNode[] = []; private src: AudioScheduledSourceNode[] = [];
  private pre: GainNode; private lp: BiquadFilterNode; private out: GainNode; private cutG: GainNode; private raspG: GainNode; private lumpG: GainNode; private lfo: OscillatorNode; private tw?: { o: OscillatorNode; g: GainNode };
  private boost = 0; private load = 0;
  constructor(c: BaseAudioContext, id: string, noise: AudioBuffer, to: AudioNode) {
    const v = (this.v = VOICES[id] ?? VOICES.car1); this.c = c; this.noise = noise;
    const top = Math.max(...Object.keys(v.h).map(Number)) + 1, re = new Float32Array(top), im = new Float32Array(top); for (const k in v.h) { const a = Math.sin(+k * 12.9898) * 43758.5, p = (a - Math.floor(a)) * 1.7; re[+k] = v.h[k] * Math.sin(p); im[+k] = v.h[k] * Math.cos(p); }
    const wave = c.createPeriodicWave(re, im), sh = c.createWaveShaper(), n = 1024, cv = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; cv[i] = Math.tanh((x + 0.12) * v.drive) - Math.tanh(0.12 * v.drive); } sh.curve = cv; sh.oversample = '2x'; // несимметричный перегруз добавляет чётные гармоники, как у выхлопа
    this.pre = c.createGain(); this.lumpG = c.createGain(); this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.Q.value = 0.7; const bd = c.createBiquadFilter(); bd.type = 'peaking'; bd.frequency.value = v.body[0]; bd.gain.value = v.body[1]; bd.Q.value = 0.9; const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 32;
    this.out = c.createGain(); this.out.gain.value = 0; this.cutG = c.createGain();
    for (const d of [0, 7]) { const o = c.createOscillator(); o.setPeriodicWave(wave); o.detune.value = d; o.frequency.value = v.idle / 120; o.connect(this.pre); this.oscs.push(o); } // два ряда цилиндров чуть расходятся
    // Хрип: шум, который открывается в такт вспышкам
    const ns = c.createBufferSource(); ns.buffer = noise; ns.loop = true; const nf = c.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 900 + v.body[0]; nf.Q.value = 0.6; this.raspG = c.createGain(); this.raspG.gain.value = 0; const am = c.createGain(); am.gain.value = 0; this.oscs[0].connect(am.gain); ns.connect(nf).connect(am).connect(this.raspG).connect(this.lp);
    this.lfo = c.createOscillator(); this.lfo.frequency.value = 3; const lg = c.createGain(); lg.gain.value = v.lump * 0.5; this.lfo.connect(lg).connect(this.lumpG.gain);
    this.pre.connect(sh).connect(this.lumpG).connect(this.lp).connect(bd).connect(hp).connect(this.cutG).connect(this.out).connect(to); this.lump = lg;
    this.src.push(...this.oscs, ns, this.lfo);
    if (v.turbo) { const o = c.createOscillator(), g = c.createGain(); g.gain.value = 0; o.frequency.value = 2400; o.connect(g).connect(this.out); this.tw = { o, g }; this.src.push(o); }
    for (const s of this.src) s.start(); this.level = LEVEL[id] ?? 1;
  }
  private lump: GainNode; private level: number;
  /** rpm 0..1, load 0..1, t — момент времени. Возвращает силу хлопка турбины или выстрелов, если газ бросили */
  set(on: boolean, rpm: number, load: number, nitro: number, dt: number, t = this.c.currentTime) {
    const v = this.v, r = Math.max(0, (rpm - 0.14) / 0.86), hz = (v.idle + (v.red - v.idle) * Math.min(1.05, r)) / 120, set = (p: AudioParam, x: number, k = 0.035) => p.setTargetAtTime(x, t, k);
    this.boost += (load * Math.min(1, r * 1.8) - this.boost) * Math.min(1, dt * (load > 0.5 ? 2.2 : 6));
    for (const o of this.oscs) set(o.frequency, hz); set(this.lfo.frequency, hz * 0.5); set(this.lump.gain, v.lump * 0.5 * Math.max(0, 1 - r * 2.4));
    set(this.pre.gain, 0.42 + load * 0.75); set(this.raspG.gain, v.rasp * (0.25 + load * 0.9) * (0.35 + r)); set(this.lp.frequency, v.cut[0] + (v.cut[1] - v.cut[0]) * r * (0.3 + 0.7 * load) + load * 260 + nitro * 900);
    set(this.out.gain, on ? this.level * v.vol * (0.24 - r * 0.02 + load * 0.08 + nitro * 0.04) : 0, 0.05);
    if (this.tw) { set(this.tw.o.frequency, 2100 + this.boost * 5200); set(this.tw.g.gain, on ? v.turbo * this.boost * 0.028 : 0); }
    const lift = this.load > 0.6 && load < 0.15 && r > 0.4; this.load = lift || load > this.load ? load : this.load + (load - this.load) * Math.min(1, dt * 12); if (!lift || !on) return; // бросили газ
    if (v.turbo && this.boost > 0.45) this.blow(t, v.turbo * this.boost); if (v.pops) for (let i = 0, n = 2 + Math.floor(Math.random() * 4 * v.pops), at = t + 0.09; i < n; i++, at += 0.05 + Math.random() * 0.13) this.pop(at, v.pops * (0.5 + Math.random() * 0.5));
  }
  /** Переключение: на миг пропадает тяга */
  shift(t = this.c.currentTime) { const g = this.cutG.gain; g.cancelScheduledValues(t); g.setValueAtTime(1, t); g.linearRampToValueAtTime(0.3, t + 0.03); g.linearRampToValueAtTime(1, t + 0.13); if (this.v.pops > 0.65) this.pop(t + 0.06, this.v.pops * 0.55); }
  private hiss(t: number, type: BiquadFilterType, f0: number, f1: number, dur: number, vol: number, q: number) {
    const c = this.c, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f).connect(g).connect(this.out); s.start(t, Math.random()); s.stop(t + dur);
  }
  private pop(t: number, k: number) { this.hiss(t, 'lowpass', 1500, 240, 0.075, 2.4 * k, 1.5); this.hiss(t, 'bandpass', 170, 90, 0.11, 3 * k, 2); }
  private blow(t: number, k: number) { this.hiss(t, 'bandpass', 4200, 1700, 0.34, 1.5 * k, 1.1); }
  stop() { const t = this.c.currentTime; this.out.gain.setTargetAtTime(0, t, 0.03); for (const s of this.src) s.stop(t + 0.25); setTimeout(() => this.out.disconnect(), 400); }
}
