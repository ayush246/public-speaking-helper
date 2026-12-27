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
    s.add(rbox(0.62, 1.06, 0.42, 0.02), walnut, [0, 0.53, -0.74]); s.add(rbox(0.74, 0.035, 0.52, 0.012), walnut, [0, 1.09, -0.72], [0.3, 0, 0]); s.add(rbox(0.297, 0.003, 0.21, 0.001), china, [0, 1.112, -0.7], [0.3, 0, 0]);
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
