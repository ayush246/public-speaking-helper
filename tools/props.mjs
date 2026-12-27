// Poly Haven source files -> web props, textures and backdrops. node tools/props.mjs IN_DIR
import fs from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, meshopt, textureCompress, simplify, weld, getBounds } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
const IN = process.argv[2], OUT = 'public/props'; for (const d of ['', '/tex', '/sky']) fs.mkdirSync(OUT + d, { recursive: true });
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const tris = (d) => d.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((a, p) => a + (p.getIndices()?.getCount() || 0) / 3, 0);
await Promise.all(fs.readdirSync(IN + '/models').map(async (m) => {
  const doc = await io.read(`${IN}/models/${m}/${m}.gltf`), before = tris(doc), goal = Math.min(1, 6000 / before), b = getBounds(doc.getRoot().listScenes()[0]);
  await doc.transform(dedup(), weld(), ...(goal < 1 ? [simplify({ simplifier: MeshoptSimplifier, ratio: goal, error: 0.01 })] : []), prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 80 }), meshopt({ encoder: MeshoptEncoder }));
  await io.write(`${OUT}/${m}.glb`, doc); console.log(m, before | 0, '->', tris(doc) | 0, 'size', b.max.map((v, i) => (v - b.min[i]).toFixed(2)).join(' x '), 'min', b.min.map((v) => v.toFixed(2)).join(','));
}));
sharp.cache(false);
for (const f of fs.readdirSync(IN + '/tex')) await sharp(`${IN}/tex/${f}`).webp({ quality: 82 }).toFile(`${OUT}/tex/${f.replace('.jpg', '.webp')}`);
await Promise.all(fs.readdirSync(IN + '/hdri').map(async (f) => f.endsWith('.hdr') ? fs.copyFileSync(`${IN}/hdri/${f}`, `${OUT}/sky/${f}`) : sharp(`${IN}/hdri/${f}`, { limitInputPixels: false }).resize(8192, 4096).jpeg({ quality: 82, mozjpeg: true, progressive: false }).toFile(`${OUT}/sky/${f}`)));
