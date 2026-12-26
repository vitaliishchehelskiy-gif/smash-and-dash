import { Engine } from './engine.ts';
/** Весь звук синтезируется, файлов нет. */
export class Sound {
  private c: AudioContext | null = null; private master!: GainNode; private noise!: AudioBuffer;
  private eng: Engine | null = null; private id = 'car1'; private bus!: GainNode; private sir!: GainNode; private so!: OscillatorNode; private at = 0; private wind!: GainNode; private tyre!: GainNode; private tf!: BiquadFilterNode; private nit!: GainNode;
  enabled = true; private held = false;
  /** Вызывается из жеста пользователя */
  unlock() {
    if (this.c) { if (this.c.state === 'suspended' && !this.held) void this.c.resume(); return; }
    try {
      const c = (this.c = new AudioContext()); this.master = c.createGain(); this.master.gain.value = this.enabled ? 0.5 : 0; const comp = c.createDynamicsCompressor(); this.master.connect(comp).connect(c.destination);
      this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.bus = c.createGain(); this.bus.connect(this.master); this.eng = new Engine(c, this.id, this.noise, this.bus);
      // Сирена: тон ходит вверх-вниз, из рупора — узкая полоса
      this.so = c.createOscillator(); this.so.type = 'sawtooth'; this.so.frequency.value = 950; const wob = c.createOscillator(), wg = c.createGain(), sf = c.createBiquadFilter(); wob.frequency.value = 0.42; wob.type = 'triangle'; wg.gain.value = 380; wob.connect(wg).connect(this.so.frequency); sf.type = 'bandpass'; sf.frequency.value = 1250; sf.Q.value = 1.4; this.sir = c.createGain(); this.sir.gain.value = 0; this.so.connect(sf).connect(this.sir).connect(this.master); wob.start(); this.so.start();
      const loop = (type: BiquadFilterType, f: number, q: number) => { const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(this.master); s.start(); return [g, fl] as const; };
      this.wind = loop('lowpass', 700, 0.4)[0]; [this.tyre, this.tf] = loop('bandpass', 620, 0.9); this.nit = loop('bandpass', 900, 0.8)[0];
      if (this.held) void c.suspend();
    } catch { this.c = null; }
  }
  setEnabled(v: boolean) { this.enabled = v; if (this.c) this.master.gain.setTargetAtTime(v ? 0.5 : 0, this.c.currentTime, 0.03); }
  hold(v: boolean) { this.held = v; if (this.c) void (v ? this.c.suspend() : this.c.resume()); }
  /** Мотор машины: у каждой свой голос */
  engine(id: string) { if (this.id === id && this.eng) return; this.id = id; if (this.c) { this.eng?.stop(); this.eng = new Engine(this.c, id, this.noise, this.bus); } }
  /** Сирена: 0 — нет погони, 1 — полиция рядом */
  siren(k: number) { if (this.c) this.sir.gain.setTargetAtTime(k * 0.14, this.c.currentTime, 0.15); }
  /** rpm 0..1, load — нажат ли газ, скольжение 0..1, нитро 0..1, on — идёт заезд */
  drive(on: boolean, rpm: number, load: number, kmh: number, slip: number, nitro: number) {
    if (!this.c) return; const t = this.c.currentTime, set = (p: AudioParam, v: number) => p.setTargetAtTime(v, t, 0.06);
    this.eng?.set(on, rpm, load, nitro, Math.min(0.1, t - this.at)); this.at = t;
    set(this.wind.gain, on ? Math.min(0.32, (kmh / 300) ** 2 * 0.45) : 0); set(this.tyre.gain, on ? slip * 0.2 : 0); set(this.tf.frequency, 520 + slip * 260); set(this.nit.gain, on ? nitro * 0.3 : 0);
  }
  private burst(type: BiquadFilterType, f0: number, f1: number, dur: number, vol: number, q = 1) {
    if (!this.c) return; const c = this.c, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.15); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f).connect(g).connect(this.master); s.start(t, Math.random()); s.stop(t + dur);
  }
  private tone(f0: number, f1: number, dur: number, vol: number, delay = 0, type: OscillatorType = 'triangle') {
    if (!this.c) return; const c = this.c, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(this.master); o.start(t); o.stop(t + dur);
  }
  near(chain: number) { this.burst('bandpass', 2600, 500, 0.35, 0.7, 2); const b = 520 * 1.122 ** (chain * 2); this.tone(b, b, 0.12, 0.2); this.tone(b * 1.5, b * 1.5, 0.16, 0.2, 0.07); }
  hit(big: boolean) { this.burst('lowpass', big ? 1800 : 2600, 90, big ? 0.7 : 0.45, 1.6); this.burst('highpass', 3000, 6000, 0.25, 0.4); this.tone(130, 38, 0.35, 0.9, 0, 'sine'); }
  shift() { this.eng?.shift(); this.burst('lowpass', 900, 200, 0.12, 0.3); }
  bump() { this.tone(95, 50, 0.16, 0.45, 0, 'sine'); }
  /** Звон разбитой фары: короткий шорох осколков */
  glass() { this.burst('highpass', 5200, 3600, 0.3, 0.22, 0.6); this.burst('bandpass', 3400, 2400, 0.14, 0.3, 1.4); }
  scrape() { this.burst('bandpass', 1300, 700, 0.3, 0.45, 1.2); }
  police() { this.tone(740, 1250, 0.22, 0.2, 0, 'sawtooth'); this.tone(1250, 740, 0.25, 0.2, 0.22, 'sawtooth'); }
  task() { [659, 880, 1175].forEach((f, i) => this.tone(f, f, 0.2, 0.2, i * 0.09)); }
  nitro() { this.burst('lowpass', 300, 5000, 0.8, 0.8); }
  full() { this.tone(660, 660, 0.09, 0.18); this.tone(990, 990, 0.18, 0.18, 0.09); }
  click() { this.tone(700, 480, 0.06, 0.15); }
  buy() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, f, 0.16, 0.18, i * 0.07)); }
  deny() { this.tone(190, 140, 0.18, 0.25, 0, 'square'); }
}
