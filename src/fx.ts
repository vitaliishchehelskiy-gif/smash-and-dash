import * as THREE from 'three';

interface P { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; grow: number; g: number; r: number; gr: number; b: number; a: number }
/** Частицы одним вызовом отрисовки. add=true — светящиеся (искры, фары). */
class Points {
  private list: P[] = []; private n: number; private geo = new THREE.BufferGeometry(); points: THREE.Points; mat: THREE.ShaderMaterial; private pos: Float32Array; private col: Float32Array; private siz: Float32Array;
  constructor(scene: THREE.Scene, n: number, add: boolean) {
    this.n = n; this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 4); this.siz = new Float32Array(n);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); this.geo.setAttribute('c', new THREE.BufferAttribute(this.col, 4)); this.geo.setAttribute('s', new THREE.BufferAttribute(this.siz, 1));
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { h: { value: 800 }, puff: { value: add ? null : puffTexture() } },
      vertexShader: 'attribute vec4 c; attribute float s; varying vec4 v; varying float a; uniform float h; void main(){ v=c; a=c.r*41.+float(gl_VertexID%7)*.9; vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_PointSize=min(s*h*projectionMatrix[1][1]*.5/max(-p.z,.1), 700.); }',
      fragmentShader: add ? 'varying vec4 v; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,0.,d); gl_FragColor=vec4(v.rgb*1.6, v.a*a*a); }'
        : 'varying vec4 v; varying float a; uniform sampler2D puff; void main(){ vec2 p=gl_PointCoord-.5; float c=cos(a), s=sin(a); vec4 t=texture2D(puff, mat2(c,-s,s,c)*p+.5); float lit=.8+.28*clamp(p.x-p.y+.3,0.,1.); gl_FragColor=vec4(v.rgb*t.r*lit, v.a*t.a); }' });
    this.points = new THREE.Points(this.geo, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 5; scene.add(this.points);
  }
  emit(p: P) { if (this.list.length >= this.n) this.list.shift(); this.list.push(p); }
  clear() { this.list.length = 0; }
  update(dt: number, statics: { x: number; y: number; z: number; size: number; r: number; g: number; b: number; a: number }[] = []) {
    this.list = this.list.filter((p) => (p.life -= dt) > 0);
    let i = 0;
    for (const s of statics) { if (i >= this.n) break; this.pos.set([s.x, s.y, s.z], i * 3); this.col.set([s.r, s.g, s.b, s.a], i * 4); this.siz[i++] = s.size; }
    for (const p of this.list) {
      if (i >= this.n) break;
      p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < 0.05 && p.g) { p.y = 0.05; p.vy *= -0.4; } p.size += p.grow * dt;
      this.pos.set([p.x, p.y, p.z], i * 3); this.col.set([p.r, p.gr, p.b, p.a * Math.min(1, (p.life / p.max) * 1.6)], i * 4); this.siz[i++] = p.size;
    }
    this.geo.setDrawRange(0, i); for (const k of ['position', 'c', 's']) this.geo.attributes[k].needsUpdate = true;
  }
}
/** Клуб дыма: рваный край, темнее в глубине */
function puffTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!;
  for (let i = 0; i < 70; i++) { const a = Math.random() * 6.283, q = Math.sqrt(Math.random()) * 34, px = 64 + Math.cos(a) * q, py = 64 + Math.sin(a) * q, r = 10 + Math.random() * 17, l = 205 + Math.random() * 50, g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, `rgba(${l},${l},${l},.2)`); g.addColorStop(1, `rgba(${l},${l},${l},0)`); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }
  const t = new THREE.CanvasTexture(c); t.premultiplyAlpha = false; return t;
}
const R = () => Math.random() - 0.5;

export class Fx {
  smokeP: Points; glow: Points; lines: THREE.LineSegments; private skid: THREE.Mesh; private si = 0; private last: THREE.Vector3[][] = [[], []]; private lp: Float32Array; private static SK = 700;
  glows: { x: number; y: number; z: number; size: number; r: number; g: number; b: number; a: number }[] = [];
  constructor(scene: THREE.Scene, camera: THREE.Camera) {
    this.smokeP = new Points(scene, 700, false); this.glow = new Points(scene, 420, true);
    const n = 70; this.lp = new Float32Array(n * 6); for (let i = 0; i < n; i++) this.reset(i, -Math.random() * 40);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.lp, 3));
    this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xe8f6ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); this.lines.frustumCulled = false; camera.add(this.lines);
    const sg = new THREE.BufferGeometry(), N = Fx.SK, idx: number[] = []; sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 12), 3)); for (let i = 0; i < N; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2); sg.setIndex(idx);
    this.skid = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: 0x0c0d10, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 })); this.skid.frustumCulled = false; scene.add(this.skid);
  }
  private reset(i: number, z: number) { const a = Math.random() * Math.PI * 2, r = 2.6 + Math.random() * 5; this.lp.set([Math.cos(a) * r, Math.sin(a) * r * 0.7 + 0.6, z, Math.cos(a) * r, Math.sin(a) * r * 0.7 + 0.6, z - 3], i * 6); }
  height(h: number) { this.smokeP.mat.uniforms.h.value = this.glow.mat.uniforms.h.value = h; }
  smoke(p: THREE.Vector3, v: THREE.Vector3, dark = false, size = 0.7) { const c = dark ? 0.16 + Math.random() * 0.1 : 0.86; this.smokeP.emit({ x: p.x + R() * 0.3, y: p.y, z: p.z + R() * 0.3, vx: v.x + R() * 1.6, vy: 0.9 + Math.random(), vz: v.z + R() * 1.6, life: 0.9, max: 0.9, size, grow: 2.6, g: 0, r: c, gr: c, b: c + 0.02, a: dark ? 0.5 : 0.34 }); }
  /** Дым из-под шин: плотный у колеса, быстро растёт и остаётся позади машины */
  tyre(p: THREE.Vector3, v: THREE.Vector3, k: number, tint?: [number, number, number]) { const c = 0.8 + Math.random() * 0.12, l = 0.9 + Math.random() * 0.7, b = -Math.random() * 0.14; /* клубы ложатся сплошным шлейфом, без просветов */ this.smokeP.emit({ x: p.x + R() * 0.35 + v.x * b, y: p.y + 0.15 + Math.random() * 0.2, z: p.z + R() * 0.35 + v.z * b, vx: v.x + R() * 2.2, vy: 0.5 + Math.random() * 0.9, vz: v.z + R() * 2.2, life: l, max: l, size: 0.8 + Math.random() * 0.5, grow: 4.2, g: 0, r: tint ? c * (0.12 + tint[0] * 0.95) : c, gr: tint ? c * (0.12 + tint[1] * 0.95) : c * 0.985, b: tint ? c * (0.12 + tint[2] * 0.95) : c * 0.96, a: (0.12 + 0.17 * k) * (tint ? 1.25 : 1) }); }
  sparks(p: THREE.Vector3, v: THREE.Vector3, n: number) { for (let i = 0; i < n; i++) { const l = 0.3 + Math.random() * 0.5; this.glow.emit({ x: p.x, y: p.y, z: p.z, vx: v.x * 0.8 + R() * 11, vy: 1 + Math.random() * 6, vz: v.z * 0.8 + R() * 11, life: l, max: l, size: 0.09 + Math.random() * 0.1, grow: 0, g: 14, r: 1, gr: 0.65 + Math.random() * 0.3, b: 0.25, a: 1 }); } }
  /** Следы шин: i — номер колеса, on=false разрывает след */
  mark(i: number, p: THREE.Vector3, right: THREE.Vector3, on: boolean) {
    const L = this.last[i]; if (!on) { L.length = 0; return; }
    const a = p.clone().addScaledVector(right, -0.13), b = p.clone().addScaledVector(right, 0.13); a.y = b.y = 0.018;
    if (L.length) { if (L[0].distanceToSquared(a) < 0.25) return; const at = this.skid.geometry.attributes.position as THREE.BufferAttribute; [L[0], L[1], a, b].forEach((q, k) => at.setXYZ(this.si * 4 + k, q.x, q.y, q.z)); at.needsUpdate = true; this.si = (this.si + 1) % Fx.SK; }
    L[0] = a; L[1] = b;
  }
  clear() { this.smokeP.clear(); this.glow.clear(); const a = this.skid.geometry.attributes.position as THREE.BufferAttribute; (a.array as Float32Array).fill(0); a.needsUpdate = true; this.last = [[], []]; }
  update(dt: number, power: number, speed: number, glowOn: boolean) {
    this.smokeP.update(dt); this.glow.update(dt, glowOn ? this.glows : []);
    const m = this.lines.material as THREE.LineBasicMaterial; m.opacity += (power * 0.6 - m.opacity) * Math.min(1, dt * 8); this.lines.visible = m.opacity > 0.01;
    if (this.lines.visible) { for (let i = 0; i < this.lp.length / 6; i++) { const z = this.lp[i * 6 + 2] + speed * dt * 0.9; if (z > 0) this.reset(i, -36 - Math.random() * 10); else { this.lp[i * 6 + 2] = z; this.lp[i * 6 + 5] = z - 1.5 - speed * 0.05; } } this.lines.geometry.attributes.position.needsUpdate = true; }
  }
}
