# Разваливайся и гони

Гонка по городу, за городом, по горному серпантину и по закрытой дрифт-трассе (карта выбирается в гараже, над «Старт», каждая показана сверху): гони в потоке, набирай очки, входи в занос и смотри, как машина разваливается от ударов. Пять машин, у каждой салон с приборами. TypeScript + Three.js.

**Играть:** https://vitaliishchehelskiy-gif.github.io/smash-and-dash/

## Управление

| | Компьютер | Телефон |
|---|---|---|
| Газ / тормоз | W / S | педали на экране |
| Поворот | A / D | руль или стрелки |
| Ручник | Пробел | кнопка «Дрифт» |
| Нитро | Shift | кнопка «Нитро» |

**Как войти в занос.** Держи газ, коротко нажми тормоз и сразу поверни до упора: вес уходит на перёд, зад срывается. Можно и без тормоза: газ в пол и руль до упора чуть дольше, на малой скорости зад срывается быстрее. Газ держит угол, сбросил газ или отпустил руль — машина выпрямляется, руль в другую сторону — перекладка. Ручник срывает зад сразу.

## Запуск у себя

```
npm install
npm run dev
```

Сборка для сайта: `npm run build` (папка `dist`), для YouTube Playables: `npm run build:yt` (папка `dist-youtube`), для Playgama: `npm run build:pg` (папка `dist-playgama`, её содержимое и есть архив для кабинета; настройки рекламы — `playgama/playgama-bridge-config.json`), проверки: `npm test`.

## Природа

Листва, кора и трава сняты с деревьев и текстур EZ-Tree (Daniel Greenheck, MIT, github.com/dgreenheck/ez-tree), земля, луг и скалы — фотографии Poly Haven (CC0, polyhaven.com), берёзовая кора — TextureCan (CC0, texturecan.com/details/221). Облака, горы и холмы на горизонте посчитаны заранее для этой игры. Всё лежит в `public/tex`.

## Модели

Модели машин взяты со Sketchfab и изменены: сетка упрощена, детали разделены, кузов перекрашен.

- «Duke '69 - Low Poly Model», Daniel Zhabotinsky, CC BY 4.0, sketchfab.com/3d-models/duke-69-low-poly-model-46fed79f600c4fc69e060991f9e3e4f9
- «Generic passenger car pack», Comrade1280, CC BY 4.0, sketchfab.com/3d-models/generic-passenger-car-pack-20f9af9b8a404d5cb022ac6fe87f21f5
- «Wide Body», All-Wide, CC BY 4.0, sketchfab.com/3d-models/8a8f31ffd28748f9bde769ac82cd882c
- «AUDI RS7 Free | Low Poly», Black Snow, CC BY 4.0, sketchfab.com/3d-models/audi-rs7-free-low-poly-d54df8dbc0904a3980d0dd1a8095caf8
- «Low Poly Audi R8», SharkyStudios, CC BY 4.0, sketchfab.com/3d-models/low-poly-audi-r8-21579cae38304f0985786cc4d7ca0516
- Диски: «Alloy Wheel Rims (Free)», Imagigoo, CC BY 4.0, sketchfab.com/3d-models/alloy-wheel-rims-free-5e04d32fcb174e3b882857168ddb2059
- Диски: «Spoon SW388 (Low&High Poly)», Martin Trafas, CC BY 4.0, sketchfab.com/3d-models/spoon-sw388-lowhigh-poly-069b86d4b4a2492e92eb3349805479f9
- Диски: «BBS LM», Lexyc16, CC BY 4.0, sketchfab.com/3d-models/bbs-lm-93fbcf56ebab4be99f00b8b1246b6010
- Диски: «RAYS nismo LMGT1», dermaks, CC BY 4.0, sketchfab.com/3d-models/rays-nismo-lmgt1-6ed19c4728744e0b95246b5e125ea286
- Диски: «[Free] Racing Car Wheel #01», Robert Prispilović, CC BY 4.0, sketchfab.com/3d-models/free-racing-car-wheel-01-1fb3d9967a514050aa20cf36d20cbba1
- Диски: «ADVAN AVS Model 5», svzvx, CC BY 4.0, sketchfab.com/3d-models/advan-avs-model-5-bc3b7672b6764266a74ba7ccf3308741
- Диски: «Sevenk Xeno Wheel», MrGlebister, CC BY 4.0, sketchfab.com/3d-models/sevenk-xeno-wheel-6314825ed17d4cfe853050b6be084464
- Диски: «Rotiform KLU», jonver87, CC BY 4.0, sketchfab.com/3d-models/rotiform-klu-641a37e731194b3e8fdd18e6a9b1e6d9
- «1986 (FL, LP)», KrStolorz (Krzysztof Stolorz), Sketchfab Standard, sketchfab.com/3d-models/e453bdae0ee1423ea79f1322db1c7459

Текст CC BY 4.0: https://creativecommons.org/licenses/by/4.0/

Модель на условиях Sketchfab Standard можно использовать только в составе этой игры, распространять её отдельно нельзя.

Настройка под стиль езды (угол заноса, подвеска, шины) своя у каждой машины и бесплатная: таблицы `TUNE` и готовые наборы `PRESETS` в `src/config.ts`. Задания на заезд — `src/tasks.ts`: новое добавляется одной строкой в `TASKS`. Полиция — `src/police.ts`, когда и насколько приезжает — `copScore`, `copEvery`, `copTime` в `T`. Голоса моторов — `VOICES` в `src/engine.ts`. Карта «Серпантин» — `src/mountain.ts`.

Прогресс: игра начинается с одной машины и без монет. У каждой следующей две цели (`GOALS` в `src/unlock.ts`): выполнены обе — машина достаётся бесплатно, за монеты её можно взять и раньше. Счётчики за всё время — `sum` в `src/save.ts`. Старые сохранения ничего не теряют; «Начать с нуля» — в настройках, если открыть их из гаража.

Предложения за рекламу: подарки дня (`GIFTS`) и множитель монет (`SCALE`) — `src/offers.ts`; ещё один заезд на закрытой машине, продолжение заезда и помощь, когда не хватает монет, — `ride`, `continue` и `shortOf` в `src/main.ts`. Все кнопки делает `offer` в `src/ui.ts`: на каждой сказано, что это реклама и что за неё дают. Вне игровых площадок вместо ролика показывается заглушка `src/demo-ad.ts`.

Вмятины — `src/dents.ts`: кузов сминается там, куда попали, краска сдирается, фары бьются и гаснут, детали отлетают с той стороны, куда пришёлся удар (`SPOTS` в `src/cars.ts`). Место удара считает физика (`touch` и `wall` в `src/sim.ts`). Мнутся и машины потока, и полиция. Глубина и предел — `dentOf` в `src/cars.ts` и `LIMIT` в `src/dents.ts`.

Тюнинг: разделы, товары и цены — `src/parts.ts`; спойлеры — `src/aero.ts`, капоты — `src/hoods.ts`, выхлоп — `src/pipes.ts` (детали строятся по замерам кузова из `src/kit.ts`, поэтому прилегают ровно); обвесы — `src/kit1.ts` … `src/kit5.ts`; наклейки — `src/vinyl.ts`; отделка краски — `PAINTS` в `src/detail.ts`; посадка и тонировка — `src/cars.ts`; неон — `src/neon.ts`. Спойлеры, капоты, выхлоп, наклейки, обвесы и особая краска у каждой машины свои: товар с `only` продаётся только для неё. Диски подходят любой машине, но покупаются для каждой отдельно (`bought` в `src/parts.ts`). Мелочи общие, купленное есть сразу на всех: суппорты, посадка, тонировка, фары, неон, пламя и дым. На езду тюнинг не влияет. В старых сохранениях чужая деталь меняется на свою не дешевле, а убранный товар, который нигде не стоял, возвращается монетами (`GONE`, `insteadOf` и `parse` в `src/save.ts`).

Диски из набора готовятся командой `node tools/prep-rims.mjs <папка с исходными glb>`: что брать из каждого файла — `tools/rims-config.mjs`. Свои диски (`thrust`, `twenty`, `hive`, `rotor`, `comet`, `halo`, `ten`) рисует `node tools/make-rims.mjs`. Названия и цены дисков — `RIMS` в `src/config.ts`, картинки магазина — `src/rims.webp` (порядок тот же, что в `RIMS`): их рисует страница `tools/rims-sheet.html` на сервере разработки.

Дрифт-трасса: ось круга — точки в `src/circuit.ts`, вид — `src/drift.ts`. Машин и полиции на ней нет, засекается время круга, удар о стенку снимает прочность. Картинки выбора карты — `src/maps.webp`: четыре снимка игры сверху по 640 × 400 в ряд.
