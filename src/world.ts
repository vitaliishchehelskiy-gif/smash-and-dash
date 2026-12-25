import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ROAD_HALF } from './config.ts';
import { makeRng } from './rng.ts';
import type { Road } from './road.ts';
import { facadeExtras, Life, paintGeo, props, sway } from './city.ts';

const CH = 40, N = 11, ROWS = 11; // длина куска дороги, число кусков, рядов вершин в куске
const HAZE = new THREE.Color(0xb7c3cf);
export const SUN = new THREE.Vector3(0.25, 0.6, 0.76).normalize();

const canvas = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat = true) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};
const noise = (c: CanvasRenderingContext2D, w: number, h: number, n: number, a: number, r: () => number) => {
  for (let i = 0; i < n; i++) { const v = r() < 0.5 ? 0 : 255; c.fillStyle = `rgba(${v},${v},${v},${r() * a})`; c.fillRect(r() * w, r() * h, 1 + r() * 2.5, 1 + r() * 5); }
};

/** Карта нормалей из карты высот (светлее — выше) */
const normalMap = (src: HTMLCanvasElement, k: number) => {
  const w = src.width, h = src.height, a = src.getContext('2d')!.getImageData(0, 0, w, h).data, c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d')!, o = x.createImageData(w, h), H = (i: number, j: number) => a[(((j + h) % h) * w + ((i + w) % w)) * 4] / 255;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const dx = (H(i - 1, j) - H(i + 1, j)) * k, dy = (H(i, j + 1) - H(i, j - 1)) * k, l = Math.hypot(dx, dy, 1), q = (j * w + i) * 4; o.data[q] = (dx / l + 1) * 127.5; o.data[q + 1] = (dy / l + 1) * 127.5; o.data[q + 2] = (1 / l + 1) * 127.5; o.data[q + 3] = 255; }
  x.putImageData(o, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
};
const gray = (w: number, h: number, base: number, draw: (c: CanvasRenderingContext2D) => void) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d')!; x.fillStyle = `rgb(${base},${base},${base})`; x.fillRect(0, 0, w, h); draw(x); return c; };
const data = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
/** Зерно асфальта и укатанные блестящие колеи */
const asphaltN = () => { const r = makeRng(6); return normalMap(gray(512, 512, 128, (c) => noise(c, 512, 512, 26000, 0.5, r)), 1.1); };
const asphaltR = () => { const r = makeRng(7); return data(gray(512, 512, 205, (c) => {
  for (let l = 0; l < 4; l++) for (const o of [0.3, 0.7]) { const x = (l + o) * 128, g = c.createLinearGradient(x - 26, 0, x + 26, 0); g.addColorStop(0, 'rgba(120,120,120,0)'); g.addColorStop(0.5, 'rgba(120,120,120,.85)'); g.addColorStop(1, 'rgba(120,120,120,0)'); c.fillStyle = g; c.fillRect(x - 26, 0, 52, 512); }
  noise(c, 512, 512, 7000, 0.12, r); })); };
function grassTexture() { const r = makeRng(12); return canvas(256, 256, (c) => { c.fillStyle = '#4a5a2c'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 9000; i++) { c.fillStyle = `hsla(${62 + r() * 32},${24 + r() * 20}%,${14 + r() * 22}%,.55)`; c.fillRect(r() * 256, r() * 256, 1.2, 2 + r() * 5); } }); }
/** Ветка с листьями для кроны */
function leafTexture() { const r = makeRng(14); return canvas(512, 512, (c) => { for (let i = 0; i < 620; i++) { const a = r() * 6.283, q = Math.sqrt(r()) * 226 * (0.75 + 0.25 * Math.sin(a * 5 + 1)), x = 256 + Math.cos(a) * q, y = 256 + Math.sin(a) * q, h = 70 + r() * 32, l = 17 + (i / 620) * 14 + r() * 12; c.save(); c.translate(x, y); c.rotate(r() * 6.283); c.fillStyle = `hsl(${h},${28 + r() * 16}%,${l}%)`; c.beginPath(); c.moveTo(-15, 0); c.quadraticCurveTo(-2, -9, 16, 0); c.quadraticCurveTo(-2, 9, -15, 0); c.fill(); c.strokeStyle = `hsla(${h},25%,${l + 14}%,.6)`; c.lineWidth = 1; c.beginPath(); c.moveTo(-13, 0); c.lineTo(13, 0); c.stroke(); c.restore(); } }, false); }

function roadTexture() {
  const r = makeRng(5);
  return canvas(1024, 1024, (c) => { // 14 м в ширину, 12 м в длину
    c.fillStyle = '#4b4b4c'; c.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 70000; i++) { const v = 40 + r() * 110; c.fillStyle = `rgba(${v},${v},${v * 0.97},${0.15 + r() * 0.3})`; c.fillRect(r() * 1024, r() * 1024, 1.6, 1.3); } // щебень
    for (let i = 0; i < 26; i++) { const x = r() * 1024, y = 150 + r() * 700, q = 60 + r() * 150, g = c.createRadialGradient(x, y, 0, x, y, q), v = r() < 0.5 ? 30 : 130; g.addColorStop(0, `rgba(${v},${v},${v},.16)`); g.addColorStop(1, `rgba(${v},${v},${v},0)`); c.fillStyle = g; c.fillRect(x - q, y - q, q * 2, q * 2); }
    for (const [x, y, w, h] of [[60, 560, 120, 240], [590, 420, 130, 170]]) { c.fillStyle = 'rgba(38,39,43,.3)'; c.fillRect(x, y, w, h); c.strokeStyle = 'rgba(25,25,28,.45)'; c.lineWidth = 3; c.strokeRect(x, y, w, h); }
    c.fillStyle = '#3b3c40'; c.beginPath(); c.arc(384, 700, 27, 0, 7); c.fill(); c.strokeStyle = '#26272a'; c.lineWidth = 4; c.stroke();
    for (let l = 0; l < 4; l++) for (const o of [0.3, 0.7]) { const x = (l + o) * 256, g = c.createLinearGradient(x - 45, 0, x + 45, 0); g.addColorStop(0, 'rgba(30,32,38,0)'); g.addColorStop(0.5, 'rgba(30,32,38,.28)'); g.addColorStop(1, 'rgba(30,32,38,0)'); c.fillStyle = g; c.fillRect(x - 45, 0, 90, 1024); }
    noise(c, 1024, 1024, 5000, 0.08, r);
    for (let i = 0; i < 14; i++) { const x = (Math.floor(r() * 4) + 0.5) * 256 + (r() - 0.5) * 30, y = 60 + r() * 880, q = 8 + r() * 22, g = c.createRadialGradient(x, y, 0, x, y, q); g.addColorStop(0, 'rgba(12,12,14,.4)'); g.addColorStop(1, 'rgba(12,12,14,0)'); c.fillStyle = g; c.fillRect(x - q, y - q, q * 2, q * 2); } // масло
    c.strokeStyle = 'rgba(25,26,30,.5)'; c.lineWidth = 2;
    for (let i = 0; i < 5; i++) { let x = r() * 1024, y = r() * 700; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 9; k++) c.lineTo((x += (r() - 0.5) * 60), (y += r() * 32)); c.stroke(); }
    c.fillStyle = '#c9c8c2'; for (const l of [1, 2, 3]) c.fillRect(l * 256 - 5, 0, 10, 340);
    c.fillStyle = '#b8923a'; c.fillRect(20, 0, 9, 1024); c.fillStyle = '#c9c8c2'; c.fillRect(995, 0, 9, 1024);
    for (let i = 0; i < 5200; i++) { const x = [24, 256, 512, 768, 1000][Math.floor(r() * 5)] + (r() - 0.5) * 14; c.fillStyle = `rgba(72,72,72,${r() * 0.75})`; c.fillRect(x, r() * 1024, 1 + r() * 2.5, 1 + r() * 5); } // стёртая краска
    for (const x of [6, 1018]) { const g = c.createLinearGradient(x - 40, 0, x + 40, 0); g.addColorStop(0, 'rgba(24,20,16,0)'); g.addColorStop(0.5, 'rgba(24,20,16,.55)'); g.addColorStop(1, 'rgba(24,20,16,0)'); c.fillStyle = g; c.fillRect(x - 40, 0, 80, 1024); } // грязь у бордюра
  });
}
function walkTexture() {
  const r = makeRng(9);
  return canvas(1024, 1024, (c) => { // 4×4 плиты, у каждой свой тон, пятна и трещины
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const v = 128 + r() * 22; c.fillStyle = `rgb(${v},${v - 2},${v - 7})`; c.fillRect(i * 256, j * 256, 256, 256); }
    for (let i = 0; i < 60000; i++) { const v = 70 + r() * 130; c.fillStyle = `rgba(${v},${v},${v - 6},.22)`; c.fillRect(r() * 1024, r() * 1024, 2, 1.5); }
    for (let i = 0; i < 40; i++) { const x = 100 + r() * 824, y = 100 + r() * 824, q = 15 + r() * 85, g = c.createRadialGradient(x, y, 0, x, y, q); g.addColorStop(0, `rgba(50,45,38,${0.06 + r() * 0.14})`); g.addColorStop(1, 'rgba(50,45,38,0)'); c.fillStyle = g; c.fillRect(x - q, y - q, q * 2, q * 2); }
    for (let i = 0; i < 90; i++) { c.fillStyle = 'rgba(40,38,36,.5)'; c.beginPath(); c.arc(r() * 1024, r() * 1024, 1.5 + r() * 3, 0, 7); c.fill(); }
    c.strokeStyle = 'rgba(48,45,41,.7)'; c.lineWidth = 5; for (let i = 0; i <= 4; i++) { c.beginPath(); c.moveTo(i * 256, 0); c.lineTo(i * 256, 1024); c.moveTo(0, i * 256); c.lineTo(1024, i * 256); c.stroke(); }
    c.strokeStyle = 'rgba(40,38,35,.55)'; c.lineWidth = 1.5; for (let i = 0; i < 4; i++) { let x = r() * 900, y = r() * 700; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 8; k++) c.lineTo((x += (r() - 0.4) * 40), (y += r() * 34)); c.stroke(); }
  });
}
/** Рельеф и блеск фасада: стекло утоплено и гладкое, рамы выступают */
function facadeMaps(brick: boolean) {
  const win = (c: CanvasRenderingContext2D, f: (x: number, y: number) => void) => { for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) f(i * 128 + 34, j * 128 + 26); };
  const n = normalMap(gray(256, 256, 120, (c) => { if (brick) { c.fillStyle = 'rgb(85,85,85)'; for (let y = 0; y < 256; y += 8) { c.fillRect(0, y, 256, 1.5); for (let x = (y / 8) % 2 ? 0 : 9; x < 256; x += 18) c.fillRect(x, y, 1.5, 8); } } win(c, (x, y) => { c.fillStyle = 'rgb(215,215,215)'; c.fillRect(x - 7, y - 9, 74, 94); c.fillStyle = '#fff'; c.fillRect(x - 11, y + 80, 82, 9); c.fillStyle = 'rgb(20,20,20)'; c.fillRect(x, y, 60, 78); c.fillStyle = 'rgb(170,170,170)'; c.fillRect(x, y + 37, 60, 4); c.fillRect(x + 28, y, 4, 78); }); }), 2.2);
  const rough = data(gray(256, 256, 225, (c) => win(c, (x, y) => { c.fillStyle = 'rgb(22,22,22)'; c.fillRect(x, y, 60, 78); c.fillStyle = 'rgb(200,200,200)'; c.fillRect(x, y + 37, 60, 4); c.fillRect(x + 28, y, 4, 78); })));
  n.repeat.set(2, 2); rough.repeat.set(2, 2); return { normalMap: n, roughnessMap: rough }; // рельеф 2×2 окна, рисунок 4×4
}
/** Фасад: слева окна (повтор по вертикали), параметры цвета и окон из набора. */
function facade(wall: string, trim: string, brick: boolean, seed: number) {
  const r = makeRng(seed);
  return canvas(1024, 1024, (c) => { c.scale(2, 2); // 4 окна × 4 этажа, все разные
    c.fillStyle = wall; c.fillRect(0, 0, 512, 512);
    if (brick) for (let y = 0; y < 512; y += 8) { for (let x = (y / 8) % 2 ? -9 : 0; x < 512; x += 18) { c.fillStyle = r() < 0.5 ? `rgba(0,0,0,${r() * 0.16})` : `rgba(255,225,200,${r() * 0.1})`; c.fillRect(x, y, 18, 8); } c.fillStyle = 'rgba(0,0,0,.13)'; c.fillRect(0, y, 512, 1.5); for (let x = (y / 8) % 2 ? 0 : 9; x < 512; x += 18) c.fillRect(x, y, 1.5, 8); }
    noise(c, 512, 512, 4200, 0.08, r);
    for (let i = 0; i < 9; i++) { const x = r() * 512, w = 20 + r() * 60, g = c.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, 'rgba(30,24,18,0)'); g.addColorStop(0.5, `rgba(30,24,18,${0.05 + r() * 0.07})`); g.addColorStop(1, 'rgba(30,24,18,0)'); c.fillStyle = g; c.fillRect(x, 0, w, 512); }
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const x = i * 128 + 34, y = j * 128 + 26, lit = r() < 0.1, soot = c.createLinearGradient(0, y + 88, 0, y + 124); soot.addColorStop(0, 'rgba(25,20,16,.3)'); soot.addColorStop(1, 'rgba(25,20,16,0)');
      c.fillStyle = soot; c.fillRect(x - 8, y + 88, 76, 36); c.fillStyle = trim; c.fillRect(x - 7, y - 9, 74, 94); c.fillRect(x - 11, y + 80, 82, 9); c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(x - 11, y + 87, 82, 3);
      const g = c.createLinearGradient(x, y, x + 40, y + 78); g.addColorStop(0, lit ? '#d9b27a' : '#7f95a3'); g.addColorStop(0.5, lit ? '#8a6638' : '#33444f'); g.addColorStop(1, '#141c22'); c.fillStyle = g; c.fillRect(x, y, 60, 78);
      const q = r(); if (q < 0.35) { c.fillStyle = `rgba(${225 - r() * 40},${215 - r() * 40},${195 - r() * 40},.8)`; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 20, y); c.quadraticCurveTo(x + 16, y + 45, x + 6, y + 78); c.lineTo(x, y + 78); c.moveTo(x + 60, y); c.lineTo(x + 40, y); c.quadraticCurveTo(x + 44, y + 45, x + 54, y + 78); c.lineTo(x + 60, y + 78); c.fill(); }
      else if (q < 0.6) { const h = 14 + r() * 44; c.fillStyle = 'rgba(222,214,198,.85)'; c.fillRect(x, y, 60, h); c.fillStyle = 'rgba(0,0,0,.14)'; for (let k = 4; k < h; k += 5) c.fillRect(x, y + k, 60, 1); }
      c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(x, y, 60, 5); c.fillStyle = trim; c.fillRect(x, y + 37, 60, 4); c.fillRect(x + 28, y, 4, 78);
    }
  });
}
/** Витрины: тёмная глубина магазина с лампами и полками, стекло блестит отдельной картой */
function shops() {
  const r = makeRng(3), cols = ['#24352f', '#3d2224', '#25303f', '#4a3a28'], names = ['BAKERY', 'FASHION', 'BOOKS', 'BARBER'];
  const map = canvas(2048, 512, (c) => { c.scale(2, 2);
    for (let i = 0; i < 4; i++) {
      const x = i * 256; c.fillStyle = cols[i]; c.fillRect(x, 0, 256, 256);
      for (let k = 0; k < 256; k += 32) { c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(x + k, 58, 1.5, 198); }
      c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(x, 54, 256, 3); c.fillRect(x + 6, 14, 244, 34); c.fillStyle = '#d8c9a4'; c.font = '600 25px Georgia'; c.textAlign = 'center'; c.fillText(names[i].split('').join(String.fromCharCode(8202)), x + 128, 40);
      for (const a of [14, 156]) {
        const w = 86, X = x + a, H = 162, back = c.createLinearGradient(0, 66, 0, 66 + H); back.addColorStop(0, '#6e5a41'); back.addColorStop(0.45, '#4a3a2a'); back.addColorStop(1, '#17120d'); c.fillStyle = back; c.fillRect(X, 66, w, H);
        c.save(); c.beginPath(); c.rect(X, 66, w, H); c.clip();
        c.fillStyle = 'rgba(20,14,10,.5)'; c.beginPath(); c.moveTo(X, 66); c.lineTo(X + 16, 84); c.lineTo(X + 16, 196); c.lineTo(X, 228); c.moveTo(X + w, 66); c.lineTo(X + w - 16, 84); c.lineTo(X + w - 16, 196); c.lineTo(X + w, 228); c.fill(); // боковые стены в перспективе
        c.fillStyle = 'rgba(110,84,58,.55)'; c.beginPath(); c.moveTo(X + 16, 196); c.lineTo(X + w - 16, 196); c.lineTo(X + w, 228); c.lineTo(X, 228); c.fill();
        for (const y of [112, 134, 156, 178]) { c.fillStyle = 'rgba(18,12,8,.8)'; c.fillRect(X + 18, y, w - 36, 2); for (let q = X + 19; q < X + w - 22; q += 2 + r() * 4) { const h = 5 + r() * 12; c.fillStyle = `hsl(${15 + r() * 40},${8 + r() * 22}%,${16 + r() * 34}%)`; c.fillRect(q, y - h, 1.5 + r() * 3, h); } }
        c.fillStyle = '#2a1f16'; c.fillRect(X + 10, 200, w - 30, 24); c.fillStyle = '#6b5236'; c.fillRect(X + 8, 197, w - 26, 4);
        for (let k = 0; k < 3; k++) { const lx = X + 20 + k * 23, q = c.createRadialGradient(lx, 90, 0, lx, 90, 26); q.addColorStop(0, 'rgba(255,226,170,.95)'); q.addColorStop(0.15, 'rgba(255,205,130,.5)'); q.addColorStop(1, 'rgba(255,200,120,0)'); c.fillStyle = q; c.fillRect(lx - 26, 66, 52, 60); c.fillStyle = '#141210'; c.fillRect(lx - 0.5, 66, 1, 22); }
        const sky = c.createLinearGradient(0, 66, 0, 228); sky.addColorStop(0, 'rgba(170,190,205,.3)'); sky.addColorStop(0.5, 'rgba(150,170,185,.06)'); sky.addColorStop(1, 'rgba(150,170,185,.14)'); c.fillStyle = sky; c.fillRect(X, 66, w, H);
        c.restore(); c.strokeStyle = '#16171a'; c.lineWidth = 4; c.strokeRect(X, 66, w, H); c.fillStyle = '#16171a'; c.fillRect(X, 96, w, 2.5); c.fillStyle = 'rgba(0,0,0,.4)'; c.fillRect(X - 2, 66, w + 4, 8);
      }
      c.fillStyle = '#17191c'; c.fillRect(x + 107, 66, 42, 190); const g = c.createLinearGradient(0, 74, 0, 220); g.addColorStop(0, '#61707a'); g.addColorStop(1, '#1d2226'); c.fillStyle = g; c.fillRect(x + 113, 74, 30, 140); c.fillStyle = '#a89568'; c.fillRect(x + 137, 150, 2, 22);
      const dirt = c.createLinearGradient(0, 226, 0, 256); dirt.addColorStop(0, 'rgba(20,17,14,0)'); dirt.addColorStop(1, 'rgba(20,17,14,.6)'); c.fillStyle = dirt; c.fillRect(x, 226, 256, 30);
    }
  });
  const rough = data(gray(512, 128, 200, (c) => { for (let i = 0; i < 4; i++) { c.fillStyle = 'rgb(18,18,18)'; for (const [a, w] of [[14, 86], [113, 30], [156, 86]]) c.fillRect((i * 256 + a) / 2, 34, w / 2, 78); } }));
  return { map, rough };
}

/** Добавки к материалам улицы: в глубине квартала темнее, стёкла отражают небо, асфальт в пятнах и лужах */
const NOISE = `varying vec3 vW; float hs(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
  float ns(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y); }\n`;
type Patch = [string, string][];
const extend = <T extends THREE.Material>(m: T, key: string, frag: Patch): T => {
  m.onBeforeCompile = (s) => {
    s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec4 wp = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        wp = instanceMatrix * wp;
      #endif
      vW = (modelMatrix * wp).xyz;`);
    s.fragmentShader = NOISE + frag.reduce((f, [a, b]) => f.replace(`#include <${a}>`, `#include <${a}>\n${b}`), s.fragmentShader);
  };
  m.customProgramCacheKey = () => key; return m;
};
const CANYON = 'float cn = mix(.5, 1.08, smoothstep(0., 26., vW.y)); reflectedLight.indirectDiffuse *= cn;';
/** Дом: у каждого окна свой наклон стекла, поэтому отражения в соседних окнах разные */
const wallPatch: Patch = [
  ['map_fragment', 'diffuseColor.rgb *= mix(.8, 1.1, ns(vec2(vW.x + vW.z, vW.y) * .16)) * mix(.8, 1., smoothstep(4., 11., vW.y));'],
  ['roughnessmap_fragment', 'float gl = 1. - smoothstep(.12, .4, roughnessFactor);'],
  ['normal_fragment_maps', 'vec2 id = floor(vMapUv * 4.) + floor(vW.xz * .02) * 7.; normal = normalize(normal + gl * vec3(hs(id) - .5, hs(id + 3.7) - .5, 0.) * .13);'],
  ['lights_physical_fragment', 'material.specularColor = mix(material.specularColor, vec3(.3), gl); material.specularColorBlended = mix(material.specularColorBlended, vec3(.3), gl); material.diffuseContribution *= mix(1., .62, gl);'],
  ['aomap_fragment', CANYON]];
const roadPatch: Patch = [
  ['map_fragment', `float m1 = ns(vW.xz * .11), m2 = ns(vW.xz * .55 + 9.), wet = smoothstep(.6, .72, m1 * .72 + m2 * .28 + ns(vW.xz * 2.3) * .06);
    diffuseColor.rgb *= mix(.74, 1.12, m2 * .5 + ns(vW.xz * .045 + 4.) * .5) * mix(1., .5, wet);`],
  ['roughnessmap_fragment', 'roughnessFactor = mix(roughnessFactor * mix(.82, 1.05, m2), .07, wet);'],
  ['normal_fragment_maps', 'normal = normalize(mix(normal, nonPerturbedNormal, wet * .96));'],
  ['aomap_fragment', 'reflectedLight.indirectDiffuse *= .82;']];
/** Для среднего качества: один узор вместо пяти */
const roadLite: Patch = [
  ['map_fragment', 'float m1 = ns(vW.xz * .13), wet = smoothstep(.66, .74, m1); diffuseColor.rgb *= mix(.78, 1.08, m1) * mix(1., .5, wet);'],
  ['roughnessmap_fragment', 'roughnessFactor = mix(roughnessFactor, .09, wet);'],
  ['normal_fragment_maps', 'normal = normalize(mix(normal, nonPerturbedNormal, wet * .96));'], roadPatch[3]];
const walkPatch: Patch = [['map_fragment', 'diffuseColor.rgb *= mix(.62, .98, ns(vW.xz * .21) * .6 + ns(vW.xz * 1.1) * .4);'], ['aomap_fragment', 'reflectedLight.indirectDiffuse *= .8;']];

/** Небо рисуется один раз в текстуру: фон и отражения на кузове. */
export function makeSky(renderer: THREE.WebGLRenderer) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { sun: { value: SUN }, haze: { value: HAZE }, city: { value: 0 } },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 sun, haze; uniform float city;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<6;i++){ s+=a*n(p); p=p*2.03+7.1; a*=.5; } return s; }
      void main(){ vec3 v=normalize(d); float y=max(v.y,0.);
        vec3 c=mix(haze, vec3(.07,.21,.55), pow(smoothstep(0.,.75,y),.5));
        vec2 p=v.xz/(y+.16)*1.25; float f=fbm(p+fbm(p*1.7)*.35), k=smoothstep(.56,.74,f)*smoothstep(.02,.2,y);
        c=mix(c, mix(vec3(.6,.65,.76), vec3(1.3,1.2,1.08), smoothstep(.45,.85,f+.1+.25*max(dot(v,sun),0.))), k*.92);
        float s=max(dot(v,sun),0.); c+=vec3(1.,.78,.46)*(pow(s,900.)*9.+pow(s,60.)*.35+pow(s,7.)*.3);
        if(city>.5 && v.y>=0.){ float a=atan(v.x,v.z)*5.5, id=floor(a), top=(.1+.16*h(vec2(id,3.)))*mix(1.,3.1,smoothstep(.35,.8,abs(v.x))); if(y<top){ vec2 w=vec2(fract(a)*7., y*46.); float win=step(.35,fract(w.x))*step(.45,fract(w.y)); c=mix(mix(vec3(.30,.22,.18),vec3(.30,.31,.35),h(vec2(id,9.))), vec3(.5,.57,.64), win*.5)*mix(.32,.85,smoothstep(0.,.45,y)); } }
        if(v.y<0.) c=mix(haze*mix(1.,.35,city), vec3(.11,.11,.12), smoothstep(0.,-.12,v.y));
        gl_FragColor=vec4(c,1.); }`,
  });
  const s = new THREE.Scene(), box = new THREE.Mesh(new THREE.SphereGeometry(5, 48, 24), mat); s.add(box);
  const rt = new THREE.WebGLCubeRenderTarget(1024, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  new THREE.CubeCamera(0.1, 10, rt).update(renderer, s);
  mat.uniforms.city.value = 1;
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(s, 0, 0.1, 20).texture;
  pm.dispose(); mat.dispose(); box.geometry.dispose();
  return { background: rt.texture, env };
}

/** ry — поворот относительно дороги, near — мелочь, которую вдали не рисуем */
interface Slot { s: number; d: number; kind: string; ry: number; sc: number; tint: number; y: number; near: boolean }
const HEIGHT = [18, 27, 44, 14, 60, 22];
const CARC = [0xa9adb1, 0x6a2028, 0x2a3c58, 0x25282c, 0x8d8f90, 0x3f4a44, 0xc9c6be], FLAGC = [0x74302a, 0x2c4663, 0x8a6d38, 0x3b5746];
export class World {
  group = new THREE.Group();
  private chunks: { mesh: THREE.Mesh; idx: number }[] = [];
  private road!: Road; private first = -99;
  private inst: { kind: string; mesh: THREE.InstancedMesh }[] = [];
  private slots = new Map<number, Slot[]>();
  private f = { x: 0, z: 0, h: 0, k: 0 };
  private sun!: THREE.DirectionalLight; private hemi!: THREE.HemisphereLight; private swap: { mesh: THREE.Mesh; std: THREE.Material; low: THREE.Material }[] = [];
  private dir = new THREE.Vector3(); private up = new THREE.Vector3(0, 1, 0);
  private ground: THREE.Material[] = []; private grounds: THREE.Material[][] = [];
  life: Life; seed = 1; count = N; private near = 6;
  /** 0 — без теней и рельефа, 1 — тени 1024, 2 — тени 2048 */
  quality(q: number) {
    this.count = q === 0 ? 8 : N; this.near = [3, 5, 6][q]; this.first = -99; this.hemi.intensity = q === 0 ? 1.9 : 0.85;
    this.sun.castShadow = q > 0; const m = q > 1 ? 2048 : 1024; if (this.sun.shadow.mapSize.x !== m) { this.sun.shadow.mapSize.set(m, m); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    for (const w of this.swap) w.mesh.material = q > 1 ? w.std : w.low;
    [this.ground[0], this.ground[1]] = this.grounds[q]; for (const c of this.chunks) c.mesh.material = this.ground;
  }
  /** Карта теней едет за машиной с шагом в тексель, чтобы края не дрожали */
  light(x: number, z: number, h: number) { // солнце держится почти за спиной и в поворотах, иначе дома закрывают всю улицу
    const f = 24, st = 92 / this.sun.shadow.mapSize.x;
    const t = this.sun.target.position.set(x + Math.sin(h) * f, 0, z - Math.cos(h) * f); t.x = Math.round(t.x / st / 8) * st * 8; t.z = Math.round(t.z / st / 8) * st * 8;
    this.sun.position.copy(t).addScaledVector(this.dir.copy(SUN).applyAxisAngle(this.up, -h), 95);
  }

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    scene.fog = new THREE.Fog(HAZE, 90, 370);
    this.hemi = new THREE.HemisphereLight(0xbfd0ea, 0x6b6258, 0.85); scene.add(this.hemi);
    const sun = (this.sun = new THREE.DirectionalLight(0xffdcae, 5.4)); sun.position.copy(SUN); scene.add(sun, sun.target);
    const sc = sun.shadow.camera; sc.left = -46; sc.right = 46; sc.top = 46; sc.bottom = -46; sc.near = 1; sc.far = 190; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05; sun.shadow.radius = 2;

    const road = { map: roadTexture(), normalMap: asphaltN(), normalScale: new THREE.Vector2(0.15, 0.15), roughnessMap: asphaltR(), roughness: 0.92, metalness: 0, envMapIntensity: 0.9 }, walk = { map: walkTexture(), roughness: 0.88, metalness: 0, envMapIntensity: 0.7 };
    const mats: THREE.Material[] = (this.ground = [
      extend(new THREE.MeshStandardMaterial(road), 'road', roadPatch),
      extend(new THREE.MeshStandardMaterial(walk), 'walk', walkPatch),
      new THREE.MeshLambertMaterial({ map: grassTexture() }),
    ]);
    const [r2, w2] = mats, r1 = extend(new THREE.MeshStandardMaterial(road), 'roadLite', roadLite), w1 = new THREE.MeshStandardMaterial({ ...walk, color: 0xd6d6d6 });
    this.grounds = [[new THREE.MeshLambertMaterial({ map: road.map }), new THREE.MeshLambertMaterial({ map: walk.map, color: 0xd6d6d6 })], [r1, w1], [r2, w2]];
    for (let i = 0; i < N; i++) { const m = new THREE.Mesh(this.chunkGeo(), mats); m.frustumCulled = false; m.receiveShadow = true; this.group.add(m); this.chunks.push({ mesh: m, idx: -999 }); }

    // Дома: 6 вариантов, у каждого стена, витрины и карниз
    const st = shops(), glow = { emissive: 0xffd9a8, emissiveMap: st.map, emissiveIntensity: 0.3 }, shop = new THREE.MeshStandardMaterial({ map: st.map, roughnessMap: st.rough, metalness: 0, envMapIntensity: 1.25, ...glow }), shopLow = new THREE.MeshLambertMaterial({ map: st.map, ...glow });
    const relief = [facadeMaps(false), facadeMaps(true)];
    const V: [string, string, boolean, number, number, number][] = [['#7d5046', '#b9b0a1', true, 20, 18, 5], ['#a89c86', '#cbc3b2', false, 20, 27, 8], ['#747a80', '#a3aab0', false, 20, 44, 12], ['#94705a', '#beb29f', true, 20, 14, 4], ['#59626c', '#99a3ab', false, 20, 60, 16], ['#6e4540', '#b3a896', true, 20, 22, 6]];
    V.forEach(([wall, trim, brick, w, h, floors], i) => {
      const dep = 14, box = new THREE.BoxGeometry(w, h - 4.4, dep).translate(0, 4.4 + (h - 4.4) / 2, 0);
      const uv = box.attributes.uv, nor = box.attributes.normal;
      for (let k = 0; k < uv.count; k++) { const top = Math.abs(nor.getY(k)) > 0.5, side = Math.abs(nor.getX(k)) > 0.5; if (top) uv.setXY(k, 0.02, 0.02); else uv.setXY(k, uv.getX(k) * (side ? 1 : 1.5), (uv.getY(k) * floors) / 4); }
      const base = new THREE.BoxGeometry(w, 4.4, dep).translate(0, 2.2, 0), bu = base.attributes.uv; for (let k = 0; k < bu.count; k++) bu.setX(k, bu.getX(k) * 0.5 + (i % 3) * 0.25);
      const trimG = [new THREE.BoxGeometry(w + 0.7, 0.9, dep + 1.2).translate(0, h + 0.2, 0), new THREE.BoxGeometry(w + 0.3, 0.4, dep + 0.7).translate(0, 4.5, 0),
        // Пояс, надстройки на крыше, козырьки над витринами
        new THREE.BoxGeometry(w + 0.35, 0.3, dep + 0.5).translate(0, 4.4 + (h - 4.4) * 0.5, 0), new THREE.BoxGeometry(4, 2.4, 4).translate(-w * 0.22, h + 1.6, -2), new THREE.CylinderGeometry(1.3, 1.3, 2.6, 10).translate(w * 0.25, h + 2.6, 1), new THREE.BoxGeometry(2.4, 1, 1.8).translate(w * 0.05, h + 1, 3.4),
        ].map((g) => paintGeo(g, new THREE.Color(trim).getHex())).concat(facadeExtras(w, h, dep, floors, brick, i));
      const maxN = N * 6;
      const add = (g: THREE.BufferGeometry, m: THREE.Material) => { const im = new THREE.InstancedMesh(g, m, maxN); im.frustumCulled = false; im.castShadow = im.receiveShadow = true; im.setColorAt(0, new THREE.Color(1, 1, 1)); this.group.add(im); this.inst.push({ kind: 'b' + i, mesh: im }); return im; };
      const map = facade(wall, trim, brick, i + 20), low = new THREE.MeshLambertMaterial({ map }), std = extend(new THREE.MeshStandardMaterial({ map, ...relief[+brick], metalness: 0, envMapIntensity: 1.05 }), 'wall', wallPatch);
      this.swap.push({ mesh: add(box, std), std, low }); this.swap.push({ mesh: add(base, shop), std: shop, low: shopLow }); add(mergeGeometries(trimG)!, new THREE.MeshLambertMaterial({ vertexColors: true }));
    });
    // Дерево, фонарь, знак поворота
    const vc = new THREE.MeshLambertMaterial({ vertexColors: true });
    const trunk = mergeGeometries([new THREE.CylinderGeometry(0.11, 0.2, 2.9, 7).translate(0, 1.45, 0), ...[0, 2.1, 4.2].map((q) => new THREE.CylinderGeometry(0.04, 0.09, 1.9, 5).translate(0, 0.95, 0).rotateZ(0.65).rotateY(q).translate(0, 2.4, 0))].map((g) => paintGeo(g, 0x4a3f35)))!;
    // Крона: облако карточек с листьями, нормали смотрят наружу от центра — свет ложится мягко
    const cr = makeRng(31), cards: THREE.BufferGeometry[] = [], q = new THREE.Vector3();
    const lobes = [[0, 5.1, 0, 1.75], [1.05, 4.3, 0.5, 1.3], [-0.95, 4.4, 0.65, 1.3], [0.2, 4.2, -1.1, 1.35], [-0.35, 6.2, -0.2, 1.15]];
    for (let i = 0; i < 80; i++) {
      const [lx, ly, lz, lr] = lobes[i % 5], j = Math.floor(i / 5), y = 1 - 2 * ((j + 0.5) / 16), an = i * 2.4 + cr(), rr = Math.sqrt(1 - y * y), k = lr * (0.6 + cr() * 0.42), sz = 1.25 + cr() * 0.5, g = new THREE.PlaneGeometry(sz, sz).rotateX(cr() * 3).rotateY(cr() * 6).translate(lx + Math.cos(an) * rr * k, ly + y * k * 0.85, lz + Math.sin(an) * rr * k), p = g.attributes.position, n = g.attributes.normal, col = new Float32Array(12), hue = 0.88 + cr() * 0.24;
      for (let v = 0; v < 4; v++) { q.set(p.getX(v) - lx * 0.5, (p.getY(v) - 4.4) * 0.9, p.getZ(v) - lz * 0.5); const depth = Math.min(1, q.length() / 2.2), c = (0.3 + 0.95 * depth * (0.62 + 0.38 * Math.max(-1, q.y / 2))) * hue; q.normalize(); n.setXYZ(v, q.x, q.y, q.z); col.set([c * (1.9 - hue), c, c * 0.9], v * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); cards.push(g);
    }
    const lamp = mergeGeometries([paintGeo(new THREE.CylinderGeometry(0.08, 0.13, 8, 6).translate(0, 4, 0), 0x59626c), paintGeo(new THREE.BoxGeometry(2.6, 0.1, 0.1).translate(-1.2, 7.95, 0), 0x59626c), paintGeo(new THREE.BoxGeometry(0.8, 0.12, 0.3).translate(-2.4, 7.88, 0), 0xf4f0dd)])!;
    const single = (kind: string, g: THREE.BufferGeometry, m: THREE.Material, n: number) => { const im = new THREE.InstancedMesh(g, m, n); im.frustumCulled = false; im.castShadow = kind !== 'pole'; im.receiveShadow = kind !== 'sign'; this.group.add(im); this.inst.push({ kind, mesh: im }); };
    single('tree', trunk, vc, N * 8); const leaf = sway(new THREE.MeshLambertMaterial({ map: leafTexture(), vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide }), 'float w1 = uT*1.2 + ph; transformed.xz += vec2(sin(w1), cos(w1*.8))*.035*(position.y - 2.) + sin(uT*4.5 + position.x*7. + position.y*5.)*.018;'); single('tree', mergeGeometries(cards)!, leaf, N * 8);
    const hedge: THREE.BufferGeometry[] = []; for (let i = 0; i < 26; i++) { const g = new THREE.PlaneGeometry(0.85, 0.85).rotateX(cr() * 3).rotateY(cr() * 6).translate((i / 25 - 0.5) * 2.3, 0.68 + cr() * 0.35, (cr() - 0.5) * 0.4), c = new Float32Array(12), n = g.attributes.normal; for (let v = 0; v < 4; v++) { const k = 0.35 + 0.8 * Math.max(0, Math.min(1, g.attributes.position.getY(v) - 0.3)); c.set([k, k, k], v * 3); n.setXYZ(v, 0, 0.85, 0.5); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); hedge.push(g); }
    single('hedge', mergeGeometries(hedge)!, leaf, 60);
    // Скамейки и урны вдоль тротуара
    single('bench', mergeGeometries([paintGeo(new THREE.BoxGeometry(0.5, 0.07, 1.8).translate(0, 0.48, 0), 0x8a5a34), paintGeo(new THREE.BoxGeometry(0.07, 0.42, 1.8).translate(0.25, 0.78, 0), 0x8a5a34), ...[-0.7, 0.7].map((z) => paintGeo(new THREE.BoxGeometry(0.45, 0.45, 0.07).translate(0, 0.23, z), 0x2c3036)), paintGeo(new THREE.CylinderGeometry(0.26, 0.22, 0.85, 9).translate(0, 0.43, 1.7), 0x2f4a3c)])!, vc, N * 2); single('lamp', lamp, vc, N * 4);
    const arrow = canvas(128, 128, (c) => { c.fillStyle = '#15171c'; c.fillRect(0, 0, 128, 128); c.fillStyle = '#ffc928'; c.beginPath(); for (const p of [[30, 14], [66, 14], [104, 64], [66, 114], [30, 114], [68, 64]]) c.lineTo(p[0], p[1]); c.fill(); }, false);
    single('sign', new THREE.PlaneGeometry(1.7, 1.7).translate(0, 1.75, 0), new THREE.MeshBasicMaterial({ map: arrow, side: THREE.DoubleSide }), N * 5);
    const pole = new THREE.CylinderGeometry(0.05, 0.05, 1.2, 5).translate(0, 0.5, 0); single('pole', pole, new THREE.MeshLambertMaterial({ color: 0x777d85 }), N * 5);
    for (const p of props()) { const im = new THREE.InstancedMesh(p.geo, p.mat, p.n); im.frustumCulled = false; im.castShadow = !!p.shadow; im.receiveShadow = !(p.mat as THREE.MeshBasicMaterial).isMeshBasicMaterial; if (p.tint) im.setColorAt(0, new THREE.Color(1, 1, 1)); this.group.add(im); this.inst.push({ kind: p.kind, mesh: im }); }
    this.life = new Life(this.group);
  }

  setRoad(road: Road, seed: number) { this.road = road; this.seed = seed; this.first = -99; this.slots.clear(); this.chunks.forEach((c) => (c.idx = -999)); this.life.reset(); }

  // Поперечный профиль: дорога | бордюр, тротуар | трава
  private static P: [number, number, number][] = [[-60, 0.1, 0], [-13.4, 0.16, 1], [-13.4, 0.16, 0], [-ROAD_HALF - 0.35, 0.16, 1.5], [-ROAD_HALF - 0.1, 0.16, 1.56], [-ROAD_HALF, 0, 1.6], [-ROAD_HALF, 0, 0], [ROAD_HALF, 0, 1], [ROAD_HALF, 0, 0], [ROAD_HALF + 0.1, 0.16, 0.05], [ROAD_HALF + 0.35, 0.16, 0.1], [13.4, 0.16, 1.6], [13.4, 0.16, 0], [60, 0.1, 1]];
  private static S: [number, number][] = [[0, 2], [2, 1], [3, 1], [4, 1], [6, 0], [8, 1], [9, 1], [10, 1], [12, 2]]; // [первая точка, материал]
  private chunkGeo() {
    const g = new THREE.BufferGeometry(), M = World.P.length;
    for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2]] as const) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(ROWS * M * n), n));
    const idx: number[] = [];
    for (let m = 0; m < 3; m++) { const st = idx.length; for (const [p, mm] of World.S) if (mm === m) for (let r = 0; r < ROWS - 1; r++) { const a = r * M + p, b = a + 1, c = a + M, d = c + 1; idx.push(a, b, c, b, d, c); } g.addGroup(st, idx.length - st, m); }
    g.setIndex(idx);
    return g;
  }
  private fill(mesh: THREE.Mesh, idx: number) {
    const g = mesh.geometry, p = g.attributes.position as THREE.BufferAttribute, n = g.attributes.normal as THREE.BufferAttribute, u = g.attributes.uv as THREE.BufferAttribute, M = World.P.length;
    const o = this.road.at(Math.max(0, idx * CH)), ox = o.x, oz = idx < 0 ? -idx * CH : o.z; mesh.position.set(ox, 0, oz);
    for (let r = 0; r < ROWS; r++) {
      const s = idx * CH + (r * CH) / (ROWS - 1), f = this.road.at(s, this.f), c = Math.cos(f.h), sn = Math.sin(f.h);
      World.P.forEach(([d, y, tu], i) => { const k = r * M + i; p.setXYZ(k, f.x + c * d - ox, y, f.z + sn * d - oz); n.setXYZ(k, 0, 1, 0); u.setXY(k, tu * (Math.abs(d) >= 7 && i !== 6 && i !== 7 ? (i > 1 && i < 12 ? 0.5 : 2) : 1), i === 6 || i === 7 ? s / 12 : i > 1 && i < 12 ? s / 8 : s / 3); });
    }
    p.needsUpdate = n.needsUpdate = u.needsUpdate = true;
  }
  /** Один переулок на каждые пять кусков дороги, первый — не у самого старта */
  private cross(idx: number) { const g = Math.floor(idx / 5); return idx > 2 && idx - g * 5 === Math.floor(makeRng(this.seed * 31 + g * 7)() * 4); }
  private plan(idx: number): Slot[] {
    const r = makeRng(this.seed * 977 + idx * 131), out: Slot[] = [], at = idx * CH, cross = this.cross(idx);
    const add = (kind: string, s: number, d: number, ry = 0, o: Partial<Slot> = {}) => out.push({ kind, s: at + s, d, ry, sc: 1, tint: 0xffffff, y: 0, near: false, ...o });
    const small = { near: true }, shade = () => new THREE.Color().setHSL(0.02 + r() * 0.12, r() * 0.12, 0.8 + r() * 0.2, THREE.LinearSRGBColorSpace).getHex(THREE.LinearSRGBColorSpace);
    if (cross) { add('zebra', 1.8, 0, 0, { y: -0.085 }); add('light', 17, 7.9); add('light', 17, -7.9, Math.PI); }
    else if (idx % 6 === 3) add('bunt', 20, 0, 0);
    for (const side of [-1, 1]) {
      const face = (-side * Math.PI) / 2, park = !cross && r() < 0.15;
      for (let i = 0; i < 2; i++) {
        const s = 10 + i * 20;
        if (park) { add('tree', s - 2 + r() * 5, side * (15 + r() * 5), r() * 6, { sc: 1.2 + r() * 0.5 }); add('tree', s - 4 + r() * 8, side * (23 + r() * 9), r() * 6, { sc: 1.3 + r() * 0.6 }); add('hedge', s - 5, side * 13, face, small); add('hedge', s + 3, side * 13, face, small); continue; }
        if (cross && i === 0) { // переулок: разметка, машина ждёт нашего зелёного, вдоль тротуара припаркованы другие, в глубине дом
          add('street', s, side * 33.5, side > 0 ? 0 : Math.PI); add('b' + [1, 2, 5][Math.floor(r() * 3)], s, side * 72, face, { sc: 1.25, tint: shade() });
          const car = () => ({ tint: CARC[Math.floor(r() * CARC.length)], y: 0.09 }); add('car', s - side * 2.4, side * 14.5, face, car()); if (r() < 0.6) add('car', s - side * 2.4, side * 21, face, car());
          for (const d of [19, 26, 33]) if (r() < 0.8) add('car', s + side * 4.2, side * d, -face, car());
          continue;
        }
        const k = Math.floor(r() * 6), off = 20.2 + r() * 1.5; add('b' + k, s, side * off, face, { tint: shade() });
        if (r() < 0.6) add('blade' + Math.floor(r() * 4), s - 8.6, side * (off - 7.65), 0, { y: 6.6 });
        if (HEIGHT[k] < 23 && r() < 0.5) add('ad' + Math.floor(r() * 3), s + 3, side * (off - 1), -side * 0.5, { y: HEIGHT[k] });
        if (r() < 0.55) add('hedge', s + (r() < 0.5 ? 0 : 5.5), side * 12.6, face, small);
      }
      if (!park) add('b' + [1, 2, 4][Math.floor(r() * 3)], 20, side * 44, face, { sc: 1.5, tint: shade() }); // второй ряд домов
      if (!cross) add('tree', 6 + r() * 6, side * 10.6, r() * 6, { sc: 0.8 + r() * 0.35 });
      if (r() < 0.75) add('tree', 27 + r() * 4, side * 10.6, r() * 6, { sc: 0.75 + r() * 0.4 });
      if (!cross && r() < 0.6) add('bench', 15 + r() * 3, side * 11.2, side > 0 ? 0 : Math.PI, small);
      add('lamp', 20, side * 8, side > 0 ? 0 : Math.PI); if ((idx & 1) === 0) add('flag', 20, side * 8, side > 0 ? 0 : Math.PI, { tint: FLAGC[(idx >> 1) & 3], near: true });
      const q = r(); if (q < 0.24) add('bus', 35.5, side * 10.9, face, small); else if (q < 0.4) add('kiosk', 36, side * 11.2, face, small); else if (q < 0.6) add('bike', 35, side * 11, face, small);
      if (!park && r() < 0.5) for (const c of [22, 24.8]) add('cafe', c, side * 11.7, r() * 3, small);
      if (r() < 0.6) add('hydrant', 24 + r() * 3, side * 7.75, face, small); if (r() < 0.4) add('mail', 32.5, side * 8, face, small);
    }
    return out;
  }
  update(s: number) {
    const first = Math.floor(s / CH) - 1;
    if (first === this.first) return;
    this.first = first;
    for (let i = first; i < first + N; i++) { const c = this.chunks[((i % N) + N) % N]; if (c.idx !== i) { c.idx = i; this.fill(c.mesh, i); } c.mesh.visible = i < first + this.count; }
    for (const k of this.slots.keys()) if (k < first || k >= first + N) this.slots.delete(k);
    const cnt: Record<string, number> = {}, m = new THREE.Matrix4(), q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
    const put = (kind: string, s0: number, d: number, ry: number, sc: number, tint?: number, y = 0) => {
      const f = this.road.at(s0, this.f), n = (cnt[kind] = (cnt[kind] ?? -1) + 1);
      P.set(f.x + Math.cos(f.h) * d, 0.1 + y, f.z + Math.sin(f.h) * d); if (s0 < 0) P.z = -s0; q.setFromAxisAngle(up, -f.h + ry); m.compose(P, q, S.setScalar(sc));
      for (const i of this.inst) if (i.kind === kind && n < i.mesh.instanceMatrix.count) { i.mesh.setMatrixAt(n, m); if (tint !== undefined && i.mesh.instanceColor) i.mesh.setColorAt(n, col.set(tint)); }
    };
    for (let i = first; i < first + this.count; i++) {
      if (!this.slots.has(i)) this.slots.set(i, this.plan(i));
      for (const o of this.slots.get(i)!) if (!o.near || i < first + this.near) put(o.kind, o.s, o.d, o.ry, o.sc, o.tint, o.y);
      for (let k = 0; k < 4; k++) { const ss = (i + k / 4) * CH, c = this.road.at(ss, this.f).k; if (Math.abs(c) > 0.0022 && !(this.cross(i) && k < 2)) { put('sign', ss, -Math.sign(c) * 8.4, c > 0 ? 0 : Math.PI, 1); put('pole', ss, -Math.sign(c) * 8.4, 0, 1); } }
    }
    for (const i of this.inst) { i.mesh.count = Math.min((cnt[i.kind] ?? -1) + 1, i.mesh.instanceMatrix.count); i.mesh.instanceMatrix.needsUpdate = true; if (i.mesh.instanceColor) i.mesh.instanceColor.needsUpdate = true; }
  }
}
