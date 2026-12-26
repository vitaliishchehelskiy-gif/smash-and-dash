import { t } from './i18n.ts';
/** Вне игровых площадок рекламы нет. Вместо ролика — честная заглушка на три секунды: досмотрел — награда, закрыл — нет */
export const demoAd = () => new Promise<boolean>((done) => {
  const d = document.createElement('div'); let left = 3; d.className = 'demo';
  d.innerHTML = `<button class="p ico" aria-label="${t('close')}"><span>✕</span></button><b>${left}</b><h1>${t('adStub')}</h1><p>${t('adStubNote')}</p>`;
  const end = (ok: boolean) => { clearInterval(id); d.remove(); done(ok); }, id = setInterval(() => { if (document.hidden) return; if (--left > 0) d.querySelector('b')!.textContent = String(left); else end(true); }, 1000);
  d.querySelector('button')!.onclick = () => end(false); document.body.append(d);
});
