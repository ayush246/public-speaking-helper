import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, inject, viewChild } from '@angular/core';
import { MatIconRegistry } from '@angular/material/icon';
import { DomSanitizer } from '@angular/platform-browser';
import { Greenroom } from './greenroom';
import { registerIcons } from './icons';
import { Home } from './home/home';
import { Check } from './check/check';
import { Live } from './live/live';
import { Report } from './report/report';

@Component({
  selector: 'app-root', imports: [Home, Check, Live, Report], changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-screen]': 'g.screen()' },
  template: `
    <canvas #stage aria-hidden="true" [class.loading]="g.loading()"></canvas>
    <main>
      @switch (g.screen()) {
        @case ('home') { <app-home /> }
        @case ('check') { <app-check /> }
        @case ('live') { <app-live /> }
        @case ('report') { <app-report /> }
      }
    </main>`,
  styles: `
    canvas { position: fixed; inset: 0; width: 100%; height: 100%; transition: opacity .6s; }
    canvas.loading { opacity: .15; }
    main { position: relative; z-index: 1; }
    :host([data-screen=report]) canvas { visibility: hidden; }
    @media (max-width: 900px) { :host([data-screen=home]) canvas { height: 42vh; } :host([data-screen=home]) main { padding-top: 40vh; } }`,
})
export class App {
  protected readonly g = inject(Greenroom);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('stage');
  constructor() { registerIcons(inject(MatIconRegistry), inject(DomSanitizer)); afterNextRender(() => this.g.start(this.canvas().nativeElement)); }
}
