import * as THREE from 'three';
import { GROUND } from './air.ts';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ROAD_HALF } from './config.ts';
import { makeRng } from './rng.ts';
import type { Road } from './road.ts';
import { Country } from './country.ts';
import { Mountain } from './mountain.ts';
import { Drift } from './drift.ts';
import { asphaltN, asphaltR, canvas, data, extend, grassMap, gray, noise, PALE, normalMap, roadTexture, type Patch, type Slot } from './surface.ts';
import { facadeExtras, Life, paintGeo, props } from './city.ts';
import { photo } from './tex.ts';
import { dust, later } from './tier.ts';
import { broadleaf, crownShade, woods } from './trees.ts';

const CH = 40, N = 11, ROWS = 11; // длина куска дороги, число кусков, рядов вершин в куске
/** Время суток у каждой карты своё. sun — откуда светит, если ехать прямо (z — сзади, x — справа); low и high — небо у горизонта и над головой; cloud — оттенок облаков; hemi — свет от неба и от земли */
interface Mood { sun: THREE.Vector3; light: number; power: number; haze: THREE.Color; low: THREE.Vector3; high: THREE.Vector3; cloud: THREE.Vector3; hemi: [number, number] }
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), mood = (sun: THREE.Vector3, light: number, power: number, haze: number, low: THREE.Vector3, high: THREE.Vector3, cloud: THREE.Vector3, hemi: [number, number]): Mood => ({ sun: sun.normalize(), light, power, haze: new THREE.Color(haze), low, high, cloud, hemi });
const DAY = new THREE.Color(0xfff2e0), MOODS: Mood[] = [
  mood(V(0.26, 0.6, 0.76), 0xffcd94, 6.4, 0xcdbfb0, V(0.2, 0.33, 0.56), V(0.05, 0.14, 0.4), V(1.1, 1, 0.9), [0xcfd6e6, 0x8f7a66]), // город: тёплый вечер
  mood(V(0.74, 0.44, 0.52), 0xffc078, 7, 0xd3c2a8, V(0.2, 0.34, 0.56), V(0.05, 0.15, 0.4), V(1.12, 1, 0.87), [0xc6d4ea, 0x857550]), // поля: солнце низко, длинные тени деревьев
  mood(V(0.62, 0.52, 0.6), 0xffd9ac, 6.4, 0xb4c3d3, V(0.16, 0.34, 0.66), V(0.035, 0.14, 0.46), V(1.04, 1, 0.97), [0xc4d8f2, 0x7d766b]), // горы: ясное утро
  mood(V(0.45, 0.5, 0.74), 0xffd29c, 6.4, 0xb9c2cb, V(0.17, 0.34, 0.63), V(0.045, 0.145, 0.44), V(1.07, 1, 0.93), [0xc4d8f2, 0x77735c]), // трасса: день к вечеру
];

function walkTexture() {
  const r = makeRng(9);
  return canvas(1024, 1024, (c) => { // 4×4 плиты, у каждой свой тон, пятна и трещины
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const v = 128 + r() * 22; c.fillStyle = `rgb(${v},${v - 2},${v - 7})`; c.fillRect(i * 256, j * 256, 256, 256); }
    const [n, k] = dust(60000); for (let i = 0; i < n; i++) { const v = 70 + r() * 130; c.fillStyle = `rgba(${v},${v},${v - 6},.22)`; c.fillRect(r() * 1024, r() * 1024, 2 * k, 1.5 * k); }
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
  const rough = later(() => data(gray(512, 128, 200, (c) => { for (let i = 0; i < 4; i++) { c.fillStyle = 'rgb(18,18,18)'; for (const [a, w] of [[14, 86], [113, 30], [156, 86]]) c.fillRect((i * 256 + a) / 2, 34, w / 2, 78); } })));
  return { map, rough };
}

/** Добавки к материалам улицы: в глубине квартала темнее, стёкла отражают небо, асфальт в пятнах и лужах */
const CANYON = 'float cn = mix(.5, 1.08, smoothstep(0., 26., vW.y)); reflectedLight.indirectDiffuse *= cn;';
/** Дом: у каждого окна свой наклон стекла, поэтому отражения в соседних окнах разные */
const wallPatch: Patch = [
  ['map_fragment', 'diffuseColor.rgb *= mix(.8, 1.1, ns(vec2(vW.x + vW.z, vW.y) * .16)) * mix(.8, 1., smoothstep(4., 11., vW.y));'],
  ['roughnessmap_fragment', 'float gl = 1. - smoothstep(.12, .4, roughnessFactor);'],
  ['normal_fragment_maps', 'vec2 id = floor(vMapUv * 4.) + floor(vW.xz * .02) * 7.; normal = normalize(normal + gl * vec3(hs(id) - .5, hs(id + 3.7) - .5, 0.) * .13);'],
  ['lights_physical_fragment', 'material.specularColor = mix(material.specularColor, vec3(.3), gl); material.specularColorBlended = mix(material.specularColorBlended, vec3(.3), gl); material.diffuseContribution *= mix(1., .62, gl);'],
  ['aomap_fragment', CANYON]];
const roadPatch: Patch = [
  // Лужица — редкая, с рваным чётким краем, вокруг неё асфальт тёмный от сырости
  ['map_fragment', `float m1 = ns(vW.xz * .13 + 31.), m2 = ns(vW.xz * .55 + 9.), pd = m1 * .7 + m2 * .3 + ns(vW.xz * 2.3) * .05 + ns(vW.xz * 7.) * .02, wet = smoothstep(.765, .785, pd);
    diffuseColor.rgb *= mix(.8, 1.12, m2 * .5 + ns(vW.xz * .045 + 4.) * .5) * mix(1., .62, smoothstep(.71, .77, pd)) * mix(1., .6, wet);`],
  ['roughnessmap_fragment', 'roughnessFactor = mix(roughnessFactor * mix(.82, 1.05, m2), .07, wet);'],
  ['normal_fragment_maps', 'normal = normalize(mix(normal, nonPerturbedNormal, wet * .96));'],
  ['aomap_fragment', 'reflectedLight.indirectDiffuse *= .82;']];
/** Для среднего качества: один узор вместо шести, без луж */
const roadLite: Patch = [
  ['map_fragment', 'diffuseColor.rgb *= mix(.82, 1.1, ns(vW.xz * .13));'], roadPatch[3]];
const walkPatch: Patch = [['map_fragment', 'diffuseColor.rgb *= mix(.62, .98, ns(vW.xz * .21) * .6 + ns(vW.xz * 1.1) * .4);'], ['aomap_fragment', 'reflectedLight.indirectDiffuse *= .8;']];

// Низкая графика — без карты теней, поэтому тень домов на улице посчитана прямо в асфальте: правая сторона в тени, край ступеньками по домам, наискосок по солнцу
const DIM = 'vec3(.4, .45, .56)';
const roadShade: Patch = [['map_fragment', `float sd = vMapUv.x * 14. - 7., id = floor((vMapUv.y * 12. - (13. - sd) * 2.9) / 20.), se = 2.8 + 4.4 * hs(vec2(id, 5.)); diffuseColor.rgb *= mix(vec3(1.), ${DIM}, smoothstep(se - .16, se + .16, sd));`]];
const walkShade: Patch = [['map_fragment', `diffuseColor.rgb *= mix(vec3(1.), ${DIM}, step(6., vMapUv.x));`]]; // у правого тротуара рисунок сдвинут на целые плитки, по этому его и узнаём
/** Небо рисуется один раз в текстуру: фон и отражения на кузове. rich — с отражениями, без них картинка вчетверо меньше. land — за городом: на горизонте холмы, в отражениях нет домов. land = 2 — снежные горы */
export function makeSky(renderer: THREE.WebGLRenderer, land = 0, rich = true) {
  const M = MOODS[land];
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { sun: { value: M.sun }, haze: { value: M.haze }, low: { value: M.low }, high: { value: M.high }, tint: { value: M.cloud }, city: { value: 0 }, soft: { value: 0 }, near: { value: 0 }, grain: { value: 0 }, land: { value: land }, clouds: { value: photo('clouds', 'rgba(0,0,0,0)', false) }, ridge: { value: land ? photo(land > 1 ? 'peaks' : 'hills', 'rgba(0,0,0,0)', false) : null } },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 sun, haze, low, high, tint; uniform float city, land, soft, near, grain; uniform sampler2D clouds, ridge;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<6;i++){ s+=a*n(p); p=p*2.03+7.1; a*=.5; } return s; }
      void main(){ vec3 v=normalize(d); float y=max(v.y,0.);
        vec3 c=mix(haze, mix(low, high, smoothstep(.1,.8,y)), pow(smoothstep(0.,.5,y),.55));
        vec2 p=v.xz/(y+.2); p=vec2(p.x*.8+p.y*.6, (p.y*.8-p.x*.6)*.32); float ci=smoothstep(.5,.85,fbm(p*1.6+fbm(p*2.7)*.9))*smoothstep(.08,.35,y); c=mix(c, vec3(.86,.89,.95), ci*.3); // перистые
        vec4 k=texture2D(clouds, vec2(atan(v.x,v.z)/6.2831853+.5, asin(clamp(y,0.,1.))/1.5707963)); c=mix(c, min(k.rgb*k.rgb*1.75,1.5)*tint*mix(vec3(1.),vec3(1.2,1.04,.84),pow(max(dot(v,sun),0.),4.)), k.a*smoothstep(0.,.05,y)); // объёмные, сняты заранее
        float s=max(dot(v,sun),0.); c+=vec3(1.,.78,.46)*(pow(s,900.)*9.+pow(s,60.)*.35+pow(s,7.)*.3);
        if(city>.5 && v.y>=0.){ float a=atan(v.x,v.z)*5.5, id=floor(a), top=(.1+.16*h(vec2(id,3.)))*mix(1.,3.1,smoothstep(.35,.8,abs(v.x))); if(y<top){ vec2 w=vec2(fract(a)*7., y*46.); float win=step(.35,fract(w.x))*step(.45,fract(w.y)); c=mix(mix(vec3(.30,.22,.18),vec3(.30,.31,.35),h(vec2(id,9.))), vec3(.5,.57,.64), win*.5)*mix(.32,.85,smoothstep(0.,.45,y)); } }
        if(land>.5){ float e=y>.99 ? 1. : asin(y)/(land>1.5 ? .3926991 : .1963495); if(e<.996){ vec4 m=texture2D(ridge, vec2(atan(v.x,v.z)/6.2831853+.5, max(e,.004))); c=mix(c, mix(haze, m.rgb*m.rgb*1.8, smoothstep(-.02,.22,e)*.45+.5), m.a); } } // горы или холмы на горизонте, тоже сняты заранее
        if(near>.5 && land>.5 && abs(v.y)<.3){ vec2 q=normalize(v.xz); float t=.04+.1*n(q*7.+3.)+.06*n(q*31.)+.03*n(q*90.); c=mix(c, vec3(.05,.066,.032)*(.35+1.1*n(vec2(q.x-q.y,y)*70.)), smoothstep(t+.012,t-.012,y)*.94); } // деревья вокруг дороги видно только в отражениях на машинах
        if(v.y<0.){ vec3 floor_=vec3(.11,.11,.12), far=land<.5 ? floor_ : land<1.5 ? vec3(.1,.12,.06) : land<2.5 ? vec3(.2,.32,.4) : vec3(.15,.145,.13); // под машиной асфальт, дальше поле, озеро или песок
          c=mix(land>1.5 && land<2.5 ? mix(vec3(.27,.4,.5), c, smoothstep(-.045,0.,v.y)) : land>.5 ? mix(haze, c, smoothstep(-.03,0.,v.y)) : haze*mix(1.,.35,city), mix(far, floor_, smoothstep(-.1,-.35,v.y))*mix(1.,mix(1.,.45,smoothstep(-.3,-.9,v.y)),near), smoothstep(0.,mix(-.1,-.025,near),v.y)); }
        c*=1.+(vec3(h(gl_FragCoord.xy), h(gl_FragCoord.xy+17.), h(gl_FragCoord.yx+5.))-.5)*vec3(.016,.016,.032)*grain; gl_FragColor=vec4(mix(c, vec3(dot(c,vec3(.3,.55,.15))), soft),1.); }`,
  });
  const s = new THREE.Scene(), box = new THREE.Mesh(new THREE.SphereGeometry(5, 48, 24), mat); s.add(box);
  // На низкой графике точка неба занимает 4 байта вместо 8: видеопамяти и чтений вдвое меньше. Ступеньки в плавном небе прячет крупинка шума
  const thin = !rich && renderer.extensions.has('EXT_color_buffer_float'), kind = thin ? { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat } : { type: THREE.HalfFloatType }; mat.uniforms.grain.value = +thin;
  const cube = (n: number, mips: boolean) => { const t = new THREE.WebGLCubeRenderTarget(n, { ...kind, generateMipmaps: mips, minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, depthBuffer: false }); new THREE.CubeCamera(0.1, 10, t).update(renderer, s); return t; };
  const free = () => { mat.dispose(); box.geometry.dispose(); photo('clouds').dispose(); if (land) photo(land > 1 ? 'peaks' : 'hills').dispose(); }, rt = cube(rich ? 1024 : 512, rich); // исходные картинки в видеопамяти больше не нужны
  if (!rich) { free(); return { background: rt.texture, shine: null, env: null, dispose: () => rt.dispose() }; }
  mat.uniforms.city.value = land ? 0 : 1; mat.uniforms.near.value = 1;
  const sharp = cube(512, true); mat.uniforms.near.value = 0;
  mat.uniforms.soft.value = 0.45; // свет от неба белее самого неба, иначе асфальт синий
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(s, 0, 0.1, 20);
  pm.dispose(); free();
  return { background: rt.texture, shine: sharp.texture as THREE.Texture | null, env: env.texture as THREE.Texture | null, dispose: () => { rt.dispose(); sharp.dispose(); env.dispose(); } };
}

// Вдали вместо объёмного дерева его снимок: разницы не видно, а рисовать в десятки раз легче
const FAR: Record<string, string>[] = [{}, { pine: 'far1', tree: 'far0', birch: 'far0' }, { pine: 'fir' }, {}];
/** Пока предметы не расставлены, не рисуем их (иначе первый кадр рисует все деревья в одной точке). Листва после земли: закрытое холмами не считается */
const ready = (inst: { mesh: THREE.InstancedMesh }[]) => { for (const { mesh } of inst) { mesh.count = 0; mesh.renderOrder = (mesh.material as THREE.Material).alphaTest > 0 ? 1 : 0; } };
const HEIGHT = [18, 27, 44, 14, 60, 22];
/** Что ставится вместе с предметом: витрины под дом, рама под щит. У разных домов они одинаковые и рисуются одним заходом */
const ALSO: Record<string, string> = { b0: 'shop0', b1: 'shop1', b2: 'shop2', b3: 'shop0', b4: 'shop1', b5: 'shop2', ad0: 'adf', ad1: 'adf', ad2: 'adf' };
/** Вся земля карты одной сеткой: вместо двух-трёх заходов на каждый кусок дороги — столько на всю дорогу. Куски остаются заготовками, на экран не выводятся */
class Floor {
  readonly mesh: THREE.Mesh; private at = new THREE.Vector3(1e9, 0, 0); private chunks: { mesh: THREE.Mesh; idx: number }[];
  constructor(group: THREE.Group, chunks: { mesh: THREE.Mesh; idx: number }[]) {
    this.chunks = chunks; const src = chunks[0].mesh.geometry, V = src.attributes.position.count, n = chunks.length, g = new THREE.BufferGeometry(), idx: number[] = [], from = src.index!;
    for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2]] as const) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(V * n * s), s));
    for (const { start, count, materialIndex } of src.groups) { const st = idx.length; for (let c = 0; c < n; c++) for (let i = start; i < start + count; i++) idx.push(from.getX(i) + c * V); g.addGroup(st, idx.length - st, materialIndex); }
    g.setIndex(idx); this.mesh = new THREE.Mesh(g, chunks[0].mesh.material); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.renderOrder = GROUND; group.add(this.mesh); for (const c of chunks) c.mesh.removeFromParent();
  }
  dress() { this.mesh.material = this.chunks[0].mesh.material; }
  /** Переносит в общую сетку перестроенные куски. Начало координат едет за машиной, иначе вдали от старта дорога дрожит */
  sync(fresh: number[]) {
    if (!fresh.length) return; const o = this.chunks[fresh[0]].mesh.position, all = this.at.distanceToSquared(o) > 1.5e6 || fresh.length > 3; if (all) this.at.copy(o); this.mesh.position.copy(this.at);
    for (const i of all ? this.chunks.keys() : fresh) { const { mesh } = this.chunks[i], x = mesh.position.x - this.at.x, z = mesh.position.z - this.at.z; for (const k of ['position', 'normal', 'uv']) { const a = mesh.geometry.attributes[k].array, t = this.mesh.geometry.attributes[k] as THREE.BufferAttribute, to = t.array, st = i * a.length; to.set(a, st); if (k === 'position') for (let j = 0; j < a.length; j += 3) { to[st + j] += x; to[st + j + 2] += z; } if (!all) t.addUpdateRange(st, a.length); t.needsUpdate = true; } }
  }
}
const CARC = [0xa9adb1, 0x6a2028, 0x2a3c58, 0x25282c, 0x8d8f90, 0x3f4a44, 0xc9c6be], FLAGC = [0x74302a, 0x2c4663, 0x8a6d38, 0x3b5746];
export class World {
  group = new THREE.Group();
  private chunks: { mesh: THREE.Mesh; idx: number }[] = [];
  private road!: Road; private first = -99;
  inst: { kind: string; mesh: THREE.InstancedMesh }[] = [];
  private slots = new Map<number, Slot[]>();
  private f = { x: 0, z: 0, h: 0, k: 0 };
  private fog!: THREE.Fog; private sun!: THREE.DirectionalLight; private hemi!: THREE.HemisphereLight; private swap: { mesh: THREE.Mesh; std: () => THREE.Material; low: THREE.Material }[] = []; private floors = new Map<unknown, Floor>();
  private dir = new THREE.Vector3(); private up = new THREE.Vector3(0, 1, 0);
  private ground: THREE.Material[] = []; private grounds: (() => THREE.Material[])[] = [];
  private lands: (Country | Mountain | Drift | undefined)[] = []; private get land() { return this.lands[this.map]; } private map = 0; private q = 2; private makeLand!: (map: number) => Country | Mountain | Drift;
  life: Life; seed = 1; count = N; private near = 6;
  /** 0 — без теней и рельефа, 1 — тени 1024, 2 — тени 2048 */
  quality(q: number) {
    this.q = q; for (const l of this.lands) l?.quality(q); this.count = q < 0 ? 7 : q ? N : 8; this.near = [2, 3, 5, 6][q + 1]; this.first = -99; this.hemi.intensity = q < 1 ? 1.9 : 0.85;
    this.sun.castShadow = q > 0; const m = q > 1 ? 2048 : 1024; if (this.sun.shadow.mapSize.x !== m) { this.sun.shadow.mapSize.set(m, m); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    for (const w of this.swap) w.mesh.material = q > 1 ? w.std() : w.low;
    [this.ground[0], this.ground[1]] = this.grounds[Math.max(0, q)](); for (const c of this.chunks) c.mesh.material = this.ground; for (const f of this.floors.values()) f.dress();
  }
  /** 0 — город, 1 — за городом, 2 — серпантин, 3 — дрифт-трасса. Карта строится при первом выборе. После смены нужен setRoad */
  setMap(map: number) {
    this.map = map; if (map && !this.land) { this.lands[map] = this.makeLand(map); if (map < 3) ready(this.land!.inst.filter((i) => !this.inst.includes(i))); this.land!.quality(this.q); if (this.land!.chunks.length) this.floors.set(this.land, new Floor(this.group, this.land!.chunks)); }
    const on = new Set((map ? this.land! : this).inst.map((i) => i.mesh)); for (const i of [...this.inst, ...this.lands.flatMap((l) => l?.inst ?? [])]) i.mesh.visible = on.has(i.mesh);
    for (const [l, f] of this.floors) f.mesh.visible = l === (map ? this.land : null); this.lands.forEach((l, i) => { for (const e of l?.extra ?? []) e.visible = i === map; });
    const M = MOODS[map]; this.hemi.color.set(M.hemi[0]); this.hemi.groundColor.set(M.hemi[1]); this.fog.color.copy(M.haze); this.first = -99;
  }
  /** Карта теней едет за машиной с шагом в тексель, чтобы края не дрожали */
  light(x: number, z: number, h: number, garage = false) { // в гараже солнце светит машине в лицо и вдоль улицы, чтобы она не стояла в тени; в заезде солнце держится почти за спиной и в поворотах, иначе дома закрывают всю улицу
    const M = MOODS[this.map]; this.sun.color.set(M.light); if (garage) this.sun.color.lerp(DAY, 0.5); this.sun.intensity = garage ? M.power * 0.85 : M.power; // в гараже свет белее: цвет краски виден как есть
    this.land?.follow(x, z); const f = 24, st = 92 / this.sun.shadow.mapSize.x;
    const t = this.sun.target.position.set(x + Math.sin(h) * f, 0, z - Math.cos(h) * f); t.x = Math.round(t.x / st / 8) * st * 8; t.z = Math.round(t.z / st / 8) * st * 8;
    this.sun.position.copy(t).addScaledVector(this.dir.copy(M.sun).applyAxisAngle(this.up, (this.map === 3 ? 0 : -h) + (garage ? (this.map === 2 ? 1.6 : 3) : 0)), 95);
  }

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    scene.fog = new THREE.Fog(MOODS[0].haze.getHex(), 90, 370); this.fog = scene.fog as THREE.Fog;
    this.hemi = new THREE.HemisphereLight(0xbfd0ea, 0x6b6258, 0.85); scene.add(this.hemi);
    const sun = (this.sun = new THREE.DirectionalLight(MOODS[0].light, MOODS[0].power)); sun.position.copy(MOODS[0].sun); scene.add(sun, sun.target);
    const sc = sun.shadow.camera; sc.left = -46; sc.right = 46; sc.top = 46; sc.bottom = -46; sc.near = 1; sc.far = 190; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05; sun.shadow.radius = 2;

    const map = roadTexture(), road = later(() => ({ map, normalMap: asphaltN(), normalScale: new THREE.Vector2(0.15, 0.15), roughnessMap: asphaltR(), roughness: 0.92, metalness: 0, envMapIntensity: 0.9 })), walk = { map: walkTexture(), roughness: 0.88, metalness: 0, envMapIntensity: 0.7 };
    // Материалы среднего и высокого качества создаются, только когда понадобятся: на слабом телефоне их карты рельефа заняли бы память зря
    this.grounds = [
      later(() => [extend(new THREE.MeshLambertMaterial({ map, color: PALE }), 'roadShade', roadShade), extend(new THREE.MeshLambertMaterial({ map: walk.map, color: 0xd2d8e0 }), 'walkShade', walkShade)]),
      later(() => [extend(new THREE.MeshStandardMaterial(road()), 'roadLite', roadLite), new THREE.MeshStandardMaterial({ ...walk, color: 0xd6d6d6 })]),
      later(() => [extend(new THREE.MeshStandardMaterial(road()), 'road', roadPatch), extend(new THREE.MeshStandardMaterial(walk), 'walk', walkPatch)])];
    this.ground = [...this.grounds[0](), new THREE.MeshLambertMaterial({ map: grassMap(), color: new THREE.Color(1.5, 1.8, 1.1) })];
    for (let i = 0; i < N; i++) this.chunks.push({ mesh: new THREE.Mesh(this.chunkGeo(), this.ground), idx: -999 }); this.floors.set(null, new Floor(this.group, this.chunks));

    // Дома: 6 вариантов, у каждого стена, витрины и карниз
    const st = shops(), glow = { emissive: 0xffd9a8, emissiveMap: st.map, emissiveIntensity: 0.3 }, shop = later(() => new THREE.MeshStandardMaterial({ map: st.map, roughnessMap: st.rough(), metalness: 0, envMapIntensity: 1.25, ...glow })), shopLow = new THREE.MeshLambertMaterial({ map: st.map, ...glow });
    const relief = [later(() => facadeMaps(false)), later(() => facadeMaps(true))];
    const V: [string, string, boolean, number, number, number][] = [['#7d5046', '#b9b0a1', true, 20, 18, 5], ['#a89c86', '#cbc3b2', false, 20, 27, 8], ['#747a80', '#a3aab0', false, 20, 44, 12], ['#94705a', '#beb29f', true, 20, 14, 4], ['#59626c', '#99a3ab', false, 20, 60, 16], ['#6e4540', '#b3a896', true, 20, 22, 6]];
    const trims = new THREE.MeshLambertMaterial({ vertexColors: true });
    V.forEach(([wall, trim, brick, w, h, floors], i) => {
      const dep = 14, box = new THREE.BoxGeometry(w, h - 4.4, dep).translate(0, 4.4 + (h - 4.4) / 2, 0);
      const uv = box.attributes.uv, nor = box.attributes.normal;
      for (let k = 0; k < uv.count; k++) { const top = Math.abs(nor.getY(k)) > 0.5, side = Math.abs(nor.getX(k)) > 0.5; if (top) uv.setXY(k, 0.02, 0.02); else uv.setXY(k, uv.getX(k) * (side ? 1 : 1.5), (uv.getY(k) * floors) / 4); }
      const trimG = [new THREE.BoxGeometry(w + 0.7, 0.9, dep + 1.2).translate(0, h + 0.2, 0), new THREE.BoxGeometry(w + 0.3, 0.4, dep + 0.7).translate(0, 4.5, 0),
        // Пояс, надстройки на крыше, козырьки над витринами
        new THREE.BoxGeometry(w + 0.35, 0.3, dep + 0.5).translate(0, 4.4 + (h - 4.4) * 0.5, 0), new THREE.BoxGeometry(4, 2.4, 4).translate(-w * 0.22, h + 1.6, -2), new THREE.CylinderGeometry(1.3, 1.3, 2.6, 10).translate(w * 0.25, h + 2.6, 1), new THREE.BoxGeometry(2.4, 1, 1.8).translate(w * 0.05, h + 1, 3.4),
        ].map((g) => paintGeo(g, new THREE.Color(trim).getHex())).concat(facadeExtras(w, h, dep, floors, brick, i));
      const maxN = N * 6;
      const add = (g: THREE.BufferGeometry, m: THREE.Material, kind = 'b' + i) => { const im = new THREE.InstancedMesh(g, m, maxN); im.frustumCulled = false; im.castShadow = im.receiveShadow = true; im.setColorAt(0, new THREE.Color(1, 1, 1)); this.group.add(im); this.inst.push({ kind, mesh: im }); return im; };
      const map = facade(wall, trim, brick, i + 20), low = new THREE.MeshLambertMaterial({ map }), std = later(() => extend(new THREE.MeshStandardMaterial({ map, ...relief[+brick](), metalness: 0, envMapIntensity: 1.05 }), 'wall', wallPatch));
      this.swap.push({ mesh: add(box, low), std, low }); add(mergeGeometries(trimG)!, trims);
      if (i < 3) { const base = new THREE.BoxGeometry(w, 4.4, dep).translate(0, 2.2, 0), bu = base.attributes.uv; for (let k = 0; k < bu.count; k++) bu.setX(k, bu.getX(k) * 0.5 + i * 0.25); this.swap.push({ mesh: add(base, shopLow, 'shop' + i), std: shop, low: shopLow }); }
    });
    // Дерево, фонарь, знак поворота
    const vc = new THREE.MeshLambertMaterial({ vertexColors: true });
    const { trunk, crown } = broadleaf(3, 1), W = woods(), cr = makeRng(31);
    const lamp = mergeGeometries([paintGeo(new THREE.CylinderGeometry(0.08, 0.13, 8, 6).translate(0, 4, 0), 0x59626c), paintGeo(new THREE.BoxGeometry(2.6, 0.1, 0.1).translate(-1.2, 7.95, 0), 0x59626c), paintGeo(new THREE.BoxGeometry(0.8, 0.12, 0.3).translate(-2.4, 7.88, 0), 0xf4f0dd)])!;
    const single = (kind: string, g: THREE.BufferGeometry, m: THREE.Material, n: number) => { const im = new THREE.InstancedMesh(g, m, n); im.frustumCulled = false; im.castShadow = kind !== 'pole'; im.receiveShadow = kind !== 'sign'; this.group.add(im); this.inst.push({ kind, mesh: im }); };
    { const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), crownShade(), 48); im.frustumCulled = false; this.group.add(im); this.inst.push({ kind: 'shade', mesh: im }); }
    single('tree', trunk, W.bark, N * 8); single('tree', crown, W.leaf, N * 8);
    const hedge: THREE.BufferGeometry[] = []; for (let i = 0; i < 26; i++) { const g = new THREE.PlaneGeometry(0.85, 0.85).rotateX(cr() * 3).rotateY(cr() * 6).translate((i / 25 - 0.5) * 2.3, 0.68 + cr() * 0.35, (cr() - 0.5) * 0.4), c = new Float32Array(12), n = g.attributes.normal; for (let v = 0; v < 4; v++) { const k = 0.35 + 0.8 * Math.max(0, Math.min(1, g.attributes.position.getY(v) - 0.3)), u = g.attributes.uv; u.setXY(v, u.getX(v) * 0.5, 0.5 + u.getY(v) * 0.5); c.set([k, k, k], v * 3); n.setXYZ(v, 0, 0.85, 0.5); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); hedge.push(g); }
    single('hedge', mergeGeometries(hedge)!, W.leaf, 60);
    // Скамейки и урны вдоль тротуара
    single('bench', mergeGeometries([paintGeo(new THREE.BoxGeometry(0.5, 0.07, 1.8).translate(0, 0.48, 0), 0x8a5a34), paintGeo(new THREE.BoxGeometry(0.07, 0.42, 1.8).translate(0.25, 0.78, 0), 0x8a5a34), ...[-0.7, 0.7].map((z) => paintGeo(new THREE.BoxGeometry(0.45, 0.45, 0.07).translate(0, 0.23, z), 0x2c3036)), paintGeo(new THREE.CylinderGeometry(0.26, 0.22, 0.85, 9).translate(0, 0.43, 1.7), 0x2f4a3c)])!, vc, N * 2); single('lamp', lamp, vc, N * 4);
    const arrow = canvas(128, 128, (c) => { c.fillStyle = '#15171c'; c.fillRect(0, 0, 128, 128); c.fillStyle = '#ffc928'; c.beginPath(); for (const p of [[30, 14], [66, 14], [104, 64], [66, 114], [30, 114], [68, 64]]) c.lineTo(p[0], p[1]); c.fill(); }, false);
    single('sign', new THREE.PlaneGeometry(1.7, 1.7).translate(0, 1.75, 0), new THREE.MeshBasicMaterial({ map: arrow, side: THREE.DoubleSide }), N * 5);
    const pole = new THREE.CylinderGeometry(0.05, 0.05, 1.2, 5).translate(0, 0.5, 0); single('pole', pole, new THREE.MeshLambertMaterial({ color: 0x777d85 }), N * 5);
    for (const p of props()) { const im = new THREE.InstancedMesh(p.geo, p.mat, p.n); im.frustumCulled = false; im.castShadow = !!p.shadow; im.receiveShadow = !(p.mat as THREE.MeshBasicMaterial).isMeshBasicMaterial; if (p.tint) im.setColorAt(0, new THREE.Color(1, 1, 1)); this.group.add(im); this.inst.push({ kind: p.kind, mesh: im }); }
    this.life = new Life(this.group);
    ready(this.inst); this.makeLand = (map) => { const shared = this.inst.filter((i) => /^(sign|pole|ad.|shade)$/.test(i.kind)); return map === 3 ? new Drift(this.group, { trunk, crown }) : map === 2 ? new Mountain(this.group, N + 3, shared) : new Country(this.group, N, { trunk, crown }, shared); };
  }

  setRoad(road: Road, seed: number) { this.road = road; this.seed = seed; this.first = -99; this.slots.clear(); this.chunks.forEach((c) => (c.idx = -999)); for (const l of this.lands) l?.set(seed); this.life.reset(); }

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
      World.P.forEach(([d, y, tu], i) => { const k = r * M + i; p.setXYZ(k, f.x + c * d - ox, y, f.z + sn * d - oz); n.setXYZ(k, 0, 1, 0); u.setXY(k, (i > 7 && i < 12 ? 8 : 0) + tu * (Math.abs(d) >= 7 && i !== 6 && i !== 7 ? (i > 1 && i < 12 ? 0.5 : 2) : 1), i === 6 || i === 7 ? s / 12 : i > 1 && i < 12 ? s / 8 : s / 3); });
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
  /** back — какая доля построенного стоит позади машины, 0…1: в фоторежиме и в гараже камера смотрит и назад */
  update(s: number, back = 0) {
    const land = this.land, chunks = land?.chunks ?? this.chunks, inst = land?.inst ?? this.inst, n = chunks.length, count = this.count + n - N; // на серпантине куски длиннее видны поперёк, их больше
    const mid = Math.floor(s / CH) - 1, first = mid - Math.round(back * (count - 3)); if (first === this.first) return;
    this.first = first; const near = (i: number) => i < mid + this.near && i > mid - this.near;
    const fresh: number[] = []; for (let i = first; i < first + n; i++) { const k = ((i % n) + n) % n, c = chunks[k]; if (c.idx !== i) { c.idx = i; fresh.push(k); if (land) land.fill(c.mesh, i, this.road); else this.fill(c.mesh, i); } } this.floors.get(land ?? null)?.sync(fresh);
    for (const k of this.slots.keys()) if (k < first || k >= first + n) this.slots.delete(k);
    const cnt: Record<string, number> = {}, m = new THREE.Matrix4(), q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color(), by = new Map<string, THREE.InstancedMesh[]>(); for (const i of inst) { const l = by.get(i.kind); if (l) l.push(i.mesh); else by.set(i.kind, [i.mesh]); }
    const put = (kind: string, s0: number, d: number, ry: number, sc: number, tint?: number, y = 0, to?: number) => {
      const f = this.road.at(s0, this.f), n = (cnt[kind] = (cnt[kind] ?? -1) + 1);
      P.set(f.x + Math.cos(f.h) * d, 0.1 + y, f.z + Math.sin(f.h) * d); if (s0 < 0) P.z = -s0; q.setFromAxisAngle(up, -f.h + ry); S.setScalar(sc);
      if (to !== undefined) { const e = this.road.at(to, this.f), x = e.x + Math.cos(e.h) * d - P.x, z = e.z + Math.sin(e.h) * d - P.z; q.setFromAxisAngle(up, Math.atan2(x, z)); S.z = Math.hypot(x, z); }
      m.compose(P, q, S); const set = (kind: string, n: number) => { for (const i of by.get(kind) ?? []) if (n < i.instanceMatrix.count) { i.setMatrixAt(n, m); if (tint !== undefined && i.instanceColor) i.setColorAt(n, col.set(tint)); } }; set(kind, n);
      if (this.q < 1 && y === 0 && /^(tree|birch|pine)$/.test(kind)) { // тень кроны: ложится туда же, куда легла бы настоящая
        const u = MOODS[this.map].sun, a = -u.x / u.y, b = u.z / u.y, D = d + a * 4.4 * sc, w = kind === 'tree' ? 4.6 * sc : 3.2 * sc; if (this.map ? Math.abs(D) < 9 : d < 0) { const F = Math.cos(f.h), G = Math.sin(f.h), k = 4.4 * sc; P.set(f.x + F * (d + a * k) + G * b * k, this.map ? 0.03 : 0.18, f.z + G * (d + a * k) - F * b * k); q.setFromAxisAngle(up, Math.atan2(F * a + G * b, G * a - F * b)); S.set(w, 1, w + Math.hypot(a, b) * 3.4 * sc); m.compose(P, q, S); set('shade', (cnt.shade = (cnt.shade ?? -1) + 1)); }
      }
      const also = ALSO[kind]; if (also) set(also, (cnt[also] = (cnt[also] ?? -1) + 1));
    };
    for (let i = first; i < first + count; i++) {
      if (!this.slots.has(i)) this.slots.set(i, land ? land.plan(i) : this.plan(i));
      for (const o of this.slots.get(i)!) if (!o.near || near(i)) put(near(i) ? o.kind : FAR[this.map][o.kind] ?? o.kind, o.s, o.d, o.ry, o.sc, o.tint, o.y, o.to);
      for (let k = 0; k < 4; k++) { const ss = (i + k / 4) * CH, c = this.road.at(ss, this.f).k; if (Math.abs(c) > 0.0022 && (land || !(this.cross(i) && k < 2))) { put('sign', ss, -Math.sign(c) * 8.4, c > 0 ? 0 : Math.PI, 1); put('pole', ss, -Math.sign(c) * 8.4, 0, 1); } }
    }
    for (const { kind, mesh } of inst) { const c = (mesh.count = Math.min((cnt[kind] ?? -1) + 1, mesh.instanceMatrix.count)); mesh.visible = c > 0; if (c) for (const a of [mesh.instanceMatrix, mesh.instanceColor]) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, c * a.itemSize); a.needsUpdate = true; } }
  }
}
