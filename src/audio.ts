import { Engine } from './engine.ts';
import { LOOPS, SHOTS, source, TRACKS, type Bufs, type Track } from './sounds.ts';
/** Общая громкость музыки: в заезде тише, чтобы мотор был главным */
const LOUD: Record<Track, number> = { garage: 0.75, race: 0.5 };

/** Весь звук игры: записи из public/snd. Кто угодно может заглушить: игрок (отдельно звуки и музыка), площадка, пауза с рекламой или свёрнутым окном */
export class Sound {
  private c: AudioContext | null = null; private bufs: Bufs = {}; private master!: GainNode; private fx!: GainNode; private mus!: GainNode;
  private eng: Engine | null = null; private id = 'car1'; private ready = false; private at = 0; private loops: Record<string, { s: AudioBufferSourceNode; g: GainNode }> = {};
  private track: Track | null = null; private now: { name: Track; s: AudioBufferSourceNode; g: GainNode } | null = null;
  private sfx = true; private music = true; private allowed = true; private held = false;
  /** Скачать записи. Зовётся, когда игра уже на экране: сначала звуки, потом музыка. gate — ждёт конца паузы: на ней качать нельзя */
  async load(gate: () => Promise<void>) {
    const get = async (names: readonly string[], rate: number) => { const o = new OfflineAudioContext(1, 1, rate); await Promise.all(names.map(async (n) => { try { const r = await fetch(`./snd/${n}.mp3`); this.bufs[n] = await o.decodeAudioData(await r.arrayBuffer()); } catch { /* нет одного звука — играем без него */ } })); };
    await gate(); await get([...Object.keys(LOOPS).filter((k) => !TRACKS.includes(k as Track)), ...SHOTS], 44100); this.ready = true; this.start();
    for (const t of TRACKS) { await gate(); await get([t], 32000); this.score(); } // выше 16 кГц в этих файлах ничего нет, а памяти уходит меньше
  }
  /** Вызывается из жеста пользователя */
  unlock() {
    if (this.c) { if (this.c.state !== 'running' && !this.held) void this.c.resume(); return; }
    try {
      const c = (this.c = new AudioContext()), comp = c.createDynamicsCompressor(); this.master = c.createGain(); this.fx = c.createGain(); this.mus = c.createGain(); this.fx.connect(this.master); this.mus.connect(this.master); this.master.connect(comp).connect(c.destination);
      for (const [p, v] of this.gains()) p.value = v;
      if (this.held) void c.suspend(); this.start(); this.score();
    } catch { this.c = null; }
  }
  /** Единственное место, где считается громкость */
  private gains(): [AudioParam, number][] { return [[this.master.gain, this.allowed && !this.held ? 0.5 : 0], [this.fx.gain, this.sfx ? 1 : 0], [this.mus.gain, this.music ? 1 : 0]]; }
  private apply() { if (this.c) for (const [p, v] of this.gains()) p.setTargetAtTime(v, this.c.currentTime, 0.03); }
  /** Выбор игрока в настройках */
  prefs(sfx: boolean, music: boolean) { if (sfx === this.sfx && music === this.music) return; this.sfx = sfx; this.music = music; this.apply(); this.score(); }
  /** Разрешает ли звук площадка */
  setEnabled(v: boolean) { this.allowed = v; this.apply(); }
  hold(v: boolean) { this.held = v; this.apply(); if (this.c) void (v ? this.c.suspend() : this.c.resume()); }
  private start() {
    const c = this.c; if (!c || !this.ready || this.eng) return;
    const loop = (name: string, type: BiquadFilterType, f: number, q = 0.5) => { if (!this.bufs[name]) return; const s = source(c, this.bufs, name), fl = c.createBiquadFilter(), g = c.createGain(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; s.connect(fl).connect(g).connect(this.fx); s.start(0, s.loopStart); this.loops[name] = { s, g }; };
    loop('siren', 'lowpass', 2200); loop('wind', 'lowpass', 1100); loop('rub', 'lowpass', 1700); loop('skid', 'lowpass', 1500); loop('jet', 'lowpass', 2400); this.motor();
  }
  private motor() { if (this.c && ['idle', 'mid', 'load', 'pop', 'blow'].every((k) => this.bufs[k])) this.eng = new Engine(this.c, this.id, this.bufs, this.fx); }
  /** Мотор машины: у каждой свой голос */
  engine(id: string) { if (this.id === id) return; this.id = id; if (this.eng) { this.eng.stop(); this.motor(); } }
  /** Какая музыка нужна сейчас. Смена плавная; выключенная музыка не крутится вовсе */
  play(name: Track | null) { if (this.track === name) return; this.track = name; this.score(); }
  private score() {
    const c = this.c, want = this.music ? this.track : null; if (!c || this.now?.name === want || (want && !this.bufs[want])) return; const t = c.currentTime;
    if (this.now) { this.now.g.gain.setTargetAtTime(0, t, 0.25); this.now.s.stop(t + 1.5); this.now = null; }
    if (want) { const s = source(c, this.bufs, want), g = c.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(LOUD[want], t, 0.4); s.connect(g).connect(this.mus); s.start(t, s.loopStart); this.now = { name: want, s, g }; }
  }
  private set(name: string, v: number, k = 0.06) { this.loops[name]?.g.gain.setTargetAtTime(v, this.c!.currentTime, k); }
  /** Сирена: 0 — нет погони, 1 — полиция рядом */
  siren(k: number) { if (this.c) this.set('siren', k * 0.3, 0.15); }
  /** rpm 0..1, load — нажат ли газ, скольжение 0..1, нитро 0..1, on — идёт заезд */
  drive(on: boolean, rpm: number, load: number, kmh: number, slip: number, nitro: number) {
    if (!this.c) return; const t = this.c.currentTime;
    this.eng?.set(on, rpm, load, nitro, Math.min(0.1, t - this.at)); this.at = t;
    this.set('wind', on ? Math.min(0.3, (kmh / 300) ** 2 * 0.36) : 0); this.set('jet', on ? nitro * 0.45 : 0);
    this.set('rub', on ? slip * 0.27 : 0); this.set('skid', on ? Math.max(0, slip - 0.35) * 0.28 : 0); this.loops.skid?.s.playbackRate.setTargetAtTime(0.6 + slip * 0.12, t, 0.1); // визг ниже записи: высокий звучал писком
  }
  private shot(name: string, vol: number, rate = 1, spread = 0.05) { if (!this.c || !this.bufs[name] || this.c.state !== 'running') return; const s = source(this.c, this.bufs, name), g = this.c.createGain(); s.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * spread); g.gain.value = vol; s.connect(g).connect(this.fx); s.start(); }
  near(chain: number) { this.shot('near', 0.6, 0.95 + chain * 0.04); this.shot('full', 0.3, 1.122 ** Math.min(6, chain), 0); }
  hit(big: boolean) { if (big) this.shot(Math.random() < 0.5 ? 'crash1' : 'crash2', 1.5); else { this.shot(Math.random() < 0.5 ? 'hit1' : 'hit2', 1.3); this.shot('bump', 0.7); } }
  shift() { this.eng?.shift(); this.shot('gear', 0.5); }
  bump() { this.shot('bump', 0.8); }
  /** Звон разбитой фары */
  glass() { this.shot(Math.random() < 0.5 ? 'glass1' : 'glass2', 0.6); }
  scrape() { this.shot('scrape', 0.4, 0.95, 0.12); }
  police() { this.shot('police', 0.4, 1, 0); }
  task() { this.shot('task', 0.6, 1, 0); }
  nitro() { this.shot('boost', 0.7); }
  full() { this.shot('full', 0.8, 1, 0); }
  click() { this.shot('click', 0.8); }
  buy() { this.shot('buy', 0.6, 1, 0); }
  deny() { this.shot('deny', 0.5, 1, 0); }
}
