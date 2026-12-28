import { ChangeDetectionStrategy, Component, OnDestroy, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { findFillers, wordCount } from '../../core/analysis/text.js';
import { Mind, post } from '../../core/live/mind.js';
import { PEOPLE } from '../../core/live/people.js';
import { byId } from '../../core/scenarios.js';
import { Greenroom } from '../greenroom';
import { MIC_TROUBLE, listen } from '../listen';
import { DID, landedWell } from '../report/words';

export interface Line { text: string; advice: string; before: string; scenario: string; mood: string; topic: string; play?: () => void; hush?: () => void; }
interface Felt { kind: string; room: string; who: { role: string; act: string }[]; }
interface Version { text: string; words: number; fillers: number; secs: number; url: string; felt: Felt | null; }
const RANK: Record<string, number> = { excited: 3, moved: 3, amused: 3, interested: 2, neutral: 1, confused: 0, doubtful: 0, bored: 0 };
const FELT: Record<string, string> = { excited: 'They were excited', moved: 'They were moved', amused: 'They were amused', interested: 'They were interested', neutral: 'They took it in', confused: 'They were confused', doubtful: 'They had doubts', bored: 'They lost interest' };

/** One sentence, said again, with both versions put to the same people. */
@Component({
  selector: 'app-retake', imports: [MatButtonModule, MatDialogModule, MatIconModule, MatProgressBarModule], changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>Say that line again</h2>
    <mat-dialog-content>
      <div class="two">
        <section><h3>First time</h3><p class="quote">{{ first().text }}</p><p class="soft">{{ count(first()) }}</p>@if (first().felt; as f) { <p class="felt" [class.lost]="!well(f)"><b>{{ FELT[f.room] }}.</b> {{ who(f) }}</p> }
          @if (line.play) { <button mat-button (click)="line.play()"><mat-icon svgIcon="play" />Hear it</button> }</section>
        @if (step() === 'listen') { <section class="now"><h3>{{ ready() ? 'Go. It stops when you do' : 'Opening the microphone…' }}</h3><p class="quote">{{ heard() || '…' }}</p><div class="level" aria-hidden="true"><i [style.transform]="'scaleX(' + level() + ')'"></i></div></section> }
        @else if (latest(); as v) { <section class="now"><h3>{{ takes().length > 1 ? 'Version ' + (takes().length + 1) : 'This time' }}</h3><p class="quote">{{ v.text }}</p><p class="soft">{{ count(v) }}</p>@if (v.felt; as f) { <p class="felt" [class.lost]="!well(f)"><b>{{ FELT[f.room] }}.</b> {{ who(f) }}</p> }
          @if (v.url) { <button mat-button (click)="hear(v.url)"><mat-icon svgIcon="play" />Hear it</button> }</section> }
        @else { <section class="now tip"><h3>Try this</h3><p>{{ line.advice }}</p><p class="soft">Say it in your own words. It doesn’t have to be the same sentence.</p></section> }
      </div>
      @if (step() === 'ask') { <p class="soft">Putting both versions to the room…</p><mat-progress-bar mode="indeterminate" /> }
      @if (verdict()) { <p class="verdict" role="status">{{ verdict() }}</p><p class="soft small">The reactions come from the language model on your computer, and it doesn’t always answer the same way twice.</p> }
      @if (problem()) { <p class="verdict" role="alert">{{ problem() }}</p> }
    </mat-dialog-content>
    <mat-dialog-actions align="end"><button mat-button mat-dialog-close>Done</button>
      @if (step() === 'listen') { <button mat-flat-button (click)="ear?.done()"><mat-icon svgIcon="stop" />That’s it</button> } @else { <button mat-flat-button class="say" (click)="say()" [disabled]="step() === 'ask'"><mat-icon svgIcon="mic" />{{ takes().length ? 'Once more' : 'Say it' }}</button> }</mat-dialog-actions>`,
  styles: `.two { display: grid; grid-template-columns: 1fr 1fr; gap: 28px; } section { min-height: 190px; padding: 4px 0; } .now { padding: 4px 0 4px 28px; border-left: 1px solid var(--mat-sys-outline-variant); } h3 { font-size: 1rem; font-weight: 500; color: var(--mat-sys-on-surface-variant); margin-bottom: 8px; } .quote, .tip p:first-of-type { font-size: 1.25rem; font-weight: 500; line-height: 1.35; color: var(--mat-sys-on-surface); margin-bottom: 10px; } .felt { margin: 10px 0; b { color: var(--cue-go); } &.lost b { color: var(--cue-soon); } } section button { margin-left: -12px; } .level { height: 8px; border-radius: 4px; background: rgb(255 255 255 / .14); overflow: hidden; i { display: block; height: 100%; background: var(--cue-go); transform-origin: left; transition: transform .1s; } } .verdict { margin-top: 18px; font-size: 1.2rem; font-weight: 600; color: var(--mat-sys-on-surface); } .small { font-size: .9rem; margin-top: 6px; } @media (max-width: 640px) { .two { grid-template-columns: 1fr; gap: 12px; } section { min-height: 0; } .now { border-left: 0; border-top: 1px solid var(--mat-sys-outline-variant); padding: 16px 0 0; } }`,
})
export class Retake implements OnDestroy {
  protected readonly g = inject(Greenroom); protected readonly line = inject<Line>(MAT_DIALOG_DATA); protected readonly well = landedWell; protected readonly FELT = FELT;
  protected readonly step = signal<'ready' | 'listen' | 'ask'>('ready'); protected readonly ready = signal(false); protected readonly heard = signal(''); protected readonly level = signal(0); protected readonly problem = signal(''); protected readonly verdict = signal('');
  protected readonly first = signal<Version>(this.version(this.line.text)); protected readonly takes = signal<Version[]>([]); protected readonly latest = signal<Version | null>(null);
  protected ear: ReturnType<typeof listen> | null = null; private readonly stop = new AbortController(); private player: HTMLAudioElement | null = null;
  private version(text: string, secs = 0, url = ''): Version { return { text, words: wordCount(text), fillers: findFillers(text).length, secs, url, felt: null }; }
  protected count(v: Version) { return `${v.words} words${v.secs ? `, ${v.secs.toFixed(0)} s` : ''}, ${v.fillers || 'no'} ${v.fillers === 1 ? 'filler' : 'fillers'}`; }
  protected who(f: Felt) { const by = new Map<string, string[]>(); for (const w of f.who) by.set(w.act, [...(by.get(w.act) ?? []), w.role]); const t = [...by].slice(0, 3).map(([act, roles]) => `${roles.map((r) => (/^(Mrs?|[A-Z])/.test(r) ? r : 'the ' + r)).join(' and ')} ${(act === 'moved' && roles.length > 1 ? 'were moved' : DID[act])}`).join('; '); return t ? t[0].toUpperCase() + t.slice(1) + '.' : 'Nobody showed much.'; }
  protected hear(url: string) { this.line.hush?.(); this.player?.pause(); this.player = new Audio(url); void this.player.play(); }

  protected async say() {
    this.line.hush?.(); this.player?.pause(); this.problem.set(''); this.verdict.set(''); this.heard.set(''); this.ready.set(false); this.step.set('listen');
    const ear = (this.ear = listen(this.g, { max: 40, onReady: () => this.ready.set(true), onText: (t) => this.heard.set(t), onLevel: (v) => this.level.set(v) })); let h; try { h = await ear.result; } catch (e: any) { this.problem.set(MIC_TROUBLE[e.name] ?? 'The microphone didn’t start. Another app may be using it.'); this.step.set('ready'); return; }
    if (this.stop.signal.aborted || !h) return; if (wordCount(h.text) < 2) { this.problem.set('Nothing was heard that time. Try again, a little louder.'); this.step.set('ready'); return; }
    const v = this.version(h.text, h.secs, h.audio ? URL.createObjectURL(h.audio) : ''); this.latest.set(v); this.takes.update((a) => [...a, v]); this.step.set('ask');
    if (this.g.link.can.mind) try { if (!this.first().felt) { const felt = await this.feel(this.line.text); this.first.update((x) => ({ ...x, felt })); } v.felt = await this.feel(v.text); } catch { /* counted without the room */ } if (this.stop.signal.aborted) return;
    this.latest.set({ ...v }); this.verdict.set(this.compare(this.first(), v)); this.step.set('ready');
  }
  /** The same people hear it in the same place in the talk. */
  private async feel(text: string): Promise<Felt> {
    const { scenario, mood, topic, before } = this.line, minds = (PEOPLE as any)[scenario].map((r: any, i: number) => ({ mind: { id: 'ABCDEFGH'[i], name: r.names[i % 2 ? 'm' : 'f'], role: r.role, about: r.mind, quick: r.quick } })), f: Felt = { kind: 'plain', room: 'neutral', who: [] };
    const mind = new Mind({ scenario: byId(scenario), mood: mood || 'neutral', topic, name: '', minds, post } as any); await mind.react(text, before, (r: any) => { if (r.room) Object.assign(f, { kind: r.kind, room: r.room }); else f.who.push({ role: minds.find((m: any) => m.mind.id === r.who).mind.role, act: r.act }); }, this.stop.signal); return f;
  }
  private compare(a: Version, b: Version) {
    const ums = a.fillers - b.fillers, clean = ums > 0 ? ` You also lost ${ums === 1 ? 'a filler' : ums + ' fillers'}.` : ums < 0 ? ' Watch the fillers, though.' : '', tight = b.words < a.words * 0.8 ? ' and shorter' : '';
    if (!a.felt || !b.felt) return ums > 0 || tight ? `Cleaner${tight}. That’s the one to keep.` : 'Listen to both, and keep the one you would rather hear.'; const d = (well: Felt) => (landedWell(well) ? RANK[well.room] ?? 1 : 0), up = d(b.felt) - d(a.felt);
    return up > 0 ? `This version landed better${tight ? ', and it’s shorter' : ''}.${clean}` : up < 0 ? 'The first version landed better. Take what worked in it and try once more.' : ums > 0 || tight ? `The room felt the same, but this one is cleaner${tight}.` : `About the same.${clean || ' Change one thing: fewer words, or a pause before the end.'}`;
  }
  ngOnDestroy() { this.stop.abort(); this.ear?.cancel(); this.player?.pause(); this.line.hush?.(); for (const v of this.takes()) if (v.url) URL.revokeObjectURL(v.url); }
}
