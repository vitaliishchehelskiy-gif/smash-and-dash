import { CARS, CREDITS, DRIVE_MAX, PRESETS, T, UPGRADES, UPGRADE_MAX, upgradeCost } from './config.ts';
import { clock, lang, num, t, type Key } from './i18n.ts';
import type { Drive } from './config.ts';
import { ART, DEFS, WHEEL } from './controls.ts';
import { bought, cat, CATS, cleanPlate, EXTRA, PLATES, type Cat, type CatDef, type Item, fits } from './parts.ts';
import { giftOf, GIFTS, multAt, needle, SCALE } from './offers.ts';
import type { Save } from './save.ts';
import { LOOKS } from './photo.ts';
import { PG } from './sdk.ts';
import { goalRows, type GoalRow } from './unlock.ts';
import { specs } from './vehicle.ts';

const S = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const I = { gas: S('M8 2h7l1 13H8zM6 17h12v2H6zM10 5h3v1.500h-3zM10 8.500h3V10h-3zM10 12h3v1.500h-3z'), brake: S('M4 7h16v8H4zM10.500 1h3v5h-3zM7 9.500h2V13H7zM11 9.500h2V13h-2zM15 9.500h2V13h-2zM6 18h12v2H6z'), cam: S('M4 7h3.500l1.500-2.500h6L16.500 7H20a1.500 1.500 0 0 1 1.500 1.500v9A1.500 1.500 0 0 1 20 19H4a1.500 1.500 0 0 1-1.500-1.500v-9A1.500 1.500 0 0 1 4 7zm8 2a4 4 0 1 0 0 8 4 4 0 0 0 0-8z'), pause: S('M6 4h4v16H6zM14 4h4v16h-4z'), loud: S('M3 9h4l6-5v16l-6-5H3zM15.500 8.200a5.500 5.500 0 0 1 0 7.600zM15.500 4a9 9 0 0 1 0 16v-2.200a7 7 0 0 0 0-11.600z'), mute: S('M3 9h4l6-5v16l-6-5H3zM15 9.900 16.400 8.500l2.100 2.100 2.100-2.100L22 9.900 19.900 12l2.100 2.100-1.400 1.400-2.100-2.100-2.100 2.100L15 14.100l2.100-2.100z'), gear: S('M19.4 13a7.6 7.6 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-1.7-1L15 3.500h-4l-.4 2.500a7.500 7.500 0 0 0-1.700 1l-2.400-1-2 3.400 2 1.600a7.600 7.600 0 0 0 0 2l-2 1.600 2 3.400 2.400-1a7.500 7.500 0 0 0 1.700 1l.4 2.500h4l.4-2.500a7.500 7.500 0 0 0 1.700-1l2.400 1 2-3.400zM13 15.500a3.500 3.500 0 1 1 0-7 3.500 3.500 0 0 1 0 7z'), left: S('M16 3 7 12l9 9 2.500-2.500L12 12l6.500-6.500z'), right: S('M8 3l9 9-9 9-2.500-2.500L12 12 5.500 5.500z'), nitro: S('M13 2 4 14h6l-1 8 9-12h-6z'), drift: S('M3 17c4 0 5-2 6-5s3-6 8-6V3l5 4.500L17 12V9c-3 0-4 1.500-5 4.500S9 20 3 20zM3 11c2 0 3-.8 3.600-2.500L8.800 10C7.800 12.500 6 14 3 14z') };
const btn = (id: string, label: string, cls = '') => `<button class="btn ${cls}" data-a="${id}"><span>${label}</span></button>`;
const AD = S('M3 4h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm7 3.500v7l6-3.500zM8 20h8v1.500H8z'), BOX = '<svg class="gb" viewBox="0 0 48 48" aria-hidden="true"><path d="M7 21h34v22H7z" fill="#e8402c"/><path d="M7 21h34v5H7z" fill="#b92c1c"/><path d="M4 13h40v9H4z" fill="#ff5a42"/><path d="M20 13h8v30h-8z" fill="#ffd23c"/><path d="M20 22h8v4h-8z" fill="#d9a30c"/><path d="M24 13C14 14 9 9 12 6s9-1 12 7c3-8 9-10 12-7s-2 8-12 7z" fill="none" stroke="#ffd23c" stroke-width="3.500" stroke-linejoin="round"/></svg>';
/** Кнопка с рекламой: всегда сказано, что будет реклама и что за неё дают */
const offer = (id: string, label: string, sub = '', top = '', cls = '') => `<button class="btn ad ${cls}" data-a="${id}"><span>${top}<b>${AD}${label}</b><small>${t('forAd')}${sub ? ` · ${sub}` : ''}</small></span></button>`;
const bar = (v: number, n: number, c = '') => `<div class="bar" ${c ? `style="--c:${c}"` : ''}>${Array.from({ length: n }, (_, i) => `<i class="${i < v ? 'on' : ''}"></i>`).join('')}</div>`;
/** Снимок карты сверху из maps.webp: четыре рядом */
const top = (m: number) => `<i class="top" style="background-position:${(m / 3) * 100}% 0"></i>`;
const coin = '<span class="coin"></span>';
export interface Hud { score: number; mult: number; chain: number; durability: number; nitro: number; nitroOn: boolean; kmh: number; gear: string; on: string; /** поворот руля на экране, рад */ wheel: number; /** сделано по заданиям, 0..1 */ tasks: number[]; /** секунд до конца погони, −1 — погони нет */ chase: number; /** номер круга и его время; −1 — не дрифт-трасса, 0 — старт ещё впереди */ lap: number; lapTime: number; caught: number }
export interface Result { score: number; best: number; record: boolean; coins: number; passes: number; top: number; canContinue: boolean; canMult: boolean; /** машина, взятая на один заезд */ ride: string; busted: boolean; tasks: TaskRow[]; /** открытые в этом заезде машины */ won: string[]; /** следующая машина и её цели; пусто — открыты все */ next: string; goals: GoalRow[] }
export interface TaskRow { text: string; pay: number; k: number; done: boolean }
const taskList = (l: TaskRow[], cls = '') => (l.length ? `<div class="tasks ${cls}">${l.map((x) => `<div class="tk ${x.done ? 'ok' : ''}"><span>${x.done ? '✓ ' : ''}${x.text}</span><b>${coin}${num(x.pay)}</b><i style="width:${Math.round(x.k * 100)}%"></i></div>`).join('')}</div>` : '');

const goalList = (l: GoalRow[]) => `<div class="tasks goals">${l.map((x) => `<div class="tk ${x.ok ? 'ok' : ''}"><span>${x.ok ? '✓ ' : ''}${x.text}</span><b>${x.now}</b><i style="width:${Math.round(x.k * 100)}%"></i></div>`).join('')}</div>`;
const carName = (id: string) => CARS.find((c) => c.id === id)!.name[lang()];

export const loader = (k: number) => `<div class="load"><div>${t('loading')}…<i style="--k:${k}"></i></div></div>`;
/** На компьютере в Playgama: управление только клавишами, на экране одна шкала нитро */
const GAUGE = () => `<div class="p body ng" id="ng"><small><span>${t('nitro')}</span><span>Shift</span></small><div class="bar" style="--c:#37b6ff">${'<i></i>'.repeat(10)}</div></div>`;

export class UI {
  el: HTMLElement; private acts: (a: string) => void; private main: HTMLElement; private over: HTMLElement; private last: Partial<Record<string, string | number | boolean>> = {}; private $: Record<string, HTMLElement> = {};
  constructor(el: HTMLElement, acts: (a: string) => void) {
    this.el = el; this.acts = acts; if (!el.children.length) el.innerHTML = '<div id="m"></div><div id="o"></div>'; this.main = el.children[0] as HTMLElement; this.over = el.children[1] as HTMLElement;
    el.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-a]'); if (b) this.acts(b.dataset.a!); });
  }
  /** Экран загрузки с полоской: k — сколько готово, 0..1 */
  loading(k: number) { const b = this.main.querySelector<HTMLElement>('.load i'); if (b) b.style.setProperty('--k', String(k)); else this.main.innerHTML = loader(k); }
  /** Можно ли предлагать рекламу за награду: где её нет, нет и кнопок */
  ads = true;
  fatal(k: Key) { this.over.innerHTML = `<div class="load">${t(k)}</div>`; }
  private pads: Record<string, HTMLElement> = {};
  /** Телефонное управление вместо кнопок с клавишами; arrows — стрелки вместо руля */
  touch = false; arrows = false; wheel: HTMLElement | null = null;
  layout(touch: boolean, arrows: boolean) { this.touch = touch; this.arrows = arrows; document.body.classList.toggle('touch', touch); document.body.classList.toggle('arrows', arrows); }
  /** Просвет между списком сверху и кнопками снизу, доли высоты экрана */
  free(): [number, number] { const at = (q: string) => [...this.main.querySelectorAll(q)].map((e) => e.getBoundingClientRect()); return [Math.max(0, ...at('.gl').map((r) => r.bottom)) / innerHeight, Math.min(innerHeight, ...at('.go,.btn.day,.turn').map((r) => r.top)) / innerHeight]; }
  private phone() {
    const c = (id: Key, name: Key) => `<button class="ctl ${id}" data-pad="${id}" aria-label="${t(name)}">${ART[id]}<span>${t(name)}</span></button>`;
    return `${DEFS}<div class="tl">${this.arrows ? ['left', 'right'].map((k) => `<button class="ctl arrow" data-pad="${k}" aria-label="${t(k as Key)}">${I[k as 'left']}</button>`).join('') : `<button class="wheel" data-wheel aria-label="${t('wheel')}"><i id="wh">${WHEEL}</i></button>`}</div><div class="trc">${c('nitro', 'nitro')}${c('drift', 'hand')}${c('brake', 'brake')}${c('gas', 'gas')}</div>`;
  }
  hud(tasks: TaskRow[]) {
    const pad = (id: Key, inner: string, key = '') => `<button class="act" data-pad="${id}" aria-label="${t(id)}">${inner}${id === 'left' || id === 'right' ? '' : `<span>${t(id)}</span>`}${key ? `<kbd>${key}</kbd>` : ''}</button>`;
    this.last = {};
    this.main.innerHTML = `<div class="hud"><div class="flash" id="fl"></div><div class="p score"><small>${t('score')}</small><b id="sc">0</b></div><div class="mult"><i id="mu">×1</i><i id="ch" class="c" hidden></i></div>${taskList(tasks, 'run')}<div class="chase" id="cz" hidden><b></b><span></span></div>
      <div class="tr"><div class="p body"><small><span>${t('body')}</span><span id="du">100%</span></small><div class="bar" id="db">${'<i></i>'.repeat(12)}</div></div><button class="p ico" data-a="cam" aria-label="${t('cam')}">${I.cam}</button><button class="p ico" data-a="pause" aria-label="${t('pause')}">${I.pause}</button></div>
      <div class="p speed"><b id="sp">0</b><small>${t('kmh')} · <i id="ge">N</i></small></div>
      ${this.touch ? this.phone() : PG ? GAUGE() : `<div class="pads l">${pad('left', I.left)}${pad('right', I.right)}</div><div class="pads r">${pad('nitro', '<div class="fill" id="nf"></div>' + I.nitro, 'Shift')}${pad('drift', I.drift, t('space'))}${pad('brake', I.brake, 'S')}${pad('gas', I.gas, 'W')}</div>`}
      <div class="pops" id="po"></div><div id="hi"></div></div>`;
    this.$ = Object.fromEntries(['fl', 'sc', 'mu', 'ch', 'du', 'db', 'sp', 'ge', 'nf', 'ng', 'po', 'hi', 'cz'].map((i) => [i, document.getElementById(i)!]));
    this.wheel = this.main.querySelector('[data-wheel]'); const wh = document.getElementById('wh'); if (wh) this.$.wh = wh;
    this.pads = Object.fromEntries([...this.main.querySelectorAll<HTMLElement>('[data-pad]')].map((p) => [p.dataset.pad!, p]));
  }
  /** Задание выполнено: строка зеленеет */
  task(i: number, text: string, pay: number) { const e = this.main.querySelectorAll('.tasks.run .tk')[i]; e?.classList.add('ok'); this.pop(`${t('taskDone')} +${num(pay)}`, 'g'); if (e) e.querySelector('span')!.textContent = '✓ ' + text; }
  private set(k: string, v: string | number | boolean, f: () => void) { if (this.last[k] !== v) { this.last[k] = v; f(); } }
  update(h: Hud) {
    const $ = this.$; if (!$.sc) return;
    this.set('sc', num(h.score), () => ($.sc.textContent = num(h.score)));
    this.set('sp', Math.round(h.kmh), () => ($.sp.textContent = String(Math.round(h.kmh))));
    this.set('mu', h.mult, () => { $.mu.textContent = '×' + String(h.mult).replace('.', lang() === 'ru' ? ',' : '.'); $.mu.classList.remove('pop'); void $.mu.offsetWidth; $.mu.classList.add('pop'); });
    this.set('ch', h.chain, () => { $.ch.hidden = h.chain < 1; $.ch.textContent = '×' + h.chain; $.ch.classList.remove('pop'); void $.ch.offsetWidth; $.ch.classList.add('pop'); });
    const du = Math.round(h.durability);
    this.set('du', du, () => { $.du.textContent = du + '%'; $.db.style.setProperty('--c', du > 50 ? 'var(--green)' : du > 25 ? 'var(--y)' : 'var(--red)'); [...$.db.children].forEach((c, i) => c.classList.toggle('on', i < Math.ceil(du * 0.12))); });
    this.set('nf', Math.round(h.nitro * 50), () => ($.ng ? [...$.ng.querySelectorAll('.bar i')].forEach((c, i) => c.classList.toggle('on', i < Math.round(h.nitro * 10))) : $.nf ? ($.nf.style.height = h.nitro * 100 + '%') : this.pads.nitro.style.setProperty('--n', String(Math.round(h.nitro * 100)))));
    if ($.wh) { const a = Math.round(h.wheel * 57.3); this.set('wh', a, () => ($.wh.style.transform = `rotate(${a}deg)`)); }
    this.set('bn', h.nitro >= 1 && !h.nitroOn, () => ($.ng ?? this.pads.nitro).classList.toggle('full', h.nitro >= 1 && !h.nitroOn));
    this.set('on', h.on, () => { const on = h.on.split(' '); for (const k in this.pads) this.pads[k].classList.toggle('on', on.includes(k)); });
    h.tasks.forEach((v, i) => { const w = Math.round(v * 50) * 2; this.set('tk' + i, w, () => { const e = this.main.querySelectorAll<HTMLElement>('.tasks.run .tk i')[i]; if (e) e.style.width = w + '%'; }); });
    if (h.lap >= 0) { const v = h.lap ? clock(h.lapTime) : '–'; this.set('cz', h.lap + v, () => { $.cz.hidden = false; $.cz.classList.add('lap'); $.cz.children[0].textContent = h.lap ? `${t('lap')} ${h.lap}` : t('toStart'); $.cz.children[1].textContent = v; }); }
    else { const cz = h.chase < 0 ? '' : h.caught > 0.12 ? t('keepGo') : String(Math.ceil(h.chase)); this.set('cz', cz, () => { $.cz.hidden = !cz; $.cz.children[0].textContent = t('chase'); $.cz.children[1].textContent = cz; }); }
    this.set('ge', h.gear, () => ($.ge.textContent = h.gear));
  }
  pop(text: string, cls = '') { const p = this.$.po; if (!p) return; const d = document.createElement('div'); d.textContent = text; d.className = cls; d.style.top = p.children.length * 26 + 'px'; p.append(d); d.onanimationend = () => d.remove(); while (p.children.length > 4) p.firstChild!.remove(); }
  flash(color: string) { const f = this.$.fl; if (!f) return; f.style.setProperty('--fc', color); f.classList.add('on'); requestAnimationFrame(() => requestAnimationFrame(() => f.classList.remove('on'))); }
  hint(k: Key | null, arrows = false) { if (this.$.hi) this.$.hi.innerHTML = k ? `${arrows ? `<div class="sides">${I.left}${I.right}</div>` : ''}<div class="hint">${t(k)}</div>` : ''; }
  close() { this.over.innerHTML = ''; }
  toast(k: Key, more = '') { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t(k) + more; this.el.append(d); d.onanimationend = () => d.remove(); }
  pause(tasks: TaskRow[], loud: boolean) { this.over.innerHTML = `<div class="dlg"><div class="box"><h1>${t('pause')}</h1>${taskList(tasks)}${PG && !this.touch ? `<div class="note keys">${t('hintKeys')}<br>${t('hintKeys2')}</div>` : ''}${btn('resume', t('resume'), 'big')}<div class="two">${btn('photo', `<i class="wi">${I.cam}</i>${t('photo')}`, 'dark')}${btn('garage', t('garage'), 'dark')}</div><div class="mix">${btn('settings', t('settings'), 'dark')}<button class="btn dark" data-a="mute" aria-label="${t(loud ? 'sndOn' : 'sndOff')}" aria-pressed="${!loud}"><span>${loud ? I.loud : I.mute}</span></button></div></div></div>`; }
  /** Фоторежим: по краям кнопки, посередине машина. dof — размытие фона, null — на этой графике его нет */
  photo(look: number, dof: boolean | null) {
    this.over.innerHTML = `<div class="ph"><button class="p ico x" data-a="back" aria-label="${t('close')}"><span>✕</span></button>${dof === null ? '' : `<button class="p dof ${dof ? 'on' : ''}" data-a="dof" aria-pressed="${dof}"><span>${t('dof')}</span></button>`}<div class="turn">${t(this.touch ? 'photoHint' : 'photoHintPc')}</div>
      <div class="pb"><div class="looks">${LOOKS.map((k, i) => `<button class="p ${i === look ? 'on' : ''}" data-a="look:${i}" aria-pressed="${i === look}"><i class="lk ${k}"></i><span>${t(('look' + i) as Key)}</span></button>`).join('')}</div><button class="snap" data-a="snap" aria-label="${t('snap')}"></button></div></div>`;
  }
  /** Кадр без единой кнопки: там, где игре нельзя сохранять файлы, снимок делает сам телефон */
  clean() { this.over.innerHTML = `<button class="clean" data-a="back" aria-label="${t('close')}"></button>`; this.toast('photoClean'); }
  shot(url: string, share: boolean) { this.over.innerHTML = `<div class="dlg solid shot"><img src="${url}" alt="${t('photo')}"><div class="gor">${btn('back', t('back'), 'dark')}${share ? btn('share', t('shareIt'), 'blue') : ''}${btn('savepic', t('saveIt'))}</div></div>`; }
  /** Шкала множителя: где бегунок сейчас и на чём его остановили */
  private x = 0; private from = 0; private held = false; private coins = 0;
  spin() { this.held = false; this.from = performance.now(); this.x = 0; }
  /** Останавливает бегунок; множитель тот, что игрок видел. Второй раз его не поймать: не вышло с рекламой — останется этот же */
  stop() { this.held = true; return document.getElementById('ndl') ? multAt(this.x) : 0; }
  swing(now: number) {
    const e = document.getElementById('ndl'); if (!e) return; if (!this.held) this.x = needle(now - this.from); e.style.transform = `translateX(${(this.x * 100).toFixed(2)}%)`;
    const k = multAt(this.x); this.set('mul', k + ':' + this.coins, () => { document.getElementById('mlk')!.textContent = `×${k}`; document.getElementById('mlc')!.textContent = `+${num(this.coins * (k - 1))}`; e.parentElement!.querySelectorAll('u').forEach((u) => u.classList.toggle('on', u.dataset.k === String(k))); });
  }
  /** Чего не хватает и как это добрать; free — закрытая машина, на которой можно прокатиться */
  short(more: number, s: Save, free: string) {
    const g = giftOf(s.gift);
    this.over.innerHTML = `<div class="dlg solid"><div class="box shrt"><button class="p ico x" data-a="back" aria-label="${t('close')}"><span>✕</span></button><h1>${t('short')} <nobr>${coin}${num(more)}</nobr>${t('shortMore')}</h1>${free && this.ads ? offer('ride', `${t('ride')}: ${carName(free)}`, t('rideSub')) : ''}${g.pay && this.ads ? offer('gift', `${t('gift')} +${num(g.pay)}`, g.pay >= more ? t('enough') : this.after(g), BOX, 'gft') : ''}${btn('back', t('back'), 'dark')}</div></div>`;
  }
  private after(g: ReturnType<typeof giftOf>) { return g.next ? `${t('giftNext')} ${num(g.next)}` : t('giftTop'); }
  /** Подарок дня в гараже */
  private gift(s: Save, own: boolean) {
    if (!this.ads) return ''; const g = giftOf(s.gift), pips = `<i class="pips">${GIFTS.map((_, i) => `<i class="${i < g.i ? 'on' : i === g.i ? 'now' : ''}"></i>`).join('')}</i>`;
    return g.pay ? offer('gift', `${coin}+${num(g.pay)}`, this.after(g), BOX + pips, own ? 'gft day' : 'gft day hi') : `<div class="btn dark day ${own ? '' : 'hi'}"><span><b>${t('giftOff')}</b><small>${t('giftOffSub')}</small></span></div>`;
  }
  result(r: Result) {
    const gap = r.best - r.score, near = !r.record && gap > 0 && gap < r.best * 0.5, coins = this.ads && r.canMult && r.coins > 0; this.coins = r.coins; this.last = {};
    const scale = `<i class="scale">${SCALE.map(([k, w]) => `<u data-k="${k}" style="flex:${w}">×${k}</u>`).join('')}<i id="ndl"></i></i>`;
    this.over.innerHTML = `<div class="dlg"><div class="box res"><h1>${t(r.busted ? 'busted' : 'over')}</h1><div class="big-n">${num(r.score)}</div>${r.won.length ? `<div class="won">${t('newCar')}: <b>${r.won.map(carName).join(', ')}</b></div>` : ''}
      <div class="sub ${r.record ? 'rec' : ''}">${r.record ? t('record') : `${t('best')}: ${num(r.best)} · ${t('toBest')}: ${num(r.best - r.score)}`}</div>
      <div class="rl"><div class="row"><span>${t('coins')}</span><span>${coin}+${num(r.coins)}</span></div><div class="pair"><div class="row"><span>${t('passes')}</span><span>${r.passes}</span></div><div class="row"><span>${t('speed')}</span><span>${Math.round(r.top)} ${t('kmh')}</span></div></div>${taskList(r.tasks)}</div>
      <div class="rr"><div class="gg">${btn('garage', t('garage'), 'dark')}${btn('again', t('again'), 'big')}</div>${coins ? offer('mult', `${t('mulAd')} <em id="mlk">×2</em>`, `<em id="mlc"></em>`, scale, 'mul') : ''}${r.canContinue && this.ads ? offer('continue', t('contAd'), near ? `${t('untilBest')} ${num(gap)}` : `${t('halfBody')} ${T.reviveDurability}%`) : ''}</div>${r.next && !r.won.length ? `<div class="nx"><small>${t(r.next === r.ride ? 'rideOver' : 'nextCar')}: ${carName(r.next)}</small>${goalList(r.goals)}</div>` : r.next ? '' : `<div class="nx all"><small>${t('allCars')}</small></div>`}</div></div>`;
  }
  settings(s: Save, wipe: boolean) {
    const flip = (a: string, name: Key, v: boolean) => `<div class="row"><span>${t(name)}</span>${btn(a, t(v ? 'on' : 'off'), v ? '' : 'dark')}</div>`;
    const seg = (a: string, cur: number, l: string[]) => `<span class="seg">${l.map((x, i) => btn(`${a}:${i}`, x, i === cur ? '' : 'dark')).join('')}</span>`;
    this.over.innerHTML = `<div class="dlg solid"><div class="box" style="width:min(34em,94vw)"><h1>${t('settings')}</h1><div class="pair eq">${flip('snd', 'snd', s.snd)}${flip('mus', 'mus', s.mus)}</div><div class="row"><span>${t('quality')}</span>${seg('q', s.quality + 1, [t('qm'), t('q0'), t('q1'), t('q2')])}</div><div class="row"><span>${t('cam')}</span>${seg('cam', s.cam === 3 ? 1 : 0, [t('cam1'), t('cam3')])}</div>${this.touch ? `<div class="row"><span>${t('steering')}</span>${seg('pad', s.pad === 2 ? 1 : 0, [t('arrows'), t('wheel')])}</div>` : ''}<div class="pair eq ${this.touch ? 'wide' : 'one'}">${flip('shake', 'shake', s.shake)}${this.touch ? flip('vib', 'vib', s.vib) : ''}</div><div class="two">${wipe ? btn('wipe', t('wipe'), 'dark') : ''}${btn('back', t('back'))}</div><button class="tiny" data-a="credits">${t('credits')}</button></div></div>`;
  }
  /** Переспрашивает перед сбросом */
  wipe() { this.over.innerHTML = `<div class="dlg solid"><div class="box" style="width:min(34em,94vw)"><h1>${t('wipeAsk')}</h1><div class="note ask">${t('wipeText')}</div>${btn('wipeyes', t('wipeYes'), 'dark')}${btn('back', t('back'))}</div></div>`; }
  /** Выбор карты: каждая показана сверху */
  maps(s: Save, own: boolean) {
    this.over.innerHTML = `<div class="dlg solid"><div class="pick"><h1>${t('pickMap')}</h1><div class="mapg">${([0, 1, 2, 3] as const).map((m) => `<button class="mapc ${s.map === m ? 'on' : ''}" data-a="map:${m}" aria-pressed="${s.map === m}">${top(m)}<b>${t(`map${m}`)}</b><small>${t(`mapd${m}`)}${m === 3 && s.lap ? ` · ${t('bestIs').toLowerCase()} ${clock(s.lap / 1000)}` : ''}</small></button>`).join('')}</div><div class="gor">${btn('back', t('done'), 'dark')}${own ? btn('start', t('start'), 'big') : ''}</div></div></div>`;
  }
  /** Playgama не разрешает адреса сайтов на экранах игры: там они лежат в CREDITS.txt рядом с игрой */
  credits() { this.over.innerHTML = `<div class="dlg solid"><div class="box" style="width:min(38em,94vw)"><h1>${t('credits')}</h1>${CREDITS.map((c) => `<div class="cred"><b>${c.title}</b> — ${c.author}<br>${c.license}${PG ? '' : ` · ${c.src}`}</div>`).join('')}<div class="cred">${t('creditsNote')}<br>${PG ? t('creditsFile') : 'CC BY 4.0: creativecommons.org/licenses/by/4.0<br>CC BY 3.0: creativecommons.org/licenses/by/3.0<br>CC0: creativecommons.org/publicdomain/zero/1.0'}</div>${btn('back', t('back'))}</div></div>`; }
  private bar2(s: Save) { return `<div class="tr"><div class="p money"><span style="display:block">${coin}${num(s.coins)}</span></div><button class="p ico ca" data-a="photo" aria-label="${t('photo')}">${I.cam}</button><button class="p ico" data-a="settings" aria-label="${t('settings')}">${I.gear}</button></div><div class="turn">${t('turn')}</div>`; }
  /** Список разделов тюнинга; под названием — что стоит сейчас */
  tuning(car: string, s: Save) {
    const o = s.owned[car].tune, now = (c: CatDef) => { if (c.id === 'plate') return o.plate || PLATES[car]; const i = c.items.find((x) => x.id === o.t[c.id]); return i ? i.name[lang()] : t('stock'); };
    this.main.innerHTML = `<div class="gar tune"><div class="gl"><div class="name"><b>${t('tune')}</b></div><div class="cats scroll"><button class="catb set ${this.preset(s.owned[car].set) === 'norm' ? '' : 'has'}" data-a="setup"><b>${t('setup')}</b><small>${this.setName(s.owned[car].set)}</small></button>${CATS.map((c) => `<button class="catb ${o.t[c.id] || (c.id === 'plate' && o.plate) ? 'has' : ''}" data-a="tab:${c.id}"><b>${c.name[lang()]}</b><small>${now(c)}</small></button>`).join('')}</div></div>${this.bar2(s)}<div class="go">${btn('tuneback', t('done'), 'big')}</div></div>`;
  }
  private preset(d: Drive) { return (Object.keys(PRESETS) as (keyof typeof PRESETS)[]).find((k) => PRESETS[k].lock === d.lock && PRESETS[k].susp === d.susp && PRESETS[k].tyre === d.tyre); }
  private setName(d: Drive) { const p = this.preset(d); return p ? t(p === 'drift' ? 'driftSet' : p) : lang() === 'ru' ? 'Своя' : 'Custom'; }
  /** Настройка под стиль езды: готовые наборы и три ручки */
  setup(car: string, s: Save) {
    const d = s.owned[car].set, p = this.preset(d), step = (k: 'lock' | 'susp', name: Key, a: Key, b: Key) => `<div class="p knob"><div><small>${t(name)}</small>${bar(d[k] + 1, 5, 'var(--y)')}</div><div class="kb">${btn(`knob:${k}-`, t(a), d[k] <= 0 ? 'dark no' : 'dark')}${btn(`knob:${k}+`, t(b), d[k] >= DRIVE_MAX[k] ? 'dark no' : 'dark')}</div></div>`;
    this.main.innerHTML = `<div class="gar tune"><div class="gl"><div class="name"><b>${t('setup')}</b><small>${this.setName(d)}</small></div><div class="setp scroll"><div class="three">${(['race', 'norm', 'drift'] as const).map((k) => btn('preset:' + k, t(k === 'drift' ? 'driftSet' : k), p === k ? '' : 'dark')).join('')}</div>
      ${step('lock', 'lock', 'less', 'more')}${step('susp', 'susp', 'soft', 'hard')}<div class="p knob"><div><small>${t('tyres')}</small></div><div class="kb">${[0, 1, 2].map((k) => btn('tyre:' + k, t(('tyre' + k) as Key), d.tyre === k ? '' : 'dark')).join('')}</div></div><div class="note">${t('setHint')}</div></div></div>${this.bar2(s)}<div class="go">${btn('tuneback', t('done'), 'big')}</div></div>`;
  }
  /** Раздел тюнинга; id — что сейчас на машине, пустая строка — заводское */
  tab(car: string, s: Save, c: Cat, id: string) {
    const d = cat(c), own = s.owned[car], has = (k: string) => !k || s.parts.includes(bought(c, k, car)), r = d.items.find((x) => x.id === id), have = has(id), old = this.main.querySelector<HTMLElement>('.scroll[data-c="' + c + '"]'), top = old?.scrollTop ?? 0, sw = d.items[0].css && c !== 'rim', kind = c === 'rim' ? 'rims' : sw ? 'rims hues' : 'opts';
    const cell = (k: string, inner: string, label: string, price = 0) => `<button class="${kind === 'opts' ? 'opt' : 'rim'} ${k === id ? 'on' : ''}" data-a="item:${k}" aria-label="${label}">${inner}${!has(k) ? `<small>${num(price)}</small>` : kind === 'opts' && k ? '<small class="ok">✓</small>' : ''}</button>`;
    const items = d.items.filter((x) => fits(x, car)).sort((a, b) => (c === 'rim' ? a.price - b.price : 0)), i0 = (x: Item) => d.items.indexOf(x), body = (x: Item) => (c === 'rim' ? `<i style="background-position:${((i0(x) % 5) / 4) * 100}% ${(Math.floor(i0(x) / 5) / 4) * 100}%"></i>` : sw ? `<u style="background:${x.css}"></u>` : `<span>${x.name[lang()]}</span>`);
    const def = CARS.find((x) => x.id === car)!, dots = c === 'paint' ? [...def.colors, ...EXTRA[car]].map((x, k) => `<button data-a="color:${k}" class="${own.color === k ? 'on' : ''}" style="background:${x}" aria-label="${t('paint')} ${k + 1}"></button>`) : d.colors && r ? d.colors.map((x, k) => (x === 'body' || c === 'wing' || c === 'hood' || c === 'kit') ? `<button data-a="itemcolor:${k}" class="skin ${(own.tune.c[c] ?? 0) === k ? 'on' : ''}">${t(('skin' + (r.skins?.[k] ?? k)) as Key)}</button>` : `<button data-a="itemcolor:${k}" class="${(own.tune.c[c] ?? 0) === k ? 'on' : ''}" style="background:${x}" aria-label="${t('finish')} ${k + 1}"></button>`) : [];
    const note = c === 'cal' && !own.tune.t.rim && (car === 'car2' || car === 'car3') ? t('calHint') : c === 'flame' || c === 'smoke' ? t('fxHint') : '';
    this.main.innerHTML = `<div class="gar tune"><div class="gl"><div class="name"><b>${d.name[lang()]}</b>${sw ? `<small>${r ? r.name[lang()] : t('stock')}</small>` : c === 'rim' ? `<small>${r ? r.name[lang()] : t('stock')}</small>` : ''}</div>
      <div class="${kind} scroll" data-c="${c}">${cell('', kind === 'opts' ? `<span>${t('stock')}</span>` : `<em>${t('stock')}</em>`, t('stock'))}${items.map((x) => cell(x.id, body(x), x.name[lang()], x.price)).join('')}</div>
      ${dots.length ? `<div class="sw fin">${dots.join('')}</div>` : ''}${note ? `<div class="note">${note}</div>` : ''}</div>${this.bar2(s)}
      <div class="go">${have ? btn('tuneback', t('done'), 'big') : btn('tuneback', t('back'), 'dark') + btn('itembuy', coin + num(r!.price), 'big ' + (s.coins >= r!.price ? 'green' : 'no'))}</div></div>`;
    if (old) this.main.querySelector('.scroll')!.scrollTop = top; else this.main.querySelector('.scroll .on')?.scrollIntoView({ block: 'nearest' });
  }
  /** Свой номер: печатается сразу на машину */
  plate(s: Save, car: string, on: (v: string) => void) {
    const cur = s.owned[car].tune.plate;
    this.main.innerHTML = `<div class="gar tune"><div class="gl"><div class="name"><b>${cat('plate').name[lang()]}</b></div><input class="plate" maxlength="8" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done" placeholder="${PLATES[car]}" value="${cur}" aria-label="${t('plateHint')}"><div class="note">${t('plateHint')}</div>${cur ? `<div>${btn('platereset', t('reset'), 'dark')}</div>` : ''}</div>${this.bar2(s)}<div class="go">${btn('tuneback', t('done'), 'big')}</div></div>`;
    const el = this.main.querySelector('input')!; el.addEventListener('input', () => { const v = cleanPlate(el.value); if (v !== el.value) el.value = v; on(v); });
  }
  garage(i: number, s: Save, tasks: TaskRow[]) {
    const c = CARS[i], own = s.owned[c.id], up = own?.up ?? { handling: 0, nitro: 0, armor: 0 }, sp = specs(c), st = (k: Key, v: number, col: string) => `<div class="p"><small>${t(k)}</small>${bar(Math.round(v), 10, col)}</div>`;
    this.main.innerHTML = `<div class="gar"><div class="gl"><div class="name"><i>${c.cls}</i><b>${c.name[lang()]}</b></div>
      <div class="stats">${st('speed', 1 + (sp.top - 200) / 15, '#37b6ff')}${st('handling', (c.side - 1.1) * 14 + up.handling * 0.8, 'var(--green)')}${st('slide', c.slide * 6, 'var(--y)')}${st('armor', 4 + up.armor, 'var(--red)')}</div>
      <div class="p spec"><span style="display:block">${sp.hp} ${t('hp')} · ${sp.top} ${t('kmh')} · ${sp.t100.toFixed(1)} ${t('sec100')} · ${t(c.rear === 1 ? 'rwd' : c.rear ? 'awd' : 'fwd')}</span></div>
      <div class="sw">${c.colors.map((x, k) => `<button data-a="color:${k}" class="${own && own.color === k ? 'on' : ''}" style="background:${x}" aria-label="${t('paint')} ${k + 1}"></button>`).join('')}</div>
      ${own ? `<div class="ups">${UPGRADES.map((u) => `<div style="display:grid;gap:.4em"><div class="p up"><small>${t(u)}</small>${bar(up[u], UPGRADE_MAX)}</div>${up[u] >= UPGRADE_MAX ? btn('none', t('max'), 'dark') : btn('up:' + u, coin + num(upgradeCost(up[u])), s.coins < upgradeCost(up[u]) ? 'no' : '')}</div>`).join('')}</div>` : `<div class="nx"><small>${t('toOpen')}</small>${goalList(goalRows(c.id, s))}</div>`}</div>
      <div class="tr"><div class="p money"><span style="display:block">${coin}${num(s.coins)}</span></div><button class="p ico ca" data-a="photo" aria-label="${t('photo')}">${I.cam}</button><button class="p ico" data-a="settings" aria-label="${t('settings')}">${I.gear}</button></div>
      ${tasks.length ? `<div class="gt"><small>${t('tasks')}</small>${taskList(tasks)}</div>` : ''}
      <button class="p arr l" data-a="prev" aria-label="←">${I.left}</button><button class="p arr r" data-a="next" aria-label="→">${I.right}</button>${this.gift(s, !!own)}
      <div class="go gm"><button class="mapb" data-a="maps" aria-label="${t('pickMap')}">${top(s.map)}<b>${t(`map${s.map}`)}</b></button><div class="gor">${own ? btn('tune', t('tune'), 'dark') + btn('start', t('start'), 'big') : (this.ads ? offer('ride', t('ride'), t('rideSub')) : '') + btn('buy', coin + num(c.price), 'big ' + (s.coins >= c.price ? 'green' : 'no'))}</div></div></div>`;
    this.fit();
  }
  /** Шрифты и браузеры разные: строка с мощностью ужимается до одной строки, а список слева — до места над кнопками */
  fit() {
    const g = this.main.querySelector<HTMLElement>('.gar:not(.tune) .gl'); if (!g) return;
    const box = (e: Element) => e.getBoundingClientRect(), line = g.querySelector<HTMLElement>('.spec span')!; g.style.fontSize = line.style.fontSize = '';
    if (line.scrollWidth > line.clientWidth) line.style.fontSize = `${Math.floor(line.clientWidth / line.scrollWidth * 100) / 100}em`;
    const a = box(g), low = Math.min(...[...this.main.querySelectorAll('.arr,.btn.day,.go')].map(box).filter((r) => r.left < a.right && r.top > a.top).map((r) => r.top)), k = (low - 6 - a.top) / a.height;
    if (k < 1) g.style.fontSize = `${Math.max(0.6, Math.floor(k * 100) / 100)}em`;
  }
}
