// Packs converted GLBs for the web. node tools/pack.mjs avatars|clips IN_DIR
import fs from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, meshopt, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';

const [mode, dir] = process.argv.slice(2), OUT = 'public/cast';
fs.mkdirSync(OUT, { recursive: true }); await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.glb') && !f.includes('shrug'));

if (mode === 'avatars') {
  await Promise.all(files.map(async (f) => {
    const doc = await io.read(`${dir}/${f}`);
    for (const m of doc.getRoot().listMaterials()) if (m.getName().startsWith('opacity')) m.setAlphaMode('MASK').setAlphaCutoff(0.4).setDoubleSided(true); else m.setAlphaMode('OPAQUE').setDoubleSided(false);
    await doc.transform(dedup(), weld(), prune({ keepLeaves: true }), textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 82 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
    await io.write(`${OUT}/${f}`, doc);
  }));
  fs.writeFileSync(`${OUT}/cast.json`, JSON.stringify(files.map((f) => f.slice(0, -4))));
} else {
  // Clips become 16-bit quaternions at the full 30 poses a second. Loops end where the movement best meets its own start, and ease over it.
  const FPS = 30, BLEND = 16, SECS = 10, chunks = [], index = { fps: FPS, clips: {} }; let at = 0;
  const wanted = (n) => /^Bip01( (Pelvis|Spine\d?|Neck|Head|[LR] (Clavicle|UpperArm|Forearm|Hand|Thigh|Calf|Foot|Finger\d+)))?$/.test(n);
  const dot = (a, b) => a.reduce((x, v, i) => x + v * b[i], 0), nlerp = (a, b, k) => { const s = a.length === 4 && dot(a, b) < 0 ? -1 : 1, q = a.map((v, i) => v * (1 - k) + s * b[i] * k), l = a.length === 4 ? Math.hypot(...q) : 1; return q.map((v) => v / l); };
  for (const f of files) {
    const doc = await io.read(`${dir}/${f}`), ch = doc.getRoot().listAnimations()[0].listChannels(), bones = [], tracks = []; let pelvis;
    const name = f.slice(0, -4), once = /yawn|cough|accept|deny/.test(name);
    const grab = (c) => { const a = c.getSampler().getOutput(), o = []; for (let i = 0; i < a.getCount(); i++) o.push(a.getElement(i, [])); return o; };
    for (const c of ch) { const n = c.getTargetNode().getName(), p = c.getTargetPath(); if (!wanted(n)) continue; if (p === 'rotation') { bones.push(n); tracks.push(grab(c)); } else if (p === 'translation' && n === 'Bip01') pelvis = grab(c); }
    const have = Math.max(...tracks.map((t) => t.length)), at2 = (t, i) => t[Math.min(i, t.length - 1)]; let len = Math.min(SECS * FPS, have), gap = 0;
    if (!once) {
      const most = Math.min(SECS * FPS, have - BLEND), big = tracks.filter((_, i) => /Spine|Head|Arm|Forearm|Hand/.test(bones[i])); gap = Infinity;
      for (let l = Math.ceil(most * 0.55); l <= most; l++) { let d = 0; for (const t of big) for (let i = 0; i < BLEND; i += 3) d += 1 - Math.abs(dot(at2(t, l + i), at2(t, i))); if (d < gap) { gap = d; len = l; } }
    }
    const ease = (x) => x * x * (3 - 2 * x), loop = (t) => { const o = Array.from({ length: len }, (_, i) => (i < BLEND && !once ? nlerp(at2(t, len + i), at2(t, i), ease(i / BLEND)) : [...at2(t, i)])); for (let i = 1; i < len; i++) if (o[i].length === 4 && dot(o[i], o[i - 1]) < 0) o[i] = o[i].map((v) => -v); return o; };
    const rot = new Int16Array(bones.length * len * 4); tracks.forEach((t, b) => loop(t).forEach((q, i) => q.forEach((v, k) => { rot[(b * len + i) * 4 + k] = Math.round(v * 32767); })));
    const pos = new Float32Array(loop(pelvis).flat());
    index.clips[name] = { bones, len, ...(once && { once }), rot: at, pos: at + rot.byteLength }; chunks.push(Buffer.from(rot.buffer), Buffer.from(pos.buffer)); console.log(name, (len / FPS).toFixed(1) + 's', gap.toFixed(3)); at += rot.byteLength + pos.byteLength;
  }
  fs.writeFileSync(`${OUT}/clips.bin`, Buffer.concat(chunks)); 
  const table = [...new Set(Object.values(index.clips).map((c) => c.bones.join('|')))]; for (const c of Object.values(index.clips)) c.bones = table.indexOf(c.bones.join('|')); index.bones = table.map((t) => t.split('|'));
  fs.writeFileSync(`${OUT}/clips.json`, JSON.stringify(index)); console.log(Object.keys(index.clips).length, 'clips', (at / 1e6).toFixed(1) + 'MB', table.length, 'bone sets');
}
