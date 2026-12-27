import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Greenroom, clock } from '../greenroom';
import { parsePoints } from '../../core/live/points.js';

const PACE = { min: 60, max: 240, low: 110, high: 165 };

@Component({
  selector: 'app-live', imports: [MatButtonModule, MatIconModule, MatTooltipModule], changeDetection: ChangeDetectionStrategy.OnPush, templateUrl: './live.html', styleUrl: './live.scss',
  host: { '(window:keydown)': 'key($event)', '(window:keyup)': 'step($event, false)', '(window:blur)': 'halt()' },
})
export class Live {
  protected readonly g = inject(Greenroom);
  protected readonly v = this.g.view;
  protected readonly notes = signal(!!this.g.cfg().notes.trim());
  protected readonly hasNotes = !!this.g.cfg().notes.trim();
  private readonly points = parsePoints(this.g.cfg().notes).map((p: { text: string }) => p.text);
  /** The notes card, line by line, with what has been said so far. */
  protected readonly lines = computed(() => { const said = this.v().points; let k = 0; return this.g.cfg().notes.trim().split('\n').map((l) => { const text = l.replace(/^\s*(?:[-*•–]|\d+[.)])\s*/, '').trim(), i = this.points[k] === text ? k++ : -1; return { text, done: i >= 0 && said[i] === '1' }; }); });
  protected readonly gauges = signal(this.g.cfg().gauges);
  // The last words stay put while the caption fades out.
  protected readonly line = linkedSignal<{ text: string; who: string }, { text: string; who: string }>({ source: () => ({ text: this.v().caption, who: this.v().speaker }), computation: (now, last) => (now.text ? now : last?.value ?? now) });
  protected readonly cue = linkedSignal<string, string>({ source: () => this.v().coach, computation: (now, last) => now || (last?.value ?? '') });
  private readonly total = this.g.cfg().minutes * 60;
  protected readonly over = computed(() => this.v().phase === 'talk' && this.v().left < 0);
  protected readonly time = computed(() => { const { phase, left } = this.v(); return phase === 'qa' ? 'Questions' : phase === 'over' ? 'Done' : phase === 'arrive' ? 'Stand by' : left >= 0 ? clock(left) : '+' + clock(-left); });
  /** Share of the time slot used, as the ring around the cue light. */
  protected readonly ring = computed(() => this.v().phase === 'arrive' ? 0 : Math.min(1, Math.max(0, 1 - this.v().left / this.total)));
  protected readonly pace = computed(() => { const p = this.v().pace; return p == null ? null : { at: Math.min(1, Math.max(0, (p - PACE.min) / (PACE.max - PACE.min))) * 100, ok: p >= PACE.low && p <= PACE.high, word: p < PACE.low ? 'slow' : p > PACE.high ? 'fast' : 'good' }; });
  protected readonly mood = computed(() => { const r = this.v().room; return r > 0.68 ? 'with you' : r > 0.48 ? 'listening' : r > 0.3 ? 'drifting' : 'losing them'; });

  private readonly held = new Set<string>();
  /** A and D walk across the stage for as long as they are held. */
  protected step(e: KeyboardEvent, down: boolean) { const k = e.key.toLowerCase(); if ((k !== 'a' && k !== 'd') || down && (e.ctrlKey || e.metaKey || e.altKey)) return; if (down) this.held.add(k); else this.held.delete(k); this.g.stage.walk = this.v().phase === 'over' ? 0 : Number(this.held.has('d')) - Number(this.held.has('a')); }
  protected halt() { this.held.clear(); this.g.stage.walk = 0; }

  protected key(e: KeyboardEvent) {
    if ((e.target as HTMLElement).closest?.('input,textarea')) return; this.step(e, true);
    if (['ArrowRight', 'PageDown'].includes(e.key)) this.g.stage.nextSlide(1); else if (['ArrowLeft', 'PageUp'].includes(e.key)) this.g.stage.nextSlide(-1); else if (e.key.toLowerCase() === 'n' && this.hasNotes) this.notes.update((x) => !x);
  }
}
