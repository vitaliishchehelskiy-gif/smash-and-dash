// Каталог тюнинга: разделы, товары, цены. Обвес, крылья, капоты, трубы, наклейки, цвета и одна особая краска у каждой машины свои. Диски подходят любой, но покупаются для каждой отдельно. Цветные мелочи общие: купил один раз — есть на всех. На езду не влияет.
import { FINISH, RIMS, type CarDef } from './config.ts';
export type Cat = 'paint' | 'vinyl' | 'rim' | 'tint' | 'lamp' | 'neon' | 'stance' | 'cal' | 'wing' | 'hood' | 'kit' | 'pipe' | 'flame' | 'smoke' | 'plate';
type L = { ru: string; en: string };
export interface Item { id: string; name: L; price: number; /** образец цвета вместо названия */ css?: string; /** цвет для игры, 'x' — радуга */ hex?: string; /** только для этой машины */ only?: string; /** откуда смотреть, если не как у раздела */ view?: CatDef['view']; /** порядок отделки, если первой идёт не «в цвет кузова» */ skins?: number[] }
export interface CatDef { id: Cat; name: L; items: Item[]; /** ряд цветов под списком */ colors?: string[]; view: 'side' | 'front' | 'rear' | 'whole' | 'wheel' | 'sill' }
const L = (ru: string, en: string): L => ({ ru, en });
const it = (id: string, ru: string, en: string, price: number, more: Partial<Item> = {}): Item => ({ id, name: L(ru, en), price, ...more });
const RAINBOW = 'linear-gradient(90deg,#ff3a3a,#ffc61a,#3fce6b,#2aa8ff,#a04bff)';
const HUES: [string, string, string, string][] = [['white', 'Белый', 'White', '#ffffff'], ['red', 'Красный', 'Red', '#ff2a1c'], ['orange', 'Оранжевый', 'Orange', '#ff7a14'], ['yellow', 'Жёлтый', 'Yellow', '#ffcf1f'], ['green', 'Зелёный', 'Green', '#2fe05a'], ['cyan', 'Бирюзовый', 'Cyan', '#1fe0e0'], ['blue', 'Синий', 'Blue', '#2a6bff'], ['violet', 'Фиолетовый', 'Violet', '#8c3cff'], ['pink', 'Розовый', 'Pink', '#ff3fa8']];
const hues = (price: number, skip: string[] = [], rainbow = 0) => [...HUES.filter((h) => !skip.includes(h[0])).map(([id, ru, en, hex]) => it(id, ru, en, price, { css: hex, hex })), ...(rainbow ? [it('rainbow', 'Радуга', 'Rainbow', rainbow, { css: RAINBOW, hex: 'x' })] : [])];
/** Дополнительные цвета кузова, у каждой машины свои: идут после шести заводских */
export const EXTRA: Record<string, string[]> = {
  car1: ['#ff5a00', '#5b1f8a', '#7fbf1a', '#0f3d2e', '#efe2c0', '#7a1712', '#5fa8cc', '#a8561c', '#3a3f47', '#d9c01a'],
  car2: ['#e06a1c', '#8d1a2d', '#b09c70', '#3c5a78', '#77865a', '#a7b4bd', '#0f5c4a', '#5a4634', '#6fd0c0', '#33285c'],
  car3: ['#b7e021', '#ff7a14', '#ff4f9a', '#19b8b0', '#2f3fd0', '#7fd6ff', '#b0184e', '#9aa1aa', '#5b6b2f', '#4a2f1a'],
  car4: ['#8f9499', '#0f2f6b', '#4a1020', '#b9aa8c', '#1b3f2c', '#3b3024', '#6b7a5e', '#a3121a', '#c8ccd0', '#324b63'],
  car5: ['#00a651', '#ff6a00', '#00b8d4', '#b7e021', '#0a2fa8', '#8a1f24', '#6b7076', '#ff4f9a', '#c9a050', '#14462f'],
};
export const bodyColor = (d: CarDef, i: number) => [...d.colors, ...EXTRA[d.id]][i] ?? d.colors[0];
export const VINYL = ['#f2f3f4', '#111215', '#d81f26', '#ff7a14', '#ffc61a', '#2f9e4f', '#1f6fd6', '#7a3cff', '#ff4f9a'];
/** Цвет накладных деталей: в цвет кузова, чёрный лак, карбон */
export const SKIN = ['body', '#101114', 'carbon'];

/** Товары одной машины */
const own = (only: string, ...l: Item[]) => l.map((i) => ({ ...i, only }));
export const CATS: CatDef[] = [
  { id: 'paint', name: L('Краска', 'Paint'), view: 'whole', items: [it('metal', 'Металлик', 'Metallic', 1500), it('satin', 'Сатин', 'Satin', 2500), it('matte', 'Матовая', 'Matte', 3500),
    ...own('car1', it('candy', 'Леденец', 'Candy', 7000)), ...own('car2', it('raw', 'Голый металл', 'Bare metal', 6000)), ...own('car3', it('chameleon', 'Хамелеон', 'Chameleon', 8000)), ...own('car4', it('pearl', 'Перламутр', 'Pearl', 7500)), ...own('car5', it('chrome', 'Хром', 'Chrome', 10000))] },
  { id: 'vinyl', name: L('Наклейки', 'Decals'), view: 'whole', colors: VINYL, items: [
    ...own('car1', it('stripes', 'Две полосы', 'Twin stripes', 800), it('bee', 'Шмель', 'Bumble band', 1200), it('hockey', 'Клюшка', 'Hockey stick', 1800), it('drag', 'Стрит-рейс', 'Drag strip', 2600), it('flames', 'Языки огня', 'Flames', 4000)),
    ...own('car2', it('two', 'Два цвета', 'Two-tone', 1500), it('checker', 'Клетка', 'Checkers', 1800), it('tri', 'Три ленты', 'Three ribbons', 2000), it('number', 'Гонщик', 'Racer', 2600), it('drift', 'Дрифт', 'Drift', 4000)),
    ...own('car3', it('offset', 'Полоса сбоку', 'Offset stripe', 800), it('claws', 'Когти', 'Claws', 2200), it('hive', 'Соты', 'Honeycomb', 2800), it('wasp', 'Жало', 'Sting', 3200), it('ring', 'Кольцо', 'Ring racer', 4500)),
    ...own('car4', it('side', 'Борта', 'Side lines', 900), it('split', 'Диагональ', 'Diagonal', 2000), it('proto', 'Прототип', 'Prototype', 3500), it('camo', 'Камуфляж', 'Camo', 4500), it('sprint', 'Экспресс', 'Express', 5000)),
    ...own('car5', it('spear', 'Копьё', 'Spear', 1500), it('bolt', 'Молния', 'Bolt', 2500), it('speed', 'Скорость', 'Speed', 3500), it('shards', 'Осколки', 'Shards', 5000), it('lm', 'Сутки', 'Endurance', 6000))] },
  { id: 'rim', name: L('Диски', 'Wheels'), view: 'wheel', colors: FINISH.map((f) => f.css), items: RIMS },
  { id: 'cal', name: L('Суппорты', 'Calipers'), view: 'wheel', items: hues(600, ['white', 'cyan']) },
  { id: 'stance', name: L('Посадка', 'Stance'), view: 'wheel', items: [it('sport', 'Спорт', 'Sport', 1500), it('low', 'Низкая', 'Low', 3000), it('stance', 'Стенс', 'Stanced', 5000), it('lift', 'Высокая', 'Lifted', 2500)] },
  { id: 'wing', name: L('Спойлер', 'Spoiler'), view: 'rear', colors: SKIN, items: [
    ...own('car1', it('tail', 'Утиный хвост', 'Ducktail', 1200), it('blade', 'Сток-кар', 'Stock car', 2600), it('shelf', 'Полка', 'Pedestal wing', 4000), it('drag', 'Драг', 'Drag wing', 8000)),
    ...own('car2', it('rim2', 'Кромка', 'Boot lip', 900), it('boot', 'Спорт', 'Sport', 2400), it('evo', 'Туринг', 'Touring', 5000), it('drift', 'Дрифт', 'Drift wing', 7500)),
    ...own('car3', it('hatch', 'Хвостик', 'Hatch lip', 1000), it('visor', 'Козырёк', 'Roof visor', 2200), it('visor2', 'Двойной козырёк', 'Twin visor', 4200), it('cup', 'Кубок', 'Cup wing', 7000)),
    ...own('car4', it('edge', 'Кромка', 'Slim lip', 1500), it('roof', 'Козырёк', 'Roof edge', 3000), it('active', 'Выдвижной', 'Pop-up', 5500), it('arch', 'Дуга', 'Arch', 8000)),
    ...own('car5', it('gurney', 'Гребень', 'Gurney lip', 2500), it('long', 'Длинный хвост', 'Longtail', 6000), it('swan', 'Лебедь', 'Swan neck', 10000), it('double', 'Двойное крыло', 'Double wing', 15000))] },
  { id: 'hood', name: L('Капот', 'Hood'), view: 'front', colors: SKIN, items: [
    ...own('car1', it('black', 'Чёрный мат', 'Blackout', 1500, { skins: [1, 0, 2] }), it('twin', 'Две ноздри', 'Nostrils', 2000), it('six', 'Шестёрка', 'Six pack', 2800), it('shaker', 'Шейкер', 'Shaker', 5000), it('blower', 'Компрессор', 'Blower', 9000)),
    ...own('car2', it('carbon', 'Лёгкий', 'Lightweight', 2500, { skins: [2, 0, 1] }), it('bulge', 'Горб', 'Power bulge', 2000), it('louvre', 'Жалюзи', 'Louvres', 3000), it('grille', 'Радиатор', 'Radiator', 4200)),
    ...own('car3', it('scoop', 'Ноздря', 'Scoop', 1800), it('cowl', 'Обратный ковш', 'Cowl', 2400), it('vents', 'Жабры', 'Vents', 2800), it('spine', 'Карбоновая вставка', 'Carbon inlay', 3500)),
    ...own('car4', it('dome', 'Рёбра', 'Power domes', 3000), it('slits', 'Прорези', 'Slits', 4000), it('power', 'Купол', 'Big dome', 5000), it('heat', 'Тепло', 'Heat vents', 6000)),
    ...own('car5', it('lite', 'Облегчённый', 'Lightened', 3500, { skins: [2, 0, 1] }), it('naca', 'Воздуховоды', 'NACA ducts', 5000), it('duct', 'Сквозной канал', 'S-duct', 8000), it('race', 'Гонка', 'Race vents', 10000))] },
  { id: 'kit', name: L('Обвес', 'Body kit'), view: 'side', colors: SKIN, items: [...own('car4', it('auto', 'Автобан', 'Autobahn', 10000, { skins: [1, 0, 2] })), ...own('car2', it('drift', 'Дрифт', 'Drift', 14000, { skins: [1, 0, 2] })), ...own('car1', it('daytona', 'Дайтона', 'Daytona', 12000, { skins: [1, 0, 2] })), ...own('car3', it('ring', 'Нюрбург', 'Nurburg', 14000, { skins: [1, 0, 2] })), ...own('car5', it('lemans', 'Ле-Ман', 'Le Mans', 18000, { skins: [1, 0, 2] }))] },
  { id: 'pipe', name: L('Выхлоп', 'Exhaust'), view: 'rear', items: [
    ...own('car1', it('slash', 'Косой срез', 'Slash cut', 1200), it('rect', 'Прямоугольный', 'Box tips', 1800), it('four', 'Четыре трубы', 'Quad pipes', 2600), it('side', 'Боковой', 'Side pipes', 6000, { view: 'sill' })),
    ...own('car2', it('pair', 'Две на одной', 'Twin pair', 1400), it('mega', 'Мегафон', 'Megaphone', 2400), it('can', 'Банка', 'Drift can', 4000), it('flank', 'Вбок', 'Side exit', 5500, { view: 'sill' })),
    ...own('car3', it('ovals', 'Овалы', 'Ovals', 1500), it('center', 'По центру', 'Center exit', 3000), it('trio', 'Тройной', 'Triple', 4500), it('blued', 'Синева', 'Blued steel', 6000)),
    ...own('car4', it('trap', 'Трапеции', 'Trapezoid', 2500), it('duo', 'Дуэт', 'Duet', 3500), it('coal', 'Карбон', 'Carbon tips', 5000), it('grand', 'Гранд', 'Grand', 7000)),
    ...own('car5', it('hexa', 'Соты', 'Hexagon', 3000), it('quad', 'Четыре ствола', 'Quad barrel', 5000), it('titan', 'Титан', 'Titanium', 8000), it('high', 'Верхний', 'High exit', 12000))] },
  { id: 'tint', name: L('Тонировка', 'Tint'), view: 'side', items: [it('light', 'Светлая', 'Light', 500), it('dark', 'Тёмная', 'Dark', 1000), it('limo', 'Глухая', 'Blackout', 2000), it('gold', 'Золотая', 'Gold', 4000), it('blue', 'Синяя', 'Blue', 3000), it('violet', 'Фиолетовая', 'Violet', 3000)] },
  { id: 'lamp', name: L('Фары', 'Headlights'), view: 'front', items: hues(900, ['orange', 'cyan']) },
  { id: 'neon', name: L('Неон', 'Neon'), view: 'side', items: hues(2500, [], 7000) },
  { id: 'flame', name: L('Пламя', 'Nitro flame'), view: 'rear', items: hues(1200, ['blue'], 5000) },
  { id: 'smoke', name: L('Дым шин', 'Tire smoke'), view: 'rear', items: hues(1500, ['white'], 6000) },
  { id: 'plate', name: L('Номер', 'Plate'), view: 'rear', items: [] },
];
/** Товары, которых больше нет, и их цена. Не стояли на машине — монеты возвращаются, стояли — машина получает свою деталь взамен */
export const GONE: Record<string, number> = { 'kit:lip': 1500, 'kit:sport': 4000, 'kit:race': 8000, 'kit:wide': 12000, 'wing:lip': 900, 'wing:duck': 1800, 'wing:gt': 5000, 'pipe:big': 1200, 'pipe:twin': 2200, 'pipe:black': 2600, 'rim:rig': 700 };
/** Подходит ли товар этой машине */
export const fits = (i: Item, car: string) => !i.only || i.only === car;
/** Что машина получает вместо чужой детали: своё за ту же цену или чуть дороже, а если такого нет — самое дорогое */
export const insteadOf = (c: CatDef, price: number, car: string) => { const l = c.items.filter((i) => fits(i, car)).sort((a, b) => a.price - b.price); return l.find((i) => i.price >= price) ?? l[l.length - 1]; };
/** Под каким именем покупка лежит в сохранении: диски куплены для одной машины, остальное — сразу для всех, кому подходит */
export const bought = (c: Cat, id: string, car: string) => c + ':' + id + (c === 'rim' ? '@' + car : '');
export const cat = (id: string) => CATS.find((c) => c.id === id)!;
export const hexOf = (c: Cat, id: string) => cat(c).items.find((i) => i.id === id)?.hex;
export const PLATES: Record<string, string> = { car1: 'GROM 69', car2: 'KRP 325', car3: 'OSA 200', car4: 'BRN 700', car5: 'KMT 910' };
/** Текст номера: буквы, цифры, пробел и дефис, до 8 знаков */
export const cleanPlate = (s: unknown) => (typeof s === 'string' ? s.toUpperCase().replace(/[^0-9A-ZА-ЯЁІЇЄҐ -]/g, '').replace(/ {2,}/g, ' ').slice(0, 8) : '');
/** Что стоит на машине: товар и цвет по разделам */
export interface Setup { t: Partial<Record<Cat, string>>; c: Partial<Record<Cat, number>>; plate: string }
