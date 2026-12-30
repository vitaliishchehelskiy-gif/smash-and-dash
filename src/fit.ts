/** Настоящий размер экрана. Браузер на телефоне ведёт себя по-своему: 1vh больше видимой высоты, а вырез камеры он иногда отрезает сам и ещё раз сообщает о нём странице */
const VARS = ['--sl', '--sr', '--el', '--er'];

/** Полосы по бокам, которые браузер уже отрезал под вырез: сколько слева и справа. long — длинная сторона экрана, l и r — отступы, о которых он сообщил */
export function strips(w: number, h: number, long: number, l: number, r: number): [number, number] {
  const m = Math.max(l, r); return w > h && m > 0 && w <= long - 2 * m ? [l, r] : [0, 0]; // без отрезанных полос страница была бы шире
}

/** Записывает размеры для стилей и отдаёт ширину картинки: она тянется и под отрезанные полосы, кнопки остаются на видимой части */
export function fit(w: number, h: number): number {
  const s = document.documentElement.style; for (const v of VARS) s.removeProperty(v); s.setProperty('--vh', `${h / 100}px`);
  const c = getComputedStyle(document.documentElement), px = (v: string) => parseFloat(c.getPropertyValue(v)) || 0;
  const [l, r] = strips(w, h, Math.max(screen.width, screen.height), px('--sl'), px('--sr'));
  if (l) s.setProperty('--el', `${l}px`); if (r) s.setProperty('--er', `${r}px`);
  return w + l + r;
}
