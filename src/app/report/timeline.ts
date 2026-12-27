import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { clock } from '../greenroom';

interface Point { t: number; v: number }
interface Moment { t: number; kind: string; text: string }

/** Audience attention over time. Click or press Enter to hear that moment. */
@Component({
  selector: 'app-timeline', changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg [attr.viewBox]="'0 0 ' + W + ' ' + H" role="img" tabindex="0" aria-label="Audience attention over time. Left and right arrows step through it."
      (pointermove)="hover($event)" (pointerleave)="at.set(null)" (focus)="at.set(at() ?? 0)" (blur)="at.set(null)" (click)="choose()" (keydown)="key($event)">
      @for (v of [0, .5, 1]; track v) { <line [attr.x1]="L" [attr.x2]="W - R" [attr.y1]="y(v)" [attr.y2]="y(v)" class="grid" /><text [attr.x]="L - 8" [attr.y]="y(v) + 4" text-anchor="end">{{ v * 100 }}</text> }
      @for (t of ticks(); track t) { <text [attr.x]="x(t)" [attr.y]="H - 6" [attr.text-anchor]="t ? 'middle' : 'start'">{{ clock(t) }}</text> }
      <path [attr.d]="area()" class="wash" /><path [attr.d]="path()" class="line" />
      @for (m of moments(); track $index) { <line [attr.x1]="x(m.t)" [attr.x2]="x(m.t)" [attr.y1]="T - 10" [attr.y2]="y(0)" class="mark" /><circle [attr.cx]="x(m.t)" [attr.cy]="T - 14" r="5" [attr.class]="'dot ' + m.kind" /> }
      @if (now(); as p) { <line [attr.x1]="x(p.t)" [attr.x2]="x(p.t)" [attr.y1]="T" [attr.y2]="y(0)" class="cross" /><circle [attr.cx]="x(p.t)" [attr.cy]="y(p.v)" r="5" class="end" /> }
    </svg>
    @if (now(); as p) {
      <div class="tip" [style.left.%]="x(p.t) / W * 100" [style.transform]="x(p.t) / W > .6 ? 'translateX(-105%)' : 'translateX(5%)'"><strong>{{ round(p.v * 100) }}</strong> attention at {{ clock(p.t) }}@for (m of near(); track $index) { <div>{{ m.text }}</div> }</div>
    }`,
  styles: `
    :host { display: block; position: relative; } svg { width: 100%; display: block; cursor: pointer; border-radius: 6px; } text { font-size: 13px; fill: var(--mat-sys-on-surface-variant); font-variant-numeric: tabular-nums; }
    .grid { stroke: var(--mat-sys-outline-variant); } .line { fill: none; stroke: #1c7a55; stroke-width: 2; stroke-linejoin: round; } .wash { fill: #1c7a55; opacity: .1; } .mark { stroke: #9fb0a6; } .cross { stroke: var(--mat-sys-on-surface); } .end { fill: #1c7a55; stroke: var(--mat-sys-surface); stroke-width: 2; }
    .dot { fill: #6b7f76; } .dot.laugh { fill: #c98a00; } .dot.voice { fill: #b03a48; }
    .tip { position: absolute; top: 30px; background: #10261f; color: #f1f4ec; padding: 8px 12px; border-radius: 8px; font-size: .9rem; pointer-events: none; max-width: 280px; } .tip strong { font-size: 1.15rem; }`,
})
export class Timeline {
  readonly points = input.required<Point[]>(); readonly moments = input<Moment[]>([]); readonly hear = output<number>();
  protected readonly W = Math.max(320, Math.min(900, innerWidth - 56)); protected readonly H = 240; protected readonly L = 34; protected readonly R = 14; protected readonly T = 34; protected readonly B = 26;
  protected readonly at = signal<number | null>(null); protected readonly clock = clock; protected readonly round = Math.round;
  private readonly end = computed(() => Math.max(this.points().at(-1)?.t ?? 0, 5));
  protected x(t: number) { return this.L + (t / this.end()) * (this.W - this.L - this.R); }
  protected y(v: number) { return this.T + (1 - v) * (this.H - this.T - this.B); }
  protected readonly path = computed(() => this.points().map((p, i) => `${i ? 'L' : 'M'}${this.x(p.t).toFixed(1)} ${this.y(p.v).toFixed(1)}`).join(''));
  protected readonly area = computed(() => { const p = this.points(); return `${this.path()}L${this.x(p.at(-1)!.t)} ${this.y(0)}L${this.x(p[0].t)} ${this.y(0)}Z`; });
  protected readonly ticks = computed(() => { const e = this.end(), step = [5, 10, 15, 30, 60, 120, 300].find((s) => e / s <= this.W / 110) ?? 600; return Array.from({ length: Math.floor(e / step) + 1 }, (_, i) => i * step); });
  protected readonly now = computed(() => { const i = this.at(); return i == null ? null : this.points()[i]; });
  protected readonly near = computed(() => { const p = this.now(); return p ? this.moments().filter((m) => Math.abs(m.t - p.t) < Math.max(1.5, this.end() / 60)) : []; });
  protected hover(e: PointerEvent) { const b = (e.currentTarget as Element).getBoundingClientRect(), t = ((((e.clientX - b.left) / b.width) * this.W - this.L) / (this.W - this.L - this.R)) * this.end(), i = this.points().findIndex((p) => p.t >= t); this.at.set(i < 0 ? this.points().length - 1 : i); }
  protected choose() { const p = this.now(); if (p) this.hear.emit(p.t); }
  protected key(e: KeyboardEvent) { const i = this.at() ?? 0; if (e.key === 'ArrowRight') this.at.set(Math.min(this.points().length - 1, i + 1)); else if (e.key === 'ArrowLeft') this.at.set(Math.max(0, i - 1)); else if (e.key === 'Enter') this.choose(); else return; e.preventDefault(); }
}
