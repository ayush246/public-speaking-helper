import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { Past } from '../greenroom';

/** Your scores in this room, oldest to newest. */
@Component({
  selector: 'app-progress', changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg [attr.viewBox]="'0 0 ' + W + ' ' + H" role="img" tabindex="0" [attr.aria-label]="'Your last ' + runs().length + ' scores ' + where() + ': ' + list()" (pointermove)="hover($event)" (pointerleave)="at.set(null)" (focus)="at.set(runs().length - 1)" (blur)="at.set(null)" (keydown)="key($event)">
      @for (v of [0, 50, 100]; track v) { <line [attr.x1]="L" [attr.x2]="W - R" [attr.y1]="y(v)" [attr.y2]="y(v)" class="grid" /><text [attr.x]="L - 8" [attr.y]="y(v) + 4" text-anchor="end">{{ v }}</text> }
      <path [attr.d]="path()" class="line" />
      @for (r of runs(); track $index) { <circle [attr.cx]="x($index)" [attr.cy]="y(r.score!)" [attr.r]="at() === $index || $last ? 6 : 4" class="dot" /> }
      <text [attr.x]="x(runs().length - 1) + 12" [attr.y]="y(runs().at(-1)!.score!) + 5" class="now">{{ runs().at(-1)!.score }}</text>
      <text [attr.x]="x(0)" [attr.y]="H - 4">{{ day(runs()[0].when) }}</text><text [attr.x]="x(runs().length - 1)" [attr.y]="H - 4" text-anchor="end">{{ last() }}</text>
    </svg>
    @if (now(); as r) { <div class="tip" [style.left.%]="x(at()!) / W * 100" [style.transform]="x(at()!) / W > .6 ? 'translateX(-105%)' : 'translateX(5%)'"><strong>{{ r.score }}</strong> on {{ day(r.when) }}</div> }`,
  styles: `
    :host { display: block; position: relative; } svg { width: 100%; display: block; border-radius: 6px; } text { font-size: 13px; fill: var(--mat-sys-on-surface-variant); font-variant-numeric: tabular-nums; } .now { font-size: 16px; font-weight: 700; fill: var(--mat-sys-on-surface); }
    .grid { stroke: var(--mat-sys-outline-variant); } .line { fill: none; stroke: var(--plot, #1c7a55); stroke-width: 2; stroke-linejoin: round; } .dot { fill: var(--plot, #1c7a55); stroke: var(--mat-sys-surface); stroke-width: 2; }
    .tip { position: absolute; top: 6px; background: #10261f; color: #f1f4ec; padding: 8px 12px; border-radius: 8px; font-size: .9rem; pointer-events: none; } .tip strong { font-size: 1.15rem; }`,
})
export class Progress {
  readonly runs = input.required<Past[]>(); readonly where = input('in this room'); protected readonly at = signal<number | null>(null);
  protected readonly W = Math.max(320, Math.min(900, innerWidth - 56)); protected readonly H = 180; protected readonly L = 34; protected readonly R = 48;
  protected readonly now = computed(() => { const i = this.at(); return i == null ? null : this.runs()[i]; });
  protected readonly path = computed(() => this.runs().map((r, i) => `${i ? 'L' : 'M'}${this.x(i).toFixed(1)} ${this.y(r.score!).toFixed(1)}`).join(''));
  protected readonly list = computed(() => this.runs().map((r) => r.score).join(', '));
  protected readonly last = computed(() => { const t = this.runs().at(-1)!.when; return new Date(t).toDateString() === new Date().toDateString() ? 'Today' : this.day(t); });
  protected x(i: number) { return this.L + 10 + (i / Math.max(1, this.runs().length - 1)) * (this.W - this.L - this.R - 10); }
  protected y(v: number) { return 12 + (1 - v / 100) * (this.H - 44); }
  protected day(t: number) { return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); }
  protected hover(e: PointerEvent) { const b = (e.currentTarget as Element).getBoundingClientRect(), px = ((e.clientX - b.left) / b.width) * this.W; let best = 0; this.runs().forEach((_, i) => { if (Math.abs(this.x(i) - px) < Math.abs(this.x(best) - px)) best = i; }); this.at.set(best); }
  protected key(e: KeyboardEvent) { const i = this.at() ?? 0; if (e.key === 'ArrowRight') this.at.set(Math.min(this.runs().length - 1, i + 1)); else if (e.key === 'ArrowLeft') this.at.set(Math.max(0, i - 1)); else return; e.preventDefault(); }
}
