import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { clip } from './assets.js';
import { Spring, period, pose } from './motion.js';
import { rand, phoneMats } from './person.js';

// The far rows. Each avatar's movements are recorded once, vertex by vertex, into a texture.
// The graphics card then plays them back for hundreds of people, each at their own moment,
// easing from one movement into the next.
const TAKES = {
  idleA: { secs: [4.5, 6], fps: 8 }, idleB: { secs: [4.5, 6], fps: 8 }, phone: { secs: [3, 4], fps: 8 }, clap: { secs: [1.4, 2.4], fps: 20, from: 1.5 },
};
const O = new THREE.Object3D(), N = new THREE.Matrix4(), B = new THREE.Matrix4(), Q = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), S = new THREE.Vector3();
const SEAM = 6; // frames blended at the end of a loop, so it has no jump

const HEAD = `
uniform highp sampler2D tPos; uniform highp sampler2D tNor;
attribute vec4 aFrom; attribute vec4 aTo; // frame, next frame, fraction, weight of aTo
vec3 played(highp sampler2D t) {
  int v = gl_VertexID;
  vec3 a = mix(texelFetch(t, ivec2(v, int(aFrom.x)), 0).xyz, texelFetch(t, ivec2(v, int(aFrom.y)), 0).xyz, aFrom.z);
  if (aTo.w <= 0.0) return a;
  vec3 b = mix(texelFetch(t, ivec2(v, int(aTo.x)), 0).xyz, texelFetch(t, ivec2(v, int(aTo.y)), 0).xyz, aTo.z);
  return mix(a, b, aTo.w);
}
`;

export class Crowd {
  constructor(models, spots, { seated = true } = {}) {
    this.spots = spots; this.seated = seated; this.group = new THREE.Group(); this.level = 0.5; this.own = [];
    this.sets = models.map((m, i) => this.record(m, seated, spots.filter((_, k) => k % models.length === i).length)).filter((s) => s.count);
    this.p = spots.map((_, i) => { const idle = Math.random() < 0.5 ? 'idleA' : 'idleB'; return { set: this.sets[i % models.length], slot: Math.floor(i / models.length), idle, from: idle, to: idle, w: 1, ph: rand(0, 60), rate: rand(0.85, 1.15), th: rand(0.05, 0.62), s: rand(0.95, 1.05), yaw: rand(-0.2, 0.2), turn: new Spring(), act: null, at: 0, until: 0, joy: new Spring(), lean: new Spring() }; });
    this.phones = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.14, 0.008), phoneMats[4], spots.length); this.phones.frustumCulled = false; this.group.add(this.phones);
  }
  record(model, seated, count) {
    if (!count) return { count };
    const body = clone(model.scene), g = model.gender, bones = {}, idle = (n) => (seated ? `sit_chair_idle_${n ? 'relaxed_01' : 'neutral_01'}` : `idle_neutral_0${n + 1}`), root = body.getObjectByName('Bip01'), head = body.getObjectByName('Bip01_Head'), hand = body.getObjectByName('Bip01_R_Hand');
    const meshes = []; body.traverse((o) => { if (o.name.startsWith('Bip01')) bones[o.name] ??= o; if (o.isSkinnedMesh && (/^lod/.test(o.name) || /^lod/.test(o.parent.name))) meshes.push(o); });
    // Each piece is cut where the movement comes back to where it began, so claps don't stumble when it repeats.
    let total = 0; const takes = {}; for (const k in TAKES) { const T = TAKES[k], rest = idle(k === 'idleB' ? 1 : 0), lower = clip(`${g}_${rest}`), upper = k === 'phone' ? clip(`${g}_cell_phone_textmessage`) : k === 'clap' ? clip(`${g}_claphands_01`) : lower, secs = period(upper, T.from || 1, ...T.secs), n = Math.round(secs * T.fps); takes[k] = { row: total, n, fps: n / secs, lower, upper }; total += n; }
    const jobs = meshes.map((o) => { const n = o.geometry.attributes.position.count; return { o, n, pos: new Float32Array(n * total * 4), nor: new Float32Array(n * total * 4) }; });
    let phone;
    for (const k in TAKES) {
      const T = TAKES[k], t = takes[k];
      for (let f = -SEAM; f < t.n; f++) {
        const at = (T.from || 1) + f / t.fps; pose(t.lower, bones, at, 'lower'); pose(t.upper, bones, at, 'upper'); if (seated && t.upper !== t.lower) pose(t.lower, bones, at, 'upper', /Spine/); if (!seated) root.position.y *= model.child ? 0.75 : 1;
        body.updateMatrixWorld(true);
        if (k === 'phone') { Q.setFromAxisAngle(X, 0.35); const q = head.getWorldQuaternion(new THREE.Quaternion()).premultiply(Q); head.quaternion.copy(head.parent.getWorldQuaternion(Q).invert().multiply(q)); body.updateMatrixWorld(true); if (!f) phone = hand.getWorldPosition(new THREE.Vector3()); }
        // The frames just before the loop starts are mixed into its last ones.
        for (const j of jobs) f < 0 ? skin(j, t.row + t.n + f, 1, true) : skin(j, t.row + f, f >= t.n - SEAM ? 1 - (f - (t.n - SEAM) + 1) / (SEAM + 1) : 1, false);
      }
    }
    const out = jobs.map(({ o, n, pos, nor }) => {
      const geo = new THREE.BufferGeometry(), src = o.geometry; geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.577), 3)); for (const k of ['uv', 'color']) if (src.attributes[k]) geo.setAttribute(k, src.attributes[k]); geo.setIndex(src.index);
      const from = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage), to = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aFrom', from); geo.setAttribute('aTo', to);
      const tex = (d) => { const h = new Uint16Array(d.length); for (let i = 0; i < d.length; i++) h[i] = THREE.DataUtils.toHalfFloat(d[i]); const t = new THREE.DataTexture(h, n, total, THREE.RGBAFormat, THREE.HalfFloatType); t.needsUpdate = true; t.onUpdate = () => { t.image.data = null; t.onUpdate = null; }; return t; };
      const tPos = { value: tex(pos) }, tNor = { value: tex(nor) }, mat = o.material.clone();
      mat.onBeforeCompile = (sh) => { sh.uniforms.tPos = tPos; sh.uniforms.tNor = tNor; sh.vertexShader = HEAD + sh.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(played(tNor));\n#ifdef USE_TANGENT\nvec3 objectTangent = vec3(tangent.xyz);\n#endif').replace('#include <begin_vertex>', 'vec3 transformed = played(tPos);'); };
      mat.customProgramCacheKey = () => 'crowd'; const m = new THREE.InstancedMesh(geo, mat, count); m.frustumCulled = false; m.receiveShadow = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(m); this.own.push(m, geo, mat, tPos.value, tNor.value); return { m, from, to };
    });
    body.traverse((o) => o.skeleton?.dispose()); return { count, meshes: out, takes, hand: phone };
  }
  /** A share of the crowd does something, spreading through the rows rather than all at once. */
  do(mode, now, secs, share = 1) { for (const p of this.p) if (Math.random() < share) { if (p.act === mode && now > p.at && now < p.until) { p.until = Math.max(p.until, now + secs * rand(0.55, 1.1)); continue; } p.act = mode; p.at = now + rand(0, 0.35) + Math.random() ** 2 * 0.9; p.until = p.at + secs * rand(0.55, 1.1); } }
  update(now, dt) {
    let ph = 0;
    this.spots.forEach((s, i) => {
      const p = this.p[i], on = p.act && now > p.at && now < p.until ? p.act : null; if (p.act && now > p.until) p.act = null;
      const goal = on === 'cheer' ? 'clap' : this.level < p.th + (p.to === 'phone' ? 0.05 : 0) && p.th > 0.2 && !on ? 'phone' : p.idle;
      if (p.w >= 1 && goal !== p.to) { p.from = p.to; p.to = goal; p.w = 0; } if (p.w < 1) p.w = Math.min(1, p.w + dt / (p.to === 'clap' ? 0.5 : 0.9));
      const w = p.w * p.w * (3 - 2 * p.w), t = now + p.ph;
      const joy = p.joy.to(on === 'laugh' ? 1 : 0, 5, dt), turn = p.turn.to(on === 'murmur' ? (p.ph > 30 ? 0.6 : -0.6) : 0, 4, dt), lean = p.lean.to((this.level - 0.5) * (p.th < 0.35 ? 0.16 : 0.08), 1.2, dt);
      O.position.set(s.x, s.y + 0.012 * joy * Math.sin(t * 15 * p.rate), s.z); O.rotation.set(lean - 0.05 * joy + 0.012 * Math.sin(t * 0.8), s.ry + p.yaw + turn + 0.04 * Math.sin(t * 0.23), 0.016 * Math.sin(t * 0.5) + 0.02 * joy * Math.sin(t * 7)); O.scale.setScalar(p.s); O.updateMatrix();
      for (const { m, from, to } of p.set.meshes) { m.setMatrixAt(p.slot, O.matrix); frame(from, p.slot, p.set.takes[p.from], t * p.rate, 0); frame(to, p.slot, p.set.takes[p.to], t * p.rate, w); }
      const held = (p.to === 'phone' ? w : 0) + (p.from === 'phone' ? 1 - w : 0), h = p.set.hand; if (held > 0.02) this.phones.setMatrixAt(ph++, N.makeRotationX(-0.75).scale(S.setScalar(held)).setPosition(h.x + 0.05, h.y + 0.05, h.z + 0.06).premultiply(O.matrix));
    });
    for (const s of this.sets) for (const { m, from, to } of s.meshes) { m.instanceMatrix.needsUpdate = true; from.needsUpdate = true; to.needsUpdate = true; }
    this.phones.count = ph; this.phones.instanceMatrix.needsUpdate = true;
  }
  dispose() { for (const x of this.own) x.dispose(); this.phones.geometry.dispose(); this.phones.dispose(); }
}
function frame(attr, slot, take, t, w) { const f = (t * take.fps) % take.n, a = Math.floor(f), i = slot * 4, d = attr.array; d[i] = take.row + a; d[i + 1] = take.row + ((a + 1) % take.n); d[i + 2] = f - a; d[i + 3] = w; }

/** Write one frame of one mesh, skinned by hand: far quicker than asking three.js vertex by vertex. */
function skin({ o, n, pos, nor }, row, weight, lead) {
  const g = o.geometry.attributes, sk = o.skeleton, mats = sk.bones.map((b, i) => B.multiplyMatrices(b.matrixWorld, sk.boneInverses[i]).multiply(o.bindMatrix).elements.slice());
  const P = g.position, NO = g.normal, I = g.skinIndex, W = g.skinWeight;
  for (let v = 0, at = row * n * 4; v < n; v++, at += 4) {
    const x = P.getX(v), y = P.getY(v), z = P.getZ(v), nx = NO.getX(v), ny = NO.getY(v), nz = NO.getZ(v); let a = 0, b = 0, c = 0, d = 0, e = 0, f = 0;
    for (let k = 0; k < 4; k++) { const w = W.getComponent(v, k); if (!w) continue; const m = mats[I.getComponent(v, k)]; a += w * (m[0] * x + m[4] * y + m[8] * z + m[12]); b += w * (m[1] * x + m[5] * y + m[9] * z + m[13]); c += w * (m[2] * x + m[6] * y + m[10] * z + m[14]); d += w * (m[0] * nx + m[4] * ny + m[8] * nz); e += w * (m[1] * nx + m[5] * ny + m[9] * nz); f += w * (m[2] * nx + m[6] * ny + m[10] * nz); }
    const l = 1 / (Math.hypot(d, e, f) || 1); d *= l; e *= l; f *= l;
    if (lead) { pos[at] = a; pos[at + 1] = b; pos[at + 2] = c; nor[at] = d; nor[at + 1] = e; nor[at + 2] = f; } // stored for the seam, mixed when the loop gets there
    else if (weight < 1) { const r = 1 - weight; pos[at] = pos[at] * r + a * weight; pos[at + 1] = pos[at + 1] * r + b * weight; pos[at + 2] = pos[at + 2] * r + c * weight; nor[at] = nor[at] * r + d * weight; nor[at + 1] = nor[at + 1] * r + e * weight; nor[at + 2] = nor[at + 2] * r + f * weight; }
    else { pos[at] = a; pos[at + 1] = b; pos[at + 2] = c; nor[at] = d; nor[at + 1] = e; nor[at + 2] = f; }
  }
}
