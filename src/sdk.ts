import { demoAd } from './demo-ad.ts';
import { pg } from './playgama.ts';
/** Обёртка над YouTube Playables SDK. Вне YouTube игра работает с localStorage, вместо рекламы за награду — заглушка.
 *  В сборке для YouTube (`npm run build:yt`) всё, что ниже стоит под !YT_BUILD, вырезается: там нельзя ни localStorage, ни navigator.language, ни Page Visibility API.
 *  Сборка для Playgama (`npm run build:pg`) берёт вместо этого src/playgama.ts. */
declare const __YT__: boolean, __PG__: boolean;
/** Сборка для Playgama */
export const PG = typeof __PG__ !== 'undefined' && __PG__;
const YT_BUILD = typeof __YT__ !== 'undefined' && __YT__; // в тестах сборщика нет, и флага тоже
interface YT {
  IN_PLAYABLES_ENV: boolean;
  game: { firstFrameReady(): void; gameReady(): void; loadData(): Promise<string>; saveData(d: string): Promise<void> };
  engagement: { sendScore(s: { value: number }): Promise<void> };
  system: { getLanguage(): Promise<string>; isAudioEnabled(): boolean; onAudioEnabledChange(cb: (on: boolean) => void): void; onPause(cb: () => void): void; onResume(cb: () => void): void };
  ads: { requestInterstitialAd(): Promise<void>; requestRewardedAd(id: string): Promise<boolean> };
  health: { logError(): void; logWarning(): void };
}
const yt = PG ? undefined : (globalThis as unknown as { ytgame?: YT }).ytgame;
export const inYT = YT_BUILD || !!yt?.IN_PLAYABLES_ENV;
const KEY = 'smash-save';
const guard = (f: () => void) => { try { f(); } catch { /* SDK не должен ронять игру */ } };
let saving: Promise<void> = Promise.resolve();
/** Пока загрузка не удалась, не сохраняем: иначе пустой прогресс затрёт облачный. */
let canSave = !inYT;

export interface Sdk {
  /** сколько загружено до старта, 0..1 */ progress(k: number): void; firstFrame(): void; ready(): void; load(): Promise<string>; save(data: string): void; score(v: number): void; language(): Promise<string>;
  audio(cb: (on: boolean) => void): void; lifecycle(pause: () => void, resume: () => void): void;
  /** есть ли реклама за награду; если нет, её кнопок быть не должно */ canReward(): boolean; /** true — награда заработана; false — не заработана или реклама не загрузилась */ rewarded(id: string): Promise<boolean>; interstitial(): Promise<void>;
  /** окно без фокуса или в фоне */ away(): boolean; /** что происходит в заезде */ level(m: 'started' | 'failed' | 'paused' | 'resumed'): void; /** рекорд или новая машина */ joy(): void; /** какое управление показать; undefined — решает сама игра */ touch(): boolean | undefined; warn(): void; error(): void;
}
const web: Sdk = {
  progress() {}, canReward: () => true, level() {}, joy() {}, touch: () => undefined,
  firstFrame: () => guard(() => yt?.game.firstFrameReady()),
  ready: () => guard(() => yt?.game.gameReady()),
  async load(): Promise<string> {
    if (!YT_BUILD && !inYT) { try { return localStorage.getItem(KEY) ?? ''; } catch { return ''; } }
    for (let i = 0; i < 2; i++) { try { const d = await yt!.game.loadData(); canSave = true; return d ?? ''; } catch { web.warn(); } }
    return '';
  },
  save(data: string) {
    if (!YT_BUILD && !inYT) { try { localStorage.setItem(KEY, data); } catch { /* приватный режим */ } return; }
    if (canSave) saving = saving.then(() => yt!.game.saveData(data)).catch(() => web.warn());
  },
  score(v: number) { if (inYT) guard(() => { yt!.engagement.sendScore({ value: Math.floor(v) }).catch(() => web.warn()); }); },
  async language(): Promise<string> {
    if (YT_BUILD || inYT) { try { return await yt!.system.getLanguage(); } catch { return 'en'; } }
    return new URLSearchParams(location.search).get('lang') ?? navigator.language;
  },
  audio(cb: (on: boolean) => void) { if (!inYT) return cb(true); guard(() => { cb(yt!.system.isAudioEnabled()); yt!.system.onAudioEnabledChange(cb); }); },
  lifecycle(pause: () => void, resume: () => void) {
    if (YT_BUILD || inYT) guard(() => { yt!.system.onPause(pause); yt!.system.onResume(resume); });
    else document.addEventListener('visibilitychange', () => (document.hidden ? pause() : resume()));
  },
  async rewarded(id: string): Promise<boolean> {
    if (YT_BUILD || inYT) { try { return await yt!.ads.requestRewardedAd(id); } catch { return false; } }
    return import.meta.env.DEV && new URLSearchParams(location.search).has('fakeads') ? true : demoAd();
  },
  async interstitial() { if (inYT) { try { await yt!.ads.requestInterstitialAd(); } catch { /* продолжаем без рекламы */ } } },
  /** Окно без фокуса или в фоне. На YouTube об этом сообщает только onPause: другие способы там запрещены */
  away: () => !YT_BUILD && !inYT && (document.hidden || !document.hasFocus()),
  warn: () => guard(() => yt?.health.logWarning()),
  error: () => guard(() => yt?.health.logError()),
};
export const sdk: Sdk = PG ? pg : web;
