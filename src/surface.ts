import * as THREE from 'three';
import { makeRng } from './rng.ts';
import { photo } from './tex.ts';
import { dust, later, sketch, slant, tier } from './tier.ts';

// Общее для карт: рисованные текстуры, рельеф, вставки в шейдеры
export const canvas = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat = true) => {
  const t = sketch(w, h, draw); slant(t, 8, 4);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};
export const noise = (c: CanvasRenderingContext2D, w: number, h: number, n: number, a: number, r: () => number) => {
  const [N, k] = dust(n); for (let i = 0; i < N; i++) { const v = r() < 0.5 ? 0 : 255; c.fillStyle = `rgba(${v},${v},${v},${r() * a})`; c.fillRect(r() * w, r() * h, k + r() * 2.5 * k, k + r() * 5 * k); }
};

/** Карта нормалей из карты высот (светлее — выше) */
export const normalMap = (src: HTMLCanvasElement, k: number) => {
  const w = src.width, h = src.height, a = src.getContext('2d')!.getImageData(0, 0, w, h).data, c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d')!, o = x.createImageData(w, h), H = (i: number, j: number) => a[(((j + h) % h) * w + ((i + w) % w)) * 4] / 255;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const dx = (H(i - 1, j) - H(i + 1, j)) * k, dy = (H(i, j + 1) - H(i, j - 1)) * k, l = Math.hypot(dx, dy, 1), q = (j * w + i) * 4; o.data[q] = (dx / l + 1) * 127.5; o.data[q + 1] = (dy / l + 1) * 127.5; o.data[q + 2] = (1 / l + 1) * 127.5; o.data[q + 3] = 255; }
  x.putImageData(o, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
};
export const gray = (w: number, h: number, base: number, draw: (c: CanvasRenderingContext2D) => void) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d')!; x.fillStyle = `rgb(${base},${base},${base})`; x.fillRect(0, 0, w, h); draw(x); return c; };
export const data = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
/** Зерно асфальта и укатанные блестящие колеи */
export const asphaltN = () => { const r = makeRng(6); return normalMap(gray(512, 512, 128, (c) => noise(c, 512, 512, 26000, 0.5, r)), 1.1); };
export const asphaltR = () => { const r = makeRng(7); return data(gray(512, 512, 205, (c) => {
  for (let l = 0; l < 4; l++) for (const o of [0.3, 0.7]) { const x = (l + o) * 128, g = c.createLinearGradient(x - 26, 0, x + 26, 0); g.addColorStop(0, 'rgba(120,120,120,0)'); g.addColorStop(0.5, 'rgba(120,120,120,.85)'); g.addColorStop(1, 'rgba(120,120,120,0)'); c.fillStyle = g; c.fillRect(x - 26, 0, 52, 512); }
  noise(c, 512, 512, 7000, 0.12, r); })); };
/** Крашеные мелочи без картинок (дома, заборы, отбойники): потёки, пыль и выгоревшие пятна вместо ровной заливки */
export const grimy = (p: THREE.MeshLambertMaterialParameters = {}) => extend(new THREE.MeshLambertMaterial({ vertexColors: true, ...p }), 'grimy', [['color_fragment', 'vec2 gq = vec2(vW.x + vW.z * .7, vW.z - vW.x * .7); float gm = ns(gq * .9 + vW.y * 1.3) * .5 + ns(vec2((gq.x + gq.y) * 5.5, vW.y * .8)) * .3 + ns(gq * 11. + vW.y * 13.) * .2; diffuseColor.rgb = mix(diffuseColor.rgb * mix(.66, 1.12, gm), vec3(.2, .185, .16), smoothstep(.62, .95, gm) * .22);']], {}, [['color_fragment', 'float gm = ns(vec2(vW.x + vW.z * .7, vW.z - vW.x * .7) * .9 + vW.y * 1.3) * .7 + ns(vec2((vW.x + vW.z) * 4., vW.y * .8)) * .3; diffuseColor.rgb = mix(diffuseColor.rgb * mix(.66, 1.12, gm), vec3(.2, .185, .16), smoothstep(.62, .95, gm) * .22);']]);
/** Живая земля из фотографий: газон вблизи, пятна луга и проплешины издали. dry 0..1 — выгоревшая трава, lum — светлота травинок (около 1) */
export const TURF: Patch = [['map_pars_fragment', `float lum;
  vec3 turf(vec2 p, float dry){
    vec2 q = mat2(.8, .6, -.6, .8) * p; vec3 g = texture2D(map, p * .37).rgb * .6 + texture2D(map, q * .093).rgb * .4, m = texture2D(tMeadow, q * .055).rgb; lum = clamp(dot(g, vec3(.33)) / .052, .35, 2.2);
    vec3 c = g * mix(vec3(1.2, 1.55, 1.05), vec3(2.5, 2.2, 1.75), dry) * mix(1., clamp(dot(m, vec3(.33)) / .107, .4, 1.8), .55);
    return mix(c, texture2D(tDirt, p * .31).rgb * vec3(.52, .56, .55), smoothstep(.3, .62, m.b / max(m.r, .01)) * .6);
  }`]];
/** То же вдвое дешевле: травинки читаются один раз, земля проплешин — ровный цвет */
export const LAWN: Patch = [['map_pars_fragment', `float lum;
  vec3 turf(vec2 p, float dry){
    vec3 g = texture2D(map, p * .37).rgb, m = texture2D(tMeadow, mat2(.8, .6, -.6, .8) * p * .055).rgb; lum = clamp(dot(g, vec3(.33)) / .052, .35, 2.2);
    vec3 c = g * mix(vec3(1.2, 1.55, 1.05), vec3(2.5, 2.2, 1.75), dry) * mix(1., clamp(dot(m, vec3(.33)) / .107, .4, 1.8), .55);
    return mix(c, vec3(.155, .125, .085), smoothstep(.3, .62, m.b / max(m.r, .01)) * .6);
  }`]];
export const turfTex = () => ({ tMeadow: photo('meadow', '#7a6a2a'), tDirt: photo('dirt', '#9a8468') });
export const grassMap = () => photo('grass', '#45492f');

/** Асфальт низкой графики: без бликов неба он темнее, чем на высокой, поэтому подсвечен и чуть холоднее */
export const PALE = new THREE.Color(1.22, 1.3, 1.42);
/** land — трасса за городом: без люка и заплат, у края пыль вместо уличной грязи */
export function roadTexture(land = false) {
  const r = makeRng(5);
  return canvas(1024, 1024, (c) => { // 14 м в ширину, 12 м в длину
    c.fillStyle = '#505358'; c.fillRect(0, 0, 1024, 1024); // чуть холоднее серого: под тёплым солнцем выходит ровный серый, а не бурый
    const [n, k] = dust(70000); for (let i = 0; i < n; i++) { const v = 46 + r() * (k > 1 ? 78 : 104); c.fillStyle = `rgba(${v * 0.97},${v},${v * 1.03},${0.15 + r() * 0.3})`; c.fillRect(r() * 1024, r() * 1024, 1.6 * k, 1.3 * k); } // щебень
    for (let i = 0; i < 26; i++) { const x = r() * 1024, y = 150 + r() * 700, q = 60 + r() * 150, g = c.createRadialGradient(x, y, 0, x, y, q), v = r() < 0.5 ? 30 : 130; g.addColorStop(0, `rgba(${v},${v},${v * 1.03},.11)`); g.addColorStop(1, `rgba(${v},${v},${v},0)`); c.fillStyle = g; c.fillRect(x - q, y - q, q * 2, q * 2); }
    if (!land) for (const [x, y, w, h] of [[60, 560, 120, 240], [590, 420, 130, 170]]) { c.fillStyle = 'rgba(38,39,43,.3)'; c.fillRect(x, y, w, h); c.strokeStyle = 'rgba(25,25,28,.45)'; c.lineWidth = 3; c.strokeRect(x, y, w, h); }
    if (!land) { c.fillStyle = '#3b3c40'; c.beginPath(); c.arc(384, 700, 27, 0, 7); c.fill(); c.strokeStyle = '#26272a'; c.lineWidth = 4; c.stroke(); }
    for (let l = 0; l < 4; l++) for (const o of [0.3, 0.7]) { const x = (l + o) * 256, g = c.createLinearGradient(x - 45, 0, x + 45, 0); g.addColorStop(0, 'rgba(30,32,38,0)'); g.addColorStop(0.5, 'rgba(30,32,38,.28)'); g.addColorStop(1, 'rgba(30,32,38,0)'); c.fillStyle = g; c.fillRect(x - 45, 0, 90, 1024); }
    noise(c, 1024, 1024, 5000, 0.08, r);
    for (let i = 0; i < 14; i++) { const x = (Math.floor(r() * 4) + 0.5) * 256 + (r() - 0.5) * 30, y = 60 + r() * 880, q = 8 + r() * 22, g = c.createRadialGradient(x, y, 0, x, y, q); g.addColorStop(0, 'rgba(12,12,14,.26)'); g.addColorStop(1, 'rgba(12,12,14,0)'); c.fillStyle = g; c.fillRect(x - q, y - q, q * 2, q * 2); } // масло
    c.strokeStyle = 'rgba(25,26,30,.5)'; c.lineWidth = 2;
    for (let i = 0; i < 5; i++) { let x = r() * 1024, y = r() * 700; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 9; k++) c.lineTo((x += (r() - 0.5) * 60), (y += r() * 32)); c.stroke(); }
    c.fillStyle = '#c9c8c2'; for (const l of [1, 2, 3]) c.fillRect(l * 256 - 5, 0, 10, 340);
    c.fillStyle = '#b8923a'; c.fillRect(20, 0, 9, 1024); c.fillStyle = '#c9c8c2'; c.fillRect(995, 0, 9, 1024);
    for (let i = 0; i < 5200; i++) { const x = [24, 256, 512, 768, 1000][Math.floor(r() * 5)] + (r() - 0.5) * 14; c.fillStyle = `rgba(72,72,72,${r() * 0.75})`; c.fillRect(x, r() * 1024, 1 + r() * 2.5, 1 + r() * 5); } // стёртая краска
    for (const x of [6, 1018]) { const g = c.createLinearGradient(x - 40, 0, x + 40, 0); g.addColorStop(0, 'rgba(24,20,16,0)'); g.addColorStop(0.5, land ? 'rgba(120,104,80,.55)' : 'rgba(24,20,16,.55)'); g.addColorStop(1, 'rgba(24,20,16,0)'); c.fillStyle = g; c.fillRect(x - 40, 0, 80, 1024); } // грязь у бордюра
  });
}

/** Вставки в шейдер материала: vW — точка мира, ns — плавный шум */
const HASH = `varying vec3 vW; float hs(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }\n`;
const NOISE = HASH + `float ns(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y); }\n`;
/** Тот же шум, посчитанный заранее: 64 клетки на картинке 256 × 256. Слабый видеочип читает её вместо того, чтобы считать каждый пиксель */
const CLOUD = 'uniform sampler2D tNs;\n' + HASH + 'float ns(vec2 p){ return texture2D(tNs, p * .015625).r; }\n';
const cloud = later(() => {
  const r = makeRng(77), C = 64, K = 4, W = C * K, g = Float32Array.from({ length: C * C }, r), a = new Uint8Array(W * W), s = (f: number) => f * f * (3 - 2 * f), at = (i: number, j: number) => g[(j % C) * C + (i % C)];
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const u = (x + 0.5) / K, v = (y + 0.5) / K, i = Math.floor(u), j = Math.floor(v), p = s(u - i), q = s(v - j); a[y * W + x] = 255 * ((at(i, j) * (1 - p) + at(i + 1, j) * p) * (1 - q) + (at(i, j + 1) * (1 - p) + at(i + 1, j + 1) * p) * q); }
  const t = new THREE.DataTexture(a, W, W, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapNearestFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
});
const tNs: { value: THREE.Texture | null } = { value: null };
export type Patch = [string, string][];
/** tex — дополнительные картинки для вставок, имя → текстура. lite — вставки полегче для низкой графики */
export const extend = <T extends THREE.Material>(m: T, key: string, full: Patch, tex: Record<string, THREE.Texture> = {}, lite = full): T => {
  m.onBeforeCompile = (s) => {
    const low = tier.q < 1, frag = low ? lite : full; if (low) tNs.value = cloud(); s.uniforms.tNs = tNs; // нужна всегда: при возврате графики three берёт готовый шейдер, а список картинок — от последнего
    for (const k in tex) s.uniforms[k] = { value: tex[k] };
    s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec4 wp = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        wp = instanceMatrix * wp;
      #endif
      vW = (modelMatrix * wp).xyz;`);
    s.fragmentShader = Object.keys(tex).map((k) => `uniform sampler2D ${k};\n`).join('') + (low ? CLOUD : NOISE) + frag.reduce((f, [a, b]) => f.replace(`#include <${a}>`, `#include <${a}>\n${b}`), s.fragmentShader);
  };
  m.customProgramCacheKey = () => (tier.q < 1 ? key + '-low' : key); return m;
};

/** ry — поворот относительно дороги, near — мелочь, которую вдали не рисуем */
export interface Slot { s: number; d: number; kind: string; ry: number; sc: number; tint: number; y: number; near: boolean; /** вытянуть вдоль дороги до этой отметки (провода) */ to?: number }
