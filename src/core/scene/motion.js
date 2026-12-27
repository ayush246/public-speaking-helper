import * as THREE from 'three';

// Plays motion capture onto a skeleton. When someone changes from one movement to another, what they
// were doing (pose and speed) is carried over and dies away, so nothing starts, stops or flips suddenly.
const A = new THREE.Quaternion(), B = new THREE.Quaternion(), C = new THREE.Quaternion();

/** A value that follows its goal like something with weight: it speeds up and slows down, and never jumps. */
export class Spring {
  constructor(x = 0) { this.x = x; this.v = 0; }
  to(goal, w, dt) { const d = this.x - goal, e = Math.exp(-w * dt), q = (this.v + w * d) * dt; this.v = (this.v - w * q) * e; this.x = goal + (d + q) * e; return this.x; }
  set(x) { this.x = x; this.v = 0; return x; }
}

/** Where a clip is at a moment: four neighbouring poses and how much each counts (a smooth curve through them). */
function at(clip, t) {
  const n = clip.len, f = clip.once ? Math.min(Math.max(t * clip.fps, 0), n - 1.001) : (((t * clip.fps) % n) + n) % n, i = Math.floor(f), x = f - i, x2 = x * x, x3 = x2 * x, k = clip.once ? (j) => Math.min(n - 1, Math.max(0, j)) : (j) => (j + n) % n;
  return { i: [k(i - 1), i, k(i + 1), k(i + 2)], w: [(-x3 + 2 * x2 - x) / 2, (3 * x3 - 5 * x2 + 2) / 2, (-3 * x3 + 4 * x2 + x) / 2, (x3 - x2) / 2] };
}
function rotation(track, { i, w }, out) {
  const r = track, b = i[1] * 4; let x = 0, y = 0, z = 0, q = 0;
  for (let k = 0; k < 4; k++) { const a = i[k] * 4, s = r[a] * r[b] + r[a + 1] * r[b + 1] + r[a + 2] * r[b + 2] + r[a + 3] * r[b + 3] < 0 ? -w[k] : w[k]; x += r[a] * s; y += r[a + 1] * s; z += r[a + 2] * s; q += r[a + 3] * s; }
  return out.set(x, y, z, q).normalize();
}
function place(clip, { i, w }, out) { out.set(0, 0, 0); for (let k = 0; k < 4; k++) { const a = i[k] * 3; out.x += clip.pos[a] * w[k]; out.y += clip.pos[a + 1] * w[k]; out.z += clip.pos[a + 2] * w[k]; } return out; }

/** Put a skeleton straight into a pose. */
export function pose(clip, bones, t, half, only = /./) { const s = at(clip, t); for (const { bone, rot, lower } of clip.tracks) if (bones[bone] && only.test(bone) && lower === (half === 'lower')) rotation(rot, s, bones[bone].quaternion); if (half === 'lower') place(clip, s, bones.Bip01.position); }

/** How long after `from` a movement comes closest to where it was, so a short piece can loop. */
export function period(clip, from, least, most) {
  let best = least, low = Infinity; const a = at(clip, from), a2 = at(clip, from + 0.1);
  for (let t = least; t <= most; t += 1 / 60) { let d = 0; const b = at(clip, from + t), b2 = at(clip, from + t + 0.1); for (const { bone, rot, lower } of clip.tracks) if (!lower && /Arm|Forearm|Hand/.test(bone)) d += 2 - Math.abs(rotation(rot, a, A).dot(rotation(rot, b, B))) - Math.abs(rotation(rot, a2, A).dot(rotation(rot, b2, B))); if (d < low) { low = d; best = t; } }
  return best;
}

/** One half of a body: the clip it plays, and what is left of the movements before it. */
export class Player {
  constructor(bones, half) { this.bones = bones; this.half = half; this.own = new Map(); this.t = 0; this.rate = 1; this.clip = null; this.w = 8; this.shift = [new Spring(), new Spring(), new Spring()]; }
  /** @param secs roughly how long the change takes  @param back another clip for the spine: arms recorded standing up would tip a seated person over */
  play(clip, { from = 0, rate = 1, secs = 0.6, back = null } = {}) {
    const old = this.clip, then = old && [at(old, this.t), at(old, this.t - this.rate / 60)], thenBack = this.back && [at(this.back, this.t), at(this.back, this.t - this.rate / 60)], ahead = [at(clip, from), at(clip, from - rate / 60)], aheadBack = back && [at(back, from), at(back, from - rate / 60)];
    for (const { bone, rot: usual, lower } of clip.tracks) {
      const spine = back && /Spine/.test(bone), rot = spine ? back.tracks.find((x) => x.bone === bone).rot : usual, [next, prior] = spine ? aheadBack : ahead, [was, before] = (this.own.get(bone)?.spine ? thenBack : then) || [];
      if (lower !== (this.half === 'lower') || !this.bones[bone]) continue; let o = this.own.get(bone); if (!o) this.own.set(bone, (o = { track: null, r: [new Spring(), new Spring(), new Spring()] }));
      if (o.track) { // difference between how the joint is now, and turning now, and the new clip
        turned(o.r, A).multiply(rotation(o.track, was, B)); const now = vector(C.copy(A).multiply(rotation(rot, next, B).invert()));
        turned(o.r, A, -1 / 60).multiply(rotation(o.track, before, B)); C.copy(A).multiply(rotation(rot, prior, B).invert()); const last = vector(C, now); o.r.forEach((s, k) => { s.x = now[k]; s.v = Math.min(12, Math.max(-12, (now[k] - last[k]) * 60)); });
      }
      o.track = rot; o.spine = !!spine;
    }
    if (this.half === 'lower') { if (old) { const p = place(old, then[0], new THREE.Vector3()), q = place(clip, ahead[0], new THREE.Vector3()); this.shift.forEach((s, k) => { s.x += p.getComponent(k) - q.getComponent(k); }); } }
    this.clip = clip; this.back = back; this.t = from; this.rate = rate; this.w = 5.2 / Math.max(0.25, secs);
  }
  /** The recorded pose of a joint, without anything carried over. For tests. */
  recorded(bone, out) { const o = this.own.get(bone); return o && rotation(o.track, at(o.spine ? this.back : this.clip, this.t), out); }
  update(dt) {
    this.t += dt * this.rate; const s = at(this.clip, this.t), sb = this.back && at(this.back, this.t);
    for (const [bone, o] of this.own) { for (const r of o.r) if (r.x || r.v) { r.to(0, this.w, dt); if (Math.abs(r.x) < 1e-5 && Math.abs(r.v) < 1e-4) r.set(0); } turned(o.r, A); this.bones[bone].quaternion.copy(A.multiply(rotation(o.track, o.spine ? sb : s, B))); }
    if (this.half === 'lower') { const p = place(this.clip, s, this.bones.Bip01.position); this.shift.forEach((r, k) => p.setComponent(k, p.getComponent(k) + r.to(0, this.w, dt))); }
  }
}
/** Leftover turn as a rotation, now or a moment ahead or back. */
function turned(r, out, ahead = 0) { const x = r[0].x + r[0].v * ahead, y = r[1].x + r[1].v * ahead, z = r[2].x + r[2].v * ahead, a = Math.hypot(x, y, z), k = a > 1e-6 ? Math.sin(a / 2) / a : 0.5; return out.set(x * k, y * k, z * k, Math.cos(a / 2)); }
/** Rotation as axis times angle, on the same side as `near` when given. */
function vector(q, near) {
  let s = near ? 1 : q.w < 0 ? -1 : 1; const l = Math.hypot(q.x, q.y, q.z), f = (sign) => { const a = 2 * Math.atan2(l, sign * q.w), k = l > 1e-6 ? (a / l) * sign : 2 * sign; return [q.x * k, q.y * k, q.z * k]; };
  if (!near) return f(s); const a = f(1), b = f(-1), d = (v) => Math.hypot(v[0] - near[0], v[1] - near[1], v[2] - near[2]); return d(a) <= d(b) ? a : b;
}
