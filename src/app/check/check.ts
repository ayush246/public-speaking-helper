import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, inject, signal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { Mic } from '../../core/audio/mic.js';
import { SpeechEngine } from '../../core/analysis/engine.js';
import { Greenroom } from '../greenroom';

const LINE = '“Hello everyone, and thank you for having me. Give me a couple of minutes, and I’ll tell you why I’m here.”';

@Component({
  selector: 'app-check', imports: [MatButtonModule, MatProgressBarModule, MatSelectModule, MatSlideToggleModule], changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card" aria-live="polite">
      <i class="cue" [class.go]="ready()"></i>
      <h1>{{ title() }}</h1>
      <p [class.line]="reading()">{{ text() }}</p>
      @if (listening()) { <mat-progress-bar mode="determinate" [value]="level()" aria-label="Microphone level" /> }
      @if (devices().length > 1) {
        <mat-form-field><mat-label>Microphone</mat-label>
          <mat-select [value]="g.cfg().device || devices()[0].deviceId" (selectionChange)="g.set({ device: $event.value }); run()">
            @for (d of devices(); track d.deviceId) { <mat-option [value]="d.deviceId">{{ d.label || 'Microphone' }}</mat-option> }
          </mat-select></mat-form-field>
      }
      @if (devices().length) { <div class="how">
        <mat-slide-toggle name="headphones" [checked]="g.cfg().headphones" (change)="g.set({ headphones: $event.checked }); run()">I’m wearing headphones<small class="soft">Recommended. You’ll hear your voice echo in the room.</small></mat-slide-toggle>
        <mat-slide-toggle name="camera" [checked]="g.cfg().camera" (change)="g.set({ camera: $event.checked }); $event.checked || g.closeHead(); run()">Look around with my head<small class="soft">Uses your webcam. Video stays on this computer.</small></mat-slide-toggle></div> }
      @if (note()) { <p class="note">{{ note() }}</p> }
      <div class="row">
        <button #go mat-flat-button class="walk" [disabled]="!ready()" (click)="walkIn()">Walk in</button>
        @if (failed()) { <button mat-stroked-button (click)="run()">Try again</button> }
        <button mat-button (click)="back()">Back</button>
      </div>
    </section>`,
  styles: `
    :host { display: grid; place-items: center; min-height: 100vh; padding: 16px; }
    .card { width: min(580px, 100%); background: color-mix(in srgb, var(--mat-sys-surface) 93%, transparent); backdrop-filter: blur(18px); border-radius: 20px; padding: 36px; display: grid; gap: 16px; }
    h1 { font-size: 1.9rem; } p { color: var(--mat-sys-on-surface-variant); } .line { font-size: 1.35rem; line-height: 1.4; color: var(--mat-sys-on-surface); }
    mat-progress-bar { --mat-progress-bar-active-indicator-height: 12px; --mat-progress-bar-track-height: 12px; border-radius: 6px; }
    .how { display: grid; gap: 14px; padding: 16px 0 4px; border-top: 1px solid var(--mat-sys-outline-variant); small { display: block; font-size: .875rem; } mat-slide-toggle { --mat-slide-toggle-label-text-size: 1rem; } }
    .row { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 6px; } .walk { min-width: 140px; }`,
})
export class Check implements OnDestroy {
  protected readonly g = inject(Greenroom);
  protected readonly title = signal(''); protected readonly text = signal(''); protected readonly note = signal('');
  protected readonly level = signal(0); protected readonly listening = signal(false); protected readonly reading = signal(false); protected readonly ready = signal(false); protected readonly failed = signal(false);
  protected readonly devices = signal<MediaDeviceInfo[]>([]);
  private readonly goButton = viewChild.required<ElementRef<HTMLButtonElement> | any>('go');
  private turn = 0; private walked = false;
  constructor() { void this.run(); }

  async run(): Promise<void> {
    this.g.cal = null; const run = ++this.turn, sc = this.g.room(), alive = () => run === this.turn; this.ready.set(false); this.failed.set(false); this.listening.set(false); this.reading.set(false); this.note.set('');
    this.title.set('Allow the microphone'); this.text.set('Your browser will ask. The room can’t react if it can’t hear you.');
    try { await this.g.openInputs(); } catch (e: any) {
      if (!alive()) return; if (e.name === 'OverconstrainedError' && this.g.cfg().device) { this.g.set({ device: '' }); return this.run(); }
      const [t, x] = ({ NotFoundError: ['No microphone found', 'Plug one in, then try again.'], NotAllowedError: ['The microphone is blocked', 'Click the icon beside the address bar, allow the microphone, then try again.'] } as Record<string, string[]>)[e.name] ?? ['The microphone didn’t start', 'Another app may be using it. Close that app, then try again.'];
      this.title.set(t); this.text.set(x); this.failed.set(true); return;
    }
    if (!alive()) { if (!this.walked) this.g.closeInputs(); return; }
    Mic.devices().then((d: any) => this.devices.set(d));
    if (this.g.cfg().camera) { this.note.set('Starting head tracking…'); this.g.openHead().then(() => { if (alive()) this.note.set('Head tracking is on. Face the middle of your screen while you read the line.'); else if (!this.walked) this.g.closeInputs(); }).catch(() => this.note.set('Head tracking didn’t start. You can look around with the mouse instead.')); }

    this.title.set('Quiet for a second'); this.text.set('Listening to the background noise where you are.'); this.listening.set(true);
    const noise: number[] = [], loud: number[] = []; let phase = 0, since = performance.now(), noiseDb = -60, shown = 0;
    this.g.mic.onFrame = (f: { db: number }) => {
      if (!alive()) return; if (++shown % 3 === 0) this.level.set(Math.max(1, Math.min(100, ((f.db + 65) / 55) * 100)));
      if (phase === 0) { noise.push(f.db); if (noise.length > 70) { noise.sort((a, b) => a - b); noiseDb = Math.max(-75, noise[Math.floor(noise.length * 0.4)]); phase = 1; since = performance.now(); this.title.set('Now read this in your normal voice'); this.text.set(LINE); this.reading.set(true); } return; }
      if (phase !== 1) return; if (f.db > noiseDb + 10 && f.db > -62) loud.push(f.db);
      if (loud.length > 110) {
        phase = 2; const baselineDb = SpeechEngine.level(loud); this.g.cal = { baselineDb, noiseDb: Math.min(noiseDb, baselineDb - 14) }; this.g.head?.centre(); this.reading.set(false); this.ready.set(true);
        this.title.set('We can hear you'); this.text.set(sc.projection > 2 ? 'This room is big and noisy. Speak louder than you just did.' : sc.projection < 0 ? 'It’s a close room. That level is plenty.' : 'Keep at least that level in the room.'); setTimeout(() => (this.goButton()._elementRef ?? this.goButton()).nativeElement?.focus());
      } else if (performance.now() - since > 14000) { since = performance.now(); this.note.set('You’re very faint. Move closer, or pick another microphone.'); }
    };
  }
  protected walkIn() { this.walked = true; this.turn++; void this.g.perform(); }
  protected back() { this.turn++; this.g.closeInputs(); this.g.show('home'); }
  ngOnDestroy() { this.turn++; }
}
