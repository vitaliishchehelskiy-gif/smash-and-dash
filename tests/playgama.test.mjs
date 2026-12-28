import test from 'node:test';
import assert from 'node:assert/strict';
// Подставной Bridge: события и ответы задаёт тест
const log = [], on = {}, docOn = {}; let failGet = 0, stored = null, script = () => {};
const bus = { on: (e, f) => (on[e] ??= []).push(f), off: (e, f) => { on[e] = (on[e] ?? []).filter((x) => x !== f); } }, fire = (e, v) => [...(on[e] ?? [])].forEach((f) => f(v));
const EVENT_NAME = { PAUSE_STATE_CHANGED: 'pause', AUDIO_STATE_CHANGED: 'audio', INTERSTITIAL_STATE_CHANGED: 'int', REWARDED_STATE_CHANGED: 'rew' };
globalThis.requestAnimationFrame = (f) => setTimeout(f, 0);
globalThis.document = { hidden: false, hasFocus: () => true, addEventListener: (e, f) => { docOn[e] = f; } };
globalThis.bridge = {
  EVENT_NAME, initialize: async () => { log.push('init'); }, setGameLoadingProgress: (p) => log.push('p' + p),
  platform: { ...bus, language: 'ru', isAudioEnabled: false, sendMessage: async (m) => { log.push(m); } },
  storage: { get: async () => { if (failGet-- > 0) throw new Error('нет связи'); return [stored]; }, set: async (k, v) => { log.push(['set', k[0], v[0]]); } },
  advertisement: { ...bus, isRewardedSupported: true, interstitialState: 'closed', showInterstitial: (id) => { log.push(id); script((s) => fire('int', s)); }, showRewarded: (id) => { log.push(id); script((s) => fire('rew', s)); } },
  device: { type: 'tablet' },
};
const { pg, start } = await import('../src/playgama.ts'); const { parse } = await import('../src/save.ts');
const until = async (f) => { for (let i = 0; i < 400 && !f(); i++) await new Promise((r) => setTimeout(r, 5)); assert.ok(f(), 'не дождались: ' + f); }, tick = () => new Promise((r) => setTimeout(r, 20)), play = (...l) => { script = (f) => l.forEach((s, i) => setTimeout(() => f(s), i * 3)); };
let paused = 0, resumed = 0;

test('запуск: сначала Bridge, game_ready раньше сообщений о заезде', async () => {
  await start(); assert.deepEqual(log, ['init']); pg.lifecycle(() => paused++, () => resumed++);
  pg.progress(0.5); pg.level('started'); assert.deepEqual(log, ['init', 'p50']); pg.ready(); await until(() => log.includes('level_started')); assert.deepEqual(log.slice(2), ['game_ready', 'level_started']);
  let v; pg.audio((x) => (v = x)); assert.equal(v, false); fire('audio', true); assert.equal(v, true); assert.equal(await pg.language(), 'ru'); assert.equal(pg.touch(), true); bridge.device = { type: 'desktop', os: 'ios' }; assert.equal(pg.touch(), true); bridge.device = { type: 'desktop', os: 'windows' }; assert.equal(pg.touch(), false);
});
test('сохранение: сбой загрузки не затирает прогресс, Bridge может вернуть и строку, и объект', async () => {
  failGet = 2; assert.equal(await pg.load(), ''); pg.save('пусто'); await tick(); assert.ok(!log.some((x) => x[0] === 'set'));
  failGet = 1; stored = '{"best":7,"snd":false}'; let s = parse(await pg.load()); assert.equal(s.best, 7); assert.equal(s.snd, false); assert.equal(s.mus, true);
  stored = { best: 9, mus: false }; s = parse(await pg.load()); assert.equal(s.best, 9); assert.equal(s.mus, false); pg.save('x'); await until(() => log.at(-1)[2] === 'x'); assert.deepEqual(log.at(-1), ['set', 'save', 'x']);
});
test('награда только за rewarded', async () => {
  play('loading', 'opened', 'rewarded', 'closed'); assert.equal(await pg.rewarded('a'), true);
  play('loading', 'opened', 'closed'); assert.equal(await pg.rewarded('a'), false); play('failed'); assert.equal(await pg.rewarded('a'), false);
});
test('пауза: реклама, площадка и свёрнутая вкладка вместе не путаются', async () => {
  paused = resumed = 0; let say; script = (f) => (say = f); const p = pg.interstitial(); await until(() => say); say('loading'); say('opened'); assert.equal(paused, 1); fire('pause', true); assert.equal(paused, 1); say('closed'); await p; assert.equal(resumed, 0); fire('pause', false); assert.equal(resumed, 1);
  document.hidden = true; docOn.visibilitychange(); fire('pause', true); fire('pause', false); assert.equal(paused, 2); assert.equal(resumed, 1); document.hidden = false; docOn.visibilitychange(); assert.equal(resumed, 2);
});
test('без рекламы за награду её кнопок нет', () => { assert.equal(pg.canReward(), true); bridge.advertisement.isRewardedSupported = false; assert.equal(pg.canReward(), false); });
