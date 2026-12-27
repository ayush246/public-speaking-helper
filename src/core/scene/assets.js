import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), images = new THREE.TextureLoader(), hdr = new HDRLoader();
const cache = new Map();
const once = (key, make) => { if (!cache.has(key)) cache.set(key, make().catch((e) => { cache.delete(key); throw e; })); return cache.get(key); };

export const avatar = (name) => once('a:' + name, async () => {
  const g = await gltf.loadAsync(`cast/${name}.glb`);
  g.scene.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material; m.envMapIntensity = 0.9;
    if (m.name.startsWith('opacity')) { m.alphaToCoverage = true; m.alphaTest = 0.35; }
    if (m.name.startsWith('head')) m.roughness = 0.56;
    if (m.map) m.map.anisotropy = 4;
  });
  return { name, scene: g.scene, gender: /Female/.test(name) ? 'f' : 'm', child: /Child/.test(name) };
});
export const prop = (name) => once('p:' + name, async () => (await gltf.loadAsync(`props/${name}.glb`)).scene);
export const tex = (name, rx = 1, ry = rx, srgb = name.endsWith('_diff')) => once(`t:${name}:${rx}:${ry}`, async () => {
  const t = await images.loadAsync(`props/tex/${name}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
});
/** A photographed surface: colour, normal and roughness maps together. */
export async function surface(name, rx, ry, extra = {}) {
  const [map, normalMap, roughnessMap] = await Promise.all(['diff', 'nor', 'rough'].map((k) => tex(`${name}_${k}`, rx, ry)));
  return new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap, ...extra });
}
/** Panorama photo for what you see, HDR version of the same place for how it lights people.
 *  A JPEG read in the background: Edge sometimes died decoding these 8192-pixel pictures as WebP on the page's own thread. */
export const panorama = (name) => once('s:' + name, async () => {
  const r = await fetch(`props/sky/${name}.jpg`); if (!r.ok) throw new Error(`No picture of ${name}`);
  const t = new THREE.Texture(await createImageBitmap(await r.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
  t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; return t;
});
export const lighting = (name) => once('h:' + name, async () => { const t = await hdr.loadAsync(`props/sky/${name}.hdr`); t.mapping = THREE.EquirectangularReflectionMapping; return t; });

/** Release people and photos. They are the bulk of the memory, so only one room's worth is kept. */
export async function evict() {
  const old = [...cache].filter(([k]) => /^[ash]:/.test(k)); for (const [k] of old) cache.delete(k);
  for (const [, p] of old) {
    const x = await p.catch(() => null); if (!x) continue; if (x.isTexture) { x.dispose(); x.image?.close?.(); continue; }
    x.scene.traverse((o) => { if (!o.isMesh) return; o.geometry.dispose(); for (const k of ['map', 'normalMap', 'alphaMap', 'emissiveMap']) if (o.material[k]) { o.material[k].dispose(); o.material[k].image?.close?.(); } o.material.dispose(); });
  }
}

/* ---------- Motion capture ---------- */
const LOWER = /^Bip01( (Pelvis|[LR] (Thigh|Calf|Foot)))?$/;
let motion; const clips = new Map();
export const loadMotion = () => once('motion', async () => {
  const [index, bin] = await Promise.all([fetch('cast/clips.json').then((r) => r.json()), fetch('cast/clips.bin').then((r) => r.arrayBuffer())]);
  motion = { index, bin };
});
/** One recorded movement. Seat and legs are marked 'lower', so arms can clap while the legs stay seated. See motion.js. */
export function clip(name) {
  if (clips.has(name)) return clips.get(name);
  const c = motion.index.clips[name], { fps } = motion.index; if (!c) throw new Error('No clip ' + name);
  const tracks = motion.index.bones[c.bones].map((b, i) => ({ bone: THREE.PropertyBinding.sanitizeNodeName(b), lower: LOWER.test(b), rot: new Int16Array(motion.bin, c.rot + i * c.len * 8, c.len * 4) }));
  const out = { name, fps, len: c.len, secs: c.len / fps, once: !!c.once, tracks, pos: new Float32Array(motion.bin.slice(c.pos, c.pos + c.len * 12)) }; clips.set(name, out); return out;
}
