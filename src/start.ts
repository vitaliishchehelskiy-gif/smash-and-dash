import './style.css';
import { setLang } from './i18n.ts';
import { pg, start } from './playgama.ts';
import { loader } from './ui.ts';
/** Вход в сборку для Playgama: сначала площадка, и только потом холст, код игры и модели */
void start().catch((e) => console.error(e)).then(async () => {
  setLang(await pg.language()); document.body.insertAdjacentHTML('afterbegin', `<canvas id="view"></canvas><canvas id="cracks"></canvas><div id="ui"><div id="m">${loader(0.05)}</div><div id="o"></div></div>`); pg.progress(0.05);
  return import('./main.ts');
});
