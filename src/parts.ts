// Каталог тюнинга: разделы, товары, цены. Обвес у каждой машины свой, остальное подходит ко всем. На езду не влияет.
import { FINISH, RIMS, type CarDef } from './config.ts';
export type Cat = 'paint' | 'vinyl' | 'rim' | 'tint' | 'lamp' | 'neon' | 'stance' | 'cal' | 'wing' | 'hood' | 'kit' | 'pipe' | 'flame' | 'smoke' | 'plate';
type L = { ru: string; en: string };
export interface Item { id: string; name: L; price: number; /** образец цвета вместо названия */ css?: string; /** цвет для игры, 'x' — радуга */ hex?: string; /** для каких машин недоступно */ not?: string[]; /** порядок отделки, если первой идёт не «в цвет кузова» */ skins?: number[] }
export interface CatDef { id: Cat; name: L; items: Item[]; /** ряд цветов под списком */ colors?: string[]; view: 'side' | 'front' | 'rear' | 'whole' | 'wheel' }
const L = (ru: string, en: string): L => ({ ru, en });
const it = (id: string, ru: string, en: string, price: number, more: Partial<Item> = {}): Item => ({ id, name: L(ru, en), price, ...more });
const RAINBOW = 'linear-gradient(90deg,#ff3a3a,#ffc61a,#3fce6b,#2aa8ff,#a04bff)';
const HUES: [string, string, string, string][] = [['white', 'Белый', 'White', '#ffffff'], ['red', 'Красный', 'Red', '#ff2a1c'], ['orange', 'Оранжевый', 'Orange', '#ff7a14'], ['yellow', 'Жёлтый', 'Yellow', '#ffcf1f'], ['green', 'Зелёный', 'Green', '#2fe05a'], ['cyan', 'Бирюзовый', 'Cyan', '#1fe0e0'], ['blue', 'Синий', 'Blue', '#2a6bff'], ['violet', 'Фиолетовый', 'Violet', '#8c3cff'], ['pink', 'Розовый', 'Pink', '#ff3fa8']];
const hues = (price: number, skip: string[] = [], rainbow = 0) => [...HUES.filter((h) => !skip.includes(h[0])).map(([id, ru, en, hex]) => it(id, ru, en, price, { css: hex, hex })), ...(rainbow ? [it('rainbow', 'Радуга', 'Rainbow', rainbow, { css: RAINBOW, hex: 'x' })] : [])];
/** Дополнительные цвета кузова: идут после шести своих */
export const EXTRA = ['#ff7a14', '#ff4f9a', '#7fd6ff', '#0f5c3a', '#6b1230', '#8d6b3f', '#9aa1aa', '#b7e021', '#ada096', '#2f3fd0'];
export const bodyColor = (d: CarDef, i: number) => [...d.colors, ...EXTRA][i] ?? d.colors[0];
export const VINYL = ['#f2f3f4', '#111215', '#d81f26', '#ff7a14', '#ffc61a', '#2f9e4f', '#1f6fd6', '#7a3cff', '#ff4f9a'];
/** Цвет накладных деталей: в цвет кузова, чёрный лак, карбон */
export const SKIN = ['body', '#101114', 'carbon'];

export const CATS: CatDef[] = [
  { id: 'paint', name: L('Краска', 'Paint'), view: 'whole', items: [it('metal', 'Металлик', 'Metallic', 1500), it('pearl', 'Перламутр', 'Pearl', 3000), it('satin', 'Сатин', 'Satin', 2500), it('matte', 'Матовая', 'Matte', 3500), it('chameleon', 'Хамелеон', 'Chameleon', 8000), it('chrome', 'Хром', 'Chrome', 10000)] },
  { id: 'vinyl', name: L('Наклейки', 'Decals'), view: 'whole', colors: VINYL, items: [it('stripes', 'Две полосы', 'Twin stripes', 800), it('offset', 'Полоса сбоку', 'Offset stripe', 800), it('side', 'Борта', 'Side lines', 900), it('two', 'Два цвета', 'Two-tone', 1500), it('number', 'Гонщик', 'Racer', 2000), it('checker', 'Клетка', 'Checkers', 1800), it('claws', 'Когти', 'Claws', 2200), it('bolt', 'Молния', 'Bolt', 2500), it('flames', 'Языки огня', 'Flames', 4000), it('camo', 'Камуфляж', 'Camo', 4500), it('shards', 'Осколки', 'Shards', 5000, { not: ['car1', 'car2', 'car3', 'car4'] })] },
  { id: 'rim', name: L('Диски', 'Wheels'), view: 'wheel', colors: FINISH.map((f) => f.css), items: RIMS },
  { id: 'cal', name: L('Суппорты', 'Calipers'), view: 'wheel', items: hues(600, ['white', 'cyan']) },
  { id: 'stance', name: L('Посадка', 'Stance'), view: 'wheel', items: [it('sport', 'Спорт', 'Sport', 1500), it('low', 'Низкая', 'Low', 3000), it('stance', 'Стенс', 'Stanced', 5000), it('lift', 'Высокая', 'Lifted', 2500)] },
  { id: 'wing', name: L('Спойлер', 'Spoiler'), view: 'rear', colors: SKIN, items: [it('lip', 'Кромка', 'Lip', 900), it('duck', 'Утиный хвост', 'Ducktail', 1800), it('arch', 'Дуга', 'Arch', 2600), it('gt', 'Гоночное крыло', 'GT wing', 5000), it('double', 'Двойное крыло', 'Double wing', 8000)] },
  { id: 'hood', name: L('Капот', 'Hood'), view: 'front', colors: SKIN, items: [it('carbon', 'Лёгкий', 'Lightweight', 2500), it('scoop', 'Воздухозаборник', 'Scoop', 1800), it('twin', 'Две ноздри', 'Nostrils', 2000), it('cowl', 'Горб', 'Cowl', 2400), it('vents', 'Жабры', 'Vents', 2800), it('blower', 'Компрессор', 'Blower', 9000, { not: ['car5'] })] },
  { id: 'kit', name: L('Обвес', 'Body kit'), view: 'side', colors: SKIN, items: [it('auto', 'Автобан', 'Autobahn', 10000, { not: ['car1', 'car2', 'car3', 'car5'], skins: [1, 0, 2] }), it('drift', 'Дрифт', 'Drift', 14000, { not: ['car1', 'car3', 'car4', 'car5'], skins: [1, 0, 2] }), it('daytona', 'Дайтона', 'Daytona', 12000, { not: ['car2', 'car3', 'car4', 'car5'], skins: [1, 0, 2] }), it('ring', 'Нюрбург', 'Nurburg', 14000, { not: ['car1', 'car2', 'car4', 'car5'], skins: [1, 0, 2] }), it('lemans', 'Ле-Ман', 'Le Mans', 18000, { not: ['car1', 'car2', 'car3', 'car4'], skins: [1, 0, 2] })] },
  { id: 'pipe', name: L('Выхлоп', 'Exhaust'), view: 'rear', items: [it('big', 'Большие трубы', 'Big bore', 1200), it('twin', 'Четыре трубы', 'Quad tips', 2200), it('black', 'Чёрный', 'Black', 2600), it('titan', 'Титан', 'Titanium', 4500), it('center', 'По центру', 'Center exit', 3500), it('side', 'Боковой', 'Side pipes', 6000)] },
  { id: 'tint', name: L('Тонировка', 'Tint'), view: 'side', items: [it('light', 'Светлая', 'Light', 500), it('dark', 'Тёмная', 'Dark', 1000), it('limo', 'Глухая', 'Blackout', 2000), it('gold', 'Золотая', 'Gold', 4000), it('blue', 'Синяя', 'Blue', 3000), it('violet', 'Фиолетовая', 'Violet', 3000)] },
  { id: 'lamp', name: L('Фары', 'Headlights'), view: 'front', items: hues(900, ['orange', 'cyan']) },
  { id: 'neon', name: L('Неон', 'Neon'), view: 'side', items: hues(2500, [], 7000) },
  { id: 'flame', name: L('Пламя', 'Nitro flame'), view: 'rear', items: hues(1200, ['blue'], 5000) },
  { id: 'smoke', name: L('Дым шин', 'Tire smoke'), view: 'rear', items: hues(1500, ['white'], 6000) },
  { id: 'plate', name: L('Номер', 'Plate'), view: 'rear', items: [] },
];
/** Общие обвесы, которых больше нет: сколько вернуть тем, кто их купил */
export const GONE: Record<string, number> = { 'kit:lip': 1500, 'kit:sport': 4000, 'kit:race': 8000, 'kit:wide': 12000 };
export const cat = (id: string) => CATS.find((c) => c.id === id)!;
export const hexOf = (c: Cat, id: string) => cat(c).items.find((i) => i.id === id)?.hex;
export const PLATES: Record<string, string> = { car1: 'GROM 69', car2: 'KRP 325', car3: 'OSA 200', car4: 'BRN 700', car5: 'KMT 910' };
/** Текст номера: буквы, цифры, пробел и дефис, до 8 знаков */
export const cleanPlate = (s: unknown) => (typeof s === 'string' ? s.toUpperCase().replace(/[^0-9A-ZА-ЯЁІЇЄҐ -]/g, '').replace(/ {2,}/g, ' ').slice(0, 8) : '');
/** Что стоит на машине: товар и цвет по разделам */
export interface Setup { t: Partial<Record<Cat, string>>; c: Partial<Record<Cat, number>>; plate: string }
