// Все игровые числа. Стартовые значения из ТЗ, подбираются на плейтестах.
export const LANES = [-5.25, -1.75, 1.75, 5.25];
export const ROAD_HALF = 7;

export const T = {
  dt: 1 / 60,
  speedStart: 100 / 3.6, speedEnd: 220 / 3.6, speedRampSec: 90,
  topSpeed: 218 / 3.6,
  roll: 0.13, nitroAccel: 9, // качение и толчок нитро, м/с²
  gears: [0.27, 0.43, 0.61, 0.81, 1.06], shiftTime: 0.2, redline: 620, // скорость на отсечке в долях максимальной; обороты отсечки, рад/с
  lock: 0.68, // предельный поворот колёс, рад
  driftMinSpeed: 7,
  breakTime: [0.5, 1.15], // сколько секунд шины терпят полный газ с вывернутым рулём: на малой и на большой скорости
  dabMax: 0.6, dabTime: 0.5, // тормоз не дольше dabMax считается тычком, после него dabTime секунд зад остаётся лёгким
  slideGrip: 1.1, // трение сорванной задней шины
  steerTime: 0.06,
  edge: 6.35, // насколько центр машины может уйти от оси дороги
  nearGap: 0.8, nearPoints: 50, nearNitro: 0.34, chainMax: 5, chainTime: 4,
  nitroTime: 3, nitroBoost: 1.4,
  driftMaxAngle: (39 * Math.PI) / 180, driftGrow: 1.5, driftFlick: 3, driftPull: 0.2, // предельный угол; как быстро руль его добавляет и как быстро снимает контрруль, рад/с; насколько тянет туда, куда смотрит нос
  driftNitro: 0.1, driftPoints: 60,
  hit: 25, hitHeavy: 50, invuln: 1,
  copScore: 6000, copEvery: 5000, copTime: 45, // счёт первой погони, пауза до следующей, сколько секунд она длится
  lapPoints: 500, wallHit: 3.5, // за круг дрифт-трассы; с какой боковой скорости удар о стенку бьёт машину, м/с
  coinPer: 100, reviveDurability: 50,
  trafficSpeed: [23, 21.5, 20.5, 19.5],
};

export const DAMAGE_MULT = [1, 1.5, 2, 3, 3];
export const stageOf = (d: number) => (d > 75 ? 0 : d > 50 ? 1 : d > 25 ? 2 : d > 0 ? 3 : 4);

export type UpgradeId = 'handling' | 'nitro' | 'armor';
export const UPGRADES: UpgradeId[] = ['handling', 'nitro', 'armor'];
export const UPGRADE_MAX = 5;
export const upgradeCost = (level: number) => Math.round((500 * 1.5 ** level) / 10) * 10;

export interface CarDef {
  id: string; name: { ru: string; en: string }; cls: string; price: number;
  /** множитель скорости, боковая скорость перестроения м/с, размах заноса, масса для столкновений */
  speed: number; lat: number; slide: number; mass: number;
  /** масса кг, сцепление шин вдоль и вбок, мощность на колёсах Вт, от центра масс до передней и задней оси м, высота центра масс м */
  kg: number; mu: number; side: number; power: number; axles: [number, number]; cg: number;
  half: [number, number]; // полуширина, полудлина
  eye: [number, number, number]; /** z камеры в портрете: впереди кромки крыши, чтобы она не закрывала дорогу */ pz: number; pitch: number; /** подробный салон */ cabin?: boolean; /** сдвиг салона под этот кузов */ fit?: { y: number; z: number };
  colors: string[]; metal: number;
}

export const CARS: CarDef[] = [
  { id: 'car1', name: { ru: 'Громила', en: 'Bruiser' }, cls: 'C', price: 0, speed: 1, lat: 9.5, slide: 1.1, mass: 1.7, kg: 1700, mu: 1.12, side: 1.9, power: 350e3, axles: [1.38, 1.56], cg: 0.55,
    half: [0.95, 2.6], eye: [0.34, 1.2, -0.06], pz: -0.08, pitch: 0.11, cabin: true, colors: ['#e8401c', '#1d2026', '#f2b705', '#1f6fd6', '#eef0f2', '#3f8f4a'], metal: 0.35 },
  { id: 'car2', name: { ru: 'Кирпич', en: 'Brick' }, cls: 'B', price: 5000, speed: 1.03, lat: 10.2, slide: 1.2, mass: 1.2, kg: 1180, mu: 1.15, side: 2, power: 255e3, axles: [1.2, 1.28], cg: 0.52,
    half: [0.84, 2.15], eye: [0.34, 1.17, -0.17], pz: -0.17, pitch: 0.12, cabin: true, colors: ['#c9242b', '#eef0f2', '#23395d', '#1d2026', '#d9a520', '#2e7d6b'], metal: 0.35 },
  { id: 'car3', name: { ru: 'Оса', en: 'Wasp' }, cls: 'A', price: 15000, speed: 1.07, lat: 11, slide: 0.95, mass: 1.3, kg: 1280, mu: 1.25, side: 2.2, power: 340e3, axles: [1.24, 1.22], cg: 0.46,
    half: [0.92, 2.17], eye: [0.35, 1.06, -0.13], pz: -0.13, pitch: 0.12, cabin: true, colors: ['#ffc400', '#12a37f', '#e8401c', '#7a3cff', '#eef0f2', '#1d2026'], metal: 0.4 },
  { id: 'car4', name: { ru: 'Барон', en: 'Baron' }, cls: 'S', price: 40000, speed: 1.078, lat: 11.4, slide: 1, mass: 1.7, kg: 1900, mu: 1.28, side: 2.3, power: 440e3, axles: [1.42, 1.42], cg: 0.5,
    half: [0.93, 2.45], eye: [0.35, 1.20, -0.05], pz: -0.05, pitch: 0.12, cabin: true, fit: { y: 0.14, z: 0.08 }, colors: ['#eef0f2', '#5a6068', '#8a1f24', '#1d2026', '#23395d', '#2e7d6b'], metal: 0.45 },
  { id: 'car5', name: { ru: 'Комета', en: 'Comet' }, cls: 'S+', price: 80000, speed: 1.087, lat: 11.8, slide: 0.9, mass: 1.4, kg: 1590, mu: 1.27, side: 2.6, power: 365e3, axles: [1.26, 1.44], cg: 0.43,
    half: [0.95, 2.2], eye: [0.35, 1.11, 0.05], pz: 0.05, pitch: 0.12, cabin: true, fit: { y: 0.05, z: 0.18 }, colors: ['#ffc400', '#e8401c', '#1f6fd6', '#eef0f2', '#7a3cff', '#1d2026'], metal: 0.4 },
];

/** Диски: покупаются один раз и подходят ко всем машинам. Порядок — как на картинке rims.webp */
export const RIMS: { id: string; name: { ru: string; en: string }; price: number }[] = [
  ['dish', 'Тарелка', 'Dish', 500], ['hauler', 'Дальнобой', 'Hauler', 700], ['rig', 'Фура', 'Rig', 700], ['cog', 'Шестерня', 'Cog', 1000], ['eight', 'Восьмёрка', 'Eight', 1200], ['turbine', 'Турбина', 'Turbine', 1500], ['drops', 'Капли', 'Drops', 1800], ['star', 'Звезда', 'Star', 2000], ['twin', 'Двойные', 'Twins', 2500], ['six', 'Шестёрка', 'Six', 2800],
  ['fiver', 'Пятёрка', 'Fiver', 3500], ['wire', 'Спицы', 'Wire', 4000], ['lace', 'Кружево', 'Lace', 4500], ['track', 'Трек', 'Track', 5000], ['petal', 'Лепесток', 'Petal', 6000], ['blade', 'Клинок', 'Blade', 7000], ['gt', 'Гонка', 'Race', 8000], ['mesh', 'Сетка', 'Mesh', 9000], ['classic', 'Легенда', 'Legend', 12000],
].map(([id, ru, en, price]) => ({ id: id as string, name: { ru: ru as string, en: en as string }, price: price as number }));
/** Цвет дисков: образец для кнопки, цвет, металл, шероховатость. Первый — как задумано у модели */
export const FINISH: { css: string; c: number; m: number; r: number }[] = [
  { css: 'conic-gradient(#d9dce0,#8f6a28,#17181a,#d9dce0)', c: 0, m: 0, r: 0 }, { css: '#c3c6ca', c: 0xaeb1b5, m: 1, r: 0.22 }, { css: '#55585e', c: 0x55585e, m: 1, r: 0.3 }, { css: '#17181a', c: 0x17181a, m: 0.4, r: 0.25 },
  { css: '#c79a3c', c: 0xc9a050, m: 1, r: 0.25 }, { css: '#8a5530', c: 0x8f5a34, m: 1, r: 0.32 }, { css: '#eef0f2', c: 0xd2d4d6, m: 0, r: 0.3 }, { css: '#c9242b', c: 0xa01218, m: 0.2, r: 0.25 },
];

export interface TrafficDef { id: string; heavy: boolean; half: [number, number]; h: number; weight: number }
export const TRAFFIC: TrafficDef[] = [
  { id: 'sedan', heavy: false, half: [0.9, 2.18], h: 1.34, weight: 3 },
  { id: 'hatchback', heavy: false, half: [0.84, 1.98], h: 1.35, weight: 3 },
  { id: 'wagon', heavy: false, half: [0.9, 2.19], h: 1.38, weight: 2 },
  { id: 'minivan', heavy: true, half: [0.92, 2.3], h: 1.76, weight: 1.5 },
  { id: 'pickup', heavy: true, half: [0.98, 2.59], h: 1.7, weight: 1.5 },
  { id: 'suv', heavy: true, half: [0.98, 2.31], h: 1.73, weight: 1 },
];

/** Полиция: кузов обычного седана */
export const POLICE: TrafficDef = { id: 'police', heavy: false, half: [0.9, 2.18], h: 1.34, weight: 0 };

/** Настройка под стиль езды: угол заноса 0..4, жёсткость подвески 0..4, шины 0 скользкие, 1 обычные, 2 цепкие. Середина — заводская */
export interface Drive { lock: number; susp: number; tyre: number }
export const DRIVE: Drive = { lock: 2, susp: 2, tyre: 1 };
export const PRESETS: Record<'race' | 'norm' | 'drift', Drive> = { race: { lock: 1, susp: 4, tyre: 2 }, norm: DRIVE, drift: { lock: 4, susp: 1, tyre: 0 } };
export const DRIVE_MAX: Drive = { lock: 4, susp: 4, tyre: 2 };
/** Во что превращается настройка: размах заноса, запас угла руля; отклик, запаздывание веса, сколько держится эффект тормоза; хват вбок и вдоль, терпение шин */
export const TUNE = {
  sway: [1.5, 1.22, 1, 0.8, 0.62], // крен кузова на глаз
  angle: [0.74, 0.87, 1, 1.13, 1.26], wheel: [0.85, 0.93, 1, 1.08, 1.16],
  react: [0.88, 0.94, 1, 1.06, 1.12], load: [6.5, 8.5, 11, 14.5, 19], dab: [1.6, 1.3, 1, 0.8, 0.62],
  side: [0.84, 1, 1.13], mu: [0.93, 1, 1.05], patience: [0.6, 1, 1.7],
};

export const CREDITS = [
  { title: 'EZ-Tree (leaves, bark, grass)', author: 'Daniel Greenheck', license: 'MIT', src: 'github.com/dgreenheck/ez-tree' },
  { title: 'Bark Brown 02, Aerial Grass Rock, Forrest Ground 03, Mossy Rock', author: 'Poly Haven', license: 'CC0', src: 'polyhaven.com' },
  { title: 'Birch Tree Bark', author: 'TextureCan', license: 'CC0', src: 'texturecan.com/details/221' },
  { title: "Duke '69 - Low Poly Model", author: 'Daniel Zhabotinsky', license: 'CC BY 4.0', src: 'sketchfab.com/3d-models/duke-69-low-poly-model-46fed79f600c4fc69e060991f9e3e4f9' },
  { title: 'Generic passenger car pack', author: 'Comrade1280', license: 'CC BY 4.0', src: 'sketchfab.com/3d-models/generic-passenger-car-pack-20f9af9b8a404d5cb022ac6fe87f21f5' },
  { title: 'Wide Body', author: 'All-Wide', license: 'CC BY 4.0', src: 'sketchfab.com/3d-models/8a8f31ffd28748f9bde769ac82cd882c' },
  { title: '1986 (FL, LP)', author: 'KrStolorz (Krzysztof Stolorz)', license: 'Sketchfab Standard', src: 'sketchfab.com/3d-models/e453bdae0ee1423ea79f1322db1c7459' },
  { title: 'AUDI RS7 Free | Low Poly', author: 'Black Snow', license: 'CC BY 4.0', src: 'sketchfab.com/3d-models/audi-rs7-free-low-poly-d54df8dbc0904a3980d0dd1a8095caf8' },
  { title: 'Low Poly Audi R8', author: 'SharkyStudios', license: 'CC BY 4.0', src: 'sketchfab.com/3d-models/low-poly-audi-r8-21579cae38304f0985786cc4d7ca0516' },
  { title: 'Alloy Wheel Rims (Free)', author: 'Imagigoo', license: 'CC BY 4.0', src: 'sketchfab.com/3d-models/alloy-wheel-rims-free-5e04d32fcb174e3b882857168ddb2059' },
  { title: 'Spoon SW388 (Low&amp;High Poly)', author: 'Martin Trafas', license: 'CC BY 4.0', src: 'sketchfab.com/3d-models/spoon-sw388-lowhigh-poly-069b86d4b4a2492e92eb3349805479f9' },
  { title: 'BBS LM', author: 'Lexyc16', license: 'CC BY 4.0', src: 'sketchfab.com/3d-models/bbs-lm-93fbcf56ebab4be99f00b8b1246b6010' },
  { title: 'RAYS nismo LMGT1', author: 'dermaks', license: 'CC BY 4.0', src: 'sketchfab.com/3d-models/rays-nismo-lmgt1-6ed19c4728744e0b95246b5e125ea286' },
  { title: '[Free] Racing Car Wheel #01', author: 'Robert Prispilović', license: 'CC BY 4.0', src: 'sketchfab.com/3d-models/free-racing-car-wheel-01-1fb3d9967a514050aa20cf36d20cbba1' },
  { title: 'ADVAN AVS Model 5', author: 'svzvx', license: 'CC BY 4.0', src: 'sketchfab.com/3d-models/advan-avs-model-5-bc3b7672b6764266a74ba7ccf3308741' },
  { title: 'Sevenk Xeno Wheel', author: 'MrGlebister', license: 'CC BY 4.0', src: 'sketchfab.com/3d-models/sevenk-xeno-wheel-6314825ed17d4cfe853050b6be084464' },
  { title: 'Rotiform KLU', author: 'jonver87', license: 'CC BY 4.0', src: 'sketchfab.com/3d-models/rotiform-klu-641a37e731194b3e8fdd18e6a9b1e6d9' },
];
