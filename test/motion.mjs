// Looks for jerks in how people move. Everyone in a room acts out hundreds of reactions at a fixed 60 frames a second,
// and every joint is watched for turning far faster than on the frames around it. Usage: node test/motion.mjs [seconds per room] [room...]
import { openApp } from './lib/app.mjs';
const secs = Number(process.argv[2] || 240), rooms = process.argv.length > 3 ? process.argv.slice(3) : ['office', 'interview', 'family', 'wedding'];
const app = await openApp({ port: Number(process.env.PORT || 5260) }), { page } = app; let total = 0;
try {
  for (const room of rooms) {
    await page.evaluate((v) => { const g = window.__greenroom; g.set({ venue: v }); return g.loadRoom(); }, room); await page.waitForFunction((x) => window.__greenroom.stage.at === x, room, { timeout: 60000 });
    const r = await page.evaluate(async (secs) => {
      const { stage } = window.__greenroom; stage.idle = true; const eye = stage.camera.position.clone(), people = stage.venue.people, dt = 1 / 60, ACTS = ['nod', 'smile', 'laugh', 'puzzled', 'shake', 'surprised', 'write', 'whisper', 'bored', 'lean', 'moved', 'clap', 'cheer', 'phone', 'yawn', 'cough', 'chin', 'doze', 'listen', 'speak', 'hand'];
      const NAMES = ['Bip01_Spine', 'Bip01_Head', 'Bip01_L_UpperArm', 'Bip01_R_UpperArm', 'Bip01_L_Forearm', 'Bip01_R_Forearm', 'Bip01_L_Hand', 'Bip01_R_Hand', 'Bip01_L_Thigh', 'Bip01_R_Calf'], found = {}, worst = []; let t = stage.time, frames = 0, bad = 0, props = 0, moves = 0;
      const S = people.map(() => ({ next: 0, q: {}, v: {}, phone: null })), rnd = (a, b) => a + Math.random() * (b - a);
      for (let f = 0; f < secs * 60; f++) {
        t += dt; if (f % 600 === 0) await new Promise((r) => setTimeout(r));
        people.forEach((p, i) => {
          const s = S[i]; if (t > s.next) { s.next = t + rnd(0.5, 6); s.last = ACTS[Math.floor(Math.random() * ACTS.length)]; s.at = t; moves++; const away = Math.random() < 0.3 ? eye.clone().set(rnd(-6, 6), rnd(0.3, 2), rnd(-9, 0)) : null; if (Math.random() < 0.5) p.soon(s.last, t, rnd(0.8, 6), rnd(0, 0.5), away); else { p.do(s.last, t, rnd(0.8, 6)); p.lookAway = away; } }
          p.update(t, dt, eye); frames++; const vis = p.phone.visible && p.phone.scale.x > 0.2; if (s.phone !== null && vis !== s.phone && p.phone.scale.x > 0.5) props++; s.phone = vis;
          for (const n of NAMES) { // turning per frame against its parent, as a vector; a jerk is a sudden change in it
            const b = p.bones[n]; if (!b) continue; const jerk = (key, q) => { const was = s.q[key]; s.q[key] = q; if (!was) return 0; const d = q.clone().multiply(was.clone().invert()); if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w); const v = [d.x * 2, d.y * 2, d.z * 2], o = s.v[key]; s.v[key] = v; return o && f > 5 ? Math.hypot(v[0] - o[0], v[1] - o[1], v[2] - o[2]) * 57.3 : 0; };
            const own = p.arms.recorded(n, b.quaternion.clone()) || p.legs.recorded(n, b.quaternion.clone()), real = own ? jerk(n + '*', own) : 0, j = jerk(n, b.quaternion.clone()) - 1.3 * real; // palms do stop dead when they meet: only count what the recording doesn't have
            if (j > 2.5) { bad++; const k = n.replace('Bip01_', '') + ' in ' + (p.act || 'rest') + ' (' + p.current + ')'; found[k] = (found[k] || 0) + 1; worst.push([+j.toFixed(1), k, 't+' + (t - s.at).toFixed(2)]); }
          }
        });
      }
      stage.idle = false; worst.sort((a, b) => b[0] - a[0]); return { people: people.length, minutes: +(frames / 3600).toFixed(0), moves, jerks: bad, perMinute: +(bad / (frames / 3600)).toFixed(2), phonePops: props, worst: worst.slice(0, 12), where: Object.entries(found).sort((a, b) => b[1] - a[1]).slice(0, 12) };
    }, secs);
    total += r.jerks; console.log(room, JSON.stringify(r, null, 0).replace(/\],\[/g, '],\n  ['));
  }
  if (app.errors.length) { console.log(app.errors.join('\n')); process.exitCode = 1; }
} finally { await app.close(); }
console.log('jerks in all:', total); if (total > Number(process.env.ALLOW ?? 0)) process.exitCode = 1;
