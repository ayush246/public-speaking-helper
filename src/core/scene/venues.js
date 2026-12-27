import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { avatar, prop, surface, panorama, lighting, loadMotion } from './assets.js';
import { Person, rand, pick } from './person.js';
import { Crowd } from './crowd.js';

// The speaker stands at the origin looking down -Z. Units are metres.
const PI = Math.PI, std = (o) => new THREE.MeshStandardMaterial(o);
const rbox = (w, h, d, r = 0.015) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
const lathe = (pts, n = 40) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), n);
/** Box whose texture repeats per metre instead of stretching. */
function box(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, f = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let i = 0; i < uv.count; i++) { const [a, b] = f[i >> 2]; uv.setXY(i, uv.getX(i) * a, uv.getY(i) * b); } return g;
}
export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

const M = 'Business_Male_0', F = 'Business_Female_0', A = 'Male_Adult_', B = 'Female_Adult_';
const CAST = {
  office: [M + 1, F + 1, M + 5, F + 2, M + 6, F + 4, M + 7, F + 3, M + 4, M + 2],
  mixed: [F + 1, M + 6, B + '02', A + '08', M + 5, B + '09', A + '13', F + 2, B + '15', A + '03', M + 7, B + '14', A + '12', M + 2],
  casual: [B + '01', A + '12', B + '05', A + '10', B + '07', A + '04', B + '03', A + '01', B + '09', A + '14', 'Female_Child_02', A + '13', B + '14', A + '02'],
  family: [A + '14', B + '05', 'Female_Child_01', B + '14', A + '10', 'Male_Child_01', A + '13', B + '01', A + '08', B + '09', B + '07', M + 7, A + '02'],
  formal: [M + 1, F + 3, 'Female_Party_02', M + 4, B + '02', M + 5, F + 2, M + 2, B + '15', F + 4, M + 6, F + 1],
  panel: [F + 4, M + 7, F + 1],
  investors: [M + 5, F + 4, M + 1, F + 3, M + 6],
  callers: [F + 2, A + '08', B + '09', M + 7, B + '02'],
  learners: [B + '01', A + '12', B + '07', A + '04', B + '03', A + '01', B + '14', A + '13', B + '05', A + '02', B + '09', A + '10'],
};

class Set3D {
  constructor() { this.group = new THREE.Group(); this.people = []; this.crowds = []; this.screens = []; this.tick = []; this.own = []; this.batches = new Map(); }
  async load(cast) { await loadMotion(); this.cast = await Promise.all(CAST[cast].map(avatar)); this.turn = 0; }
  add(geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], shadow = true) { const m = new THREE.Mesh(geo, mat); m.position.set(...pos); m.rotation.set(...rot); m.castShadow = shadow; m.receiveShadow = true; this.group.add(m); this.own.push(geo, mat); return m; }
  /** Many copies of the same thing, merged later into one draw. */
  put(geo, mat, pos = [0, 0, 0], rot = [0, 0, 0]) { const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)).setPosition(...pos)); if (!this.batches.has(mat)) this.batches.set(mat, []); this.batches.get(mat).push(g); }
  bake() { for (const [mat, list] of this.batches) this.add(mergeGeometries(list), mat); this.batches.clear(); }
  light(L, pos, target, o = {}) {
    L.position.set(...pos); Object.assign(L, o.set); if (target) { L.target.position.set(...target); this.group.add(L.target); }
    if (o.shadow) { L.castShadow = true; L.shadow.mapSize.set(2048, 2048); L.shadow.bias = -0.0003; L.shadow.normalBias = 0.02; L.shadow.radius = 6; const c = L.shadow.camera; if (L.isDirectionalLight) { c.left = c.bottom = -o.shadow; c.right = c.top = o.shadow; c.far = 50; } }
    this.group.add(L); return L;
  }
  person(x, z, opt = {}, face = [0, 0], y = 0) {
    const p = new Person(this.cast[this.turn++ % this.cast.length], opt); p.group.position.set(x, y, z); p.group.rotation.y = Math.atan2(face[0] - x, face[1] - z); this.group.add(p.group); this.people.push(p); return p;
  }
  /** Repeat a scanned prop at many places. spots: [x, y, z, ry, scale] */
  scatter(scene, spots, shadow = true) {
    scene.updateMatrixWorld(true); const o = new THREE.Object3D();
    scene.traverse((m) => { if (!m.isMesh) return; const inst = new THREE.InstancedMesh(m.geometry, m.material, spots.length); spots.forEach(([x, y, z, ry = 0, k = 1], i) => { o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.scale.setScalar(k); o.updateMatrix(); inst.setMatrixAt(i, o.matrix.clone().multiply(m.matrixWorld)); }); inst.castShadow = shadow; inst.receiveShadow = true; inst.frustumCulled = false; this.group.add(inst); });
  }
  /** Photographed surroundings, with an invisible floor that catches shadows. */
  async photo(name, { yaw = 0, tint = 0xffffff, eye, floor = 0, shade = 0.4, pitch = 0 }) {
    const map = await panorama(name), geo = new THREE.SphereGeometry(70, 96, 64); geo.scale(-1, 1, 1);
    const s = this.add(geo, new THREE.MeshBasicMaterial({ map, color: tint, fog: false }), [0, eye, 0], [pitch, PI + yaw, 0], false); s.receiveShadow = false; s.name = 'photo';
    if (shade) { const f = this.add(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: shade }), [0, floor + 0.004, -12], [-PI / 2, 0, 0], false); f.renderOrder = -1; }
  }
  screen(w, h, pos, rot = [0, 0, 0], k = 0.85) { const m = this.add(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(k) }), pos, rot, false); m.receiveShadow = false; this.screens.push(m); }
}

/* ---------- Tableware and fittings ---------- */
const china = std({ color: 0xf6f3ee, roughness: 0.22 }), steel = std({ color: 0xc9ccd0, metalness: 1, roughness: 0.28 }), black = std({ color: 0x141517, roughness: 0.45 }), dark = std({ color: 0x1d1f22, metalness: 0.7, roughness: 0.4 });
const crystal = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.04, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false, specularIntensity: 1 });
const wines = [0x5a0f1e, 0xe8cf7a, 0xf0dfae].map((color) => std({ color, roughness: 0.1, transparent: true, opacity: 0.88 })), linen = std({ color: 0xf4efe6, roughness: 0.92, side: THREE.DoubleSide }), wax = std({ color: 0xf7edd8, roughness: 0.5, emissive: 0x6b3d12, emissiveIntensity: 0.5 }), flame = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.6, 0.9) });
const G = {
  plate: lathe([[0, 0], [0.085, 0], [0.095, 0.006], [0.135, 0.018], [0.137, 0.021], [0.094, 0.011], [0.08, 0.007], [0, 0.007]]),
  bowl: lathe([[0.001, 0.003], [0.03, 0.003], [0.036, 0.0], [0.034, 0.005], [0.005, 0.012], [0.004, 0.085], [0.012, 0.098], [0.034, 0.12], [0.04, 0.15], [0.034, 0.2], [0.033, 0.2], [0.038, 0.15], [0.032, 0.122], [0.001, 0.1]], 24),
  wine: lathe([[0, 0.1], [0.031, 0.122], [0.0375, 0.148], [0, 0.148]], 24), cup: lathe([[0, 0], [0.03, 0], [0.04, 0.02], [0.042, 0.09], [0.039, 0.09], [0.037, 0.02], [0, 0.012]], 28),
  fork: rbox(0.012, 0.003, 0.19, 0.0014), candle: new THREE.CylinderGeometry(0.011, 0.011, 0.2, 14), flame: new THREE.SphereGeometry(0.008, 10, 8).scale(1, 2.2, 1),
};
function setting(s, x, y, z, ry, wine) {
  const at = (dx, dz) => [x + dx * Math.cos(ry) + dz * Math.sin(ry), y, z - dx * Math.sin(ry) + dz * Math.cos(ry)], up = ([a, b, c], h) => [a, b + h, c];
  s.put(G.plate, china, at(0, 0)); s.put(G.fork, steel, up(at(-0.17, 0), 0.003), [0, ry, 0]); s.put(G.fork, steel, up(at(0.17, 0), 0.003), [0, ry, 0]); s.put(G.bowl, crystal, at(0.12, -0.17)); s.put(G.wine, wine, at(0.12, -0.17));
}
/** Round cloth with soft folds hanging from the table edge. */
function cloth(r, h) {
  const g = new THREE.CylinderGeometry(r, r * 1.04, h, 160, 14, true), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), d = Math.max(0, (h / 2 - p.getY(i)) / h), w = d ** 0.7 * (0.045 * Math.sin(a * 17) + 0.03 * Math.sin(a * 11 + 2)), k = 1 + w; p.setX(i, x * k); p.setZ(i, z * k); }
  g.computeVertexNormals(); return g;
}
function laptop(s, x, y, z, ry, screen) {
  const g = new THREE.Group(), body = std({ color: 0x9a9da2, metalness: 0.85, roughness: 0.38 }); g.position.set(x, y, z); g.rotation.y = ry; s.group.add(g);
  const mk = (geo, m, p, r = [0, 0, 0]) => { const o = new THREE.Mesh(geo, m); o.position.set(...p); o.rotation.set(...r); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  mk(rbox(0.32, 0.013, 0.225, 0.006), body, [0, 0.0065, 0]); mk(rbox(0.275, 0.002, 0.1, 0.001), black, [0, 0.0135, -0.03]); mk(rbox(0.1, 0.001, 0.06, 0.0005), dark, [0, 0.0135, 0.07]);
  mk(rbox(0.32, 0.215, 0.007, 0.003), body, [0, 0.112, -0.142], [-0.3, 0, 0]); const m = mk(new THREE.PlaneGeometry(0.3, 0.17), new THREE.MeshBasicMaterial({ color: screen ? 0xeeeeee : 0x8fa6b8 }), [0, 0.115, -0.1365], [-0.3, 0, 0]); m.castShadow = false; if (screen) s.screens.push(m);
}
const grille = std({ color: 0x4b4f55, metalness: 0.85, roughness: 0.55 });
/** Handheld-style microphone at x, y, z, tilted towards the speaker. */
function microphone(s, x, y, z, stand) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.x = 0.75; s.group.add(g); const add = (to, geo, m, p) => { const o = new THREE.Mesh(geo, m); o.position.set(...p); o.castShadow = true; to.add(o); return o; };
  add(g, new THREE.SphereGeometry(0.024, 28, 20), grille, [0, 0, 0]).scale.y = 1.1; add(g, new THREE.CylinderGeometry(0.0245, 0.0245, 0.007, 28), dark, [0, -0.012, 0]); add(g, new THREE.CylinderGeometry(0.02, 0.012, 0.15, 24), black, [0, -0.09, 0]);
  if (stand) { const p = new THREE.Group(); p.position.set(x, 0, z - 0.09); s.group.add(p); add(p, new THREE.CylinderGeometry(0.008, 0.008, stand, 14), dark, [0, stand / 2, 0]); add(p, new THREE.CylinderGeometry(0.13, 0.14, 0.02, 40), dark, [0, 0.01, 0]); add(p, new THREE.CylinderGeometry(0.013, 0.013, 0.05, 16), black, [0, stand, 0]); }
}
function lectern(s, wood, z = -0.74) { s.add(rbox(0.62, 1.06, 0.42, 0.02), wood, [0, 0.53, z]); s.add(rbox(0.74, 0.035, 0.52, 0.012), wood, [0, 1.09, z + 0.02], [0.3, 0, 0]); s.add(rbox(0.297, 0.003, 0.21, 0.001), china, [0, 1.112, z + 0.04], [0.3, 0, 0]); }
/** A window you see the outside photograph through: posts, sill and a little reflection. */
const glass = () => new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.1, roughness: 0.03 });
const face = (x, z, f) => Math.atan2(f[0] - x, f[1] - z);

const builders = {
  async office(s) {
    const [chair, plant, carpet, walnut, plaster, lamp] = await Promise.all([prop('dining_chair_02'), prop('potted_plant_01'), surface('poly_wool_herringbone', 16, 21, { color: new THREE.Color(1.3, 1.5, 1.7) }), surface('black_walnut_veneer_01', 0.6, 0.6, { roughness: 0.42, color: 0x97806c }), surface('painted_plaster_wall', 0.5, 0.5, { color: 0xf0eee8 }), prop('modern_ceiling_lamp_01'), s.load('office')]);
    await s.photo('canary_wharf', { yaw: -2.97, eye: -9, shade: 0, tint: new THREE.Color(1.7, 1.7, 1.7) });
    s.add(new THREE.PlaneGeometry(9.2, 12), carpet, [0, 0, -4], [-PI / 2, 0, 0], false); s.add(new THREE.PlaneGeometry(9.2, 12), std({ color: 0xf2f1ed, roughness: 1 }), [0, 2.95, -4], [PI / 2, 0, 0], false);
    s.add(box(9.2, 2.95, 0.1), walnut, [0, 1.47, -9.5], [0, 0, 0], false); for (let x = -4; x <= 4; x += 1) s.put(box(0.012, 2.95, 0.02), black, [x + 0.5, 1.47, -9.446]);
    s.add(box(0.1, 2.95, 12), plaster, [-4.6, 1.47, -4], [0, 0, 0], false); s.add(box(9.2, 2.95, 0.1), plaster, [0, 1.47, 2], [0, 0, 0], false);
    for (let z = -9.5; z <= 2; z += 1.9) s.put(rbox(0.07, 2.95, 0.12), dark, [4.5, 1.47, z]); s.put(rbox(0.12, 0.12, 12), dark, [4.5, 0.06, -4]); s.put(rbox(0.12, 0.1, 12), dark, [4.5, 2.9, -4]);
    s.add(new THREE.PlaneGeometry(12, 2.8), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.1, roughness: 0.03 }), [4.52, 1.47, -4], [0, -PI / 2, 0], false);
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.45, 1.35) }); for (const x of [-2.4, 2.4]) for (const z of [-1.4, -4.4, -7.4]) { s.put(rbox(0.16, 0.05, 2.1), black, [x, 2.93, z]); s.put(new THREE.BoxGeometry(0.11, 0.012, 2), glow, [x, 2.9, z]); }
    s.scatter(lamp, [-2.6, -4.3, -6].map((z) => [0, 1.98, z]));
    const top = new THREE.Shape(); top.absellipse(0, 0, 0.98, 2.75, 0, PI * 2); const slab = new THREE.ExtrudeGeometry(top, { depth: 0.035, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.008, curveSegments: 80 }); s.add(slab, walnut, [0, 0.755, -4.35], [PI / 2, 0, 0]);
    for (const z of [-3, -5.7]) { s.put(new THREE.CylinderGeometry(0.3, 0.42, 0.7, 40), black, [0, 0.36, z]); }
    const seats = [[-1.28, -2.75], [1.28, -2.75], [-1.45, -3.85], [1.45, -3.85], [-1.45, -4.95], [1.45, -4.95], [-1.2, -6.05], [1.2, -6.05], [0, -7.65]], spots = [];
    seats.forEach(([x, z], i) => {
      const f = [x * 0.4, z + (x ? 1 : 2)], ry = face(x, z, f); s.person(x, z, { rest: 'table' }, f); spots.push([x, 0, z, ry]);
      const k = x ? 0.52 : 0, tx = x * k, tz = x ? z + 0.1 : -6.65, r = x ? Math.sign(x) * PI / 2 : PI; if (i % 3 !== 1) laptop(s, tx, 0.768, tz, r); else { s.put(rbox(0.21, 0.004, 0.297, 0.001), china, [tx, 0.771, tz], [0, r + 0.15, 0]); s.put(new THREE.CylinderGeometry(0.004, 0.004, 0.14, 10), black, [tx, 0.778, tz + 0.03], [PI / 2, 0, r + 0.5]); } s.put(G.cup, china, [tx, 0.768, tz + 0.27]);
    });
    s.scatter(chair, spots); s.scatter(plant, [[-3.85, 0, -8.7, 0.4, 1.25], [3.8, 0, -8.8, 2, 1.1]]);
    laptop(s, 0, 0.768, -1.98, 0, true); s.screen(3.1, 1.74, [0, 1.75, 1.92], [0, PI, 0]); s.add(rbox(3.2, 1.84, 0.05), black, [0, 1.75, 1.945]);
    s.light(new THREE.DirectionalLight(0xfff4e6, 1.2), [9, 6.5, 0], [0, 0, -4.5], { shadow: 8 }); s.light(new THREE.PointLight(0xffe2ba, 2.2), [0, 1.75, -4.3], null, { set: { distance: 7 } });
    return { env: 'small_empty_room_1', envK: 0.75, eye: 1.62, yaw: 0.6, start: [0, -0.17] };
  },

  async auditorium(s) {
    const [planks, velvet] = await Promise.all([surface('old_wood_floor', 1, 1, { color: 0x8a6a50 }), surface('poly_wool_herringbone', 3, 3, { color: 0x9c1420 }), s.load('mixed')]);
    await s.photo('cinema_hall', { yaw: -0.17, tint: 0x94867c, eye: 1.65, floor: -0.6, shade: 0 });
    const wood = std({ color: 0x2b1710, roughness: 0.4 }), near = [], far = [];
    s.add(box(14, 0.6, 5), planks, [0, -0.3, 1.1]); const carpet = std({ color: 0x2c2022, roughness: 1 }), carpetEdge = std({ color: 0x1d1416, roughness: 1, side: THREE.DoubleSide }); s.add(new THREE.PlaneGeometry(14, 5), carpet, [0, -0.62, -3.4], [-PI / 2, 0, 0], false);
    const back = rbox(0.5, 0.62, 0.1, 0.045), seat = rbox(0.5, 0.13, 0.46, 0.05), arm = rbox(0.055, 0.045, 0.36, 0.02), post = rbox(0.04, 0.6, 0.3, 0.015), seats = [];
    for (let r = 0; r < 13; r++) {
      const R = 5 + r * 0.98, y = -0.6 + Math.max(0, r - 1) * 0.17, n = Math.floor((R * 1.15) / 0.62); s.add(new THREE.RingGeometry(R - 0.5, R + 0.5, 80, 1, PI / 2 - 1, 2), carpet, [0, y, 0], [-PI / 2, 0, 0], false); s.add(new THREE.CylinderGeometry(R - 0.5, R - 0.5, 0.17, 80, 1, true, PI - 1, 2), carpetEdge, [0, y - 0.085, 0], [0, 0, 0], false);
      for (let i = -n; i <= n; i++) {
        const a = (i * 0.62) / R; if (Math.abs(a) > 0.78 || Math.abs(i * 0.62) < 0.5) continue; const x = Math.sin(a) * R, z = -Math.cos(a) * R, ry = Math.atan2(-x, -z); seats.push([x, y, z, ry]);
        if (Math.random() < 0.07) continue; (r < 2 && Math.abs(a) < 0.62 ? near : far).push({ x, y, z, ry });
      }
    }
    const chair = new THREE.Group(), c = (g, m, p, rot = [0, 0, 0]) => { const o = new THREE.Mesh(g, m); o.position.set(...p); o.rotation.set(...rot); chair.add(o); };
    c(back, velvet, [0, 0.72, -0.27], [-0.14, 0, 0]); c(seat, velvet, [0, 0.4, 0.0]); for (const x of [-0.29, 0.29]) { c(arm, wood, [x, 0.63, -0.04]); c(post, wood, [x, 0.3, -0.1]); } s.scatter(chair, seats);
    near.forEach((p) => s.person(p.x, p.z, { rest: 'chair' }, [0, 0], p.y)); s.crowds.push(new Crowd(s.cast, far, { seated: true }));
    s.screen(5.6, 3.15, [0, 2.9, 3.5], [0, PI, 0], 0.8); s.add(rbox(0.95, 0.6, 0.12), black, [0, -0.02, -1.15], [-0.85, 0, 0]); s.screen(0.86, 0.484, [0, 0.022, -1.1], [-0.85, 0, 0], 0.7);
    const flare = canvasTex(256, 256, (g) => { const k = g.createRadialGradient(128, 128, 0, 128, 128, 128); k.addColorStop(0, 'rgba(255,250,240,1)'); k.addColorStop(0.08, 'rgba(255,240,215,.55)'); k.addColorStop(0.35, 'rgba(255,230,190,.1)'); k.addColorStop(1, 'rgba(255,230,190,0)'); g.fillStyle = k; g.fillRect(0, 0, 256, 256); });
    for (const x of [-4.4, 4.4]) { const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: flare, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); f.position.set(x, 6.6, -15); f.scale.setScalar(4.5); s.group.add(f); }
    s.light(new THREE.SpotLight(0xffe6c8, 130), [0, 5.6, 3], [0, -0.6, -7], { shadow: 1, set: { angle: 0.85, penumbra: 1, decay: 1.75 } }); s.light(new THREE.PointLight(0xffc890, 10), [0, 1.4, -1.4], null, { set: { distance: 9 } });
    for (const x of [-7, 7]) s.light(new THREE.PointLight(0xffa65c, 16), [x, 4, -9], null, { set: { distance: 14 } });
    return { env: 'cinema_hall', envK: 0.55, envYaw: -0.17, eye: 1.65, yaw: 0.8, start: [0, -0.15] };
  },

  async square(s) {
    const [walnut] = await Promise.all([surface('black_walnut_veneer_01', 1, 1, { roughness: 0.5, color: 0x8a5f40 }), s.load('casual')]); const ground = -0.45;
    await s.photo('piazza_bologni', { yaw: 1.83, eye: 1.68, floor: ground, shade: 0.45 });
    lectern(s, walnut);
    for (const x of [-0.17, 0.17]) { s.put(new THREE.CylinderGeometry(0.0055, 0.0055, 0.16, 10), dark, [x, 1.17, -0.88], [0.2, 0, 0]); microphone(s, x, 1.31, -0.76); }
    s.add(rbox(5, 0.45, 3.4, 0.02), std({ color: 0x26292d, roughness: 0.8 }), [0, -0.23, 0.55]); const mesh = std({ color: 0x191b1e, roughness: 0.75 }); for (const x of [-3.6, 3.6]) { s.add(rbox(0.6, 1.1, 0.55, 0.03), mesh, [x, ground + 1.75, -2.2]); s.add(new THREE.CylinderGeometry(0.02, 0.02, 1.3, 12), dark, [x, ground + 0.65, -2.2]); }
    const far = []; for (let r = 0; r < 14; r++) for (let i = -8 - r; i <= 8 + r; i++) {
      if (Math.random() < 0.2) continue; const x = i * 0.74 + rand(-0.2, 0.2) + (r % 2) * 0.35, z = -3.7 - r * 0.92 + rand(-0.2, 0.2); if (Math.abs(x) > 3 + r * 0.95) continue;
      if (r < 3 && Math.abs(x) < 4) s.person(x, z, { seated: false }, [x * 0.3, 0], ground); else far.push({ x, y: ground, z, ry: Math.atan2(-x * 0.7, -z) });
    }
    s.crowds.push(new Crowd(s.cast.filter((m) => !m.child), far, { seated: false }));
    s.light(new THREE.DirectionalLight(0xffeccf, 1.7), [-8, 12, 3], [0, 0, -7], { shadow: 12 });
    return { env: 'piazza_bologni', envK: 1.25, envYaw: 1.83, eye: 1.68, yaw: 0.85, start: [0, -0.13] };
  },

  async family(s) {
    const [chair, oak, bowl, apple, pear, lemon, wine, cake] = await Promise.all([prop('painted_wooden_chair_02'), surface('old_wood_floor', 1, 1, { roughness: 0.7 }), prop('wooden_bowl_01'), prop('food_apple_01'), prop('food_pears_asian_01'), prop('lemon'), prop('wine_bottles_01'), prop('carrot_cake'), s.load('family')]);
    await s.photo('residential_garden', { yaw: -0.17, tint: 0x8480a8, eye: 1.62, shade: 0.55 });
    s.add(rbox(1.15, 0.05, 6.1, 0.01), oak, [0, 0.735, -4.55]); for (const z of [-1.8, -7.3]) for (const x of [-0.48, 0.48]) s.put(rbox(0.08, 0.72, 0.08), oak, [x, 0.36, z]); s.add(rbox(0.42, 0.004, 6.4, 0.001), linen, [0, 0.763, -4.55]);
    const seats = []; for (let i = 0; i < 6; i++) seats.push([-1.02, -2.2 - i * 0.92], [1.02, -2.2 - i * 0.92]); seats.push([0, -8.15]); const spots = [];
    seats.forEach(([x, z]) => { const f = [x * 0.45, z + (x ? 0.75 : 2)], ry = face(x, z, f); s.person(x, z, { rest: 'table' }, f); spots.push([x, 0, z, ry]); setting(s, x ? Math.sign(x) * 0.4 : 0, 0.761, x ? z + 0.05 : -7.4, x ? Math.sign(x) * PI / 2 : PI, pick(wines)); }); s.scatter(chair, spots.map((p) => [...p, 0.86]));
    s.scatter(bowl, [[0, 0.766, -3.6], [0, 0.766, -5.9]]); const heap = (z) => Array.from({ length: 5 }, (_, i) => [Math.cos(i * 1.26) * 0.07, 0.8, z + Math.sin(i * 1.26) * 0.07, i]); s.scatter(apple, heap(-3.6)); s.scatter(lemon, heap(-5.9).map((p) => [p[0], 0.85, p[2], p[3]])); s.scatter(pear, [[0.05, 0.766, -4.3, 1]]); s.scatter(cake, [[0, 0.768, -4.75]]); s.scatter(wine, [[-0.12, 0.766, -2.9, 1.4, 0.95]]);
    for (const z of [-2.4, -3.2, -5.3, -6.6]) { s.put(G.candle, wax, [0.1, 0.86, z]); s.put(G.flame, flame, [0.1, 0.98, z]); }
    const wood = std({ color: 0x3b2c20, roughness: 0.8 }), cable = std({ color: 0x15130f, roughness: 0.8 }), bulb = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, 2.7, 1.2) }), globe = new THREE.SphereGeometry(0.032, 14, 10), post = [[2.9, 0.6], [-2.9, 0.6], [2.9, -9.2], [-2.9, -9.2]]; for (const [x, z] of post) s.put(new THREE.CylinderGeometry(0.035, 0.045, 3, 14), wood, [x, 1.5, z]);
    for (const [a, b] of [[0, 3], [1, 2], [0, 2], [1, 3], [2, 3]]) { const p = Array.from({ length: 25 }, (_, i) => { const u = i / 24; return new THREE.Vector3(post[a][0] + (post[b][0] - post[a][0]) * u, 2.95 - 0.55 * (1 - (2 * u - 1) ** 2), post[a][1] + (post[b][1] - post[a][1]) * u); }); s.put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 48, 0.006, 5), cable); p.forEach((q, i) => i % 24 && s.put(globe, bulb, [q.x, q.y - 0.05, q.z])); }
    s.light(new THREE.SpotLight(0xffc27a, 15), [0.5, 4.4, -0.6], [0, 0.5, -5], { shadow: 1, set: { angle: 1.1, penumbra: 1, decay: 1.5 } }); s.light(new THREE.PointLight(0xffb868, 4), [0, 2.4, -6.6], null, { set: { distance: 10 } }); const fl = s.light(new THREE.PointLight(0xff9a48, 0.8), [0, 1.1, -3], null, { set: { distance: 5 } }); s.tick.push((t) => { fl.intensity = 0.8 + 0.12 * Math.sin(t * 9) * Math.sin(t * 5.3); });
    return { env: 'residential_garden', envK: 0.4, envYaw: -0.17, eye: 1.62, yaw: 0.55, start: [0, -0.2] };
  },

  async wedding(s) {
    const [chair, candles] = await Promise.all([prop('painted_wooden_chair_01'), prop('brass_candleholders'), s.load('formal')]);
    await s.photo('ballroom', { yaw: 1.48, tint: 0xfff8ee, eye: 1.64, shade: 0.4 });
    const spots = [], far = [], sticks = [], cl = cloth(0.92, 0.74), disc = new THREE.CylinderGeometry(0.925, 0.925, 0.012, 80);
    const table = (cx, cz, near) => {
      s.put(cl, linen, [cx, 0.38, cz]); s.put(disc, linen, [cx, 0.752, cz]); sticks.push([cx, 0.758, cz, rand(0, 6)]);
      for (let i = 0; i < 8; i++) { const a = (i * PI) / 4 + PI / 8, x = cx + Math.sin(a) * 1.3, z = cz + Math.cos(a) * 1.3; setting(s, cx + Math.sin(a) * 0.7, 0.758, cz + Math.cos(a) * 0.7, a, wines[1 + (i % 2)]); if (Math.cos(a) > 0.6) continue; const f = [cx * 0.45, cz * 0.45]; spots.push([x, 0, z, face(x, z, f)]); if (near) s.person(x, z, { rest: 'chair' }, f); else far.push({ x, y: 0, z, ry: face(x, z, f) }); }
    };
    for (const [x, z] of [[-2.5, -4.3], [2.5, -4.3], [0, -7.3]]) table(x, z, true); for (const [x, z] of [[-5.3, -6.8], [5.3, -6.8], [-2.9, -10.2], [2.9, -10.2], [-6.4, -10.8], [6.4, -10.8]]) table(x, z, false);
    s.scatter(chair, spots); s.crowds.push(new Crowd(s.cast, far, { seated: true }));
    candles.updateMatrixWorld(true); const big = new THREE.Group(), box3 = new THREE.Box3(); candles.traverse((m) => { if (!m.isMesh) return; box3.setFromObject(m); if (box3.max.y > 0.6) { const o = m.clone(); m.matrixWorld.decompose(o.position, o.quaternion, o.scale); o.position.x -= (box3.max.x + box3.min.x) / 2; o.position.z -= (box3.max.z + box3.min.z) / 2; big.add(o); } }); if (big.children.length) s.scatter(big, sticks.map(([x, y, z, r]) => [x, y, z, r, 0.72]));
    for (const p of s.people) { p.glass = new THREE.Group(); p.glass.add(new THREE.Mesh(G.bowl, crystal), new THREE.Mesh(G.wine, wines[1])); p.group.add(p.glass); }
    microphone(s, 0.24, 1.38, -0.62, 1.26);
    s.light(new THREE.SpotLight(0xffe3bd, 22), [-1.5, 4.6, 1.5], [0, 0, -6.5], { shadow: 1, set: { angle: 1.05, penumbra: 1, decay: 1.6 } });
    return { env: 'ballroom', envK: 0.85, envYaw: 1.48, eye: 1.64, yaw: 0.8, start: [0, -0.14] };
  },

  async interview(s) {
    const [chair, oak, plant] = await Promise.all([prop('dining_chair_02'), surface('oak_veneer_01', 0.7, 0.7, { roughness: 0.5 }), prop('potted_plant_01'), s.load('panel')]);
    await s.photo('small_empty_room_1', { yaw: 0.0, eye: 1.25, shade: 0.35 });
    s.add(rbox(3, 0.04, 0.95, 0.008), oak, [0, 0.74, -1.35]); s.add(rbox(2.7, 0.66, 0.03, 0.005), oak, [0, 0.39, -1.55]); for (const x of [-1.38, 1.38]) for (const z of [-0.95, -1.75]) s.put(rbox(0.05, 0.72, 0.05, 0.006), dark, [x, 0.36, z]);
    const spots = []; for (const x of [-0.98, 0, 0.98]) { const f = [x * 0.4, 0]; s.person(x, -2.22, { rest: 'table' }, f); spots.push([x, 0, -2.22, face(x, -2.22, f)]); s.put(rbox(0.21, 0.003, 0.297, 0.001), china, [x, 0.763, -1.52], [0, rand(-0.12, 0.12), 0]); s.put(new THREE.CylinderGeometry(0.0045, 0.0045, 0.14, 12), black, [x + 0.16, 0.767, -1.5], [PI / 2, 0, 0.25]); s.put(G.cup, china, [x - 0.24, 0.761, -1.42]); } s.scatter(chair, spots); s.scatter(plant, [[2.15, 0, -3.1, 1, 1.05]]);
    s.light(new THREE.SpotLight(0xfff1dd, 9), [1.4, 2.7, 0.4], [0, 0.8, -2.2], { shadow: 1, set: { angle: 1.1, penumbra: 1, decay: 1.5 } });
    return { env: 'small_empty_room_1', envK: 0.55, eye: 1.25, yaw: 0.5, start: [0, -0.06] };
  },

  async pitch(s) {
    const [chair, plant, carpet, walnut, plaster] = await Promise.all([prop('dining_chair_02'), prop('potted_plant_01'), surface('poly_wool_herringbone', 14, 14, { color: 0x4a5566 }), surface('black_walnut_veneer_01', 0.6, 0.6, { roughness: 0.4, color: 0x8a7462 }), surface('painted_plaster_wall', 0.5, 0.5, { color: 0xb4bcc6 }), s.load('investors')]);
    await s.photo('canary_wharf', { yaw: 0.6, eye: -16, shade: 0, tint: new THREE.Color(0.34, 0.42, 0.72) }); // the same city, at dusk
    s.add(new THREE.PlaneGeometry(8, 9), carpet, [0, 0, -2.5], [-PI / 2, 0, 0], false); s.add(new THREE.PlaneGeometry(8, 9), std({ color: 0x9a9c9f, roughness: 1 }), [0, 2.9, -2.5], [PI / 2, 0, 0], false);
    s.add(box(0.1, 2.9, 9), walnut, [-4, 1.45, -2.5], [0, 0, 0], false); s.add(box(0.1, 2.9, 9), plaster, [4, 1.45, -2.5], [0, 0, 0], false); s.add(box(8, 2.9, 0.1), plaster, [0, 1.45, 2], [0, 0, 0], false);
    for (let x = -4; x <= 4; x += 1.6) s.put(rbox(0.06, 2.9, 0.1), dark, [x, 1.45, -7]); s.put(rbox(8, 0.12, 0.12), dark, [0, 0.06, -7]); s.put(rbox(8, 0.1, 0.12), dark, [0, 2.85, -7]); s.add(new THREE.PlaneGeometry(8, 2.8), glass(), [0, 1.45, -6.98], [0, 0, 0], false);
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 1.45, 1.1) }); for (const z of [-0.8, -5]) { s.put(rbox(5.2, 0.05, 0.14), black, [0, 2.88, z]); s.put(new THREE.BoxGeometry(5.1, 0.012, 0.09), glow, [0, 2.85, z]); } s.put(rbox(3.4, 0.03, 0.05), black, [0, 1.95, -3]); s.put(new THREE.BoxGeometry(3.3, 0.01, 0.03), glow, [0, 1.93, -3]); for (const x of [-1.5, 1.5]) s.put(new THREE.CylinderGeometry(0.003, 0.003, 0.95, 6), black, [x, 2.42, -3]);
    s.add(rbox(4.9, 0.045, 1.15, 0.012), walnut, [0, 0.74, -2.95]); for (const x of [-1.9, 1.9]) s.put(rbox(0.09, 0.72, 0.8), black, [x, 0.36, -2.95]);
    const spots = []; [-1.9, -0.95, 0, 0.95, 1.9].forEach((x, i) => { const z = -3.95 + 0.06 * x * x, f = [x * 0.35, 0]; s.person(x, z, { rest: 'table' }, f); spots.push([x, 0, z, face(x, z, f)]); if (i % 2) laptop(s, x, 0.763, -3.2, PI - x * 0.05, false); else { s.put(rbox(0.21, 0.004, 0.297, 0.001), china, [x, 0.766, -3.2], [0, rand(-0.15, 0.15), 0]); s.put(new THREE.CylinderGeometry(0.004, 0.004, 0.14, 10), black, [x + 0.15, 0.77, -3.18], [PI / 2, 0, 0.3]); } s.put(G.bowl, crystal, [x - 0.27, 0.763, -3.05]); });
    s.scatter(chair, spots); s.scatter(plant, [[-3.45, 0, -6.4, 1, 1.3], [3.45, 0, -6.4, 2.4, 1.2]]); laptop(s, 0, 0.763, -2.62, 0, true); s.screen(2.9, 1.63, [0, 1.65, 1.92], [0, PI, 0]); s.add(rbox(3, 1.73, 0.05), black, [0, 1.65, 1.945]);
    s.light(new THREE.SpotLight(0xffe2bd, 20), [1, 2.8, -0.6], [0, 0.7, -3.9], { shadow: 1, set: { angle: 1.15, penumbra: 1, decay: 1.5 } }); for (const x of [-2.6, 2.6]) s.light(new THREE.PointLight(0xffd9a8, 5), [x, 2.3, -2.4], null, { set: { distance: 8 } });
    return { env: 'small_empty_room_1', envK: 0.85, eye: 1.62, yaw: 0.6, start: [0, -0.13] };
  },

  async video(s) {
    // Every face sits on the line from your eye through its own window in the screen, with its own wall behind it.
    const [oak, plant] = await Promise.all([surface('oak_veneer_01', 0.7, 0.7, { roughness: 0.5 }), prop('potted_plant_01'), s.load('callers')]), eye = 1.24, Z = 1.2, W = 0.6, H = 0.345, gap = 0.014;
    const plaster = await surface('painted_plaster_wall', 0.5, 0.5, { color: 0xb9c4ba }), room = new THREE.Shape(), out = new THREE.Path();
    const sheet = new THREE.Shape(), hw = (W * 3 + gap * 4) / 2, hh = (H * 2 + gap * 3) / 2; sheet.moveTo(-hw, -hh); sheet.lineTo(hw, -hh); sheet.lineTo(hw, hh); sheet.lineTo(-hw, hh); sheet.closePath();
    const wall = (seed) => canvasTex(512, 300, (g) => { const [a, b] = [['#8d9aa3', '#5d6a75'], ['#b79f86', '#7d6651'], ['#7f9484', '#4d6153'], ['#a39bb0', '#665f78'], ['#c0b7a8', '#877c6b']][seed], k = g.createLinearGradient(0, 0, 512, 300); k.addColorStop(0, a); k.addColorStop(1, b); g.fillStyle = k; g.fillRect(0, 0, 512, 300); g.filter = 'blur(7px)'; g.fillStyle = 'rgba(40,30,22,.55)'; const left = seed % 2 ? 20 : 350; for (const y of [70, 150]) { g.fillRect(left, y, 150, 8); for (let i = 0; i < 9; i++) { g.fillStyle = ['#7a3b34', '#d9cfb8', '#35506b', '#8a7a4c', '#40584a'][(i * 3 + seed) % 5]; g.fillRect(left + 6 + i * 15, y - 42 + (i * 7) % 14, 12, 42 - (i * 7) % 14); } g.fillStyle = 'rgba(40,30,22,.55)'; } g.fillStyle = 'rgba(255,244,220,.5)'; g.fillRect(seed % 2 ? 330 : 40, 30, 120, 150); });
    let n = 0; for (const row of [1, 0]) for (const col of [-1, 0, 1]) {
      const x = col * (W + gap), y = (row ? 1 : -1) * (H + gap) / 2, hole = new THREE.Path(); hole.moveTo(x - W / 2, y - H / 2); hole.lineTo(x + W / 2, y - H / 2); hole.lineTo(x + W / 2, y + H / 2); hole.lineTo(x - W / 2, y + H / 2); hole.closePath(); sheet.holes.push(hole);
      if (!row && col === 1) { s.screen(W, H, [x, eye + y, -Z - 0.004], [0, 0, 0], 0.9); continue; } // what you are sharing
      const k = row ? 2.25 : 1, d = 1.95 * k, back = 2.75 * k, p = s.person(0, -d, { rest: 'table' }, [0, 0]); p.alone = true; p.group.scale.setScalar(k); // each at their own desk: no neighbours to look at
      p.group.position.set((x * d) / Z, eye + (y * d) / Z - 1.22 * k, -d); p.group.rotation.y = Math.atan2(-p.group.position.x, d);
      const m = s.add(new THREE.PlaneGeometry(((W + gap) * back) / Z, ((H + gap) * back) / Z), new THREE.MeshBasicMaterial({ map: wall(n++), color: 0xd8d8d8 }), [(x * back) / Z, eye + (y * back) / Z, -back], [0, 0, 0], false); m.receiveShadow = false;
    }
    s.add(new THREE.ShapeGeometry(sheet), new THREE.MeshBasicMaterial({ color: 0x101214 }), [0, eye, -Z], [0, 0, 0], false).receiveShadow = false;
    // The desk stands against a wall, which also hides everything the camera shouldn't see
    const far = 1.36, k = far / Z; for (const [i, [x, y]] of [[-4, -1.3], [4, -1.3], [4, 2.2], [-4, 2.2]].entries()) room[i ? 'lineTo' : 'moveTo'](x, y); for (const [i, [x, y]] of [[-1, -1], [1, -1], [1, 1], [-1, 1]].entries()) out[i ? 'lineTo' : 'moveTo'](x * hw * k, y * hh * k); room.holes.push(out); s.add(new THREE.ShapeGeometry(room), plaster, [0, eye, -far], [0, 0, 0], false);
    for (const x of [-4, 4]) s.add(box(0.1, 3.5, 6), plaster, [x, 1.7, 1.6], [0, 0, 0], false); s.add(rbox(1.1, 0.03, 0.2, 0.006), oak, [1.75, 1.42, -far + 0.1]); [0x7a3b34, 0xd9cfb8, 0x35506b, 0x8a7a4c, 0x40584a, 0xc9a04e, 0x54636e].forEach((c, i) => s.put(rbox(0.035, 0.2 + ((i * 5) % 4) * 0.015, 0.14, 0.003), std({ color: c, roughness: 0.8 }), [1.35 + i * 0.042, 1.54 + ((i * 5) % 4) * 0.0075, -far + 0.09]));
    s.add(rbox(0.5, 0.66, 0.02, 0.004), black, [-1.65, 1.62, -far + 0.012]); s.add(new THREE.PlaneGeometry(0.44, 0.6), new THREE.MeshStandardMaterial({ roughness: 1, map: canvasTex(220, 300, (g) => { g.fillStyle = '#efe7d6'; g.fillRect(0, 0, 220, 300); g.fillStyle = '#c86f4a'; g.beginPath(); g.arc(120, 110, 52, 0, 7); g.fill(); g.fillStyle = '#2f5547'; g.beginPath(); g.moveTo(0, 230); g.quadraticCurveTo(90, 130, 220, 210); g.lineTo(220, 300); g.lineTo(0, 300); g.fill(); g.fillStyle = '#e0b15c'; g.beginPath(); g.moveTo(0, 270); g.quadraticCurveTo(120, 200, 220, 262); g.lineTo(220, 300); g.lineTo(0, 300); g.fill(); }) }), [-1.65, 1.62, -far + 0.024], [0, 0, 0], false);
    const bw = hw * 2 + 0.05, bh = hh * 2 + 0.05; for (const y of [-1, 1]) s.put(rbox(bw, 0.028, 0.045, 0.01), black, [0, eye + y * (hh + 0.012), -Z]); for (const x of [-1, 1]) s.put(rbox(0.028, bh, 0.045, 0.01), black, [x * (hw + 0.012), eye, -Z]);
    s.put(new THREE.CylinderGeometry(0.014, 0.014, 0.03, 20), dark, [0, eye + hh + 0.035, -Z], [PI / 2, 0, 0]); s.put(new THREE.SphereGeometry(0.003, 10, 8), new THREE.MeshBasicMaterial({ color: 0x54d68a }), [0.03, eye + hh + 0.014, -Z + 0.025]);
    s.add(rbox(2.6, 0.035, 0.85, 0.008), oak, [0, 0.72, -1]); s.put(rbox(0.3, 0.012, 0.22, 0.005), dark, [0, 0.745, -Z]); s.put(rbox(0.06, 0.14, 0.03, 0.005), dark, [0, 0.81, -Z - 0.01]); s.put(rbox(0.44, 0.016, 0.14, 0.006), dark, [0, 0.747, -0.82]); s.put(rbox(0.06, 0.022, 0.1, 0.01), dark, [0.34, 0.75, -0.82]); s.put(G.cup, std({ color: 0x3f6b5b, roughness: 0.35 }), [-0.52, 0.738, -0.88]); s.scatter(plant, [[1.14, 0.738, -1.1, 1, 0.26]]);
    s.light(new THREE.DirectionalLight(0xfff3e2, 1.3), [1.5, 3, 2], [0, 1, -2.5], {});
    return { env: 'small_empty_room_1', envK: 0.75, eye, yaw: 0.5, start: [0, -0.02] };
  },

  async lesson(s) {
    const [chair, wood, oak, plaster, plant] = await Promise.all([prop('painted_wooden_chair_01'), surface('old_wood_floor', 4, 6, { color: 0xffe2c4, roughness: 0.75 }), surface('oak_veneer_01', 0.8, 0.8, { roughness: 0.45 }), surface('painted_plaster_wall', 0.5, 0.5, { color: 0xece6d6 }), prop('potted_plant_01'), s.load('learners')]);
    await s.photo('residential_garden', { yaw: 1.2, tint: new THREE.Color(1.5, 1.5, 1.5), eye: 0.4, shade: 0 });
    s.add(new THREE.PlaneGeometry(8.4, 12), wood, [0, 0, -4], [-PI / 2, 0, 0], false); s.add(new THREE.PlaneGeometry(8.4, 12), std({ color: 0xf4f2ea, roughness: 1 }), [0, 3.1, -4], [PI / 2, 0, 0], false);
    s.add(box(0.1, 3.1, 12), plaster, [-4.2, 1.55, -4], [0, 0, 0], false); s.add(box(8.4, 3.1, 0.1), plaster, [0, 1.55, -9.6], [0, 0, 0], false); s.add(box(8.4, 3.1, 0.1), plaster, [0, 1.55, 2], [0, 0, 0], false);
    s.add(box(0.1, 0.95, 12), plaster, [4.2, 0.475, -4], [0, 0, 0], false); s.add(box(0.1, 0.35, 12), plaster, [4.2, 2.925, -4], [0, 0, 0], false); const frame = std({ color: 0xf5f4ef, roughness: 0.5 }); for (let z = -9.6; z <= 2; z += 1.45) s.put(rbox(0.12, 1.85, 0.09), frame, [4.18, 1.85, z]); s.put(rbox(0.2, 0.04, 12), frame, [4.1, 0.96, -4]); s.add(new THREE.PlaneGeometry(12, 1.8), glass(), [4.2, 1.85, -4], [0, -PI / 2, 0], false);
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.25, 1.25, 1.2) }); for (const x of [-2, 2]) for (const z of [-1.5, -4.5, -7.5]) s.put(new THREE.BoxGeometry(0.3, 0.03, 1.4), glow, [x, 3.08, z]);
    // At the back: a pinboard and a clock that tells the real time
    s.add(rbox(3.2, 1.2, 0.04), std({ color: 0xb08a5a, roughness: 1 }), [-1.7, 1.75, -9.52]); const paper = [0xf7f3e8, 0xf2c9a0, 0xa9cbe0, 0xcfe0b0, 0xf3e08c]; for (let i = 0; i < 11; i++) s.add(new THREE.PlaneGeometry(0.21, 0.297), std({ color: paper[i % 5], roughness: 1 }), [-3.05 + (i % 6) * 0.52 + rand(-0.04, 0.04), i < 6 ? 2.02 : 1.52, -9.49], [0, 0, rand(-0.05, 0.05)], false);
    s.add(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 40), frame, [1.6, 2.35, -9.52], [PI / 2, 0, 0], false); s.add(new THREE.TorusGeometry(0.2, 0.014, 12, 48), dark, [1.6, 2.35, -9.5], [0, 0, 0], false); const hands = [[0.1, 0.014], [0.155, 0.009]].map(([l, w]) => { const g = new THREE.BoxGeometry(w, l, 0.004); g.translate(0, l / 2, 0); return s.add(g, black, [1.6, 2.35, -9.49], [0, 0, 0], false); }); let told = 0; s.tick.push((t) => { if (t < told) return; told = t + 5; const d = new Date(), m = d.getMinutes() / 60; hands[0].rotation.z = -2 * PI * ((d.getHours() % 12) + m) / 12; hands[1].rotation.z = -2 * PI * m; });
    const spots = [], leg = new THREE.CylinderGeometry(0.014, 0.014, 0.7, 10), edge = rbox(1.32, 0.028, 0.52, 0.01); for (const z of [-2.5, -4.05, -5.6, -7.15]) for (const x of [-2.35, 0, 2.35]) {
      s.put(edge, oak, [x, 0.72, z]); for (const a of [-0.6, 0.6]) for (const b of [-0.21, 0.21]) s.put(leg, dark, [x + a, 0.35, z + b]);
      for (const a of [-0.33, 0.33]) { const px = x + a, pz = z - 0.62, f = [px * 0.35, 0], here = Math.random() < (z > -5 ? 0.9 : 0.6); spots.push([px, 0, pz, face(px, pz, f), 0.95]); if (!here) continue; s.person(px, pz, { rest: 'table' }, f); s.put(rbox(0.21, 0.006, 0.28, 0.002), pick([china, linen]), [px, 0.738, z - 0.05], [0, rand(-0.2, 0.2), 0]); s.put(new THREE.CylinderGeometry(0.004, 0.004, 0.14, 8), pick([black, wax]), [px + 0.14, 0.74, z - 0.04], [PI / 2, 0, rand(0, 0.6)]); }
    } s.scatter(chair, spots); s.scatter(plant, [[-3.7, 0, -9, 1, 1.1]]);
    s.screen(3.2, 1.8, [0, 1.7, 1.93], [0, PI, 0]); s.add(rbox(3.3, 1.9, 0.04), frame, [0, 1.7, 1.955]);
    s.light(new THREE.DirectionalLight(0xfff0d8, 1.9), [9, 6.5, -1], [0, 0, -5], { shadow: 8 }); s.light(new THREE.PointLight(0xfff6e6, 2), [0, 2.6, -3], null, { set: { distance: 9 } });
    return { env: 'small_empty_room_1', envK: 0.8, eye: 1.62, yaw: 0.75, start: [0, -0.17] };
  },
};

export async function buildVenue(id) {
  const s = new Set3D(), view = await builders[id](s); s.bake(); for (const c of s.crowds) s.group.add(c.group);
  return Object.assign(s, { view, lighting: await lighting(view.env) });
}
/** Free this venue's own GPU memory. Avatars, props and photos stay cached for next time. */
export function disposeVenue(v) {
  for (const p of v.people) p.dispose(); for (const c of v.crowds) c.dispose();
  v.group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); if (o.isLight) o.shadow?.map?.dispose(); });
  for (const x of v.own) x.dispose();
}
