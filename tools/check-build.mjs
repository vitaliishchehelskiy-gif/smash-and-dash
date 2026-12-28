// Проверка сборки по требованиям YouTube Playables и ТЗ: размеры, имена файлов, отсутствие внешних адресов.
// Сборка для самого YouTube (dist-youtube) проверяется ещё и на браузерные функции, которые там запрещены,
// сборка для Playgama (dist-playgama) — на порядок запуска Bridge, файл настроек, сохранения мимо Bridge и клавишу Esc.
import { CREDITS } from '../src/config.ts';
import fs from 'node:fs';
import path from 'node:path';
const dir = process.argv[2] ?? 'dist', yt = dir === 'dist-youtube', pg = dir === 'dist-playgama', SDK = pg ? 'https://bridge.playgama.com/v2/stable/playgama-bridge.js' : 'https://www.youtube.com/game_api/v1', root = path.resolve(import.meta.dirname, '..', dir), MB = 1024 ** 2, files = [], bad = [], warn = [];
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : files.push(path.join(d, e.name))));
walk(root);
let total = 0;
for (const f of files) {
  const rel = path.relative(root, f).replaceAll('\\', '/'), size = fs.statSync(f).size; total += size;
  if (!/^[A-Za-z0-9_.\-/]+$/.test(rel)) bad.push(`имя файла: ${rel}`);
  if (size > 1.5 * MB) bad.push(`${rel}: больше 1,5 МБ`); else if (size > 512 * 1024) warn.push(`${rel}: ${(size / 1024) | 0} КБ (Google советует до 512)`);
  if (/\.(html|js|css)$/.test(f)) {
    const s = fs.readFileSync(f, 'utf8');
    for (const [u] of s.matchAll(/https?:\/\/[^\s"'`<>)\\]+/g)) if (u !== SDK && !/^http:\/\/www\.w3\.org\//.test(u)) (/\.html$/.test(f) ? bad : warn).push(`адрес в ${rel}: ${u}`);
    if (/\.html$/.test(f) && /(src|href)="\//.test(s)) bad.push(`абсолютный путь в ${rel}`);
    if (yt) for (const [w] of s.matchAll(/visibilitychange|document\.hidden|document\.visibilityState|pagehide|beforeunload|localStorage|sessionStorage|indexedDB|document\.cookie|navigator\.languages?|navigator\.clipboard|orientation\.lock|\bWebAssembly\b|\beval\(|new Function|new Worker|window\.open|<a\s/g)) bad.push(`запрещено на YouTube, ${rel}: ${w}`);
    if (pg) for (const [w] of s.matchAll(/localStorage|sessionStorage|indexedDB|document\.cookie|ytgame|youtube\.com|['"`]Escape['"`]|window\.open|<a\s/gi)) bad.push(`запрещено в Playgama, ${rel}: ${w}`);
    if (/\.html$/.test(f)) { const first = s.match(/<script[^>]*>/)?.[0] ?? ''; if (!first.includes(SDK) || /async|defer|module/.test(first)) bad.push('SDK должен быть первым обычным скриптом страницы'); if (pg && /<canvas/.test(s)) bad.push('холст появляется до запуска Bridge'); }
  }
}
if (pg) { const list = fs.existsSync(path.join(root, 'CREDITS.txt')) ? fs.readFileSync(path.join(root, 'CREDITS.txt'), 'utf8') : ''; for (const { src } of CREDITS) if (!list.includes(src)) bad.push('нет в CREDITS.txt: ' + src); }
if (pg) try { const c = JSON.parse(fs.readFileSync(path.join(root, 'playgama-bridge-config.json'), 'utf8')), js = files.filter((f) => /\.js$/.test(f)).map((f) => fs.readFileSync(f, 'utf8')).join(''); for (const k of ['rewarded', 'interstitial']) for (const { id } of c.advertisement[k].placements) if (!js.includes(id)) bad.push(`в игре нет рекламного места ${id}`); } catch (e) { bad.push(`playgama-bridge-config.json: ${e.message}`); }
const start = files.filter((f) => !/car[2-5]\.glb|[\\/]snd[\\/]|[\\/]rims[\\/]|hatchback|wagon|suv/.test(f)).reduce((a, f) => a + fs.statSync(f).size, 0);
if (total > 15 * MB) bad.push('сборка больше 15 МБ'); if (start > 8 * MB) bad.push('старт больше 8 МБ');
warn.forEach((w) => console.log('  !', w));
console.log(`Файлов ${files.length}, всего ${(total / MB).toFixed(2)} МБ, до старта ${(start / MB).toFixed(2)} МБ`);
if (bad.length) { console.error('ОШИБКИ:\n  ' + bad.join('\n  ')); process.exit(1); }
console.log('Проверка сборки пройдена');
