import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { DRILLS, drillFor, streak } from '../../core/drills.js';
import { byId } from '../../core/scenarios.js';
import { Dialogs } from '../dialogs/dialogs';
import { Greenroom, Past, clock } from '../greenroom';
import { Progress } from '../report/progress';
import { takes } from '../takes';

const W = 220, H = 56, N = 20;
@Component({ selector: 'app-progress-page', templateUrl: './progress.html', styleUrl: './progress.scss', imports: [MatButtonModule, MatIconModule, MatTooltipModule, Progress], changeDetection: ChangeDetectionStrategy.OnPush })
export class ProgressPage {
  protected readonly g = inject(Greenroom); private readonly dialogs = inject(Dialogs); protected readonly clock = clock; protected readonly W = W; protected readonly H = H;
  protected readonly kept = signal(new Set<number>()); protected readonly all = signal(false);
  protected readonly runs = computed(() => this.g.sessions().filter((s) => s.score != null));
  protected readonly days = computed(() => streak([...this.g.sessions(), ...this.g.drillRuns()].map((s) => s.when)));
  protected readonly minutes = computed(() => Math.round(this.g.sessions().reduce((a, s) => a + (s.secs ?? 0), 0) / 60));
  protected readonly recent = computed(() => this.runs().slice(-N));
  /** Average of the last three against the three before. */
  protected readonly change = computed(() => { const r = this.runs().map((s) => s.score!); if (r.length < 4) return null; const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length; return Math.round(avg(r.slice(-3)) - avg(r.slice(-6, -3))); });
  protected readonly skills = computed(() => this.g.focuses.map((f) => {
    const pts = this.runs().filter((s) => s.scores[f.id] != null).slice(-N).map((s) => ({ v: Math.round(s.scores[f.id]! * 100), when: s.when })), x = (i: number) => (pts.length < 2 ? W - 8 : 6 + (i * (W - 14)) / (pts.length - 1)), y = (v: number) => H - 6 - (v / 100) * (H - 12);
    const last = pts.slice(-3).reduce((a, p) => a + p.v, 0) / Math.max(1, Math.min(3, pts.length)), drill = (drillFor as Record<string, string | null>)[f.id];
    return { ...f, dots: pts.map((p, i) => ({ x: x(i), y: y(p.v), text: `${p.v} on ${this.day(p.when)}` })), path: pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.v).toFixed(1)}`).join(''), now: pts.length ? Math.round(last) : null, word: last >= 75 ? 'Good' : last >= 45 ? 'Getting there' : 'Work on this', drill: DRILLS.find((d) => d.id === drill) };
  }));
  protected readonly list = computed(() => { const a = [...this.g.sessions()].reverse(); return this.all() ? a : a.slice(0, 8); });
  constructor() { void takes.ids().then((i) => this.kept.set(new Set(i))).catch(() => {}); }
  protected room(id: string) { return byId(id).name; }
  protected day(t: number) { return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(new Date(t).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) }); }
  protected time(t: number) { return new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); }
  protected async open(s: Past) { if (!(await this.g.reopen(s.when))) this.kept.update((k) => { const n = new Set(k); n.delete(s.when); return n; }); }
  protected async drop(s: Past) { if (await this.dialogs.sure('Delete this talk?', `${this.room(s.venue)}, ${this.day(s.when)}. Its score, report and recording will be gone.`, 'Delete')) await this.g.forget(s.when); }
}
