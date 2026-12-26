import * as THREE from 'three';

/** Свечение фар и фонарей. Точки берутся с самого стекла фары в модели, поэтому ореол повторяет её форму и сидит ровно на ней у любой машины */
export interface Spot { /** место на кузове */ p: THREE.Vector3; /** куда смотрит стекло */ n: THREE.Vector3; /** доля яркости: точки внахлёст не дают пересвета. w — у стекла, h — вокруг */ w: number; h: number }
export interface Lamps { front: Spot[]; rear: Spot[] }
interface Sample { p: THREE.Vector3; n: THREE.Vector3; w: number }
/** Размеры ореола в метрах: плотный у стекла и широкий слабый вокруг */
export const CORE = 0.24, HALO = 0.5;

const fall = (d: number, size: number) => Math.max(0, 1 - (2 * d) / size) ** 2;
/** Собирает густую россыпь в несколько точек не ближе step друг к другу, на каждую сторону не больше max */
export function spots(all: Sample[], step: number, max: number): Spot[] {
  const out: Spot[] = [], top = all.reduce((m, s) => Math.max(m, s.w), 0);
  { // обе стороны складываются в одну и потом отражаются: слева и справа свет строго одинаковый
    let left = all.filter((s) => s.w > top * 0.35).map((s) => { const k = s.p.x < 0 ? -1 : 1; return { p: s.p.clone().setX(s.p.x * k), n: s.n.clone().setX(s.n.x * k), w: s.w }; }), gap = step; const pool = left; let got: Spot[] = [];
    do { // не влезли в max — раздвигаем точки, а не бросаем край фары без света
      left = pool; got = [];
      while (left.length) {
        const c = left.reduce((a, b) => (b.w > a.w ? b : a)), near = left.filter((s) => s.p.distanceTo(c.p) < gap), p = new THREE.Vector3(), n = new THREE.Vector3(); let sum = 0;
        for (const s of near) { p.addScaledVector(s.p, s.w); n.addScaledVector(s.n, s.w); sum += s.w; }
        got.push({ p: p.divideScalar(sum), n: n.normalize(), w: sum, h: 1 }); left = left.filter((s) => !near.includes(s));
      }
      gap *= 1.2;
    } while (got.length > max);
    const dens = (z: number) => got.map((a) => 1 / got.reduce((s, b) => s + fall(a.p.distanceTo(b.p), z), 0)), W = dens(CORE), H = dens(HALO), big = Math.max(...got.map((g) => g.w)); got.forEach((g, i) => { const k = Math.sqrt(g.w / big); g.w = W[i] * k; g.h = H[i] * k; }); /* тонкий краешек светит слабее середины */ for (const g of got) out.push(g, { ...g, p: g.p.clone().setX(-g.p.x), n: g.n.clone().setX(-g.n.x) });
  }
  return out;
}

/** Яркость текстуры в точке: светятся только светлые места фары, а у фонаря — красные */
function reader(map: THREE.Texture | null) {
  if (!map?.image) return null; const c = document.createElement('canvas'), W = (c.width = 256), H = (c.height = 256), x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(map.image as CanvasImageSource, 0, 0, W, H);
  const d = x.getImageData(0, 0, W, H).data, uv = new THREE.Vector2(); map.updateMatrix();
  return (u: number, v: number, rear: boolean) => { map.transformUv(uv.set(u, v)); const i = (Math.min(H - 1, Math.floor(uv.y * H)) * W + Math.min(W - 1, Math.floor(uv.x * W))) * 4; return (rear ? d[i] - Math.max(0, d[i + 1] - 90) * 0.5 : (d[i] + d[i + 1] + d[i + 2]) / 3) / 255; };
}

/** Где на текстуре линзы: у этих фар самое светлое место — хромированный край, а не лампа */
const LENS: Record<string, [number, number, number, number]> = { car3: [0.1, 0.37, 0.78, 0.8] };
/** Фары и фонари модели. root должен стоять в нуле. max — точек на одну сторону */
export function findLamps(root: THREE.Object3D, max = 18, id = ''): Lamps {
  const lens = LENS[id];
  root.updateMatrixWorld(true); const bag = { front: [] as Sample[], rear: [] as Sample[] }; let tail = false;
  root.traverse((o) => { if (((o as THREE.Mesh).material as THREE.Material)?.name === 'taillights') tail = true; });
  root.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh) return; const mt = m.material as THREE.MeshStandardMaterial; if (mt.name !== 'lights' && mt.name !== 'taillights') return;
    const g = m.geometry, P = g.attributes.position, U = g.attributes.uv, L = g.attributes.lamp, ix = g.index, N = ix ? ix.count : P.count, read = U ? reader(mt.map) : null, V = [0, 1, 2].map(() => new THREE.Vector3()), e = new THREE.Vector3(), f = new THREE.Vector3();
    for (let i = 0; i < N; i += 3) {
      const t = [0, 1, 2].map((k) => (ix ? ix.getX(i + k) : i + k)); t.forEach((k, j) => V[j].fromBufferAttribute(P, k).applyMatrix4(m.matrixWorld));
      const rear = V[0].z < 0; if (rear && tail && mt.name === 'lights') continue; // фонари заднего хода
      e.subVectors(V[1], V[0]); f.subVectors(V[2], V[0]); const n = new THREE.Vector3().crossVectors(e, f), area = n.length() / 2; if (area < 1e-7) continue; n.divideScalar(area * 2);
      if (n.z * (rear ? -1 : 1) < 0) n.negate(); if (Math.abs(n.z) < 0.12) continue; // боковины корпуса не светят
      const q = Math.min(24, Math.max(1, Math.ceil(Math.sqrt(area) / 0.012)));
      for (let a = 0; a < q; a++) for (let b = 0; b < q - a; b++) {
        const y = (a + 1 / 3) / q, z = (b + 1 / 3) / q, x = 1 - y - z, at = (s: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, k: number) => s.getComponent(t[0], k) * x + s.getComponent(t[1], k) * y + s.getComponent(t[2], k) * z;
        let w = 1; if (read) { const u = at(U, 0), v = at(U, 1); w = !rear && lens && (u < lens[0] || v < lens[1] || u > lens[2] || v > lens[3]) ? 0 : read(u, v, rear) ** 1.5; } else if (L && !rear) w = at(L, 2) < 1.35 && Math.hypot(at(L, 0), at(L, 1)) < 0.6 ? 1 : 0; // круглые фары, без противотуманок
        if (w > 0) bag[rear ? 'rear' : 'front'].push({ p: new THREE.Vector3().addScaledVector(V[0], x).addScaledVector(V[1], y).addScaledVector(V[2], z), n, w });
      }
    }
  });
  const front = spots(bag.front, 0.05, max); if (id === 'car4') for (const s of front) { s.w *= 0.55; s.h *= 0.16; } // фара Барона большая и светлая, полный ореол её замазывает
  const rear = spots(bag.rear, 0.05, max); if (id === 'car5') for (const s of rear) { s.w *= 0.6; s.h *= 0.5; } return { front, rear };
}

/** У модели без отдельного материала фонарей задние стёкла становятся своим мешем, иначе стоп-сигналам нечем гореть */
export function splitTails(root: THREE.Object3D) {
  root.updateMatrixWorld(true); const all: THREE.Mesh[] = []; let tail = false; root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { all.push(m); if ((m.material as THREE.Material).name === 'taillights') tail = true; } }); if (tail) return;
  const v = new THREE.Vector3(); let mat: THREE.Material | null = null;
  for (const m of all) {
    if ((m.material as THREE.Material).name !== 'lights' || !m.geometry.index) continue; const ix = m.geometry.index, p = m.geometry.attributes.position, F: number[] = [], B: number[] = [];
    for (let i = 0; i < ix.count; i += 3) (v.fromBufferAttribute(p, ix.getX(i)).applyMatrix4(m.matrixWorld).z < 0 ? B : F).push(ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)); if (!B.length) continue;
    if (!mat) { mat = (m.material as THREE.Material).clone(); mat.name = 'taillights'; } const g = m.geometry.clone(); g.setIndex(B); m.geometry = m.geometry.clone(); m.geometry.setIndex(F); const r = new THREE.Mesh(g, mat); r.name = m.name + '_tail'; r.position.copy(m.position); r.quaternion.copy(m.quaternion); r.scale.copy(m.scale); m.parent!.add(r);
  }
}

const P = new THREE.Vector3(), N = new THREE.Vector3();
export interface Glow { x: number; y: number; z: number; size: number; r: number; g: number; b: number; a: number; /** насколько метров ближе к камере рисовать, чтобы кузов не резал ореол */ pull?: number }
/** Кладёт свет точек в список. Отвернувшееся от камеры стекло не светит. m — матрица кузова, k — сила */
export function shine(out: Glow[], list: Spot[], m: THREE.Matrix4, eye: THREE.Vector3, [r, g, b]: readonly number[], k: number, spread = 1, dark = 0) {
  for (const s of list) {
    if (dark && dark & (1 << ((s.p.x > 0 ? 1 : 0) + (s.p.z > 0 ? 2 : 0)))) continue; // эта фара разбита
    P.copy(s.p).applyMatrix4(m); N.copy(s.n).transformDirection(m); const x = eye.x - P.x, y = eye.y - P.y, z = eye.z - P.z, d = Math.hypot(x, y, z) || 1, c = (N.x * x + N.y * y + N.z * z) / d, f = Math.min(1, Math.max(0, (c + 0.05) / 0.5)), a = k * f; if (a < 0.01) continue;
    const q = { x: P.x, y: P.y, z: P.z, r, g, b, pull: 0.3 }; out.push({ ...q, size: CORE, a: a * s.w }, { ...q, size: HALO * spread, a: a * s.h * 0.34 });
  }
}
