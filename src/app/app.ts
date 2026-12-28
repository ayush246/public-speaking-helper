import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, inject, viewChild } from '@angular/core';
import { MatIconRegistry } from '@angular/material/icon';
import { DomSanitizer } from '@angular/platform-browser';
import { Bar } from './bar';
import { Dialogs } from './dialogs/dialogs';
import { Drills } from './drills/drills';
import { Greenroom } from './greenroom';
import { registerIcons } from './icons';
import { Home } from './home/home';
import { Check } from './check/check';
import { Live } from './live/live';
import { ProgressPage } from './progress/progress';
import { Report } from './report/report';

@Component({
  selector: 'app-root', imports: [Bar, Home, Check, Live, Report, Drills, ProgressPage], changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-screen]': 'g.watching() ? "replay" : g.screen()', '(document:keydown)': 'key($event)' },
  template: `
    <canvas #stage aria-hidden="true" [class.loading]="g.loading()"></canvas>
    @if (g.screen() === 'home' || g.screen() === 'drills' || g.screen() === 'progress') { <app-bar /> }
    <main>
      @switch (g.screen()) {
        @case ('home') { <app-home /> }
        @case ('check') { <app-check /> }
        @case ('live') { <app-live /> }
        @case ('report') { <app-report /> }
        @case ('drills') { <app-drills /> }
        @case ('progress') { <app-progress-page /> }
      }
    </main>`,
  styles: `
    canvas { position: fixed; inset: 0; width: 100%; height: 100%; object-fit: cover; transition: opacity .6s; }
    canvas.loading { opacity: .15; }
    main { position: relative; z-index: 1; }
    :host([data-screen=report]) canvas, :host([data-screen=drills]) canvas, :host([data-screen=progress]) canvas { visibility: hidden; }
    @media (max-width: 900px) { :host([data-screen=home]) canvas { height: 42vh; } :host([data-screen=home]) main { padding-top: 40vh; } }`,
})
export class App {
  protected readonly g = inject(Greenroom); private readonly dialogs = inject(Dialogs);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('stage');
  constructor() { registerIcons(inject(MatIconRegistry), inject(DomSanitizer)); afterNextRender(() => { this.g.start(this.canvas().nativeElement); if (!this.g.cfg().welcomed && !this.g.sessions().length) void this.dialogs.welcome(); }); }
  protected key(e: KeyboardEvent) { if (e.key === '?' && !this.dialogs.open && this.g.screen() !== 'live' && !(e.target as HTMLElement).closest?.('input,textarea')) void this.dialogs.help(); }
}
