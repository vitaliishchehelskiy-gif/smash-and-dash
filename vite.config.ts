import fs from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { CREDITS } from './src/config.ts';
/** three следит за видимостью вкладки в таймере, которым игра не пользуется. На YouTube Page Visibility API запрещён, поэтому в той сборке эти строки убираются */
const noVisibility: Plugin = {
  name: 'no-page-visibility',
  transform(code) { return code.includes("'visibilitychange'") && code.includes('_pageVisibilityHandler') ? { code: code.replace(/^.*EventListener\( 'visibilitychange'.*$/gm, '').replaceAll('document.hidden !== undefined', 'false').replaceAll('this._document.hidden', 'false'), map: null } : null; },
};
const english = (h: string) => h.replace('lang="ru"', 'lang="en"').replace(/<title>.*<\/title>/, '<title>Smash &amp; Dash</title>');
/** Авторы с адресами. На экранах игры Playgama адреса запрещает, поэтому они едут отдельным файлом */
const authors = () => [...CREDITS.map((c) => `${c.title} - ${c.author}\n${c.license}, https://${c.src}\n`), 'Models were modified: badges and plates removed, meshes simplified, parts separated, bodies and wheels repainted. Sounds were cut, levelled and looped.\n', 'CC BY 4.0: https://creativecommons.org/licenses/by/4.0/\nCC BY 3.0: https://creativecommons.org/licenses/by/3.0/\nCC0: https://creativecommons.org/publicdomain/zero/1.0/\n'].join('\n');
const BRIDGE = 'https://bridge.playgama.com/v2/stable/playgama-bridge.js';
/** Страница для Playgama: первым скриптом идёт Bridge, холст появляется только после его запуска (src/start.ts), рядом лежит файл настроек */
const playgama: Plugin = {
  name: 'playgama',
  transformIndexHtml: { order: 'pre', handler: (h) => english(h).replace(/<script src="[^"]*youtube[^"]*"><\/script>\n/, '').replace('<head>\n<meta charset="utf-8">', `<head>\n<meta charset="utf-8">\n<script src="${BRIDGE}"></script>`).replace(/<canvas.*<\/div>\n/s, '').replace('/src/main.ts', '/src/start.ts') },
  generateBundle() { this.emitFile({ type: 'asset', fileName: 'playgama-bridge-config.json', source: fs.readFileSync('playgama/playgama-bridge-config.json', 'utf8') }); this.emitFile({ type: 'asset', fileName: 'CREDITS.txt', source: authors() }); },
};
export default defineConfig(({ mode }) => {
  const yt = mode === 'youtube', pg = mode === 'playgama';
  return {
    base: './',
    define: { __YT__: JSON.stringify(yt), __PG__: JSON.stringify(pg) },
    plugins: yt ? [noVisibility, { name: 'english-page', transformIndexHtml: english }] : pg ? [playgama] : [],
    build: { outDir: yt ? 'dist-youtube' : pg ? 'dist-playgama' : 'dist', target: 'es2020', assetsInlineLimit: 0, chunkSizeWarningLimit: 900, modulePreload: { polyfill: false },
      // three отдельно от игры и кусками: YouTube советует файлы до 512 КБ
      rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'core', test: /three\.core\.js/ }, { name: 'gl', test: /three\.module\.js/ }, { name: 'extra', test: /node_modules/ }, { name: 'garage', test: /src\/(kit|aero|hoods|pipes|vinyl)\d?\.ts/ }] } } } },
  };
});
