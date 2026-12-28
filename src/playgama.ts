import type { Sdk } from './sdk.ts';
/** Площадка Playgama (`npm run build:pg`). Всё идёт через Playgama Bridge: сохранения, язык, звук, пауза, реклама. Сам Bridge подключён первым скриптом страницы */
interface Bus { on(e: string, f: (v: never) => void): void; off(e: string, f: (v: never) => void): void }
interface Bridge {
  initialize(): Promise<void>; setGameLoadingProgress(p: number): void; EVENT_NAME: Record<string, string>;
  platform: Bus & { language: string; isAudioEnabled: boolean; isPaused?: boolean; sendMessage(m: string, o?: object): Promise<unknown> };
  storage: { get(k: string[]): Promise<unknown[]>; set(k: string[], v: string[]): Promise<void> };
  advertisement: Bus & { isRewardedSupported: boolean; interstitialState: string; showInterstitial(id: string): void; showRewarded(id: string): void };
  device: { type: string; os: string };
}
const KEY = 'save';
let b: Bridge, canSave = false, saving: Promise<void> = Promise.resolve();
const guard = <T>(f: () => T, or: T): T => { try { return f(); } catch { return or; } };
/** Кто сейчас просит остановиться: площадка, реклама или свёрнутое окно. Игра идёт, только когда никто не просит */
const stops = new Set<string>(); let onPause = () => {}, onResume = () => {};
const stop = (who: string, v: boolean) => { const was = stops.size; if (v) stops.add(who); else stops.delete(who); if (!was && stops.size) onPause(); else if (was && !stops.size) onResume(); };
/** Сообщения о заезде ждут game_ready: до него площадка их не считает */
let early: string[] | null = [];
const say = (m: string) => guard(() => { void Promise.resolve(b.platform.sendMessage(m)).catch(() => {}); }, undefined);

/** Раньше этого игра ничего не качает и не рисует */
export async function start() {
  b = (globalThis as unknown as { bridge: Bridge }).bridge; await b.initialize();
  const ev = b.EVENT_NAME, ad = (s: string) => stop('ad', s === 'opened');
  b.platform.on(ev.PAUSE_STATE_CHANGED, (v: boolean) => stop('platform', v)); if (b.platform.isPaused) stop('platform', true);
  b.advertisement.on(ev.INTERSTITIAL_STATE_CHANGED, ad); b.advertisement.on(ev.REWARDED_STATE_CHANGED, (s: string) => { if (s !== 'rewarded') ad(s); }); if (b.advertisement.interstitialState === 'opened') ad('opened');
  document.addEventListener('visibilitychange', () => stop('tab', document.hidden)); stop('tab', document.hidden);
}
/** Полноэкранная реклама: ждём, пока закроется. Как часто её показывать, решает Bridge: лишний вызов сразу отвечает failed. true — получено rewarded */
function full(kind: 'INTERSTITIAL' | 'REWARDED', id: string) {
  return new Promise<boolean>((done) => {
    const a = b.advertisement, ev = b.EVENT_NAME[kind + '_STATE_CHANGED']; let won = false;
    const end = () => { clearTimeout(wait); a.off(ev, on); done(won); }, on = (s: string) => { if (s === 'opened') clearTimeout(wait); else if (s === 'rewarded') won = true; else if (s === 'failed') end(); else if (s === 'closed') setTimeout(end, won ? 0 : 200); };
    const wait = setTimeout(end, kind === 'REWARDED' ? 15000 : 8000); a.on(ev, on); if (kind === 'REWARDED') a.showRewarded(id); else a.showInterstitial(id); // площадка молчит — игра не зависает
  });
}
export const pg: Sdk = {
  progress: (k) => guard(() => b.setGameLoadingProgress(Math.round(k * 100)), undefined),
  firstFrame() {},
  ready() { requestAnimationFrame(() => requestAnimationFrame(() => { say('game_ready'); const l = early ?? []; early = null; l.forEach(say); })); }, // к этому времени первый кадр заезда уже на экране
  async load() {
    for (let i = 0; i < 2; i++) { try { const v = (await b.storage.get([KEY]))[0]; canSave = true; return v == null ? '' : typeof v === 'string' ? v : JSON.stringify(v); } catch { /* вторая попытка */ } }
    return '';
  },
  save(data) { if (canSave) saving = saving.then(() => b.storage.set([KEY], [data])).catch(() => {}); },
  score() {},
  language: async () => guard(() => b.platform.language, '') || 'en',
  audio(cb) { cb(guard(() => b.platform.isAudioEnabled, true)); guard(() => b.platform.on(b.EVENT_NAME.AUDIO_STATE_CHANGED, cb), undefined); },
  lifecycle(pause, resume) { onPause = pause; onResume = resume; if (stops.size) pause(); },
  canReward: () => guard(() => b.advertisement.isRewardedSupported, false),
  rewarded: (id) => full('REWARDED', id).catch(() => false),
  async interstitial() { await full('INTERSTITIAL', 'between_runs').catch(() => false); },
  away: () => document.hidden || !document.hasFocus(),
  level(m) { if (early) early.push('level_' + m); else say('level_' + m); },
  joy() { say('player_got_achievement'); },
  touch: () => guard(() => /mobile|tablet/.test(b.device.type) || b.device.os === 'ios', false), // iPad называет себя компьютером Mac
  warn() {}, error() {},
};
