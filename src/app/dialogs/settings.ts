import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDialogModule } from '@angular/material/dialog';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSliderModule } from '@angular/material/slider';
import { Greenroom } from '../greenroom';
import { Dialogs } from './dialogs';

@Component({
  selector: 'app-settings', imports: [MatButtonModule, MatButtonToggleModule, MatDialogModule, MatInputModule, MatSlideToggleModule, MatSliderModule], changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>Settings</h2>
    <mat-dialog-content>
      <section><h3>You</h3>
        <mat-form-field><mat-label>Your name, for the introduction</mat-label><input matInput maxlength="40" autocomplete="given-name" [value]="c().name" (change)="g.set({ name: $any($event.target).value.trim() }); g.dress()"></mat-form-field></section>
      <section><h3>Sound</h3>
        <div class="row"><span id="vol">Room volume</span><mat-slider min="0" max="150" step="5"><input matSliderThumb aria-labelledby="vol" [value]="c().sound" (valueChange)="g.set({ sound: $event })"></mat-slider><output>{{ c().sound }}%</output></div>
        <mat-slide-toggle [checked]="c().headphones" (change)="g.set({ headphones: $event.checked })">I’m wearing headphones<small>You hear your own voice echo in the room.</small></mat-slide-toggle></section>
      <section><h3>While you speak</h3>
        <mat-slide-toggle [checked]="c().cues" (change)="g.set({ cues: $event.checked })">Coaching cues<small>Short hints, such as “slow down”.</small></mat-slide-toggle>
        <mat-slide-toggle [checked]="c().gauges" (change)="g.set({ gauges: $event.checked })">Gauges for volume, pace and attention</mat-slide-toggle>
        <mat-slide-toggle [checked]="c().captions" (change)="g.set({ captions: $event.checked })">Show what people say as text</mat-slide-toggle>
        <mat-slide-toggle [checked]="c().camera" (change)="g.set({ camera: $event.checked })">Look around with my head<small>Uses your webcam. Video never leaves this computer.</small></mat-slide-toggle></section>
      <section><h3>Picture</h3>
        <div class="row"><span id="q">Quality</span><mat-button-toggle-group aria-labelledby="q" hideSingleSelectionIndicator [value]="c().quality" (change)="g.set({ quality: $event.value })"><mat-button-toggle value="auto">Automatic</mat-button-toggle><mat-button-toggle value="high">Best</mat-button-toggle><mat-button-toggle value="low">Fast</mat-button-toggle></mat-button-toggle-group></div>
        <small>Automatic lowers the sharpness when your computer can’t keep up. Choose Fast if the room stutters.</small></section>
      <section><h3>Your data</h3>
        <mat-slide-toggle [checked]="c().keep" (change)="g.set({ keep: $event.checked })">Keep reports and recordings<small>The last 40, in this browser only. Turned off, you still keep your scores.</small></mat-slide-toggle>
        @if (g.local() && !g.local()!.hear) { <mat-slide-toggle [disabled]="!g.browserSpeech" [checked]="c().transcript && g.browserSpeech" (change)="g.set({ transcript: $event.checked })">Write a transcript<small>Local speech recognition isn’t installed, so your browser would send your voice to its maker’s service for this.</small></mat-slide-toggle> }
        <div><button mat-stroked-button (click)="wipe()" [disabled]="gone()">{{ gone() ? 'Everything is deleted' : 'Delete all my reports, talks and scores' }}</button></div></section>
      @if (g.local(); as l) { <section class="soft small"><h3>On this computer</h3><p>Hearing: {{ l.hear ? 'ready' : 'missing' }}. Voices: {{ l.speak ? 'ready' : 'missing' }}. Audience minds: {{ l.mind ? l.model : 'missing' }}.@if (l.mind && l.review && l.review !== l.model) { Feedback: {{ l.review }}. }</p></section> }
    </mat-dialog-content>
    <mat-dialog-actions align="end"><button mat-flat-button mat-dialog-close>Done</button></mat-dialog-actions>`,
  styles: `section { display: grid; gap: 14px; padding: 18px 0; border-top: 1px solid var(--mat-sys-outline-variant); &:first-child { border: 0; padding-top: 6px; } } h3 { font-size: 1.05rem; color: var(--mat-sys-on-surface); } .row { display: grid; grid-template-columns: 9em 1fr auto; align-items: center; gap: 14px; color: var(--mat-sys-on-surface); } small { display: block; font-size: .875rem; color: var(--mat-sys-on-surface-variant); } output { min-width: 3.2em; text-align: right; font-variant-numeric: tabular-nums; } mat-slide-toggle { --mat-slide-toggle-label-text-size: 1rem; } @media (max-width: 560px) { .row { grid-template-columns: 1fr auto; > span { grid-column: 1 / 3; } } }`,
})
export class Settings {
  protected readonly g = inject(Greenroom); protected readonly c = this.g.cfg; protected readonly gone = signal(false); private readonly dialogs = inject(Dialogs);
  protected async wipe() { if (await this.dialogs.sure('Delete everything?', 'All reports, recordings, saved talks, drills and scores in this browser. This can’t be undone.', 'Delete everything')) { await this.g.forgetAll(); this.gone.set(true); } }
}
