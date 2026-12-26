import { defineConfig, type Plugin } from 'vite';
/** three следит за видимостью вкладки в таймере, которым игра не пользуется. На YouTube Page Visibility API запрещён, поэтому в той сборке эти строки убираются */
const noVisibility: Plugin = {
  name: 'no-page-visibility',
  transform(code) { return code.includes("'visibilitychange'") && code.includes('_pageVisibilityHandler') ? { code: code.replace(/^.*EventListener\( 'visibilitychange'.*$/gm, '').replaceAll('document.hidden !== undefined', 'false').replaceAll('this._document.hidden', 'false'), map: null } : null; },
};
export default defineConfig(({ mode }) => {
  const yt = mode === 'youtube';
  return {
    base: './',
    define: { __YT__: JSON.stringify(yt) },
    plugins: yt ? [noVisibility, { name: 'english-page', transformIndexHtml: (h: string) => h.replace('lang="ru"', 'lang="en"').replace(/<title>.*<\/title>/, '<title>Smash &amp; Dash</title>') }] : [],
    build: { outDir: yt ? 'dist-youtube' : 'dist', target: 'es2020', assetsInlineLimit: 0, chunkSizeWarningLimit: 900, modulePreload: { polyfill: false },
      // three отдельно от игры и кусками: YouTube советует файлы до 512 КБ
      rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'core', test: /three\.core\.js/ }, { name: 'gl', test: /three\.module\.js/ }, { name: 'extra', test: /node_modules/ }] } } } },
  };
});
