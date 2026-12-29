import * as THREE from 'three';
import { shrink, slant } from './tier.ts';

// Фотографии земли, коры и листвы: public/tex, источники — в CREDITS (config.ts)
const loader = new THREE.TextureLoader(), cache = new Map<string, THREE.Texture>(), wait: Promise<void>[] = [];

/** Картинка появится позже, старт игры её дожидается. Не загрузилась — ровный цвет flat, играть можно и так */
export function photo(name: string, flat = '#55593f', srgb = true) {
  let t = cache.get(name); if (t) return t;
  let done = () => { /* ниже */ }; wait.push(new Promise((r) => { done = r; }));
  const sky = /clouds|peaks|hills/.test(name); // небо снимают в отражения один раз, поэтому его картинки не уменьшаются
  t = loader.load(`./tex/${name}.webp`, (q) => { if (!sky) shrink(q); done(); }, undefined, () => { const c = document.createElement('canvas'); c.width = c.height = 4; const x = c.getContext('2d')!; x.fillStyle = flat; x.fillRect(0, 0, 4, 4); t!.image = c; t!.needsUpdate = true; done(); });
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; if (name === 'tuft') t.wrapT = THREE.ClampToEdgeWrapping; /* иначе над травой видна линия от её же корней */ slant(t, name === 'grass' ? 4 : name === 'meadow' ? 1 : 2, 1); if (sky) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.wrapT = THREE.ClampToEdgeWrapping; } cache.set(name, t); return t;
}
export const photosReady = () => Promise.all(wait);
/** Картинки неба нужны раньше прочих: до того, как небо снимут в отражения. Звать до создания мира */
export const skyReady = () => { for (const n of ['clouds', 'peaks', 'hills']) photo(n, 'rgba(0,0,0,0)', false); return photosReady(); };
