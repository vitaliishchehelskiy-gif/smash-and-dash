import * as THREE from 'three';
import { bare } from './air.ts';
// Подсветка днища: четыре трубки по периметру. Один и тот же расчёт света идёт на асфальт, пороги, бамперы и колёса, поэтому всё сходится.
const U = { uNc: { value: new THREE.Color(0, 0, 0) }, uNi: { value: new THREE.Matrix4() }, /** полуширина и полудлина рамки из трубок */ uNr: { value: new THREE.Vector2(0.8, 1.9) }, /** радуга: сдвиг по кругу, −1 — один цвет */ uNt: { value: -1 } };
/** nGlow(p) — сколько света падает на дорогу в точке p, в осях машины. Для отрезка-лампы интеграл берётся точно, поэтому спад мягкий, без границ */
const LIGHT = `uniform vec3 uNc; uniform mat4 uNi; uniform vec2 uNr; uniform float uNt;
  vec3 nCol(vec2 p) { if (uNt < 0.) return uNc; vec3 c = .5 + .5 * cos(6.2832 * (atan(p.x, p.y * .5) / 6.2832 + uNt - vec3(0., .333, .667))); return uNc * c * c / (.3 + .7 * max(c.r, max(c.g, c.b))); }
  float nLine(float d, float t, float hl, float h) { float D = d * d + h * h, a = hl - t, b = hl + t; return h / D * (a / sqrt(D + a * a) + b / sqrt(D + b * b)); }
  float nRing(vec2 p, float h) { return nLine(p.x - uNr.x, p.y, uNr.y * .78, h) + nLine(p.x + uNr.x, p.y, uNr.y * .78, h) + .8 * (nLine(p.y - uNr.y, p.x, uNr.x * .72, h) + nLine(p.y + uNr.y, p.x, uNr.x * .72, h)); }
  float nGlow(vec2 p) { return nRing(p, .13) * .05 + nRing(p, .3) * .022; }
`;
const REACH = 1.3;

export class Neon {
  mesh: THREE.Mesh;
  constructor(w: number, l: number) {
    U.uNr.value.set(w / 2 - 0.1, l / 2 - 0.3);
    const m = new THREE.ShaderMaterial({
      uniforms: { ...U, uSize: { value: new THREE.Vector2(w / 2 + REACH, l / 2 + REACH) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3,
      vertexShader: 'varying vec3 vL, vC, vW; uniform mat4 uNi; void main() { vL = position; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vC = (uNi * vec4(cameraPosition, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec3 vL, vC, vW; uniform vec2 uSize; ${LIGHT}
        float hs(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hs(i), hs(i + vec2(1, 0)), f.x), mix(hs(i + vec2(0, 1)), hs(i + vec2(1)), f.x), f.y); }
        // Отблеск трубки в асфальте: насколько близко к ней проходит отражённый взгляд
        float streak(vec2 to, vec2 r, float t, float hl) { float n = max(length(r), .02), d = abs(to.x * r.y - to.y * r.x) / n; return .02 / (.02 + d * d) * smoothstep(hl + .9, hl - .6, abs(t)); }
        void main() {
          vec2 p = vL.xz, e = smoothstep(vec2(1.), vec2(.35), max(abs(p) - uSize + ${REACH.toFixed(1)}, 0.) / ${REACH.toFixed(1)}); float g = nGlow(p) * e.x * e.y;
          float fw = max(fwidth(vW.x), fwidth(vW.z)), grain = mix(1., .62 + .76 * ns(vW.xz * 85.), 1. - smoothstep(.004, .02, fw)) * (.86 + .28 * ns(vW.xz * 2.3)); // зерно асфальта
          vec3 v = normalize(vL - vC), r = vec3(v.x, -v.y, v.z); float fr = .05 + .6 * pow(1. - clamp(r.y, 0., 1.), 4.);
          float s = streak(vec2(uNr.x - p.x, .16), r.xy, p.y, uNr.y * .78) + streak(vec2(-uNr.x - p.x, .16), r.xy, p.y, uNr.y * .78) + streak(vec2(uNr.y - p.y, .16), r.zy, p.x, uNr.x * .72) + streak(vec2(-uNr.y - p.y, .16), r.zy, p.x, uNr.x * .72);
          float k = g * grain + s * fr * .35 * e.x * e.y * grain; vec3 nc = nCol(p), c = nc * k; c += dot(nc, vec3(.33)) * .1 * max(0., k - 1.2); // у самой трубки свет почти белый
          #ifdef TONE_MAPPING
          c = c * c / (c + .55) * .62; // без пост-обработки цвета складываются уже после гаммы: слабый свет надо гасить, иначе пятно плоское
          #endif
          gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w + REACH * 2, l + REACH * 2).rotateX(-Math.PI / 2), m); this.mesh.position.y = 0.03; this.mesh.renderOrder = 2;
  }
  /** Цвета выравниваются по яркости: иначе зелёный слепит, а синий еле виден */
  color(r: number, g: number, b: number) { const m = Math.min(r, g, b) * 0.6; r -= m; g -= m; b -= m; const k = 1.35 * (0.33 / Math.max(0.05, r * 0.21 + g * 0.72 + b * 0.07)) ** 0.42; U.uNc.value.setRGB(r * k, g * k, b * k); U.uNt.value = -1; }
  rainbow(t = performance.now()) { U.uNc.value.setRGB(1.45, 1.1, 1.65); U.uNt.value = (t / 3500) % 1; }
  update(root: THREE.Object3D) { root.updateWorldMatrix(true, false); U.uNi.value.copy(root.matrixWorld).invert(); }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); U.uNc.value.setRGB(0, 0, 0); }
}

const done = new WeakSet<THREE.Material>(), kept = new WeakSet<THREE.Material>();
/** Обычный материал: без своих вставок в шейдер или только со светом подсветки */
export const simple = (m: THREE.Material) => bare(m) || kept.has(m);
/** Кузов и колёса ловят свет: мягкий от дороги снизу и отражение светящегося асфальта в лаке */
export function catchNeon(root: THREE.Object3D) {
  root.traverse((o) => {
    const list = (o as THREE.Mesh).isMesh ? [(o as THREE.Mesh).material].flat() : [];
    for (const m of list) {
      if (done.has(m) || !((m as THREE.MeshStandardMaterial).isMeshStandardMaterial) || m.name === 'interior' || m.name === 'glass') continue; done.add(m); if (bare(m)) kept.add(m);
      const base = m.onBeforeCompile, key = m.customProgramCacheKey();
      m.onBeforeCompile = (s, r) => {
        base.call(m, s, r); Object.assign(s.uniforms, U);
        s.vertexShader = 'varying vec3 vNp;\nuniform mat4 uNi;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvNp = (uNi * modelMatrix * vec4(transformed, 1.)).xyz;');
        s.fragmentShader = 'varying vec3 vNp;\n' + LIGHT + s.fragmentShader.replace('#include <opaque_fragment>', `if (uNc.r + uNc.g + uNc.b > 0.) {
          vec3 nN = normalize(mat3(uNi) * inverseTransformDirection(normal, viewMatrix)), nV = normalize(mat3(uNi) * inverseTransformDirection(normalize(vViewPosition), viewMatrix)), nR = reflect(-nV, nN); float nY = max(vNp.y, .02);
          float nE = nGlow(vNp.xz + nN.xz * nY * .8) * (.5 - .5 * nN.y) * exp(-nY * 3.2) * 1.5;
          float nF = (.04 + .5 * pow(1. - saturate(dot(nN, nV)), 4.)) * (1. - roughnessFactor * .5), nS = nR.y < -.03 ? nGlow(vNp.xz - nR.xz * nY / nR.y) * nF * smoothstep(-.03, -.2, nR.y) * smoothstep(1.05, .45, nY) : 0.;
          outgoingLight += nCol(vNp.xz) * (nE * (diffuseColor.rgb + .035) + nS); }
          #include <opaque_fragment>`);
      };
      m.customProgramCacheKey = () => key + '|neon'; m.needsUpdate = true;
    }
  });
}
