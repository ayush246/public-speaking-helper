import { ChangeDetectionStrategy, Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { PACE, SpeechEngine } from '../../core/analysis/engine.js';
import { findFillers, wordCount } from '../../core/analysis/text.js';
import { DRILLS, DrillScore } from '../../core/drills.js';
import { shape } from '../../core/live/mind.js';
import { Greenroom, clock } from '../greenroom';

type Step = 'list' | 'ready' | 'wait' | 'think' | 'go' | 'done';
interface Shape { point: boolean; reason: boolean; example: boolean; close: boolean; advice: string; }
const pick = <T>(a: T[], not?: T) => { const b = a.filter((x) => x !== not); return b[Math.floor(Math.random() * b.length)]; };

@Component({ selector: 'app-drills', templateUrl: './drills.html', styleUrl: './drills.scss', imports: [MatButtonModule, MatIconModule, MatProgressBarModule], changeDetection: ChangeDetectionStrategy.OnPush })
export class Drills implements OnDestroy {
  protected readonly g = inject(Greenroom); protected readonly clock = clock; protected readonly all = DRILLS as any[];
  protected readonly drill = signal<any>(null); protected readonly step = signal<Step>('list'); protected readonly prompt = signal(''); protected readonly problem = signal('');
  protected readonly left = signal(0); protected readonly live = signal<{ big: string; small: string; share: number; good: boolean }>({ big: '', small: '', share: 0, good: true }); protected readonly breath = signal(false);
  protected readonly result = signal<{ score: number | null; line: string } | null>(null); protected readonly shape = signal<Shape | null>(null); protected readonly judging = signal(false);
  protected readonly words = computed(() => this.prompt().split(' ').map((w) => ({ w: /[A-Z]{2,}/.test(w) ? w.toLowerCase() : w, up: /[A-Z]{2,}/.test(w) })));
  protected readonly best = computed(() => { const b: Record<string, { n: number; best: number | null }> = {}; for (const r of this.g.drillRuns()) { const x = (b[r.id] ??= { n: 0, best: null }); x.n++; if (r.score != null) x.best = Math.max(x.best ?? 0, r.score); } return b; });
  protected readonly before = signal<number | null>(null);
  protected readonly NEEDLE = { low: ((PACE.low - 60) / 180) * 100, width: ((PACE.high - PACE.low) / 180) * 100 };
  private turn = 0; private timer: any; private engine: any; private score: any; private heard = ''; private stop?: AbortController; private lineAt = 0;

  constructor() { const id = this.g.wanted(); if (id) { this.g.wanted.set(''); this.pick(id); } }
  protected pick(id: string) { const d = this.all.find((x) => x.id === id); if (!d) return; this.end(); this.drill.set(d); this.prompt.set(d.lines ? d.lines[0] : d.prompts ? pick(d.prompts) : ''); this.result.set(null); this.shape.set(null); this.problem.set(''); this.step.set('ready'); scrollTo(0, 0); }
  protected other() { this.prompt.set(pick(this.drill().prompts, this.prompt())); }
  protected list() { this.end(); this.step.set('list'); }
  protected async start() {
    const d = this.drill(), run = ++this.turn, alive = () => run === this.turn; this.problem.set(''); this.result.set(null); this.shape.set(null); this.before.set(this.best()[d.id]?.best ?? null); this.lineAt = 0; if (d.lines) this.prompt.set(d.lines[0]);
    if (!d.mic) return this.breathe(alive);
    this.step.set('wait');
    try { await this.g.openInputs(); } catch (e: any) { if (alive()) { this.problem.set(e.name === 'NotAllowedError' ? 'The microphone is blocked. Click the icon beside the address bar, allow it, then try again.' : e.name === 'NotFoundError' ? 'No microphone found. Plug one in, then try again.' : 'The microphone didn’t start. Another app may be using it.'); this.step.set('ready'); } return; }
    await this.g.checkLocal(); const { link, mic } = this.g, hears = link.can.hear && await link.open().catch(() => false); if (!alive()) return; if (this.step() !== 'wait') return this.close();
    // A second of silence first, so that your voice can be told from the room you are in.
    const noise: number[] = []; mic.onFrame = (f: { db: number }) => noise.push(f.db); await new Promise((ok) => setTimeout(ok, 1100)); if (!alive()) return; noise.sort((a, b) => a - b); const noiseDb = Math.max(-75, noise[Math.floor(noise.length * 0.4)] ?? -60);
    if (d.think) { this.step.set('think'); await this.count(d.think, alive); if (!alive()) return; }
    this.engine = new SpeechEngine({ noiseDb, baselineDb: this.g.cal?.baselineDb ?? noiseDb + 25 } as any); this.engine.exact = !!hears; this.score = new DrillScore(d.id); this.heard = ''; let n = 0, f = 0;
    mic.onFrame = (x: any) => this.engine.push(x);
    if (hears) { link.onHeard = (t: string) => { this.heard = t; const w = wordCount(t), k = findFillers(t).length; if (w > n) { this.engine.addWords(w - n); n = w; } if (k > f) { this.engine.addFillers(k - f); f = k; } }; mic.onPcm = (p: ArrayBuffer) => link.hear(p); link.listen(); }
    this.show(null); this.step.set('go'); await this.count(d.secs, alive, (left) => this.tick(d, left)); if (alive()) await this.finish(d);
  }
  /** Counts down in real time and calls tick ten times a second. */
  private count(secs: number, alive: () => boolean, tick?: (left: number) => void) { const end = performance.now() + secs * 1000; this.left.set(secs); return new Promise<void>((ok) => { clearInterval(this.timer); this.timer = setInterval(() => { if (!alive()) { clearInterval(this.timer); return ok(); } const left = (end - performance.now()) / 1000; this.left.set(Math.max(0, Math.ceil(left))); tick?.(left); if (left <= 0) { clearInterval(this.timer); ok(); } }, 100); }); }
  private tick(d: any, left: number) {
    const s = this.engine.live(), fillers = this.engine.fillerWords.length + (this.engine.exact ? 0 : this.engine.hums.length); this.score.tick(0.1, s, fillers); this.show(s, fillers);
    if (d.lines) { const i = Math.min(d.lines.length - 1, Math.floor((d.secs - left) / (d.secs / d.lines.length))); if (i !== this.lineAt) { this.lineAt = i; this.prompt.set(d.lines[i]); } }
  }
  private show(s: any, fillers = 0) {
    const id = this.drill().id; let v = { big: '', small: '', share: 0, good: true };
    if (id === 'pauses') { const n = this.engine.pauses.filter((p: any) => p.dur >= 0.8 && p.dur <= 3.2).length, q = s && s.started && !s.speaking ? s.silence : 0; v = { big: `${n} of 8`, small: q > 0.35 ? (q < 0.8 ? 'one…' : q < 3.2 ? 'good, go on when you like' : 'and on you go') : s?.phrase > 9 ? 'finish the sentence, then stop' : 'pauses so far', share: Math.min(1, n / 8), good: !(s?.phrase > 9) }; }
    else if (id === 'fillers') v = { big: `${Math.floor(this.score?.clean ?? 0)} s`, small: `clean streak. Best ${Math.floor(this.score?.best ?? 0)} s, ${fillers} ${fillers === 1 ? 'filler' : 'fillers'}`, share: Math.min(1, (this.score?.clean ?? 0) / 48), good: (this.score?.clean ?? 9) > 2 || !fillers };
    else if (id === 'pace') { const w = s?.wpm; v = { big: w ? String(Math.round(w / 5) * 5) : '–', small: !w ? 'words a minute' : w < PACE.low ? 'a little quicker' : w > PACE.high ? 'slow down' : 'words a minute, just right', share: w ? Math.min(1, Math.max(0, (w - 60) / 180)) : 0, good: !w || (w >= PACE.low && w <= PACE.high) }; }
    else if (id === 'variety') { const x = s?.scores.variety; v = { big: x == null ? '–' : x > 0.7 ? 'Lively' : x > 0.4 ? 'Getting there' : 'Flat', small: 'your voice right now', share: x ?? 0, good: x == null || x > 0.4 }; }
    this.live.set(v);
  }
  private async finish(d: any) {
    const { link } = this.g; await link.flush?.(); const r = this.score.result(this.engine, d.secs), said = this.heard; this.close(); this.step.set('done');
    if (d.id !== 'spot') { this.result.set(r); this.g.drilled(d.id, r.score); return; }
    const words = wordCount(said); if (words < 15) { this.result.set({ score: null, line: link.can.hear ? 'There wasn’t enough of an answer to judge. Go again, and say the first thing you think.' : 'The local speech recognition isn’t installed, so nobody could check the words. Did you make a point, give a reason and an example?' }); return; }
    this.judging.set(true); this.stop = new AbortController(); const sh: Shape | null = link.can.mind ? await shape(this.prompt(), said, undefined, this.stop.signal).catch(() => null) as any : null; this.judging.set(false); if (this.stop.signal.aborted) return;
    const score = sh ? [sh.point, sh.reason, sh.example, sh.close].filter(Boolean).length * 25 : null, um = findFillers(said).length; this.shape.set(sh); this.result.set({ score, line: `${words} words, ${um} ${um === 1 ? 'filler' : 'fillers'}.${sh ? '' : ' The language model didn’t answer, so check yourself: point, reason, example, point?'}` }); this.g.drilled(d.id, score);
  }
  private async breathe(alive: () => boolean) { this.step.set('go'); this.breath.set(false); requestAnimationFrame(() => this.breath.set(true)); await this.count(this.drill().secs, alive, (left) => { const t = (this.drill().secs - left) % 10; this.breath.set(t < 4); this.live.set({ big: t < 4 ? 'In' : 'Out', small: '', share: 0, good: true }); }); if (alive()) { this.step.set('done'); this.result.set({ score: null, line: 'Good. Keep your shoulders where they are now, and go.' }); this.g.drilled('breathe', null); } }
  private close() { clearInterval(this.timer); this.g.closeInputs(); this.g.link.onHeard = () => {}; this.g.link.close(); }
  protected end() { this.turn++; this.stop?.abort(); this.judging.set(false); this.close(); }
  protected abort() { this.end(); this.step.set('ready'); }
  ngOnDestroy() { this.end(); }
}
