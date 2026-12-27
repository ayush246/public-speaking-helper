import { ChangeDetectionStrategy, Component, computed, effect, inject, linkedSignal, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Dialogs } from '../dialogs/dialogs';
import { Greenroom, clock } from '../greenroom';
import { parsePoints } from '../../core/live/points.js';

const PACE = { min: 60, max: 240, low: 110, high: 165 };

@Component({
  selector: 'app-live', imports: [MatButtonModule, MatIconModule, MatTooltipModule], changeDetection: ChangeDetectionStrategy.OnPush, templateUrl: './live.html', styleUrl: './live.scss',
  host: { '(window:keydown)': 'key($event)', '(window:keyup)': 'step($event, false)', '(window:blur)': 'halt()' },
})
export class Live {
  protected readonly g = inject(Greenroom); private readonly dialogs = inject(Dialogs);
  protected readonly v = this.g.view;
  protected readonly notes = signal(!!this.g.cfg().notes.trim());
  protected readonly hasNotes = !!this.g.cfg().notes.trim();
  private readonly points = parsePoints(this.g.cfg().notes).map((p: { text: string }) => p.text);
  /** The notes card, line by line, with what has been said so far. */
  protected readonly lines = computed(() => { const said = this.v().points; let k = 0; return this.g.cfg().notes.trim().split('\n').map((l) => { const h = l.match(/^#\s*(.*?)\s*(?:\((by \d+:\d\d)\))?$/); if (h) return { text: h[1], by: h[2], head: true, done: false }; const text = l.replace(/^\s*(?:[-*•–]|\d+[.)])\s*/, '').trim(), i = this.points[k] === text ? k++ : -1; return { text, done: i >= 0 && said[i] === '1' }; }); });
  protected readonly gauges = signal(this.g.cfg().gauges); protected readonly captions = signal(this.g.cfg().captions);
  /** Nothing on the screen but the room and the clock. */
  protected readonly bare = signal(false);
  /** The skill you are working on, if it needs a gauge of its own. */
  protected readonly goal = this.g.focuses.find((f) => f.id === this.g.cfg().focus && !['volume', 'pace'].includes(f.id));
  protected readonly aim = computed<{ value: number; word: string } | null>(() => JSON.parse(this.v().aim || 'null'));
  // The last words stay put while the caption fades out.
  protected readonly line = linkedSignal<{ text: string; who: string }, { text: string; who: string }>({ source: () => ({ text: this.v().caption, who: this.v().speaker }), computation: (now, last) => (now.text ? now : last?.value ?? now) });
  protected readonly cue = linkedSignal<string, string>({ source: () => this.v().coach, computation: (now, last) => now || (last?.value ?? '') });
  private readonly total = this.g.cfg().minutes * 60;
  protected readonly over = computed(() => this.v().phase === 'talk' && this.v().left < 0);
  protected readonly time = computed(() => { const { phase, left } = this.v(); return phase === 'qa' ? 'Questions' : phase === 'over' ? 'Done' : phase === 'arrive' ? 'Stand by' : left >= 0 ? clock(left) : '+' + clock(-left); });
  /** The speaker's traffic light: green, yellow for the last fifth of the slot, red when time is up. */
  protected readonly light = computed(() => { const { phase, left, live } = this.v(); return !live ? 'stop' : phase === 'qa' ? 'go' : left <= 0 ? 'stop' : left <= Math.min(60, this.total * 0.2) ? 'soon' : 'go'; });
  /** Share of the time slot used, as the ring around the cue light. */
  protected readonly ring = computed(() => this.v().phase === 'arrive' ? 0 : Math.min(1, Math.max(0, 1 - this.v().left / this.total)));
  protected readonly pace = computed(() => { const p = this.v().pace; return p == null ? null : { at: Math.min(1, Math.max(0, (p - PACE.min) / (PACE.max - PACE.min))) * 100, ok: p >= PACE.low && p <= PACE.high, word: p < PACE.low ? 'slow' : p > PACE.high ? 'fast' : 'good' }; });
  protected readonly mood = computed(() => { const r = this.v().room; return r > 0.68 ? 'with you' : r > 0.48 ? 'listening' : r > 0.3 ? 'drifting' : 'losing them'; });

  private readonly held = new Set<string>();
  /** A and D walk across the stage for as long as they are held. */
  protected step(e: KeyboardEvent, down: boolean) { const k = e.key.toLowerCase(); if ((k !== 'a' && k !== 'd') || down && (e.ctrlKey || e.metaKey || e.altKey)) return; if (down) this.held.add(k); else this.held.delete(k); this.g.stage.walk = this.v().phase === 'over' ? 0 : Number(this.held.has('d')) - Number(this.held.has('a')); }
  protected halt() { this.held.clear(); this.g.stage.walk = 0; }

  /** Pause, or leave at once where there is nothing to lose yet. */
  protected async pause() { if (this.dialogs.open) return; this.halt(); if (this.g.pause()) return; if (this.v().phase === 'arrive' && await this.dialogs.sure('Leave the room?', 'You haven’t started yet.', 'Leave')) this.g.leave(); }
  constructor() { effect(() => { if (this.g.paused()) void this.dialogs.pause(); }); }

  protected key(e: KeyboardEvent) {
    if (this.dialogs.open || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest?.('input,textarea')) return; this.step(e, true);
    const k = e.key.toLowerCase(), flip = (x: boolean) => !x;
    if (['arrowright', 'pagedown'].includes(k)) this.g.turnSlide(1); else if (['arrowleft', 'pageup'].includes(k)) this.g.turnSlide(-1); else if (e.repeat) return;
    else if (k === 'n' && this.hasNotes) this.notes.update(flip); else if (k === 'g') this.gauges.update(flip); else if (k === 'c') this.captions.update(flip); else if (k === 'h') this.bare.update(flip); else if (k === 'p' || k === 'escape') void this.pause();
  }
}
