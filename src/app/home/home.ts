import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, computed, inject, signal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatRippleModule } from '@angular/material/core';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { SLOTS, guess, understand } from '../../core/live/brief.js';
import { parsePoints } from '../../core/live/points.js';
import { Dialogs } from '../dialogs/dialogs';
import { Config, Greenroom } from '../greenroom';
import { MIC_TROUBLE, listen } from '../listen';

const EXAMPLES = ['Best man toast on Saturday, five minutes, I’m terrified', 'Ten minutes for my boss on why the project is late', 'Pitch my bakery app to tough investors in 3 minutes', 'Teach a class how vaccines work, I say um a lot'];
interface Brief { venue?: string; topic?: string; minutes?: number; mood?: Config['mood']; focus?: string; nervous?: boolean; }

/** One sentence says it all. Fill it in by hand, or describe your talk and it fills itself in. */
@Component({ selector: 'app-home', templateUrl: './home.html', styleUrl: './home.scss', changeDetection: ChangeDetectionStrategy.OnPush, imports: [MatButtonModule, MatIconModule, MatMenuModule, MatRippleModule] })
export class Home implements OnDestroy {
  protected readonly g = inject(Greenroom); protected readonly d = inject(Dialogs); protected readonly SLOTS = SLOTS; protected readonly EXAMPLES = EXAMPLES;
  protected readonly cfg = this.g.cfg;
  protected readonly mood = computed(() => this.g.moods.find((m) => m.id === this.cfg().mood)!);
  protected readonly skill = computed(() => this.g.focuses.find((f) => f.id === this.cfg().focus)?.name.toLowerCase() ?? 'the whole talk');
  protected readonly time = computed(() => `${this.cfg().minutes} ${this.cfg().minutes === 1 ? 'minute' : 'minutes'}`);
  protected readonly count = computed(() => parsePoints(this.cfg().notes).length);
  protected readonly best = computed(() => { const b: Record<string, number> = {}; for (const s of this.g.sessions()) if (s.score != null) b[s.venue] = Math.max(b[s.venue] ?? 0, s.score); return b; });
  protected readonly missing = computed(() => { const l = this.g.local(); return l && !(l.hear && l.speak && l.mind) ? l : null; });
  protected readonly reading = signal(false); protected readonly problem = signal(''); protected readonly idea = signal(0); protected readonly turn = signal(Math.floor(Math.random() * EXAMPLES.length));
  protected readonly told = signal(''); protected readonly thinking = signal(false); protected readonly reply = signal(''); protected readonly fresh = signal(false); protected readonly hearing = signal(false); protected readonly volume = signal(0);
  private readonly box = viewChild.required<ElementRef<HTMLInputElement>>('box');
  private ear: ReturnType<typeof listen> | null = null; private stop = new AbortController();

  protected topic(e: Event) { this.g.set({ brief: (e.target as HTMLTextAreaElement).value.replace(/\n/g, ' ') }); }
  protected another() { const b: string[] = this.g.room().briefs; this.g.set({ brief: b[this.idea() % b.length] }); this.idea.update((i) => i + 1); void this.g.dress(); }
  protected example() { this.told.set(EXAMPLES[this.turn()]); this.turn.update((t) => (t + 1) % EXAMPLES.length); void this.tell(); }

  /** From your own words to a room that fits. */
  protected async tell(e?: Event) {
    e?.preventDefault(); const text = this.told().trim(); if (!text || this.thinking()) return; this.stop.abort(); const stop = (this.stop = new AbortController()); this.thinking.set(true); this.reply.set(''); let b: Brief = guess(text) as Brief;
    if (this.g.local()?.mind) b = await understand(text, undefined, AbortSignal.any([stop.signal, AbortSignal.timeout(20000)])).catch(() => b) as Brief; if (stop.signal.aborted) return; this.thinking.set(false);
    const was = this.cfg(), moved = b.venue && b.venue !== was.venue, plans = !!was.notes.trim() && (moved || !!b.topic);
    if (!b.venue && !b.topic && !b.minutes && !b.mood && !b.focus) return this.reply.set('I couldn’t tell what kind of talk that is. Say where it is, or pick a room below.');
    this.g.set({ ...(b.venue ? { venue: b.venue } : {}), ...(b.topic ? { brief: b.topic } : moved ? { brief: '' } : {}), ...(b.minutes ? { minutes: b.minutes } : {}), ...(b.mood ? { mood: b.mood } : {}), ...(b.focus ? { focus: b.focus } : {}) }); void this.g.loadRoom();
    this.fresh.set(false); requestAnimationFrame(() => this.fresh.set(true)); this.told.set('');
    this.reply.set([b.nervous && b.mood === 'friendly' ? 'All set. Since you’re nervous, the crowd starts out friendly.' : 'All set. Change anything that isn’t right.', b.venue ? '' : 'You didn’t say where, so the room is the same.', plans ? 'Your notes from before are still there.' : ''].filter(Boolean).join(' '));
  }
  protected async speak() {
    if (this.ear) return this.ear.done(); this.reply.set(''); this.told.set(''); this.hearing.set(true); const ear = (this.ear = listen(this.g, { max: 30, quiet: 2, onText: (t) => this.told.set(t), onLevel: (v) => this.volume.set(v) }));
    try { const h = await ear.result; if (h?.text) { this.told.set(h.text); this.off(); await this.tell(); } else if (h) this.reply.set('I didn’t hear anything. Try again, or type it.'); } catch (e: any) { this.reply.set(MIC_TROUBLE[e.name] ?? 'The microphone didn’t start. You can type it instead.'); this.box().nativeElement.focus(); } this.off();
  }
  private off() { this.ear = null; this.hearing.set(false); this.volume.set(0); }
  protected async files(e: Event) {
    const input = e.target as HTMLInputElement, list = [...(input.files ?? [])]; if (!list.length) return; this.reading.set(true); this.problem.set('');
    const n = await this.g.readSlides(list); this.reading.set(false); input.value = ''; if (!n) this.problem.set('Those files couldn’t be read as slides. Export your deck as a PDF or as pictures.');
  }
  protected async go(e: Event) { e.preventDefault(); if (this.ear) { this.ear.cancel(); await this.ear.result.catch(() => {}); } void this.g.enter(); }
  ngOnDestroy() { this.stop.abort(); this.ear?.cancel(); }
}
