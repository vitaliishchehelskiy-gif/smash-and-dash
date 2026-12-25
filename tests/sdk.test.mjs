import test from 'node:test';
import assert from 'node:assert/strict';
const log = []; let failLoad = 0, adResult = async () => true;
globalThis.ytgame = {
  IN_PLAYABLES_ENV: true,
  game: { firstFrameReady: () => log.push('first'), gameReady: () => log.push('ready'), loadData: async () => { if (failLoad-- > 0) throw undefined; return '{"v":1,"best":7,"coins":50,"owned":{},"car":"нет"}'; }, saveData: async (d) => { log.push(['save', d]); } },
  engagement: { sendScore: async (s) => { log.push(['score', s.value]); } },
  system: { getLanguage: async () => 'ru', isAudioEnabled: () => false, onAudioEnabledChange: () => {}, onPause: () => {}, onResume: () => {} },
  ads: { requestInterstitialAd: async () => { throw undefined; }, requestRewardedAd: (id) => adResult(id) }, health: { logError() {}, logWarning() {} },
};
const { sdk } = await import('../src/sdk.ts'); const { parse, store, fresh } = await import('../src/save.ts');
const flush = () => new Promise((r) => setTimeout(r, 5));

test('неудачная загрузка не затирает облачное сохранение', async () => {
  failLoad = 2; assert.equal(await sdk.load(), ''); store(fresh()); await flush();
  assert.ok(!log.some((x) => x[0] === 'save'));
  const s = parse(await sdk.load()); assert.equal(s.best, 7); assert.equal(s.car, 'car1'); store(s); await flush();
  assert.ok(log.some((x) => x[0] === 'save'));
});
test('реклама: отказ не ломает игру и не даёт награду', async () => {
  assert.equal(await sdk.rewarded('a'), true); adResult = async () => false; assert.equal(await sdk.rewarded('a'), false);
  adResult = async () => { throw undefined; }; assert.equal(await sdk.rewarded('a'), false); await sdk.interstitial();
});
test('очки уходят целым числом, звук берётся из YouTube', () => { sdk.score(12.9); assert.deepEqual(log.at(-1), ['score', 12]); let on; sdk.audio((v) => (on = v)); assert.equal(on, false); });
test('битое сохранение и размер', () => {
  for (const bad of ['', 'null', '{', '[]', '{"best":"x","coins":-5,"owned":{"car1":{"up":{"nitro":99},"color":99}}}']) { const s = parse(bad); assert.equal(s.coins, 0); assert.ok(s.owned.car1.up.nitro <= 5); }
  assert.equal(parse('{"best":5}').cam, 1); assert.equal(parse(JSON.stringify({ ...fresh(), cam: 3 })).cam, 3); assert.equal(parse('{"best":5,"cam":"x"}').cam, 1);
  assert.equal(parse('{"best":5}').map, 0); assert.equal(parse(JSON.stringify({ ...fresh(), map: 1 })).map, 1); assert.equal(parse('{"map":7}').map, 0);
  const s = fresh(); assert.ok(JSON.stringify(s).length < 10240); assert.ok(!/"lang/.test(JSON.stringify(s)));
});

test('подарок выдаётся один раз и не отнимает накопленное', async () => {
  const { giveGift, GIFT } = await import('../src/save.ts');
  const s = parse(''); assert.equal(giveGift(s), true); assert.equal(s.coins, GIFT);
  s.coins = 5; const again = parse(JSON.stringify(s)); assert.equal(giveGift(again), false); assert.equal(again.coins, 5);
  const rich = parse(JSON.stringify({ coins: GIFT + 7 })); giveGift(rich); assert.equal(rich.coins, GIFT + 7);
});
