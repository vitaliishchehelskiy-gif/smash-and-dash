import type { Glow } from './lamps.ts';
import * as THREE from 'three';
import { tier } from './tier.ts';

interface P { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; grow: number; g: number; r: number; gr: number; b: number; a: number; rot?: number; spin?: number; kind?: number }
const SMOKE_VS = `attribute vec4 c; attribute float s; attribute vec3 q; varying vec4 v; varying vec3 k; varying vec3 vp; varying vec2 wy; uniform float h;
  void main(){ v=c; k=q; vec4 p=modelViewMatrix*vec4(position,1.); vp=p.xyz; gl_Position=projectionMatrix*p;
    float px=min(s*h*projectionMatrix[1][1]*.5/max(-p.z,.1), 900.); gl_PointSize=px; wy=vec2(position.y, px*max(-p.z,.1)/(h*projectionMatrix[1][1]*.5)*viewMatrix[1][1]);
    v.a*=q.y>3.5 ? smoothstep(.3,1.6,-p.z) : smoothstep(1.,4.5,-p.z); }`; // kind 4–7 — дым поломки, он обязан быть виден; у самой камеры дым тает, а не закрывает экран
/** Дым: клочья из текстуры плотности, тают с возрастом, свет сверху, у асфальта и поверх своей машины реже */
const SMOKE_FS = `varying vec4 v; varying vec3 k; varying vec3 vp; varying vec2 wy; uniform sampler2D puff; uniform mat4 car; uniform vec3 half3; uniform float keep;
  void main(){ vec2 o=gl_PointCoord-.5; float r2=dot(o,o)*4.; if(r2>1.) discard;
    float c=cos(k.x), s=sin(k.x); mat2 m=mat2(c,-s,s,c); vec2 u=clamp(m*o+.5,.01,.99); vec4 t=texture2D(puff,(u+vec2(mod(k.y,2.),floor(mod(k.y,4.)/2.)))*.5);
    float a=smoothstep(k.z*.55, k.z*.55+.6, t.a)*(1.-r2)*v.a;
    a*=smoothstep(0.,.45,wy.x-o.y*wy.y);
    // Луч через эту точку проходит сквозь машину — дым перед ней прозрачнее, цвет кузова видно
    if(keep<1.){ vec3 e=(car*vec4(0.,0.,0.,1.)).xyz/half3, d=normalize((car*vec4(vp.xy+vec2(o.x,-o.y)*wy.y,vp.z,0.)).xyz/half3); float n=length(e-d*dot(e,d)), front=1.-smoothstep(.4,1.6,dot((car*vec4(vp,1.)).xyz/half3-e,d)-length(e)); a*=mix(1.,mix(k.y>3.5?max(keep,.45):keep,1.,smoothstep(.85,1.6,n)),front); }
    vec2 g=(t.rg*2.-1.)*m; float lit=clamp(.62-g.y*.55+g.x*.2-o.y*.35,0.,1.);
    vec3 col=v.rgb;
    #ifdef TONE_MAPPING
    a=1.-pow(1.-min(a,1.),1.5); col*=1.3; // без пост-обработки смешивание идёт после гаммы, и дым выходит бледнее
    #endif
    gl_FragColor=vec4(col*mix(vec3(.5,.54,.62),vec3(1.08,1.05,1.),lit),a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
/** Частицы одним вызовом отрисовки. add=true — светящиеся (искры, фары). */
class Points {
  private list: P[] = []; private n: number; private geo = new THREE.BufferGeometry(); points: THREE.Points; mat: THREE.ShaderMaterial; private pos: Float32Array; private col: Float32Array; private siz: Float32Array; private ext: Float32Array;
  constructor(scene: THREE.Scene, n: number, add: boolean) {
    this.n = n; this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 4); this.siz = new Float32Array(n); this.ext = new Float32Array(n * 3);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); this.geo.setAttribute('c', new THREE.BufferAttribute(this.col, 4)); this.geo.setAttribute('s', new THREE.BufferAttribute(this.siz, 1)); this.geo.setAttribute('q', new THREE.BufferAttribute(this.ext, 3));
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { h: { value: 800 }, ...(add ? {} : { puff: { value: puffTexture() }, car: { value: new THREE.Matrix4() }, half3: { value: new THREE.Vector3(1, 0.7, 2.3) }, keep: { value: 1 } }) },
      vertexShader: add ? 'attribute vec4 c; attribute float s; attribute vec3 q; varying vec4 v; uniform float h; void main(){ v=c; vec4 p=modelViewMatrix*vec4(position,1.); gl_PointSize=min(s*h*projectionMatrix[1][1]*.5/max(-p.z,.1), 700.); p.xyz*=max(.5,1.-q.x/length(p.xyz)); gl_Position=projectionMatrix*p; }' : SMOKE_VS,
      fragmentShader: add ? 'varying vec4 v; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,0.,d); gl_FragColor=vec4(v.rgb*1.6, v.a*a*a); }' : SMOKE_FS });
    this.points = new THREE.Points(this.geo, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 5; scene.add(this.points);
  }
  emit(p: P) { if (this.list.length >= this.n) this.list.shift(); this.list.push(p); }
  clear() { this.list.length = 0; }
  update(dt: number, statics: Glow[] = []) {
    this.list = this.list.filter((p) => (p.life -= dt) > 0);
    let i = 0;
    for (const s of statics) { if (i >= this.n) break; this.pos.set([s.x, s.y, s.z], i * 3); this.col.set([s.r, s.g, s.b, s.a], i * 4); this.ext[i * 3] = s.pull ?? 0; this.siz[i++] = s.size; }
    for (const p of this.list) {
      if (i >= this.n) break;
      let a = Math.min(1, (p.life / p.max) * 1.6);
      if (p.kind !== undefined) { // дым: воздух тормозит клуб, он крутится, расползается и редеет
        const q = 1 - p.life / p.max, k = Math.exp(-dt * (p.kind > 3 ? 0.4 : 1.5)); p.vx *= k; p.vz *= k; p.vy *= Math.exp(-dt * 0.7); p.rot! += p.spin! * dt; p.grow *= Math.exp(-dt * 0.9);
        a = Math.min(1, q * 9) * (1 - q) ** 1.4; this.ext.set([p.rot!, p.kind, q], i * 3);
      }
      p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < 0.05 && p.g) { p.y = 0.05; p.vy *= -0.4; } p.size += p.grow * dt;
      this.pos.set([p.x, p.y, p.z], i * 3); this.col.set([p.r, p.gr, p.b, p.a * a], i * 4); this.siz[i++] = p.size;
    }
    this.points.visible = i > 0; this.geo.setDrawRange(0, i); if (i) for (const k of ['position', 'c', 's', 'q']) { const a = this.geo.attributes[k] as THREE.BufferAttribute; a.clearUpdateRanges(); a.addUpdateRange(0, i * a.itemSize); a.needsUpdate = true; } // на видеокарту уходят только живые частицы
  }
}
/** Четыре разных клуба: плотность в альфе, наклон поверхности для света в r и g */
function puffTexture() {
  const N = 256, H = N / 2, D = new Float32Array(N * N), out = new Uint8Array(N * N * 4), rnd = new Float32Array(4096).map(() => Math.random());
  const val = (x: number, y: number, o: number) => { const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, u = fx * fx * (3 - 2 * fx), w = fy * fy * (3 - 2 * fy), g = (a: number, b: number) => rnd[(a * 57 + b * 131 + o * 977) & 4095]; return (g(X, Y) * (1 - u) + g(X + 1, Y) * u) * (1 - w) + (g(X, Y + 1) * (1 - u) + g(X + 1, Y + 1) * u) * w; };
  const fbm = (x: number, y: number, o: number) => { let s = 0, a = 0.5; for (let i = 0; i < 5; i++) { s += a * val(x, y, o + i); x *= 2.03; y *= 2.03; a *= 0.52; } return s; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const id = (x >= H ? 1 : 0) + (y >= H ? 2 : 0), px = (x % H) / H, py = (y % H) / H, o = id * 13, wx = fbm(px * 3 + 9, py * 3, o + 5), wy = fbm(px * 3, py * 3 + 7, o + 7);
    const n = fbm(px * 3.4 + wx * 1.7, py * 3.4 + wy * 1.7, o), r = Math.hypot(px - 0.5, py - 0.5) * 2; D[y * N + x] = Math.max(0, Math.min(1, (n - 0.27) * 2.1 + 0.42 - r * r * 1.05)) * Math.max(0, 1 - r ** 4);
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const d = (a: number, b: number) => D[Math.max(0, Math.min(N - 1, b)) * N + Math.max(0, Math.min(N - 1, a))], i = (y * N + x) * 4, g = (v: number) => Math.max(0, Math.min(255, 127.5 - v * 900)); out[i] = g(d(x + 2, y) - d(x - 2, y)); out[i + 1] = g(d(x, y + 2) - d(x, y - 2)); out[i + 3] = D[y * N + x] * 255; }
  const t = new THREE.DataTexture(out, N, N); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
const R = () => Math.random() - 0.5, v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), M = new THREE.Matrix4();

export class Fx {
  smokeP: Points; glow: Points; lines: THREE.LineSegments; private skid: THREE.Mesh; private si = 0; private last: THREE.Vector3[][] = [[], [], [], []]; private lp: Float32Array; private static SK = 700;
  glows: Glow[] = [];
  constructor(scene: THREE.Scene, camera: THREE.Camera) {
    this.smokeP = new Points(scene, 700, false); this.glow = new Points(scene, 700, true);
    const n = 70; this.lp = new Float32Array(n * 6); for (let i = 0; i < n; i++) this.reset(i, -Math.random() * 40);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.lp, 3));
    this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xe8f6ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); this.lines.frustumCulled = false; camera.add(this.lines);
    const sg = new THREE.BufferGeometry(), N = Fx.SK, idx: number[] = []; sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 12), 3)); for (let i = 0; i < N; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2); sg.setIndex(idx);
    this.skid = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: 0x0c0d10, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 })); this.skid.frustumCulled = false; this.skid.visible = false; scene.add(this.skid);
  }
  private reset(i: number, z: number) { const a = Math.random() * Math.PI * 2, r = 2.6 + Math.random() * 5; this.lp.set([Math.cos(a) * r, Math.sin(a) * r * 0.7 + 0.6, z, Math.cos(a) * r, Math.sin(a) * r * 0.7 + 0.6, z - 3], i * 6); }
  height(h: number) { this.smokeP.mat.uniforms.h.value = this.glow.mat.uniforms.h.value = h; }
  /** Своя машина: перед ней дым реже. keep=1 — вид из салона, прятать нечего */
  car(root: THREE.Object3D, cam: THREE.Camera, half: readonly number[], inside: boolean, post: boolean) { const m = this.smokeP.mat, u = m.uniforms; /* с пост-обработкой прозрачность дыма остаётся в альфе кадра: по ней гасятся тени под дымом */ m.blending = post ? THREE.CustomBlending : THREE.NormalBlending; m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor; u.keep.value = inside ? 1 : 0.05; cam.updateMatrixWorld(); u.car.value.copy(root.matrixWorld).invert().multiply(cam.matrixWorld); /* центр машины — на середине её высоты */ u.car.value.premultiply(M.makeTranslation(0, -0.65, 0)); u.half3.value.set(half[0], 0.7, half[1]); }
  private puff(p: THREE.Vector3, v: THREE.Vector3, o: { sp: number; vy: number; life: number; size: number; grow: number; c: [number, number, number]; a: number; dark?: boolean }) { if (tier.q < 1) { if (Math.random() < 0.5) return; o.size *= 1.2; o.a = Math.min(0.7, o.a * 1.45); } /* на низкой графике клубов вдвое меньше, но они плотнее */ this.smokeP.emit({ x: p.x, y: p.y, z: p.z, vx: v.x + R() * o.sp, vy: o.vy, vz: v.z + R() * o.sp, life: o.life, max: o.life, size: o.size, grow: o.grow, g: 0, r: o.c[0], gr: o.c[1], b: o.c[2], a: o.a, rot: Math.random() * 6.28, spin: R() * 1.8, kind: Math.floor(Math.random() * 4) + (o.dark ? 4 : 0) }); }
  smoke(p: THREE.Vector3, v: THREE.Vector3, dark = false, size = 0.7) { const c = dark ? 0.05 + Math.random() * 0.05 : 0.7; this.puff(v3.copy(p).add(v4.set(R() * 0.3, 0, R() * 0.3)), v, { sp: 1.6, vy: 1.1 + Math.random(), life: 1.1 + Math.random() * 0.5, size, grow: 2.6, c: [c, c, c * 1.05], a: dark ? 0.5 : 0.25, dark }); }
  /** Дым из-под шин: клочья стелются у колеса, расползаются и тают позади машины */
  tyre(p: THREE.Vector3, v: THREE.Vector3, k: number, tint?: [number, number, number]) { const c = 0.72 + Math.random() * 0.12, l = 0.8 + Math.random() * 0.8, b = -Math.random() * 0.14; v3.set(p.x + R() * 0.3 + v.x * b, p.y + 0.1 + Math.random() * 0.15, p.z + R() * 0.3 + v.z * b);
    this.puff(v3, v, { sp: 2.4, vy: 0.25 + Math.random() * 0.6, life: l, size: 0.7 + Math.random() * 0.5, grow: 3.2, c: tint ? [c * (0.08 + tint[0] * 0.95), c * (0.08 + tint[1] * 0.95), c * (0.08 + tint[2] * 0.95)] : [c, c, c], a: 0.22 + 0.2 * k }); }
  sparks(p: THREE.Vector3, v: THREE.Vector3, n: number) { for (let i = 0; i < n; i++) { const l = 0.3 + Math.random() * 0.5; this.glow.emit({ x: p.x, y: p.y, z: p.z, vx: v.x * 0.8 + R() * 11, vy: 1 + Math.random() * 6, vz: v.z * 0.8 + R() * 11, life: l, max: l, size: 0.09 + Math.random() * 0.1, grow: 0, g: 14, r: 1, gr: 0.65 + Math.random() * 0.3, b: 0.25, a: 1 }); } }
  /** Осколки фары */
  shards(p: THREE.Vector3, v: THREE.Vector3, red: boolean) { for (let i = 0; i < 22; i++) { const l = 0.45 + Math.random() * 0.6; this.glow.emit({ x: p.x, y: p.y, z: p.z, vx: v.x * 0.85 + R() * 6, vy: 0.6 + Math.random() * 3.6, vz: v.z * 0.85 + R() * 6, life: l, max: l, size: 0.035 + Math.random() * 0.05, grow: 0, g: 11, r: 0.9, gr: red ? 0.15 : 0.95, b: red ? 0.1 : 1, a: 0.85 }); } }
  /** Следы шин: i — номер колеса, on=false разрывает след */
  mark(i: number, p: THREE.Vector3, right: THREE.Vector3, on: boolean) {
    const L = this.last[i]; if (!on) { L.length = 0; return; }
    const a = p.clone().addScaledVector(right, -0.13), b = p.clone().addScaledVector(right, 0.13); a.y = b.y = 0.018;
    if (L.length) { if (L[0].distanceToSquared(a) < 0.25) return; const at = this.skid.geometry.attributes.position as THREE.BufferAttribute; [L[0], L[1], a, b].forEach((q, k) => at.setXYZ(this.si * 4 + k, q.x, q.y, q.z)); at.addUpdateRange(this.si * 12, 12); at.needsUpdate = true; this.skid.visible = true; this.si = (this.si + 1) % Fx.SK; }
    L[0] = a; L[1] = b;
  }
  clear() { this.smokeP.clear(); this.glow.clear(); const a = this.skid.geometry.attributes.position as THREE.BufferAttribute; (a.array as Float32Array).fill(0); a.clearUpdateRanges(); a.needsUpdate = true; this.skid.visible = false; this.last = [[], [], [], []]; }
  update(dt: number, power: number, speed: number, glowOn: boolean) {
    this.smokeP.update(dt); this.glow.update(dt, glowOn ? this.glows : []);
    const m = this.lines.material as THREE.LineBasicMaterial; m.opacity += (power * 0.6 - m.opacity) * Math.min(1, dt * 8); this.lines.visible = m.opacity > 0.01;
    if (this.lines.visible) { for (let i = 0; i < this.lp.length / 6; i++) { const z = this.lp[i * 6 + 2] + speed * dt * 0.9; if (z > 0) this.reset(i, -36 - Math.random() * 10); else { this.lp[i * 6 + 2] = z; this.lp[i * 6 + 5] = z - 1.5 - speed * 0.05; } } this.lines.geometry.attributes.position.needsUpdate = true; }
  }
}
