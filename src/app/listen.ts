import type { Greenroom } from './greenroom';

export interface Heard { text: string; audio: Blob | null; secs: number; }
export const MIC_TROUBLE: Record<string, string> = { NotAllowedError: 'The microphone is blocked. Click the icon beside the address bar, allow it, then try again.', NotFoundError: 'No microphone found. Plug one in, then try again.', NoEars: 'The local speech recognition isn’t running. Run “npm run setup” once, then restart the app.' };
/** Opens the microphone for one thing you say. Ends by itself when you stop talking, or when `done` is called. */
export function listen(g: Greenroom, o: { max?: number; quiet?: number; onText?: (t: string) => void; onLevel?: (v: number) => void; onReady?: () => void }) {
  let finish = () => {}, gone = false; const over = new Promise<void>((ok) => { finish = ok; });
  const result = (async (): Promise<Heard | null> => {
    const { link } = g; g.hush();
    try {
      await g.checkLocal(); if (!link.can.hear || !(await link.open().catch(() => false))) throw Object.assign(new Error('No speech recognition'), { name: 'NoEars' });
      await g.openInputs(); if (gone) return null; const { mic } = g, floor: number[] = []; let text = '', first = 0, last = 0, spoken = 0, seen = performance.now(); const from = seen;
      link.onHeard = (t: string) => { text = t.trim(); o.onText?.(text); }; mic.onPcm = (p: ArrayBuffer) => link.hear(p); link.listen(); mic.record();
      mic.onFrame = (f: { db: number }) => {
        const now = performance.now(), dt = Math.min(0.1, (now - seen) / 1000); seen = now; floor.push(f.db); if (floor.length > 400) floor.shift();
        const noise = g.cal?.noiseDb ?? Math.min(-45, [...floor].sort((a, b) => a - b)[Math.floor(floor.length * 0.1)]), loud = f.db > noise + 10 && f.db > -62; o.onLevel?.(Math.max(0, Math.min(1, (f.db + 65) / 55)));
        if (loud) { first ||= now; last = now; spoken += dt; } else if (spoken > 0.4 && text && now - last > (o.quiet ?? 1.8) * 1000) finish();
        if (now - from > (o.max ?? 25) * 1000) finish();
      };
      o.onReady?.(); await over; if (gone) return null; await link.flush(); const audio: Blob | null = await mic.stopRecording(); return gone ? null : { text, audio, secs: first ? (last - first) / 1000 : 0 };
    } finally { link.onHeard = () => {}; g.closeInputs(); link.close(); }
  })();
  return { result, done: () => finish(), cancel: () => { gone = true; finish(); } };
}
