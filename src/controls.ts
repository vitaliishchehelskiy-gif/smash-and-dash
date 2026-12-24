// Рисунки телефонного управления: руль, педали, ручник, нитро. Всё вектором, чтобы было чётко на любом экране
const lg = (id: string, stops: string, v = true) => `<linearGradient id="${id}" x1="0" y1="0" x2="${v ? 0 : 1}" y2="${v ? 1 : 0}">${stops.split(' ').map((s) => { const [o, c] = s.split(':'); return `<stop offset="${o}" stop-color="${c}"/>`; }).join('')}</linearGradient>`;
export const DEFS = `<svg class="defs" aria-hidden="true"><defs>${lg('cM', '0:#f4f6f8 .18:#a9afb7 .5:#dfe3e7 .8:#8a9099 1:#5d636c')}${lg('cH', '0:#6d737c .3:#eef1f4 .55:#a6acb4 1:#565c65', false)}${lg('cR', '0:#3a3c43 .5:#1d1e23 1:#0c0d10')}${lg('cL', '0:#2c2d33 .4:#4b4d55 .7:#25262b 1:#101114', false)}${lg('cT', '0:#a9602f 1:#6d3816')}</defs></svg>`;
const ribs = (x: number, y: number, w: number, h: number, n: number, gap: number) => Array.from({ length: n }, (_, i) => `<rect x="${x}" y="${y + i * (h + gap)}" width="${w}" height="${h}" rx="${h / 2}" fill="url(#cR)"/><rect x="${x + 3}" y="${y + i * (h + gap) + 1.2}" width="${w - 6}" height="1.3" rx=".6" fill="#fff" opacity=".28"/>`).join('');
const spoke = (a: number) => `<g transform="rotate(${a} 100 100)"><path d="M88 118 92 184h16l4-66z" fill="url(#cH)" stroke="#33373d" stroke-width="1"/><g fill="#14151a"><circle cx="100" cy="142" r="4.600"/><circle cx="100" cy="156" r="3.900"/><circle cx="100" cy="168" r="3.200"/></g></g>`;
export const WHEEL = `<svg viewBox="0 0 200 200" aria-hidden="true">${spoke(90)}${spoke(-90)}${spoke(0)}<circle cx="100" cy="100" r="85" fill="none" stroke="#08090b" stroke-width="25"/><circle cx="100" cy="100" r="85" fill="none" stroke="url(#cR)" stroke-width="22"/><circle cx="100" cy="100" r="89" fill="none" stroke="#fff" stroke-width="3" opacity=".13"/><circle cx="100" cy="100" r="77.500" fill="none" stroke="#d9a066" stroke-width="1.800" stroke-dasharray="4.500 4.200"/><path d="M93 4.500h14v21H93z" fill="#ffc61a"/><circle cx="100" cy="100" r="31" fill="url(#cH)" stroke="#33373d"/><circle cx="100" cy="100" r="26" fill="url(#cT)"/><circle cx="100" cy="100" r="9" fill="url(#cM)"/></svg>`;
const GAS = `<svg viewBox="0 0 84 160" aria-hidden="true"><rect x="3" y="3" width="78" height="154" rx="15" fill="#0b0c0f"/><rect x="5" y="4" width="74" height="149" rx="14" fill="url(#cM)"/><rect x="11" y="10" width="62" height="137" rx="10" fill="#777d86" opacity=".5"/>${ribs(16, 17, 52, 11, 7, 7.5)}</svg>`;
const BRAKE = `<svg viewBox="0 0 104 160" aria-hidden="true"><path d="M44 0h16l5 62H39z" fill="url(#cH)" stroke="#3a3e45"/><rect x="2" y="52" width="100" height="106" rx="16" fill="#0b0c0f"/><rect x="4" y="53" width="96" height="101" rx="15" fill="url(#cM)"/><rect x="11" y="60" width="82" height="87" rx="10" fill="#777d86" opacity=".5"/>${ribs(17, 66, 70, 11, 4, 9)}</svg>`;
const HAND = `<svg viewBox="0 0 84 160" aria-hidden="true"><g class="arm"><path d="M37 76h10l2 62H35z" fill="url(#cH)" stroke="#3a3e45"/><rect x="29" y="14" width="26" height="78" rx="12" fill="url(#cL)" stroke="#08090b" stroke-width="1.500"/><path d="M35 24v58" stroke="#d9a066" stroke-width="1.800" stroke-dasharray="4.500 4"/><rect x="28" y="84" width="28" height="7" rx="3" fill="url(#cH)"/><rect x="35" y="5" width="14" height="13" rx="5" fill="url(#cM)" stroke="#3a3e45"/></g><path d="M20 156c2-16 9-28 14-32h16c5 4 12 16 14 32z" fill="url(#cL)" stroke="#08090b"/><path d="M27 146c10 4 20 4 30 0M31 135c7 3 15 3 22 0" stroke="#000" stroke-width="2" fill="none" opacity=".55"/><rect x="12" y="150" width="60" height="9" rx="4.500" fill="url(#cM)" stroke="#3a3e45"/><g class="lamp"><circle cx="70" cy="22" r="10" fill="none" stroke-width="3"/><path d="M68.300 15.500h3.400v8h-3.400zM68.300 25.500h3.400v3h-3.400z" stroke="none"/></g></svg>`;
const BOLT = `<i class="ring"></i><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="39" fill="#0a0c12"/><circle cx="50" cy="50" r="36.500" fill="url(#cM)"/><circle class="cap" cx="50" cy="50" r="30"/><path d="M55 25 34 53h13l-3 22 22-30H52z" fill="#fff"/></svg>`;
export const ART: Record<string, string> = { gas: GAS, brake: BRAKE, drift: HAND, nitro: BOLT };

/** Руль под пальцем: сколько накручено, рад. Без рук возвращается в ноль */
export class TouchWheel {
  id = -1; angle = 0; static readonly LOCK = 1.75; private x = 0; private y = 0;
  private at(e: PointerEvent, el: HTMLElement) { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2, R: r.width / 2 }; }
  grab(e: PointerEvent, el: HTMLElement) { if (this.id >= 0) return; const p = this.at(e, el); this.id = e.pointerId; this.x = p.x; this.y = p.y; }
  move(e: PointerEvent, el: HTMLElement | null) {
    if (e.pointerId !== this.id || !el) return; const p = this.at(e, el), r = Math.max(Math.hypot(this.x, this.y) * Math.hypot(p.x, p.y), (p.R * 0.55) ** 2); // у самой ступицы угол скачет, поэтому радиус не меньше половины
    this.angle = Math.max(-TouchWheel.LOCK, Math.min(TouchWheel.LOCK, this.angle + (this.x * p.y - this.y * p.x) / r)); this.x = p.x; this.y = p.y;
  }
  drop(id: number) { if (id === this.id) this.id = -1; }
  reset() { this.id = -1; this.angle = 0; }
  step(dt: number) { if (this.id < 0) { this.angle *= Math.exp(-dt * 11); if (Math.abs(this.angle) < 0.01) this.angle = 0; } }
  /** −1..1: около нуля мягче, чтобы держать полосу */
  get steer() { const a = Math.abs(this.angle) / TouchWheel.LOCK; return a < 0.03 ? 0 : Math.sign(this.angle) * Math.min(1, ((a - 0.03) / 0.9)) ** 1.2; }
}
/** Сила нажатия: верх педали — в пол, у нижнего края — вполсилы */
export const pedal = (y: number, r: { top: number; height: number }) => Math.max(0.4, Math.min(1, 0.4 + ((r.top + r.height - y) / r.height) * 1.3));
