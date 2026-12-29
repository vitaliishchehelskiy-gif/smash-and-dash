// Все игровые числа. Стартовые значения из ТЗ, подбираются на плейтестах.
export const LANES = [-5.25, -1.75, 1.75, 5.25];
export const ROAD_HALF = 7;

export const T = {
  dt: 1 / 60,
  speedStart: 100 / 3.6, speedEnd: 220 / 3.6, speedRampSec: 90,
  roll: 0.13, nitroAccel: 8, // качение и толчок нитро, м/с²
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
  coinPer: 25, reviveDurability: 50,
  trafficSpeed: [23, 21.5, 20.5, 19.5],
};

export const DAMAGE_MULT = [1, 1.5, 2, 3, 3];
export const stageOf = (d: number) => (d > 75 ? 0 : d > 50 ? 1 : d > 25 ? 2 : d > 0 ? 3 : 4);

export type UpgradeId = 'handling' | 'nitro' | 'armor';
export const UPGRADES: UpgradeId[] = ['handling', 'nitro', 'armor'];
export const UPGRADE_MAX = 5;
export const upgradeCost = (level: number) => Math.round((500 * 1.5 ** level) / 10) * 10;

export interface Motor { /** обороты в минуту и момент, Н·м */ curve: [number, number][]; idle: number; red: number; /** момент инерции, кг·м² */ inertia: number; /** какая часть тяги приходит с наддувом, то есть с задержкой */ turbo: number }
export interface Gearbox { ratios: number[]; final: number; /** секунд без тяги при переключении */ shift: number; /** радиус колеса, м */ tyre: number }
export interface CarDef {
  id: string; name: { ru: string; en: string }; cls: string; price: number;
  /** боковая скорость перестроения м/с, размах заноса, масса для столкновений */
  lat: number; slide: number; mass: number;
  /** масса кг, сцепление шин вдоль и вбок, от центра масс до передней и задней оси м, высота центра масс м, как быстро слушается руля */
  kg: number; mu: number; side: number; axles: [number, number]; cg: number; turn: number;
  /** доля тяги на задних колёсах: 1 — задний привод, 0 — передний, между ними — полный */
  rear: number;
  /** сопротивление воздуха и прижим: сила в Н на (м/с)²; заводской ограничитель скорости м/с */
  drag: number; lift: number; vmax?: number;
  engine: Motor; box: Gearbox; /** тормоза: доля от сцепления шин; abs, tc — есть ли антиблокировка и антипробуксовка */ brakes: number; abs: boolean; tc: boolean;
  /** подвеска: крен и клевок в градусах на 1 g, частота качания Гц, затухание */
  susp: { roll: number; dive: number; hz: number; damp: number };
  half: [number, number]; // полуширина, полудлина
  eye: [number, number, number]; /** z камеры в портрете: впереди кромки крыши, чтобы она не закрывала дорогу */ pz: number; pitch: number; /** подробный салон */ cabin?: boolean; /** сдвиг салона под этот кузов */ fit?: { y: number; z: number };
  colors: string[]; metal: number;
}

export const CARS: CarDef[] = [
  { id: 'car1', name: { ru: 'Громила', en: 'Bruiser' }, cls: 'C', price: 0, lat: 8.6, slide: 1.12, mass: 1.7, kg: 1750, mu: 1.02, side: 1.24, axles: [1.38, 1.56], cg: 0.55, turn: 0.72,
    // V8 на 7,2 литра, 375 сил; трёхступенчатый автомат, барабаны без ABS, мягкая подвеска
    rear: 1, drag: 0.55, lift: 0, brakes: 0.86, abs: false, tc: false, susp: { roll: 6.6, dive: 3.6, hz: 1.25, damp: 0.34 },
    engine: { curve: [[800, 430], [2000, 575], [3200, 650], [4000, 625], [4700, 562], [5300, 455], [5600, 380]], idle: 720, red: 5500, inertia: 0.24, turbo: 0 }, box: { ratios: [2.45, 1.45, 1], final: 3.23, shift: 0.32, tyre: 0.34 },
    half: [0.95, 2.6], eye: [0.34, 1.2, -0.06], pz: -0.08, pitch: 0.11, cabin: true, colors: ['#e8401c', '#1d2026', '#f2b705', '#1f6fd6', '#eef0f2', '#3f8f4a'], metal: 0.35 },
  { id: 'car2', name: { ru: 'Кирпич', en: 'Brick' }, cls: 'B', price: 5000, lat: 9.4, slide: 1.2, mass: 1.2, kg: 1210, mu: 1.1, side: 1.36, axles: [1.2, 1.28], cg: 0.52, turn: 1,
    // Рядная шестёрка на 3 литра, 286 сил; пятиступенчатая механика
    rear: 1, drag: 0.44, lift: 0, brakes: 0.93, abs: true, tc: false, susp: { roll: 4.6, dive: 2.5, hz: 1.6, damp: 0.42 },
    engine: { curve: [[800, 190], [2000, 262], [3000, 300], [3600, 320], [5000, 312], [6000, 300], [7000, 287], [7400, 245]], idle: 830, red: 7200, inertia: 0.16, turbo: 0 }, box: { ratios: [4.2, 2.49, 1.66, 1.24, 1], final: 3.23, shift: 0.24, tyre: 0.31 },
    half: [0.84, 2.15], eye: [0.34, 1.17, -0.17], pz: -0.17, pitch: 0.12, cabin: true, colors: ['#c9242b', '#eef0f2', '#23395d', '#1d2026', '#d9a520', '#2e7d6b'], metal: 0.35 },
  { id: 'car3', name: { ru: 'Оса', en: 'Wasp' }, cls: 'A', price: 15000, lat: 10.2, slide: 0.78, mass: 1.3, kg: 1290, mu: 1.25, side: 1.5, axles: [1.04, 1.54], cg: 0.46, turn: 1.25,
    // Турбочетвёрка на 2 литра, 370 сил, передний привод; робот с двумя сцеплениями, гоночные пружины
    rear: 0, drag: 0.5, lift: 0.25, brakes: 1, abs: true, tc: true, susp: { roll: 2.2, dive: 1.4, hz: 2.3, damp: 0.6 },
    engine: { curve: [[900, 160], [2000, 340], [2700, 465], [3600, 485], [5000, 470], [6000, 432], [6900, 372]], idle: 900, red: 6800, inertia: 0.13, turbo: 0.42 }, box: { ratios: [3.46, 2.15, 1.46, 1.08, 0.86, 0.69], final: 3.94, shift: 0.09, tyre: 0.325 },
    half: [0.92, 2.17], eye: [0.35, 1.06, -0.13], pz: -0.13, pitch: 0.12, cabin: true, colors: ['#ffc400', '#12a37f', '#e8401c', '#7a3cff', '#eef0f2', '#1d2026'], metal: 0.4 },
  { id: 'car4', name: { ru: 'Барон', en: 'Baron' }, cls: 'S', price: 40000, lat: 10.2, slide: 0.95, mass: 1.7, kg: 1950, mu: 1.2, side: 1.46, axles: [1.32, 1.6], cg: 0.5, turn: 0.95,
    // V8 с двумя турбинами, 605 сил, полный привод; восьмиступенчатый автомат, ограничитель 280 км/ч
    rear: 0.6, drag: 0.43, lift: 0.08, vmax: 280 / 3.6, brakes: 1, abs: true, tc: true, susp: { roll: 3, dive: 1.7, hz: 1.7, damp: 0.6 },
    engine: { curve: [[800, 300], [1750, 700], [2500, 750], [4500, 735], [6100, 697], [6800, 610]], idle: 640, red: 6700, inertia: 0.26, turbo: 0.35 }, box: { ratios: [4.71, 3.14, 2.11, 1.67, 1.29, 1, 0.84, 0.67], final: 2.85, shift: 0.12, tyre: 0.35 },
    half: [0.93, 2.45], eye: [0.35, 1.20, -0.05], pz: -0.05, pitch: 0.12, cabin: true, fit: { y: 0.14, z: 0.08 }, colors: ['#eef0f2', '#5a6068', '#8a1f24', '#1d2026', '#23395d', '#2e7d6b'], metal: 0.45 },
  { id: 'car5', name: { ru: 'Комета', en: 'Comet' }, cls: 'S+', price: 80000, lat: 11, slide: 0.9, mass: 1.4, kg: 1595, mu: 1.3, side: 1.62, axles: [1.52, 1.13], cg: 0.43, turn: 1.35,
    // V10 на 5,2 литра за сиденьями, 620 сил, полный привод; семиступенчатый робот
    rear: 0.7, drag: 0.44, lift: 0.18, brakes: 1.05, abs: true, tc: true, susp: { roll: 2.3, dive: 1.3, hz: 2.1, damp: 0.66 },
    engine: { curve: [[900, 260], [2500, 430], [4000, 505], [5500, 555], [6600, 580], [7600, 568], [8300, 532], [8900, 470]], idle: 950, red: 8700, inertia: 0.17, turbo: 0 }, box: { ratios: [3.13, 2.19, 1.63, 1.29, 1.03, 0.84, 0.68], final: 4.15, shift: 0.07, tyre: 0.345 },
    half: [0.95, 2.2], eye: [0.35, 1.11, 0.05], pz: 0.05, pitch: 0.12, cabin: true, fit: { y: 0.05, z: 0.18 }, colors: ['#ffc400', '#e8401c', '#1f6fd6', '#eef0f2', '#7a3cff', '#1d2026'], metal: 0.4 },
];

/** Диски: по пять на каждую машину. Порядок — как на картинке rims.webp: ряд — машина */
export const RIMS = ([
  ['car1', ['hauler', 'Дальнобой', 'Hauler', 700], ['dish', 'Тарелка', 'Dish', 900], ['eight', 'Восьмёрка', 'Eight', 1800], ['thrust', 'Маслкар', 'Muscle', 4000], ['petal', 'Лепесток', 'Petal', 6000]],
  ['car2', ['turbine', 'Турбина', 'Turbine', 1500], ['twenty', 'Лучи', 'Rays', 2500], ['wire', 'Спицы', 'Wire', 4000], ['lace', 'Кружево', 'Lace', 5500], ['mesh', 'Сетка', 'Mesh', 9000]],
  ['car3', ['drops', 'Капли', 'Drops', 1800], ['fiver', 'Пятёрка', 'Fiver', 3500], ['track', 'Трек', 'Track', 5000], ['hive', 'Соты', 'Honeycomb', 6500], ['gt', 'Гонка', 'Race', 8000]],
  ['car4', ['twin', 'Двойные', 'Twins', 2500], ['six', 'Шестёрка', 'Six', 3200], ['blade', 'Клинок', 'Blade', 7000], ['rotor', 'Ротор', 'Rotor', 9500], ['classic', 'Легенда', 'Legend', 12000]],
  ['car5', ['cog', 'Шестерня', 'Cog', 3000], ['star', 'Звезда', 'Star', 4500], ['ten', 'Десятка', 'Ten', 7000], ['halo', 'Орбита', 'Orbit', 10000], ['comet', 'Вихрь', 'Vortex', 13000]],
] as [string, ...[string, string, string, number][]][]).flatMap(([only, ...l]) => l.map(([id, ru, en, price]) => ({ id, name: { ru, en }, price, only })));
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

/** Марок в названиях нет намеренно: площадки не пускают чужие бренды. Автор, лицензия и адрес обязательны, исходные названия — в README */
export const CREDITS = [
  { title: 'EZ-Tree (leaves, bark, grass)', author: 'Daniel Greenheck', license: 'MIT', src: 'github.com/dgreenheck/ez-tree' },
  { title: 'Bark Brown 02, Aerial Grass Rock, Forrest Ground 03, Mossy Rock', author: 'Poly Haven', license: 'CC0', src: 'polyhaven.com' },
  { title: 'Birch Tree Bark', author: 'TextureCan', license: 'CC0', src: 'texturecan.com/details/221' },
  { title: "Duke '69 - Low Poly Model", author: 'Daniel Zhabotinsky', license: 'CC BY 4.0', src: 'sketchfab.com/3d-models/duke-69-low-poly-model-46fed79f600c4fc69e060991f9e3e4f9' },
  { title: 'Generic passenger car pack', author: 'Comrade1280', license: 'CC BY 4.0', src: 'sketchfab.com/3d-models/generic-passenger-car-pack-20f9af9b8a404d5cb022ac6fe87f21f5' },
  { title: 'Wide Body', author: 'All-Wide', license: 'CC BY 4.0', src: 'sketchfab.com/3d-models/8a8f31ffd28748f9bde769ac82cd882c' },
  { title: '1986 (FL, LP)', author: 'KrStolorz (Krzysztof Stolorz)', license: 'Sketchfab Standard', src: 'sketchfab.com/3d-models/e453bdae0ee1423ea79f1322db1c7459' },
  { title: 'Baron car', author: 'Black Snow', license: 'CC BY 4.0', src: 'sketchfab.com/3d-models/d54df8dbc0904a3980d0dd1a8095caf8' },
  { title: 'Comet car', author: 'SharkyStudios', license: 'CC BY 4.0', src: 'sketchfab.com/3d-models/21579cae38304f0985786cc4d7ca0516' },
  { title: 'Alloy Wheel Rims (Free)', author: 'Imagigoo', license: 'CC BY 4.0', src: 'sketchfab.com/3d-models/alloy-wheel-rims-free-5e04d32fcb174e3b882857168ddb2059' },
  { title: 'Fiver wheel', author: 'Martin Trafas', license: 'CC BY 4.0', src: 'sketchfab.com/3d-models/069b86d4b4a2492e92eb3349805479f9' },
  { title: 'Legend wheel', author: 'Lexyc16', license: 'CC BY 4.0', src: 'sketchfab.com/3d-models/93fbcf56ebab4be99f00b8b1246b6010' },
  { title: 'Race wheel', author: 'dermaks', license: 'CC BY 4.0', src: 'sketchfab.com/3d-models/6ed19c4728744e0b95246b5e125ea286' },
  { title: '[Free] Racing Car Wheel #01', author: 'Robert Prispilović', license: 'CC BY 4.0', src: 'sketchfab.com/3d-models/free-racing-car-wheel-01-1fb3d9967a514050aa20cf36d20cbba1' },
  { title: 'Blade wheel', author: 'svzvx', license: 'CC BY 4.0', src: 'sketchfab.com/3d-models/bc3b7672b6764266a74ba7ccf3308741' },
  { title: 'Mesh wheel', author: 'MrGlebister', license: 'CC BY 4.0', src: 'sketchfab.com/3d-models/6314825ed17d4cfe853050b6be084464' },
  { title: 'Petal wheel', author: 'jonver87', license: 'CC BY 4.0', src: 'sketchfab.com/3d-models/641a37e731194b3e8fdd18e6a9b1e6d9' },
  { title: 'Party Sector, The 9th Circle (music)', author: 'Joth', license: 'CC0', src: 'opengameart.org/content/party-sector' },
  { title: 'Car Tire Squeal Skid Loop', author: 'Tom Haigh, Iwan Gabovitch', license: 'CC BY 3.0', src: 'opengameart.org/content/car-tire-squeal-skid-loop' },
  { title: 'Car Accelerating', author: 'SnapJunkie', license: 'CC BY 3.0', src: 'soundbible.com/1456-Car-Accelerating.html' },
  { title: 'SFX Kit', author: 'Wyzowl', license: 'CC0', src: 'github.com/wyzowl/sfx-kit' },
  { title: 'Impact, RPG and other sounds', author: 'Kenney, OpenGameArt and freesound authors', license: 'CC0', src: 'npmjs.com/package/game-sound-effects' },
  { title: 'Nitro (freesound 166542)', author: 'Nic3_one', license: 'CC0', src: 'freesound.org/people/Nic3_one/sounds/166542' },
  { title: 'Gear and bang sounds', author: 'Trigger Rally', license: 'CC0', src: 'trigger-rally.sourceforge.net' },
];
