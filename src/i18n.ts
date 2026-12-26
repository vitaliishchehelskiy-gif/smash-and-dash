const D = {
  score: ['Очки', 'Score'], best: ['Рекорд', 'Best'], drift: ['Дрифт', 'Drift'], nitro: ['Нитро', 'Nitro'], body: ['Прочность', 'Body'], kmh: ['км/ч', 'km/h'],
  gas: ['Газ', 'Gas'], brake: ['Тормоз', 'Brake'], left: ['Влево', 'Left'], right: ['Вправо', 'Right'], space: ['Пробел', 'Space'],
  hintGas: ['Жми газ!', 'Hit the gas!'], hintKeys: ['W — газ, S — тормоз, A и D — руль', 'W — gas, S — brake, A and D — steer'],
  hintSteer: ['Рули стрелками', 'Steer with the arrows'], hintWheel: ['Крути руль', 'Turn the wheel'], hintHand: ['Занос: газ в пол, коротко тормоз и руль до упора', 'Drift: full gas, tap the brake, full steer'], hand: ['Ручник', 'Handbrake'], wheel: ['Руль', 'Wheel'], steering: ['Чем рулить', 'Steering'], arrows: ['Стрелки', 'Arrows'], vib: ['Вибрация', 'Vibration'], hintNear: ['Обгоняй впритирку!', 'Pass close by!'], hintNitro: ['Нитро полное — жми!', 'Nitro is full — hit it!'], hintDrift: ['Занос: держи газ, коротко тормоз и поворот', 'Drift: hold gas, tap the brake and steer'], hintWreck: ['Меньше машины — больше очков', 'Less car, more points'],
  near: ['Впритирку', 'Close pass'], hit: ['Удар!', 'Crash!'], driftPts: ['Дрифт', 'Drift'],
  pause: ['Пауза', 'Paused'], resume: ['Продолжить', 'Resume'], settings: ['Настройки', 'Settings'], garage: ['Гараж', 'Garage'],
  over: ['Машина развалилась', 'Totally wrecked'], record: ['Новый рекорд!', 'New best!'], toBest: ['До рекорда', 'To beat your best'], coins: ['Монеты', 'Coins'], again: ['Ещё раз', 'Go again'], contAd: ['Продолжить за рекламу', 'Watch ad to continue'], dblAd: ['Удвоить монеты', 'Double coins'], passes: ['Обгоны', 'Passes'], top: ['Макс. скорость', 'Top speed'],
  adFail: ['Реклама сейчас недоступна', 'No ad available right now'], noCoins: ['Не хватает монет', 'Not enough coins'], loadFail: ['Не удалось загрузить машину', 'Could not load the car'],
  tune: ['Тюнинг', 'Tuning'], turn: ['Тяните машину, чтобы вращать', 'Drag the car to rotate it'], stock: ['Завод', 'Stock'], done: ['Готово', 'Done'], rimFail: ['Не удалось загрузить диски', 'Could not load the wheels'], finish: ['Цвет', 'Color'], skin0: ['В цвет', 'Body'], skin1: ['Чёрный', 'Black'], skin2: ['Карбон', 'Carbon'], plateHint: ['До 8 букв и цифр', 'Up to 8 letters and digits'], calHint: ['На заводских дисках не видно', 'Hidden behind stock wheels'], fxHint: ['Видно с камерой сзади', 'Seen with the chase camera'], reset: ['Вернуть заводской', 'Restore stock'],
  map0: ['Город', 'City'], map1: ['За городом', 'Countryside'], map2: ['Серпантин', 'Mountain pass'], map3: ['Дрифт-трасса', 'Drift track'],
  pickMap: ['Выбери карту', 'Choose a map'], mapd0: ['Плотный поток, дома, полиция', 'Heavy traffic, buildings, police'], mapd1: ['Поля и фермы, широкие дуги', 'Fields and farms, wide bends'], mapd2: ['Горы и озеро, крутые дуги', 'Mountains and a lake, sharp bends'], mapd3: ['Кольцо без машин, только занос', 'Closed loop, no traffic, pure drift'],
  lap: ['Круг', 'Lap'], bestLap: ['Лучший круг!', 'Best lap!'], bestIs: ['Лучший круг', 'Best lap'], toStart: ['Разогрев', 'Warm-up'],
  setup: ['Настройка', 'Setup'], race: ['Гонка', 'Race'], norm: ['Обычная', 'Standard'], driftSet: ['Дрифт', 'Drift'], lock: ['Угол заноса', 'Drift angle'], susp: ['Подвеска', 'Suspension'], tyres: ['Шины', 'Tyres'], tyre0: ['Скользкие', 'Slippery'], tyre1: ['Обычные', 'Standard'], tyre2: ['Цепкие', 'Grippy'], soft: ['Мягче', 'Softer'], hard: ['Жёстче', 'Stiffer'], less: ['Меньше', 'Less'], more: ['Больше', 'More'],
  setHint: ['Бесплатно, у каждой машины своя. Цепкие шины и жёсткая подвеска — для скорости. Скользкие и большой угол — для дрифта.', 'Free, saved per car. Grippy tyres and stiff suspension are for speed. Slippery tyres and a big angle are for drifting.'],
  tasks: ['Задания', 'Tasks'], taskDone: ['Задание выполнено', 'Task complete'], police: ['Полиция! Отрывайся или тарань', 'Police! Lose them or ram them'], chase: ['Погоня', 'Chase'], keepGo: ['Не останавливайся!', 'Do not stop!'], escaped: ['Ушёл от погони', 'Escaped'], copDown: ['Полиция разбита', 'Police wrecked'], busted: ['Полиция догнала', 'Busted'],
  start: ['Старт', 'Start'], owned: ['Куплена', 'Owned'], paint: ['Цвет', 'Paint'], upgrades: ['Апгрейды', 'Upgrades'], handling: ['Управляемость', 'Handling'], armor: ['Прочность', 'Armor'], speed: ['Скорость', 'Speed'], hp: ['л. с.', 'hp'], sec100: ['с до 100', 's to 100'], rwd: ['задний привод', 'rear-wheel drive'], fwd: ['передний привод', 'front-wheel drive'], awd: ['полный привод', 'all-wheel drive'], slide: ['Занос', 'Drift'], max: ['Макс.', 'Max'], buyFirst: ['Купи машину, чтобы улучшать', 'Buy this car to upgrade it'],
  quality: ['Графика', 'Graphics'], q0: ['Низкая', 'Low'], q1: ['Средняя', 'Medium'], q2: ['Высокая', 'High'], cam: ['Камера', 'Camera'], cam1: ['Из салона', 'Cockpit'], cam3: ['Сзади', 'Chase'],
  shake: ['Тряска камеры', 'Camera shake'], on: ['Вкл.', 'On'], off: ['Выкл.', 'Off'], credits: ['Авторы', 'Credits'], back: ['Назад', 'Back'],
  creditsNote: ['Модели изменены: убраны значки и номера, упрощена сетка, детали разделены, перекрашены кузова и диски.', 'Models were modified: badges and plates removed, meshes simplified, parts separated, bodies and wheels repainted.'], loading: ['Загрузка', 'Loading'],
  glErr: ['Не удалось запустить графику на этом устройстве', 'Graphics could not start on this device'],
} as const;
export type Key = keyof typeof D;
let li = 1;
export const setLang = (tag: string) => { li = /^ru\b/i.test(tag) ? 0 : 1; document.documentElement.lang = li ? 'en' : 'ru'; };
export const t = (k: Key) => D[k][li];
export const lang = () => (li ? 'en' : 'ru') as 'en' | 'ru';
/** Время круга: 1:02,4 */
export const clock = (sec: number) => { const q = Math.floor(sec * 10 + 1e-6), m = Math.floor(q / 600); return `${m}:${String(Math.floor((q % 600) / 10)).padStart(2, '0')}${li ? '.' : ','}${q % 10}`; };
export const num = (n: number) => Math.floor(n).toLocaleString(li ? 'en-US' : 'ru-RU');
