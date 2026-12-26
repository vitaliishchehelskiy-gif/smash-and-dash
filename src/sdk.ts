import { demoAd } from './demo-ad.ts';
/** Обёртка над YouTube Playables SDK. Вне YouTube игра работает с localStorage, вместо рекламы за награду — заглушка. */
interface YT {
  IN_PLAYABLES_ENV: boolean;
  game: { firstFrameReady(): void; gameReady(): void; loadData(): Promise<string>; saveData(d: string): Promise<void> };
  engagement: { sendScore(s: { value: number }): Promise<void> };
  system: { getLanguage(): Promise<string>; isAudioEnabled(): boolean; onAudioEnabledChange(cb: (on: boolean) => void): void; onPause(cb: () => void): void; onResume(cb: () => void): void };
  ads: { requestInterstitialAd(): Promise<void>; requestRewardedAd(id: string): Promise<boolean> };
  health: { logError(): void; logWarning(): void };
}
const yt = (globalThis as unknown as { ytgame?: YT }).ytgame;
export const inYT = !!yt?.IN_PLAYABLES_ENV;
const KEY = 'smash-save';
const guard = (f: () => void) => { try { f(); } catch { /* SDK не должен ронять игру */ } };
let saving: Promise<void> = Promise.resolve();
/** Пока загрузка не удалась, не сохраняем: иначе пустой прогресс затрёт облачный. */
let canSave = !inYT;

export const sdk = {
  firstFrame: () => guard(() => yt?.game.firstFrameReady()),
  ready: () => guard(() => yt?.game.gameReady()),
  async load(): Promise<string> {
    if (!inYT) { try { return localStorage.getItem(KEY) ?? ''; } catch { return ''; } }
    for (let i = 0; i < 2; i++) { try { const d = await yt!.game.loadData(); canSave = true; return d ?? ''; } catch { sdk.warn(); } }
    return '';
  },
  save(data: string) {
    if (!inYT) { try { localStorage.setItem(KEY, data); } catch { /* приватный режим */ } return; }
    if (canSave) saving = saving.then(() => yt!.game.saveData(data)).catch(() => sdk.warn());
  },
  score(v: number) { if (inYT) guard(() => { yt!.engagement.sendScore({ value: Math.floor(v) }).catch(() => sdk.warn()); }); },
  async language(): Promise<string> {
    if (inYT) { try { return await yt!.system.getLanguage(); } catch { return 'en'; } }
    return new URLSearchParams(location.search).get('lang') ?? navigator.language;
  },
  audio(cb: (on: boolean) => void) { if (!inYT) return cb(true); guard(() => { cb(yt!.system.isAudioEnabled()); yt!.system.onAudioEnabledChange(cb); }); },
  lifecycle(pause: () => void, resume: () => void) {
    if (inYT) guard(() => { yt!.system.onPause(pause); yt!.system.onResume(resume); });
    else document.addEventListener('visibilitychange', () => (document.hidden ? pause() : resume()));
  },
  /** true — награда заработана; false — не заработана или реклама не загрузилась */
  async rewarded(id: string): Promise<boolean> {
    if (inYT) { try { return await yt!.ads.requestRewardedAd(id); } catch { return false; } }
    return import.meta.env.DEV && new URLSearchParams(location.search).has('fakeads') ? true : demoAd();
  },
  async interstitial() { if (inYT) { try { await yt!.ads.requestInterstitialAd(); } catch { /* продолжаем без рекламы */ } } },
  warn: () => guard(() => yt?.health.logWarning()),
  error: () => guard(() => yt?.health.logError()),
};
