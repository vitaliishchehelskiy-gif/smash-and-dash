// Печатает мировые габариты всех сеток модели: node tools/probe.mjs file.glb [papka-dlya-tekstur]
import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import sharp from 'sharp';
import fs from 'node:fs';
const d = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(process.argv[2]);
for (const n of d.getRoot().listNodes()) if (n.getMesh()) { const b = getBounds(n); console.log(n.getName().slice(0, 40).padEnd(40), b.min.map((x) => x.toFixed(2)).join(','), '/', b.max.map((x) => x.toFixed(2)).join(','), n.getMesh().listPrimitives()[0].getMaterial()?.getName()); }
if (process.argv[3]) { fs.mkdirSync(process.argv[3], { recursive: true }); const ts = d.getRoot().listTextures(); const comps = [];
  for (let i = 0; i < ts.length; i++) comps.push({ input: await sharp(Buffer.from(ts[i].getImage())).resize(300, 300, { fit: 'fill' }).flatten({ background: '#f0f' }).png().toBuffer(), left: (i % 6) * 304, top: ((i / 6) | 0) * 304 });
  await sharp({ create: { width: 1824, height: 304 * Math.ceil(ts.length / 6), channels: 3, background: '#000' } }).composite(comps).png().toFile(process.argv[3] + '/sheet.png'); }
