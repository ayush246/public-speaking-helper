import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { outline } from '../../core/live/mind.js';
import { Greenroom, clock } from '../greenroom';

const HEAD = /^#\s*(.*?)\s*(?:\((?:by )?\d+:\d\d\))?$/;
/** A shape for the talk that suits the room. What you write becomes the notes card. */
@Component({
  selector: 'app-plan', imports: [MatButtonModule, MatDialogModule, MatIconModule, MatInputModule, MatProgressBarModule], changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>Plan your talk</h2>
    <mat-dialog-content>
      <p class="soft">{{ g.room().name }}, {{ g.cfg().minutes }} {{ g.cfg().minutes === 1 ? 'minute' : 'minutes' }}. Write reminders, not sentences to read out. One point per line; they are ticked off as you make them.</p>
      <div class="topic">
        <mat-form-field><mat-label>Subject</mat-label><input matInput maxlength="120" [value]="topic()" [placeholder]="g.room().briefs[0]" (input)="topic.set($any($event.target).value)"></mat-form-field>
        @if (g.local()?.mind) { <button mat-stroked-button (click)="suggest()" [disabled]="busy()"><mat-icon svgIcon="idea" />{{ busy() ? 'Thinking…' : 'Suggest points' }}</button> }
      </div>
      @if (busy()) { <mat-progress-bar mode="indeterminate" /> }
      @if (note()) { <p class="note" role="status">{{ note() }}</p> }
      <ol>@for (p of parts; track p.name; let i = $index) {
        <li><div class="head"><label [attr.for]="'part' + i">{{ p.name }}</label><span class="soft">about {{ time(p.share) }}</span></div><p class="soft">{{ p.hint }}</p>
          <mat-form-field subscriptSizing="dynamic"><textarea matInput [id]="'part' + i" rows="2" [value]="text()[i]" (input)="write(i, $any($event.target).value)"></textarea></mat-form-field></li> }
      </ol>
      @if (loose()) { <p class="soft">Your earlier notes without a heading are under “{{ parts[0].name }}”.</p> }
    </mat-dialog-content>
    <mat-dialog-actions align="end">@if (g.cfg().notes.trim()) { <button mat-button class="left" (click)="clear()">Clear notes</button> }<button mat-button mat-dialog-close>Cancel</button><button mat-stroked-button (click)="use(true)" [disabled]="empty()">Save for later and use</button><button mat-flat-button (click)="use()" [disabled]="empty()">Use these notes</button></mat-dialog-actions>`,
  styles: `.topic { display: grid; grid-template-columns: 1fr auto; gap: 14px; margin-top: 18px; button { height: 56px; } } ol { list-style: none; padding: 0; margin: 14px 0 0; display: grid; gap: 20px; } .head { display: flex; justify-content: space-between; align-items: baseline; label { font-weight: 600; font-size: 1.05rem; color: var(--mat-sys-on-surface); } } li p { margin: 2px 0 8px; } mat-form-field { width: 100%; } .note { margin: 10px 0; color: var(--mat-sys-on-surface); } .left { margin-right: auto; } @media (max-width: 600px) { .topic { grid-template-columns: 1fr; } }`,
})
export class Plan {
  protected readonly g = inject(Greenroom); private readonly ref = inject(MatDialogRef);
  protected readonly parts = (this.g.room().outline as [string, string, number][]).map(([name, hint, share]) => ({ name, hint, share }));
  protected readonly topic = signal(this.g.cfg().brief); protected readonly busy = signal(false); protected readonly note = signal(''); protected readonly loose = signal(false);
  protected readonly text = signal<string[]>(this.read()); protected readonly empty = computed(() => !this.text().some((t) => t.trim()));
  private readonly stop = new AbortController();
  constructor() { this.ref.afterClosed().subscribe(() => this.stop.abort()); }
  /** The notes card back into its parts. Anything under an unknown heading is kept. */
  private read() { const out = this.parts.map(() => [] as string[]); let at = 0; for (const l of this.g.cfg().notes.split('\n')) { const h = l.match(HEAD); if (h) { const i = this.parts.findIndex((p) => p.name === h[1]); if (i >= 0) at = i; continue; } if (l.trim()) out[at].push(l); } if (out[0].length && !/^#/m.test(this.g.cfg().notes)) queueMicrotask(() => this.loose.set(true)); return out.map((x) => x.join('\n')); }
  protected write(i: number, v: string) { this.text.update((t) => t.map((x, k) => (k === i ? v : x))); }
  protected time(share: number) { return clock(Math.max(5, Math.round((share * this.g.cfg().minutes * 60) / 5) * 5)); }
  protected async suggest() {
    this.busy.set(true); this.note.set(''); const had = this.text();
    try { const got = await outline({ scenario: this.g.room(), topic: this.topic().trim() || this.g.room().briefs[0], about: had.filter(Boolean).join('\n') }, undefined, this.stop.signal) as string[][]; this.text.set(had.map((t, i) => t.trim() ? t : (got[i] || []).join('\n'))); this.note.set('Suggestions fill the empty parts only. Replace anything in [brackets] with your own facts.'); }
    catch { if (!this.stop.signal.aborted) this.note.set('That didn’t work this time. Try again, or write your own.'); } this.busy.set(false);
  }
  protected use(save = false) {
    let by = 0; const all = this.g.cfg().minutes * 60, notes = this.parts.map((p, i) => { by += p.share * all; const t = this.text()[i].trim(); return t ? `# ${p.name} (by ${clock(Math.round(by / 5) * 5)})\n${t}` : ''; }).filter(Boolean).join('\n'), { venue, minutes } = this.g.cfg(), brief = this.topic().trim();
    this.g.set({ notes, brief }); void this.g.dress(); if (save) this.g.saveTalk({ venue, brief: brief || this.g.room().briefs[0], notes, minutes }); this.ref.close();
  }
  protected clear() { this.g.set({ notes: '' }); this.ref.close(); }
}
