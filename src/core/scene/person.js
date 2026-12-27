import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { clip } from './assets.js';
import { Player, Spring } from './motion.js';

export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const pick = (a) => a[Math.floor(Math.random() * a.length)];
const { clamp, damp, smoothstep } = THREE.MathUtils;
const V = new THREE.Vector3(), W = new THREE.Vector3(), P = new THREE.Vector3(), FWD = new THREE.Vector3(), SIDE = new THREE.Vector3();
const A = new THREE.Quaternion(), B = new THREE.Quaternion(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), D = new THREE.Quaternion(), I = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), EYES = ['Bip01_LEye', 'Bip01_REye'];

export const phoneGeo = new THREE.BoxGeometry(0.07, 0.145, 0.008), phoneMats = [0, 1, 2, 3, 4].map(() => new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.3 }));
phoneMats.splice(4, 1, new THREE.MeshStandardMaterial({ color: 0x0c0d10, emissive: 0xb9d2ff, emissiveIntensity: 1.1 }), phoneMats[0]);

// What the arms do for each reaction. The legs always keep the resting clip.
const ACTS = {
  yawn: (p) => (p.seated ? `sit_${p.rest}_idle_yawn` : 'idle_yawn_01'),
  cough: (p) => (p.seated ? `sit_${p.rest}_idle_cough` : 'idle_cough_01'),
  chin: (p) => (p.seated ? `sit_${p.rest}_idle_touch_face` : 'idle_touch_face_01'),
  write: (p) => (p.seated ? `sit_${p.rest}_gestic_thoughtful` : null),
  puzzled: (p) => (p.seated && p.warmth < 0.6 ? `sit_${p.rest}_gestic_thoughtful` : null),
  bored: (p) => (p.seated ? `sit_${p.rest}_idle_touch_face` : 'idle_waiting_01'),
  phone: () => 'cell_phone_textmessage',
  clap: (p) => (p.warmth > 0.6 ? 'claphands_02' : 'claphands_01'),
  cheer: (p) => (p.warmth > 0.8 ? 'cheer_03' : 'cheer_01'),
  laugh: (p) => p.seated ? null : (p.warmth > 0.6 ? 'gestic_laugh_loud' : 'gestic_laugh_low'),
  speak: (p) => (p.seated ? null : 'gestic_talk_neutral_01'),
};
const FACES = { neutral: {}, smile: { smile: 0.75 }, laugh: { smile: 1, jaw: 0.35, blink: 0.35, browUp: 0.3 }, frown: { frown: 0.55, brow: 0.4 }, yawn: { jaw: 0.95, blink: 0.9, browUp: 0.5 }, cough: { jaw: 0.35, blink: 0.7 }, doze: { blink: 1, jaw: 0.08 }, puzzled: { brow: 0.75, frown: 0.2 }, surprised: { browUp: 1, o: 0.35, jaw: 0.18 }, moved: { smile: 0.4, browUp: 0.45, brow: 0.35, blink: 0.25 }, bored: { blink: 0.45, frown: 0.25 }, lean: { browUp: 0.3 }, shake: { frown: 0.4, brow: 0.35 }, clap: { smile: 0.5 } };
const MORPHS = { blink: ['blinkL', 'blinkR'], smile: ['smileL', 'smileR'], frown: ['frownL', 'frownR'], brow: ['browL', 'browR'], browUp: ['browUp'], jaw: ['jaw'], o: ['o'] };

const wrap = (x) => x - Math.PI * 2 * Math.round(x / (Math.PI * 2));

export class Person {
  /** @param model a loaded avatar from assets.js */
  constructor(model, { seated = true, rest = 'chair' } = {}) {
    this.model = model; this.seated = seated; this.rest = rest; this.g = model.gender;
    this.group = new THREE.Group(); const body = (this.body = clone(model.scene)); this.group.add(body);
    this.scale = model.child ? 0.75 : 1; // the director avoids asking children to put questions
    const drop = []; this.faces = []; this.bones = {};
    body.traverse((o) => {
      if (o.isBone || o.name.startsWith('Bip01')) this.bones[o.name] ??= o;
      if (!o.isMesh) return;
      if (/^lod/.test(o.name) || /^lod/.test(o.parent.name)) return drop.push(o);
      o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; if (o.morphTargetInfluences) this.faces.push(o);
    });
    drop.forEach((o) => o.removeFromParent());
    this.group.updateMatrixWorld(true);
    const b = this.bones, fwd = (bone) => new THREE.Vector3(0, 0, 1).applyQuaternion(bone.getWorldQuaternion(Q).invert());
    this.look = [[b.Bip01_Neck, 0.35], [b.Bip01_Head, 0.85]].map(([bone, w]) => ({ bone, w, f: fwd(bone) })); this.eyes = EYES.map((n) => b[n]).filter(Boolean).map((bone) => ({ bone, w: 1, f: fwd(bone), rest: bone.quaternion.clone() }));
    this.standing = b.Bip01.position.y / 0.9; // leg length relative to the captured actor

    this.legs = new Player(b, 'lower'); this.arms = new Player(b, 'upper'); this.plan = null; this.mouth = null;
    this.warmth = rand(0.2, 1); this.patience = rand(-0.14, 0.14); this.attention = rand(0.45, 0.65); this.phase = rand(0, 100);
    this.idles = seated ? ['idle_neutral_01', 'idle_neutral_02', 'idle_relaxed_01', 'idle_waiting_01'].map((c) => `sit_${rest}_${c}`) : ['idle_neutral_01', 'idle_neutral_02', 'idle_neutral_03', 'idle_waiting_01', 'gestic_listen_neutral_01'];
    this.idle = pick(this.idles); this.legs.play(clip(`${this.g}_${this.idle}`), { from: this.phase, rate: 0.9 }); this.play(this.idle); this.nextRest = rand(5, 25);

    this.phone = new THREE.Mesh(phoneGeo, phoneMats); this.phone.visible = false; this.group.add(this.phone);
    this.face = {}; for (const k in MORPHS) this.face[k] = 0;
    this.nextBlink = rand(0, 4); this.blink = 0; this.act = null; this.actUntil = 0; this.lookAway = null; this.nodT = this.shakeT = 0; this.nodRate = rand(5.4, 8); this.quick = rand(5, 7.5); this.first = true; this.bow = 0.2; this.glance = { x: 0, y: 0, at: 0 };
    this.s = {}; for (const k of ['lean', 'look', 'nod', 'shake', 'laugh', 'down', 'raise', 'hold', 'talk', 'yaw', 'pitch', 'eyeYaw', 'eyePitch']) this.s[k] = new Spring(k === 'look' ? 1 : 0);
  }
  /** Move over to another movement of the upper body. */
  play(name, secs = 0.6) {
    if (this.current === name) return; this.current = name; const c = clip(`${this.g}_${name}`), rest = this.idles.includes(name);
    this.arms.play(c, { from: rest ? this.legs.t : c.once ? 0 : rand(0, 0.4), rate: rest ? 0.9 : rand(0.92, 1.06), secs, back: this.seated && !name.startsWith('sit') ? clip(`${this.g}_${this.idle}`) : null });
  }
  /** Nobody sits the same way for ever. */
  settle(now) {
    this.nextRest = now + rand(9, 26); const next = pick(this.idles); if (next === this.idle) return; const was = this.idle; this.idle = next;
    this.legs.play(clip(`${this.g}_${next}`), { from: rand(0, 5), rate: 0.9, secs: 1.8 }); if (this.current === was) this.play(next, 1.8);
  }
  do(act, now, secs) {
    const c = ACTS[act]?.(this), one = c && clip(`${this.g}_${c}`); if (one?.once) { if (this.current === c) this.current = null; secs = one.secs - 0.7; } // a yawn is finished, not cut off
    this.act = act; this.actFrom = now; this.actUntil = now + secs; if (act === 'nod' && this.s.nod.x < 0.02) this.nodT = 0; if (act === 'shake' && this.s.shake.x < 0.02) this.shakeT = 0;
    this.play(c || this.idle, act === 'clap' ? 0.55 : c ? 0.75 : 0.9);
  }
  /** React in a moment, at this person's own speed. A newer reaction replaces one that hasn't started. */
  soon(act, now, secs, delay, look = null) { this.plan = { at: now + delay, act, secs, look }; }
  busy(now) { return this.act && now < this.actUntil; }
  headWorld(v = new THREE.Vector3()) { return this.bones.Bip01_Head.getWorldPosition(v); }

  /** Something in the right hand, which comes and goes gently. */
  held(o, size, along, y) { o.visible = size > 0; if (!o.visible) return; const h = this.bones.Bip01_R_Hand; h.updateWorldMatrix(true, false); o.scale.setScalar(size); o.position.copy(this.group.worldToLocal(h.localToWorld(V.set(along, 0, 0)))); o.position.y += y; }

  /** Turn a bone by a world-space rotation. */
  turn(bone, dq) { bone.parent.getWorldQuaternion(Q2); bone.getWorldQuaternion(Q).premultiply(dq); bone.quaternion.copy(Q2.invert().multiply(Q)); bone.updateWorldMatrix(false, false); }
  point(bone, child, dir, w) { bone.updateWorldMatrix(true, false); child.updateWorldMatrix(false, false); W.setFromMatrixPosition(child.matrixWorld).sub(P.setFromMatrixPosition(bone.matrixWorld)).normalize(); this.turn(bone, D.setFromUnitVectors(W, dir).slerp(I, 1 - w)); }

  /** Turn a bone so that it faces yaw, pitch. Turn first, then tilt: a direct rotation would cock the head sideways.
   *  From straight down there is no left or right, so there it takes the shortest way. */
  aimBone({ bone, f, w }, yaw, pitch) {
    bone.updateWorldMatrix(false, false); W.copy(f).applyQuaternion(bone.getWorldQuaternion(Q)); const y0 = Math.atan2(W.x, W.z), dy = wrap(yaw - y0) * w, tilt = (Math.asin(clamp(W.y, -1, 1)) - pitch) * w, sure = smoothstep(W.x * Math.sin(yaw) + W.z * Math.cos(yaw), 0, 0.35);
    A.identity(); if (sure < 1) { V.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)); A.setFromUnitVectors(W, V).slerp(I, 1 - w); }
    if (sure > 0) { D.setFromAxisAngle(UP, dy); B.setFromAxisAngle(V.set(Math.cos(y0 + dy), 0, -Math.sin(y0 + dy)), tilt).multiply(D); A.slerp(B, sure); }
    this.turn(bone, A);
  }

  update(now, dt, eye) {
    if (this.frozen) return; // a video call that hangs
    const t = now + this.phase, a = this.attention, s = this.s;
    if (this.act && now > this.actUntil) { this.act = null; this.lookAway = null; this.play(this.idle, 0.9); }
    if (this.plan && now > this.plan.at) { const q = this.plan; this.plan = null; if (this.act !== 'speak' && this.act !== 'hand') { this.do(q.act, now, q.secs); this.lookAway = q.look; } }
    if (now > this.nextRest) this.settle(now);
    const act = this.act, b = this.bones; this.legs.update(dt); this.arms.update(dt); if (!this.seated) b.Bip01.position.y *= this.standing;
    this.group.getWorldQuaternion(Q); FWD.set(0, 0, 1).applyQuaternion(Q); SIDE.set(1, 0, 0).applyQuaternion(Q); const front = Math.atan2(FWD.x, FWD.z);

    // Posture: interested people come forward, bored ones sink back
    s.lean.to(act === 'phone' ? 0.1 : act === 'lean' ? 0.2 : act === 'bored' ? -0.09 : act === 'laugh' ? -0.05 : (a - 0.5) * (this.seated ? 0.34 : 0.1), 2.6, dt);
    b.Bip01_Spine.updateWorldMatrix(true, false); this.turn(b.Bip01_Spine, D.setFromAxisAngle(SIDE, s.lean.x));

    // Eyes go first, then the head follows, as far as a neck allows
    const down = act === 'phone' || act === 'write' || act === 'doze', free = act === 'yawn' || act === 'cough', to = !this.alone && this.lookAway || eye;
    s.look.to(down ? 0 : free ? 0.3 : 1, 6, dt); s.down.to(down ? 1 : 0, 6, dt); if (down) this.bow = damp(this.bow, act === 'phone' ? 0.08 : 0.35, 5, dt);
    b.Bip01_Neck.updateWorldMatrix(true, false); b.Bip01_Head.updateWorldMatrix(false, false); V.copy(to).sub(P.setFromMatrixPosition(b.Bip01_Head.matrixWorld)); const flat = Math.hypot(V.x, V.z), yaw = clamp(wrap(Math.atan2(V.x, V.z) - front), -1.15, 1.15), pitch = Math.atan2(V.y, flat);
    if (this.first) { s.yaw.set(yaw); s.eyeYaw.set(yaw); s.pitch.set(pitch); s.eyePitch.set(pitch); this.first = false; }
    if (now > this.glance.at) { const far = Math.random() < 0.15; this.glance = { x: rand(-1, 1) * (far ? 0.12 : 0.025), y: rand(-1, 1) * (far ? 0.06 : 0.02), at: now + (far ? rand(0.3, 0.7) : rand(0.5, 2.8)) }; } // eyes are never quite still
    if (Math.abs(yaw - s.eyeYaw.x) > 0.5 && this.blink <= 0 && this.nextBlink - now > 0.6) this.nextBlink = now; // people blink when they look elsewhere
    s.eyeYaw.to(yaw + this.glance.x, 28, dt); s.eyePitch.to(pitch + this.glance.y, 28, dt); s.yaw.to(yaw, this.quick, dt); s.pitch.to(clamp(pitch - 0.05, -0.75, 0.5), this.quick, dt);
    for (const l of this.look) this.aimBone({ ...l, w: l.w * s.look.x }, front + s.yaw.x, s.pitch.x);

    s.nod.to(act === 'nod' ? 1 : 0, 9, dt); s.shake.to(act === 'shake' ? 1 : 0, 9, dt); s.laugh.to(act === 'laugh' ? 1 : 0, 7, dt); this.nodT += dt; this.shakeT += dt; s.talk.to(this.mouth || 0, 7, dt);
    const nod = 0.12 * s.nod.x * Math.sin(this.nodT * this.nodRate) * (0.55 + 0.45 * Math.exp(-this.nodT * 0.7)) + s.down.x * this.bow + 0.025 * s.laugh.x * Math.sin(t * 13) + 0.015 * Math.sin(t * 0.9) + 0.09 * s.talk.x * Math.sin(t * 2.7), swing = 0.14 * s.shake.x * Math.sin(this.shakeT * (this.nodRate - 1)) + 0.02 * Math.sin(t * 0.6) + 0.1 * s.talk.x * Math.sin(t * 1.7);
    this.turn(b.Bip01_Head, D.setFromAxisAngle(SIDE, nod)); this.turn(b.Bip01_Head, D.setFromAxisAngle(UP, swing));
    if (this.eyes.length) { // relative to where the head has got to, and never into the corners
      const h = this.look[1]; W.copy(h.f).applyQuaternion(h.bone.getWorldQuaternion(Q)); const hy = Math.atan2(W.x, W.z), hp = Math.asin(clamp(W.y, -1, 1)), k = s.look.x, y = hy + k * clamp(wrap(front + s.eyeYaw.x - hy), -0.5, 0.5), p = hp + k * clamp(s.eyePitch.x - hp, -0.35, 0.3);
      for (const e of this.eyes) { e.bone.quaternion.copy(e.rest); this.aimBone(e, y, p); }
    }

    // Raised hand, or a raised glass. The upper arm travels by way of the front, as shoulders do.
    const up = act === 'hand' ? 1 : act === 'toast' ? 0.55 : 0; if (up) this.raiseTo = up; const k = s.raise.to(up ? 1 : 0, 6.5, dt);
    if (k > 0.0005) {
      const hi = this.raiseTo === 1, g = this.group.quaternion, arm = b.Bip01_R_UpperArm, fore = b.Bip01_R_Forearm, one = smoothstep(k, 0, 0.75), two = smoothstep(k, 0.25, 1);
      arm.updateWorldMatrix(true, false); fore.updateWorldMatrix(false, false); W.setFromMatrixPosition(fore.matrixWorld).sub(P.setFromMatrixPosition(arm.matrixWorld)).normalize(); V.set(-0.35, 0.1, 0.93).applyQuaternion(g).normalize();
      D.setFromUnitVectors(W, V).slerp(I, 1 - one); this.turn(arm, D); W.set(-0.28, hi ? 0.9 : -0.25, hi ? 0.3 : 0.7).applyQuaternion(g).normalize(); this.turn(arm, D.setFromUnitVectors(V, W).slerp(I, 1 - two));
      this.point(fore, b.Bip01_R_Hand, V.set(hi ? 0.05 : -0.05, 1, hi ? 0.12 : 0.55).applyQuaternion(g).normalize(), smoothstep(k, 0, 1));
    }
    if (this.glass) this.held(this.glass, smoothstep(k, 0.25, 0.6), 8, -0.03);
    const hold = s.hold.to(act === 'phone' && now > this.actFrom + 0.35 ? 1 : 0, 11, dt); this.held(this.phone, hold < 0.02 ? 0 : Math.min(1, hold), 9, 0); if (this.phone.visible) this.phone.lookAt(b.Bip01_Head.getWorldPosition(V)); // screen towards its owner

    // A yawn or cough shows, and sounds, when the hand gets there
    let cover = 1; if (free) { b.Bip01_Head.updateWorldMatrix(true, false); W.setFromMatrixPosition(b.Bip01_Head.matrixWorld); cover = 9; for (const h of [b.Bip01_R_Hand, b.Bip01_L_Hand]) { h.updateWorldMatrix(true, false); cover = Math.min(cover, P.setFromMatrixPosition(h.matrixWorld).distanceTo(W)); } cover = 1 - smoothstep(cover, 0.22, 0.42); if (this.onCover && cover > 0.7 && now > this.actFrom + 0.5) { this.onCover(); this.onCover = null; } } else this.onCover = null;

    // Face
    if (now > this.nextBlink) { this.blink = 0.15; this.nextBlink = now + rand(1.8, 6); } this.blink = Math.max(0, this.blink - dt);
    const mood = FACES[act] || (act === 'smile' || act === 'toast' || (a > 0.64 && this.warmth > 0.4) ? FACES.smile : a < 0.27 ? FACES.frown : FACES.neutral);
    const talk = this.mouth != null ? Math.min(0.6, this.mouth * 1.1) : act === 'speak' || act === 'whisper' ? clamp(0.2 + 0.25 * Math.sin(t * 13) + 0.2 * Math.sin(t * 7.3), 0, 0.55) : 0;
    for (const k in MORPHS) {
      let v = (mood[k] || 0) * cover; if (k === 'blink') v = Math.max(v, this.blink > 0 ? 1 : down ? 0.45 : a < 0.28 ? 0.35 : 0); if (k === 'jaw') v = Math.max(v, talk); if (k === 'o' && this.mouth != null) v = Math.max(v, talk * 0.35 * (1 + Math.sin(t * 9))); if (k === 'smile' && mood === FACES.smile) v *= 0.55 + 0.5 * this.warmth;
      this.face[k] = damp(this.face[k], v, k === 'blink' ? 30 : talk ? 22 : 7, dt);
      for (const m of this.faces) for (const n of MORPHS[k]) { const i = m.morphTargetDictionary[n]; if (i != null) m.morphTargetInfluences[i] = this.face[k]; }
    }
  }
  dispose() { this.body.traverse((o) => o.skeleton?.dispose()); }
}
