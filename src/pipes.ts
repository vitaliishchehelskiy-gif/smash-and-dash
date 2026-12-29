// Выхлоп: у каждой машины свои насадки.
import * as THREE from 'three';
import { bolt, DIM, done, Field, loft, span, type Body, type Piece, type Skin, type V } from './kit.ts';

/** Где стоят трубы: для пламени и для выхлопа */
export const tipsOf = (id: string, kind: string): V[] => { const [x, y, z] = DIM[id].pipe; return kind === 'side' ? [[0.95, 0.2, -0.78], [-0.95, 0.2, -0.78]] : kind === 'center' ? [[0.075, y, z - 0.05], [-0.075, y, z - 0.05]] : id === 'car2' && !kind ? [[x, y, z]] : [[x, y, z - (kind ? 0.04 : 0)], [-x, y, z - (kind ? 0.04 : 0)]]; };
export function pipe(b: Body, kind: string): Piece[] {
  const d = DIM[b.id], [px, y, z] = d.pipe, body: THREE.BufferGeometry[] = [], dark: THREE.BufferGeometry[] = [], steel: THREE.BufferGeometry[] = [], net: THREE.BufferGeometry[] = [], mat: Skin = kind === 'black' ? 'carbon' : kind === 'titan' ? 'titan' : 'chrome';
  const lathe = (p: [number, number][], n = 40) => new THREE.LatheGeometry(p.map(([a, c]) => new THREE.Vector2(a, c)), n).rotateX(Math.PI / 2);
  /** Насадка вдоль +z от среза: наружная гильза с завальцованным краем, внутри дырчатая труба, сзади шов, хомут и подводящая труба */
  const parts = (r: number, l: number, feed: number) => {
    const e = Math.min(0.009, r * 0.13), ri = r * 0.74;
    const rim: [number, number][] = span(0, Math.PI, 9).map((a) => [r - e / 2 + (Math.cos(a) * e) / 2, e / 2 - (Math.sin(a) * e) / 2]);
    return { sleeve: lathe([[r * 0.62, l], [r * 0.7, l * 0.93], [r * 0.9, l * 0.82], [r, l * 0.72], [r, e], ...(kind === 'black' ? [] : rim.slice(1))]), rim: lathe([[r + 0.0012, 0.013], ...rim.map(([a, c]): [number, number] => [a + (a > r - e / 2 ? 0.0012 : 0), c - 0.001]), [r - e, 0.02], [ri + 0.004, 0.03], [ri, 0.034], [ri - 0.003, 0.03]]), core: lathe([[ri - 0.003, 0.03], [ri - 0.003, l * 0.85]], 32), end: new THREE.CircleGeometry(ri, 28).rotateY(Math.PI).translate(0, 0, l * 0.8),
      weld: [new THREE.TorusGeometry(r * 0.63, 0.0035, 8, 32).translate(0, 0, l), lathe([[r * 0.56, l - 0.004], [r * 0.56, l + feed]], 24), lathe([[r * 0.6, l + 0.03], [r * 0.64, l + 0.032], [r * 0.64, l + 0.052], [r * 0.6, l + 0.054]], 28), ...bolt([0, r * 0.64 + 0.004, l + 0.042], [0, 1, 0], 0.006)] };
  };
  const tip = (x: number, yy: number, zz: number, r: number, l = 0.2) => { const p = parts(r, l, 0.16), mv = (g: THREE.BufferGeometry) => g.translate(x, yy, zz); body.push(mv(p.sleeve)); steel.push(mv(p.rim), ...p.weld.map(mv)); net.push(mv(p.core)); dark.push(mv(p.end)); };
  if (kind === 'side') {
    const F = new Field(b.parts, (p, m) => (p === 'body' || p.startsWith('door')) && m !== 'glass' && m !== 'interior'), z0 = b.hubs[0].z - b.hubs[0].R - 0.06, z1 = b.hubs[1].z + b.hubs[1].R + 0.1, yy = Math.max(0.105, d.sill - 0.02);
    for (const s of [-1, 1] as const) {
      const xs = [0.2, 0.4, 0.6, 0.8].map((q) => Math.abs(F.hit(0, s, d.sill + 0.07, z0 + (z1 - z0) * q) ?? 0.8)), x = Math.max(...xs) + 0.045, c = new THREE.CatmullRomCurve3([[x - 0.16, yy + 0.05, z0], [x - 0.04, yy + 0.012, z0 - 0.09], [x, yy, z0 - 0.2], [x, yy, z1 + 0.22], [x + 0.012, yy, z1 + 0.09], [x + 0.055, yy, z1]].map(([a, q, e]) => new THREE.Vector3(a * s, q, e)));
      body.push(new THREE.TubeGeometry(c, 64, 0.042, 24)); const t = c.getTangent(1), e = c.getPoint(1), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), t.clone().negate()), p = parts(0.056, 0.09, 0.0), mv = (g: THREE.BufferGeometry) => g.applyQuaternion(q).translate(e.x + t.x * 0.05, e.y + t.y * 0.05, e.z + t.z * 0.05);
      body.push(mv(p.sleeve)); steel.push(mv(p.rim), mv(p.weld[0])); net.push(mv(p.core)); dark.push(mv(p.end));
      // теплозащитный экран с прорезями и хомутами
      const za = z0 - 0.26, zz = z1 + 0.3, R = 0.052, arc = span(-0.75, 1.45, 15), pt = (a: number, o: number, k: number): V => [s * (x + Math.cos(a) * o), yy + Math.sin(a) * o, k];
      steel.push(loft([...[[za, R - 0.006], [za - 0.006, R], [zz + 0.006, R], [zz, R - 0.006]].map(([k, o]) => arc.map((a) => pt(a, o, k)))], false, false, [s, 0, 0])); for (const a of [arc[0], arc[14]]) steel.push(loft([[za, zz].map((k) => pt(a, R, k)), [za, zz].map((k) => pt(a, R - 0.008, k))], false, false, [0, a > 0 ? 1 : -1, 0]));
      const ns = Math.round((za - zz - 0.1) / 0.062); for (let i = 0; i <= ns; i++) for (const a of [-0.12, 0.52]) { const k = za - 0.05 - (i / ns) * (za - zz - 0.1), row = (o: number, w: number, l: number) => Array.from({ length: 16 }, (_, j): V => { const v = (j / 16) * Math.PI * 2, u = Math.cos(v), n = Math.sin(v); return pt(a + (Math.sign(n) * Math.abs(n) ** 0.7 * w) / R, R + o, k + Math.sign(u) * Math.abs(u) ** 0.7 * l); }); dark.push(loft([row(0.0008, 0.0065, 0.021), row(0.0009, 0.0001, 0.0001)], true, false, [s, 0, 0])); }
      for (const k of [za - 0.022, (za + zz) / 2, zz + 0.022]) { body.push(lathe([[R + 0.0005, -0.007], [R + 0.004, -0.006], [R + 0.004, 0.006], [R + 0.0005, 0.007]], 32).translate(s * x, yy, k)); const a = 0.2; steel.push(...bolt(pt(a, R + 0.004, k), [s * Math.cos(a), Math.sin(a), 0], 0.0055)); }
    }
    return [{ part: 'body', geo: done(body, 0.8), mat: 'chrome' }, { part: 'body', geo: done(steel, 0.7), mat: 'steel' }, { part: 'body', geo: done(net, 0.8), mat: 'mesh' }, { part: 'body', geo: done(dark, 0.8), mat: 'dark' }];
  }
  if (kind === 'center') for (const s of [-1, 1]) tip(s * 0.075, y, z - 0.05, 0.062);
  else for (const s of [-1, 1]) if (kind === 'twin' || kind === 'black') { tip(s * (px - 0.052), y, z - 0.03, 0.047); tip(s * (px + 0.052), y, z - 0.045, 0.047); } else tip(s * px, y, z - 0.04, kind === 'titan' ? 0.07 : 0.076);
  const g = done(body, 0.7);
  if (mat === 'titan') { const p = g.attributes.position, c: number[] = [], k = [[0, 0.16, 0.24, 0.5], [0.035, 0.36, 0.22, 0.42], [0.07, 0.6, 0.38, 0.18], [0.12, 0.5, 0.47, 0.42]]; for (let i = 0; i < p.count; i++) { const q = Math.max(0, p.getZ(i) - (z - 0.04)); let a = 0; while (a < 2 && q > k[a + 1][0]) a++; const f = Math.min(1, (q - k[a][0]) / (k[a + 1][0] - k[a][0])); c.push(...[1, 2, 3].map((n) => k[a][n] + (k[a + 1][n] - k[a][n]) * f)); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); }
  return [{ part: 'bumper_rear', geo: g, mat }, { part: 'bumper_rear', geo: done(steel, 0.7), mat: 'steel' }, { part: 'bumper_rear', geo: done(net, 0.8), mat: 'mesh' }, { part: 'bumper_rear', geo: done(dark), mat: 'dark' }];
}
