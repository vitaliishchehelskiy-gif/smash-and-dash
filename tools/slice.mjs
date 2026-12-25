// Резка цельных кузовов ровными плоскостями.

/** Условия на вершину v = { p: [x, y, z] }: внутри области, когда f(v) >= 0. Все линейны, поэтому рез точный. */
export const above = (axis, k) => (v) => v.p[axis] - k;
export const below = (axis, k) => (v) => k - v.p[axis];
export const range = (axis, a, b) => [above(axis, a), below(axis, b)];
/** Борт: s = 1 левый, -1 правый */
export const side = (s, k) => (v) => v.p[0] * s - k;

const EPS = 1e-6;
/** Делит выпуклый многоугольник плоскостью на часть внутри и часть снаружи */
function cut(poly, f) {
  const d = poly.map(f), inn = [], out = [];
  poly.forEach((a, i) => {
    const j = (i + 1) % poly.length, b = poly[j], da = d[i], db = d[j];
    if (da >= -EPS) inn.push(a); if (da <= EPS) out.push(a);
    if ((da > EPS && db < -EPS) || (da < -EPS && db > EPS)) { const k = da / (da - db), m = { all: a.all.map((x, q) => x + (b.all[q] - x) * k) }; m.p = m.all.slice(0, 3); inn.push(m); out.push(m); }
  });
  return [inn, out];
}
const real = (poly) => { if (poly.length < 3) return false; for (let i = 2; i < poly.length; i++) { const [a, b, c] = [poly[0].p, poly[i - 1].p, poly[i].p], u = b.map((x, k) => x - a[k]), w = c.map((x, k) => x - a[k]); if (Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) > 1e-9) return true; } return false; };

/** Вынимает из сетки область (все условия сразу). Возвращает [внутри | null, снаружи | null]. */
export function slice(doc, prim, tests) {
  const names = ['POSITION', ...prim.listSemantics().filter((s) => s !== 'POSITION')], at = names.map((n) => prim.getAttribute(n)), idx = prim.getIndices(), off = []; let w = 0; for (const a of at) { off.push(w); w += a.getElementSize(); }
  const vert = (i) => { const all = at.flatMap((a) => [...a.getElement(i, [])]); return { all, p: all.slice(0, 3) }; };
  const inside = [], outside = [], n = idx ? idx.getCount() : at[0].getCount();
  for (let i = 0; i < n; i += 3) {
    let cur = [0, 1, 2].map((k) => vert(idx ? idx.getScalar(i + k) : i + k)); const rest = [];
    for (const f of tests) { const [a, b] = cut(cur, f); if (real(b)) rest.push(b); cur = a; if (!real(cur)) { cur = null; break; } }
    if (!cur) outside.push([0, 1, 2].map((k) => vert(idx ? idx.getScalar(i + k) : i + k))); else { inside.push(cur); outside.push(...rest); }
  }
  const make = (polys) => {
    if (!polys.length) return null; const map = new Map(), V = [], I = [], put = (v) => { const k = v.all.map((x) => x.toFixed(6)).join(); if (!map.has(k)) { map.set(k, V.length); V.push(v.all); } return map.get(k); };
    for (const q of polys) for (let i = 2; i < q.length; i++) I.push(put(q[0]), put(q[i - 1]), put(q[i]));
    const buffer = doc.getRoot().listBuffers()[0], out = doc.createPrimitive().setMaterial(prim.getMaterial()).setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(I)).setBuffer(buffer));
    names.forEach((s, k) => { const z = at[k].getElementSize(), arr = new Float32Array(V.length * z); V.forEach((v, i) => { for (let j = 0; j < z; j++) arr[i * z + j] = v[off[k] + j]; }); out.setAttribute(s, doc.createAccessor().setType(at[k].getType()).setArray(arr).setBuffer(buffer)); });
    return out;
  };
  return [make(inside), make(outside)];
}
