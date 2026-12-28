import * as THREE from 'three';
import { castMinds } from '../live/people.js';
import { MOODS } from '../scenarios.js';
import { Director } from './director.js';

const V = new THREE.Vector3(), SECS = { nod: 1.8, smile: 4, laugh: 2.2, puzzled: 3.5, shake: 1.8, surprised: 2.2, write: 4, whisper: 3, bored: 5, lean: 5, moved: 5, clap: 2.6 };
/** Plays a finished talk back to the room: people attend and react as they did then, in time with the recording. */
export class Replay {
  constructor({ stage, sound, scenario, report, landed, moments, onTags }) {
    Object.assign(this, { stage, sound, landed, moments, onTags }); this.attention = report.attention; this.next = 0; this.last = -9; this.tags = []; this.habitAt = 0;
    const people = stage.venue.people, minds = castMinds(scenario.id, people); this.byRole = new Map(minds.map((p) => [p.mind.role, p]));
    this.director = new Director({ stage, sound, link: null, scenario, mood: MOODS[report.mood] || MOODS.neutral, minds, on: { caption() {}, moment() {} } });
    this.director.phase = 'live'; for (const p of people) p.lean = (Math.random() - 0.5) * 0.24;
  }
  level(t) { const a = this.attention, i = a.findIndex((p) => p.t >= t); if (i < 0) return a.at(-1)?.v ?? 0.5; if (!i) return a[0].v; const p = a[i - 1], q = a[i]; return p.v + ((q.v - p.v) * (t - p.t)) / Math.max(0.01, q.t - p.t); }
  /** @param t seconds into the talk @param playing whether the recording is running */
  update(dt, t, playing) {
    const { stage, director: d } = this, now = stage.time, v = this.level(t), jumped = t < this.last - 0.3 || t > this.last + 1.5; this.sound?.listen(stage.camera);
    if (jumped) { this.next = this.landed.findIndex((l) => l.t >= t - 0.5); if (this.next < 0) this.next = this.landed.length; this.setTags([]); for (const p of stage.venue.people) { p.plan = null; p.attention = v + p.lean; if (p.busy(now)) p.do('listen', now, 0.4); } } this.last = t;
    for (const p of stage.venue.people) p.attention += (Math.min(1, Math.max(0, v + p.lean)) - p.attention) * (1 - Math.exp(-1.2 * dt)); for (const k of stage.venue.crowds) k.level = v;
    if (playing) while (this.next < this.landed.length && this.landed[this.next].t <= t) this.react(this.landed[this.next++], now);
    if (now > this.habitAt) { this.habitAt = now + 0.8 + Math.random(); const p = stage.venue.people[Math.floor(Math.random() * stage.venue.people.length)]; if (!p.busy(now) && !p.plan) d.habit(p, now); }
    if (this.tags.length && now > this.tagsUntil) this.setTags([]);
  }
  react(l, now) {
    const tags = []; let laughs = 0;
    for (const w of l.who) { const p = this.byRole.get(w.role); if (!p) continue; const late = (1 - p.mind.quick) * 0.7; p.soon(w.act === 'write' && !(p.rest === 'table' && p.seated) ? 'nod' : w.act, now, SECS[w.act] || 2.5, late, w.act === 'whisper' ? this.director.neighbour(p)?.headWorld() : null); if (w.act === 'laugh') laughs++; for (const q of stage(this).people) if (q.follows === p && Math.random() < 0.5) q.soon(w.act === 'write' ? 'nod' : w.act, now, (SECS[w.act] || 2.5) * 0.8, late + 0.3 + Math.random() * 0.8); tags.push({ p, name: w.name, act: w.act }); }
    if (laughs) { this.sound?.laugh(Math.min(1, laughs / 3), tags.find((x) => x.act === 'laugh').p.headWorld().clone()); for (const k of stage(this).crowds) k.do('laugh', now, 2.4, 0.3 + laughs * 0.2); }
    this.tagsUntil = now + 5; this.setTags(tags);
  }
  setTags(tags) { if (!tags.length && !this.tags.length) return; this.tags = tags; this.onTags(tags.map(({ name, act }) => ({ name, act }))); }
  /** Where each name tag belongs, in CSS pixels, or null if that person is out of sight. */
  places() { const c = this.stage.camera, all = this.tags.map(({ p }) => { p.headWorld(V); V.y += 0.27 * (p.group.scale.y || 1); V.project(c); return V.z > 1 || Math.abs(V.x) > 1 || Math.abs(V.y) > 1 ? null : { x: ((V.x + 1) / 2) * innerWidth, y: ((1 - V.y) / 2) * innerHeight }; });
    // Nearest the bottom keeps its place; the others move up until they can be read
    const put = []; for (const p of all.filter(Boolean).sort((a, b) => b.y - a.y)) { for (const q of [...put].sort((a, b) => b.y - a.y)) if (Math.abs(p.x - q.x) < 190 && Math.abs(p.y - q.y) < 38) p.y = q.y - 38; put.push(p); } return all; }
  stop() { this.stage.onFrame = () => {}; this.director.stop(); this.sound?.leave(); for (const p of this.stage.venue?.people || []) { p.plan = null; p.lookAway = null; } }
}
const stage = (r) => r.stage.venue;
