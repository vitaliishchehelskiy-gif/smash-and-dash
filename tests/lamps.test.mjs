import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { findLamps, shine, splitTails } from '../src/lamps.ts';

for (const id of ['car1', 'car2', 'car3', 'car4', 'car5']) test(`${id}: свет сидит на стекле фар и фонарей`, async () => {
  await MeshoptDecoder.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.read(`public/models/${id}.glb`), root = new THREE.Group(), box = { front: new THREE.Box3(), rear: new THREE.Box3() }, mats = new Map();
  for (const n of doc.getRoot().listNodes()) for (const q of n.getMesh()?.listPrimitives() ?? []) {
    const name = q.getMaterial()?.getName(); if (!/^(tail)?lights$/.test(name)) continue; const a = q.getAttribute('POSITION'), w = new THREE.Matrix4().fromArray(n.getWorldMatrix()), pos = [], e = [], v = new THREE.Vector3();
    for (let i = 0; i < a.getCount(); i++) { a.getElement(i, e); v.fromArray(e).applyMatrix4(w); pos.push(v.x, v.y, v.z); v.x = Math.abs(v.x); box[v.z > 0 ? 'front' : 'rear'].expandByPoint(v); }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex([...q.getIndices().getArray()]); if (!mats.has(name)) { const m = new THREE.MeshStandardMaterial(); m.name = name; mats.set(name, m); } root.add(new THREE.Mesh(g, mats.get(name)));
  }
  splitTails(root); let tail = false; root.traverse((o) => { if (o.material?.name === 'taillights') tail = true; }); assert.ok(tail, 'есть чем светить на тормозе');
  const L = findLamps(root, 18, id);
  for (const k of ['front', 'rear']) {
    const s = L[k], l = s.filter((q) => q.p.x > 0).length, r = s.length - l, zone = box[k].clone().expandByScalar(0.02); assert.ok(l && r && l <= 18 && r <= 18 && l === r, `${k}: ${l}/${r}`);
    for (const q of s) { assert.ok(zone.containsPoint(new THREE.Vector3(Math.abs(q.p.x), q.p.y, q.p.z))); assert.ok(q.n.z * (k === 'front' ? 1 : -1) > 0); assert.ok(q.w > 0 && q.w <= 1 && q.h > 0 && q.h <= 1); }
  }
  const at = (z) => { const out = []; shine(out, L.rear, new THREE.Matrix4(), new THREE.Vector3(0, 1, z), [1, 0, 0], 1); return out.length; };
  assert.ok(at(-8) > 0); assert.equal(at(8), 0, 'спереди задние фонари не просвечивают');
});
