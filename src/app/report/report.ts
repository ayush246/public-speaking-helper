import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, computed, inject, signal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { findFillers } from '../../core/analysis/text.js';
import { byId } from '../../core/scenarios.js';
import { Answer, Comment, Greenroom, Landed, Review, clock } from '../greenroom';
import { Progress } from './progress';
import { Timeline } from './timeline';

const DID: Record<string, string> = { nod: 'nodded', smile: 'smiled', laugh: 'laughed', puzzled: 'looked puzzled', shake: 'shook their head', surprised: 'looked surprised', write: 'wrote it down', whisper: 'whispered to a neighbour', bored: 'lost interest', lean: 'leaned in', moved: 'was moved', clap: 'clapped' };
const WEIGHT: Record<string, number> = { false: 5, joke: 4, news: 4, jargon: 4, personal: 3, appeal: 3, claim: 2, story: 1, question: 1 };
// Which reactions say most about a sentence.
const TELLING: Record<string, number> = { shake: 5, laugh: 5, moved: 5, surprised: 4, puzzled: 4, clap: 4, bored: 3, write: 3, lean: 3, whisper: 2, smile: 2 };

@Component({
  selector: 'app-report', templateUrl: './report.html', styleUrl: './report.scss', changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatExpansionModule, MatIconModule, MatProgressBarModule, Progress, Timeline],
})
export class Report implements OnDestroy {
  protected readonly g = inject(Greenroom); protected readonly clock = clock; protected readonly round = Math.round; protected readonly max = Math.max; protected readonly abs = Math.abs;
  protected readonly o = this.g.outcome()!; protected readonly r = this.o.report; protected readonly scenario = byId(this.r.scenario) as any;
  protected readonly change = this.r.score != null && this.o.past.length ? this.r.score - this.o.past.at(-1)! : null;
  protected readonly url = this.o.audio ? URL.createObjectURL(this.o.audio) : '';
  protected readonly review = signal<Review | null>(null); protected readonly reviewing = signal(!!this.o.feedback.review);
  protected readonly comments = signal<Comment[] | null>(null); protected readonly answers = signal<Answer[] | null>(null); protected readonly points = signal<{ text: string; done: boolean }[] | null>(null); protected readonly waiting = signal({ comments: !!this.o.feedback.comments, answers: !!this.o.feedback.answers });
  protected readonly made = computed(() => this.points()?.filter((p) => p.done).length ?? 0); protected readonly playing = signal('');
  protected readonly VERDICT: Record<string, string> = { answered: 'Answered.', partly: 'Partly answered.', missed: 'Missed the question.', none: 'No answer heard.' };
  protected readonly runs = this.g.sessions().filter((s) => s.venue === this.r.scenario && s.score != null).slice(-20);
  private readonly player = viewChild<ElementRef<HTMLAudioElement>>('player');
  protected readonly headline = computed(() => {
    if (!this.r.enough) return 'There wasn’t enough speech to score. Talk for at least ten seconds next time.';
    const best = [...this.r.readings].filter((x: any) => x.score != null).sort((a: any, b: any) => b.score - a.score)[0], s = this.r.score;
    return `${s >= 80 ? 'You held the room.' : s >= 60 ? 'Most of the room stayed with you.' : s >= 40 ? 'You had them in parts.' : 'The room drifted away from you.'} Your strongest side was ${best.name.toLowerCase()}.`;
  });
  /** The sentences that moved people most, in the order they were said. */
  protected readonly landed = this.pick(this.o.landed);
  protected readonly pieces = (() => { const t: string = this.r.transcript, out: { text: string; filler: boolean }[] = []; let at = 0; for (const f of findFillers(t)) { out.push({ text: t.slice(at, f.start), filler: false }, { text: t.slice(f.start, f.end), filler: true }); at = f.end; } out.push({ text: t.slice(at), filler: false }); return out; })();
  protected readonly terms = this.r.terms.filter((t: any) => t.count > 1).map((t: any) => `${t.word} (${t.count})`).join(', ');

  constructor() {
    const f = this.o.feedback; f.review?.then((v) => { this.review.set(v); this.reviewing.set(false); }); f.points?.then((v) => this.points.set(v));
    f.comments?.then((v) => { this.comments.set(v.length ? v : null); this.waiting.update((w) => ({ ...w, comments: false })); }); f.answers?.then((v) => { this.answers.set(v); this.waiting.update((w) => ({ ...w, answers: false })); });
  }
  /** Against your own last few times here. */
  protected trend(x: { id: string; score: number }) { const old = this.runs.slice(0, -1).slice(-5).map((s) => s.scores[x.id]).filter((v): v is number => v != null); if (!this.r.enough || old.length < 2) return ''; const d = x.score - old.reduce((a, b) => a + b, 0) / old.length; return d > 0.08 ? ', better than usual' : d < -0.08 ? ', below your usual' : ''; }
  protected async say(c: Comment) { if (this.playing() === c.name) { this.g.hush(); return this.playing.set(''); } this.player()?.nativeElement.pause(); this.playing.set(c.name); await this.g.voice(c.text, c.voice).catch(() => {}); if (this.playing() === c.name) this.playing.set(''); }
  private pick(all: Landed[]) { return [...all].sort((a, b) => (WEIGHT[b.kind] ?? 0) + b.who.length * 0.4 - (WEIGHT[a.kind] ?? 0) - a.who.length * 0.4).slice(0, 6).sort((a, b) => a.t - b.t).map((l) => ({ ...l, who: [...l.who].sort((a, b) => (TELLING[b.act] ?? 1) - (TELLING[a.act] ?? 1)).slice(0, 3).map((w) => `${w.name}, ${w.role}, ${DID[w.act]}`) })); }
  protected grade(v: number) { return v >= 0.75 ? 'Good' : v >= 0.45 ? 'Getting there' : 'Work on this'; }
  protected hear(t: number) { this.g.hush(); const p = this.player()?.nativeElement; if (p) { p.currentTime = Math.max(0, t - 2 + (this.r.offset ?? 0)); void p.play(); } }
  protected why() { return this.g.local()?.hear ? 'No words were recognised.' : !this.g.cfg().transcript ? 'You turned the transcript off for this one.' : 'Speech recognition couldn’t be reached, so there is no transcript. Everything else was measured from your voice directly.'; }
  ngOnDestroy() { this.o.feedback.cancel(); this.g.hush(); if (this.url) URL.revokeObjectURL(this.url); }
}
