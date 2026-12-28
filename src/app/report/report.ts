import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, computed, inject, signal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { findFillers } from '../../core/analysis/text.js';
import { DRILLS, drillFor } from '../../core/drills.js';
import { byId } from '../../core/scenarios.js';
import { Dialogs } from '../dialogs/dialogs';
import { Answer, Comment, Greenroom, Landed, Review, clock } from '../greenroom';
import { Progress } from './progress';
import { ReplayView } from './replay';
import { Timeline } from './timeline';
import { DID, advice, landedWell } from './words';

const WEIGHT: Record<string, number> = { false: 5, joke: 4, news: 4, jargon: 4, personal: 3, appeal: 3, claim: 2, story: 1, question: 1 };
// Which reactions say most about a sentence.
const TELLING: Record<string, number> = { shake: 5, laugh: 5, moved: 5, surprised: 4, puzzled: 4, clap: 4, bored: 3, write: 3, lean: 3, whisper: 2, smile: 2 };

const PRAISE: Record<string, string> = {
  volume: 'Everybody could hear you, right to the end of your sentences.', pace: 'You spoke at a speed people can think along with.', variety: 'Your voice moved, so it was easy to hear what mattered.', pauses: 'You gave people time to take things in.',
  fillers: 'Hardly an “um”. You sound as if you know where you are going.', gaze: 'You looked at the whole room, not just at one friendly face.', content: 'People followed what you said, and most of it landed.',
};

@Component({
  selector: 'app-report', templateUrl: './report.html', styleUrl: './report.scss', changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatExpansionModule, MatIconModule, MatProgressBarModule, Progress, ReplayView, Timeline],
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
  protected readonly runs = this.g.sessions().filter((s) => s.venue === this.r.scenario && s.score != null && s.when <= this.o.when).slice(-20);
  protected readonly day = new Date(this.o.when).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  protected readonly tab = signal('sum'); protected readonly copied = signal(false);
  protected readonly tabs = computed(() => [{ id: 'sum', name: 'Summary' }, { id: 'words', name: 'Your words' }, ...(this.answers()?.length || this.waiting().answers ? [{ id: 'ask', name: 'Questions' }] : []), { id: 'voice', name: 'Your voice' }]);
  /** What went best, apart from the skill that comes first on the list to fix. */
  protected readonly good = [...this.r.readings].filter((x: any) => x.score != null && x.score >= 0.6).sort((a: any, b: any) => b.score - a.score)[0];
  protected readonly goal = this.aimed();
  private readonly player = viewChild<ElementRef<HTMLAudioElement>>('player');
  protected readonly headline = computed(() => {
    if (!this.r.enough) return 'There wasn’t enough speech to score. Talk for at least ten seconds next time.';
    const best = [...this.r.readings].filter((x: any) => x.score != null).sort((a: any, b: any) => b.score - a.score)[0], s = this.r.score;
    return `${s >= 80 ? 'You held the room.' : s >= 60 ? 'Most of the room stayed with you.' : s >= 40 ? 'You had them in parts.' : 'The room drifted away from you.'} Your strongest side was ${best.name.toLowerCase()}.`;
  });
  /** The sentences that moved people most, in the order they were said. */
  protected readonly worth = this.worthRedoing(); protected readonly well = landedWell; private readonly dialogs = inject(Dialogs);
  /** Watching the talk back in the room, from this many seconds in. */
  protected readonly watching = signal<number | null>(null); private scrolled = 0;
  protected watch(t = 0) { this.g.hush(); this.player()?.nativeElement.pause(); this.scrolled = scrollY; this.watching.set(Math.max(0, t - 3)); }
  protected unwatch() { this.watching.set(null); setTimeout(() => scrollTo(0, this.scrolled)); }
  protected redo(l: { t?: number; text: string; kind?: string; room?: string; tip?: string }) {
    const all: string = this.r.transcript, i = all.indexOf(l.text), a = this.player()?.nativeElement; let timer: any;
    void this.dialogs.retake({ text: l.text, advice: l.tip || advice({ kind: l.kind ?? 'plain', room: l.room ?? 'neutral' }), before: i > 0 ? all.slice(0, i) : '', scenario: this.r.scenario, mood: this.r.mood, topic: this.r.topic, hush: () => { clearTimeout(timer); a?.pause(); }, ...(a && l.t != null ? { play: () => { clearTimeout(timer); this.hear(l.t!); timer = setTimeout(() => a.pause(), (l.text.split(' ').length / 2.3 + 2.5) * 1000); } } : {}) });
  }
  /** The one sentence it pays most to say again. */
  private worthRedoing(): { t?: number; text: string; kind?: string; room?: string; why: string; tip?: string } | null {
    if (!this.r.enough || !this.r.transcript) return null; const lost = this.merge(this.o.landed).filter((l) => !landedWell(l)).sort((a, b) => (WEIGHT[b.kind] ?? 0) + b.who.length * 0.4 - (WEIGHT[a.kind] ?? 0) - a.who.length * 0.4)[0];
    if (lost) return { ...lost, why: { confused: 'People couldn’t follow this.', bored: 'People drifted off here.' }[lost.room] ?? 'People weren’t convinced by this.' };
    const lines: string[] = this.r.transcript.split(/(?<=[.?!])\s+/).filter((x: string) => x.split(' ').length > 5), um = lines.map((text) => ({ text, n: findFillers(text).length })).sort((a, b) => b.n - a.n)[0];
    if (um?.n) return { text: um.text, why: um.n === 1 ? 'This one had a filler in it.' : `This one had ${um.n} fillers in it.`, tip: 'Say it once in your head first. Where the “um” was, close your mouth and wait.' }; const open = lines[0]; return open ? { text: open, why: 'Your opening. People decide in the first sentence whether to listen.', tip: 'Start with something they can picture, or a question. Greetings can wait.' } : null;
  }
  protected readonly landed = this.pick(this.o.landed);
  protected readonly pieces = (() => { const t: string = this.r.transcript, out: { text: string; filler: boolean }[] = []; let at = 0; for (const f of findFillers(t)) { out.push({ text: t.slice(at, f.start), filler: false }, { text: t.slice(f.start, f.end), filler: true }); at = f.end; } out.push({ text: t.slice(at), filler: false }); return out; })();
  protected readonly terms = this.r.terms.filter((t: any) => t.count > 1).map((t: any) => `${t.word} (${t.count})`).join(', ');

  constructor() {
    const f = this.o.feedback; f.review?.then((v) => { this.review.set(v); this.reviewing.set(false); }); f.points?.then((v) => this.points.set(v));
    f.comments?.then((v) => { this.comments.set(v.length ? v : null); this.waiting.update((w) => ({ ...w, comments: false })); }); f.answers?.then((v) => { this.answers.set(v); this.waiting.update((w) => ({ ...w, answers: false })); });
  }
  /** How the skill you chose to work on went, against last time. */
  private aimed() {
    const f = this.g.focuses.find((x) => x.id === this.r.focus), x = f && this.r.readings.find((q: any) => q.id === f.id); if (!f || !x) return null; if (x.score == null) return { name: f.name, line: f.id === 'gaze' ? 'It couldn’t be measured. Move the mouse, or turn on head tracking, to look around the room.' : 'There wasn’t enough speech to measure it.' };
    const now = Math.round(x.score * 100), old = this.g.sessions().filter((s) => s.when < this.o.when && s.scores[f.id] != null).at(-1)?.scores[f.id], was = old == null ? null : Math.round(old * 100);
    return { name: f.name, line: `${now} of 100: ${x.value}. ${was == null ? '' : now > was + 3 ? `Up from ${was} last time. ` : now < was - 3 ? `Down from ${was} last time. ` : 'About the same as last time. '}${now >= 75 ? this.r.duration < 45 ? 'Strong, but it was a short talk. See if you can hold it for two minutes.' : 'That is where you want it. Pick the next skill.' : now >= 45 ? 'You’re getting there. Stay with it for another round or two.' : 'Stay with this one, and try its drill first.'}` };
  }
  protected readonly PRAISE = PRAISE;
  protected drill(id: string): any { return DRILLS.find((d) => d.id === (drillFor as Record<string, string | null>)[id]); }
  protected canFocus(id: string) { return this.g.focuses.some((f) => f.id === id); }
  protected again(focus?: string) { const { venue, brief } = this.g.cfg(); this.g.set({ ...(focus ? { focus } : {}), venue: this.r.scenario, brief: this.o.saved ? this.r.topic || '' : venue === this.r.scenario ? brief : '' }); void this.g.loadRoom(); void this.g.enter(); }
  protected readonly harder = computed(() => ({ friendly: 'neutral', neutral: 'tough' } as Record<string, string>)[this.r.mood] ?? ''); protected tougher() { this.g.set({ mood: this.harder() as 'neutral' | 'tough' }); this.again(); }
  /** The model sometimes adds quotation marks of its own. */
  protected bare(t: string) { return t.replace(/^["“”']+|["“”']+$/g, ''); }
  protected arrow(e: KeyboardEvent) { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return; const t = this.tabs(), i = (t.findIndex((x) => x.id === this.tab()) + d + t.length) % t.length; this.tab.set(t[i].id); document.getElementById('tab-' + t[i].id)?.focus(); }
  protected print() { print(); }
  /** Plain text, for a mail to a coach or for your own notes. */
  protected async copy() {
    const v = this.review(), out = [`${this.scenario.name}${this.r.topic ? ': ' + this.r.topic : ''}`, `${this.day}, ${clock(this.r.duration)}, score ${this.r.score ?? '–'} of 100`, '', this.headline(), '', ...this.r.readings.filter((x: any) => x.score != null).map((x: any) => `${x.name}: ${x.value}`)];
    if (v) out.push('', `Message: ${v.message}`, ...(v.strongest ? [`Strongest line: “${this.bare(v.strongest)}”`] : []), ...v.tips.map((t) => `Next version: ${t}`)); if (this.r.tips[0]) out.push('', `Fix first: ${this.r.tips[0].title}. ${this.r.tips[0].drill}`);
    try { await navigator.clipboard.writeText(out.join('\n')); this.copied.set(true); setTimeout(() => this.copied.set(false), 2500); } catch { /* the browser said no */ }
  }
  /** Against your own last few times here. */
  protected trend(x: { id: string; score: number }) { const old = this.runs.slice(0, -1).slice(-5).map((s) => s.scores[x.id]).filter((v): v is number => v != null); if (!this.r.enough || old.length < 2) return ''; const d = x.score - old.reduce((a, b) => a + b, 0) / old.length; return d > 0.08 ? ', better than usual' : d < -0.08 ? ', below your usual' : ''; }
  protected async say(c: Comment) { if (this.playing() === c.name) { this.g.hush(); return this.playing.set(''); } this.player()?.nativeElement.pause(); this.playing.set(c.name); await this.g.voice(c.text, c.voice).catch(() => {}); if (this.playing() === c.name) this.playing.set(''); }
  /** Two halves of one sentence are one entry; what each person did last counts. */
  private merge(all: Landed[]) { const out: Landed[] = []; for (const l of all) { const o = out.find((x) => x.text === l.text); if (!o) { out.push({ ...l, who: [...l.who] }); continue; } if ((WEIGHT[l.kind] ?? 0) > (WEIGHT[o.kind] ?? 0)) o.kind = l.kind; for (const w of l.who) { const i = o.who.findIndex((x) => x.name === w.name); if (i < 0) o.who.push(w); else if ((TELLING[w.act] ?? 1) >= (TELLING[o.who[i].act] ?? 1)) o.who[i] = w; } } return out; }
  private pick(all: Landed[]) { return this.merge(all).sort((a, b) => (WEIGHT[b.kind] ?? 0) + b.who.length * 0.4 - (WEIGHT[a.kind] ?? 0) - a.who.length * 0.4).slice(0, 6).sort((a, b) => a.t - b.t).map((l) => ({ ...l, who: [...l.who].sort((a, b) => (TELLING[b.act] ?? 1) - (TELLING[a.act] ?? 1)).slice(0, 3).map((w) => `${w.name}, ${w.role}, ${DID[w.act]}`) })); }
  protected grade(v: number) { return v >= 0.75 ? 'Good' : v >= 0.45 ? 'Getting there' : 'Work on this'; }
  protected hear(t: number) { this.g.hush(); const p = this.player()?.nativeElement; if (p) { p.currentTime = Math.max(0, t - 2 + (this.r.offset ?? 0)); void p.play(); } }
  protected why() { return this.g.local()?.hear ? 'No words were recognised.' : !this.g.cfg().transcript ? 'You turned the transcript off for this one.' : 'Speech recognition couldn’t be reached, so there is no transcript. Everything else was measured from your voice directly.'; }
  ngOnDestroy() { this.o.feedback.cancel(); this.g.hush(); if (this.url) URL.revokeObjectURL(this.url); }
}
