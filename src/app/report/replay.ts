import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, afterNextRender, computed, inject, input, output, signal, viewChild, viewChildren } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { Replay } from '../../core/scene/replay.js';
import { byId } from '../../core/scenarios.js';
import { Greenroom, Landed, Outcome, clock } from '../greenroom';
import { DID, landedWell } from './words';

/** Your talk again, from where you stood: your voice, and the room as it reacted. */
@Component({
  selector: 'app-replay', imports: [MatButtonModule, MatIconModule], changeDetection: ChangeDetectionStrategy.OnPush, host: { '(window:keydown)': 'key($event)' },
  template: `
    <audio #audio [src]="url()" preload="auto" (play)="playing.set(true)" (pause)="playing.set(false)" (ended)="playing.set(false)"></audio>
    <header><div class="glass"><strong>Watching it back</strong><span>{{ room }}</span></div><button mat-flat-button (click)="close.emit()"><mat-icon svgIcon="close" />Back<span class="wide">&nbsp;to the report</span></button></header>
    @for (t of tags(); track t.name) { <div #tag class="tag"><b>{{ t.name }}</b> {{ DID[t.act] }}</div> }
    @if (trouble()) { <p class="trouble glass" role="status">{{ trouble() }}</p> }
    <section class="glass">
      <p class="line" aria-live="off">@if (now(); as l) { <i [class.good]="well(l)"></i>“{{ l.text }}” } @else if (asked(); as q) { <b>{{ q.name }} asked:</b> {{ q.text }} } @else { <span class="hint">{{ playing() ? 'Move the mouse to look around, as you did then.' : 'Press play. Watch their faces, not the chart.' }}</span> }</p>
      <div class="row">
        <button mat-icon-button class="big" [attr.aria-label]="playing() ? 'Pause' : 'Play'" (click)="toggle()"><mat-icon [svgIcon]="playing() ? 'pause' : 'play'" /></button>
        <div #rail class="rail" role="slider" tabindex="0" aria-label="Position in the talk" aria-valuemin="0" [attr.aria-valuemax]="round(end)" [attr.aria-valuenow]="round(at())" [attr.aria-valuetext]="clock(at())" (pointerdown)="drag($event)" (pointermove)="$event.buttons && drag($event)">
          <svg viewBox="0 0 1000 60" preserveAspectRatio="none" aria-hidden="true"><defs><clipPath id="gone"><rect x="0" y="0" height="60" [attr.width]="share() * 1000" /></clipPath></defs><path [attr.d]="shape" class="all" /><path [attr.d]="shape" class="gone" clip-path="url(#gone)" /></svg>
          @for (l of o().landed; track $index) { <i class="pin" [class.good]="well(l)" [style.left.%]="l.t / end * 100"></i> }
          <span class="head" [style.left.%]="share() * 100"></span>
        </div>
        <time>{{ clock(at()) }}<small> / {{ clock(end) }}</small></time>
      </div>
      <div class="jump"><button mat-button (click)="skip(-1)"><mat-icon svgIcon="back" />Last reaction</button><span class="key"><i class="good"></i>landed <i></i>lost people</span><button mat-button (click)="skip(1)" iconPositionEnd>Next reaction<mat-icon iconPositionEnd svgIcon="next" /></button></div>
    </section>`,
  styles: `
    :host { position: fixed; inset: 0; z-index: 4; color-scheme: dark; color: #f1f4ec; pointer-events: none; } button, .rail { pointer-events: auto; } .glass { background: rgb(8 20 16 / .82); backdrop-filter: blur(16px) saturate(1.2); }
    header { position: absolute; inset: 20px 24px auto; display: flex; justify-content: space-between; align-items: center; gap: 12px; > div { padding: 10px 20px; border-radius: 22px; span { color: #b5cabf; margin-left: 10px; } } }
    section { position: absolute; left: 50%; bottom: 24px; transform: translateX(-50%); width: min(960px, calc(100vw - 32px)); border-radius: 22px; padding: 18px 24px 10px; } .line { font-size: 1.25rem; font-weight: 500; min-height: 3.6rem; display: grid; align-content: center; text-align: center; text-wrap: balance; line-height: 1.35; i { display: none; } } .hint { color: #b5cabf; font-size: 1.05rem; font-weight: 400; }
    .row { display: grid; grid-template-columns: auto 1fr auto; gap: 16px; align-items: center; } .big { background: var(--cue-go); color: #06231a; } time { font-variant-numeric: tabular-nums; font-weight: 600; small { color: #b5cabf; font-weight: 400; font-size: .9rem; } }
    .rail { position: relative; height: 64px; cursor: pointer; touch-action: none; border-radius: 8px; &:focus-visible { outline: 2px solid var(--cue-go); outline-offset: 4px; } } svg { width: 100%; height: 52px; display: block; margin-top: 12px; } .all { fill: rgb(255 255 255 / .2); } .gone { fill: rgb(84 214 138 / .75); }
    .pin, .key i { width: 10px; height: 10px; border-radius: 3px; transform: rotate(45deg); background: #ffc857; } .pin { position: absolute; top: 0; margin-left: -5px; } .pin.good, .key .good { border-radius: 50%; background: #54d68a; } .head { position: absolute; top: 0; bottom: 0; width: 2px; margin-left: -1px; background: #fff; }
    .jump { display: flex; justify-content: space-between; align-items: center; margin-top: 4px; } .key { display: flex; align-items: center; gap: 8px; font-size: .9rem; color: #b5cabf; i + i, .good + i { margin-left: 10px; } }
    .tag { position: absolute; left: 0; top: 0; padding: 6px 12px; border-radius: 16px; background: rgb(8 20 16 / .86); font-size: .95rem; white-space: nowrap; visibility: hidden; animation: pop .3s; } @keyframes pop { from { opacity: 0; } } .trouble { position: absolute; top: 45%; left: 50%; transform: translateX(-50%); padding: 14px 22px; border-radius: 16px; }
    @media (max-width: 700px) { .key, header > div span, .wide { display: none; } section { padding: 14px; } .line { font-size: 1.05rem; } }`,
})
export class ReplayView implements OnDestroy {
  protected readonly g = inject(Greenroom); readonly o = input.required<Outcome>(); readonly url = input.required<string>(); readonly from = input(0); readonly close = output();
  protected readonly clock = clock; protected readonly round = Math.round; protected readonly DID = DID; protected readonly well = landedWell;
  protected readonly playing = signal(false); protected readonly at = signal(0); protected readonly tags = signal<{ name: string; act: string }[]>([]); protected readonly trouble = signal('');
  protected end = 1; protected shape = ''; protected room = '';
  protected readonly share = computed(() => Math.min(1, this.at() / this.end));
  protected readonly now = computed(() => this.o().landed.filter((l) => l.t <= this.at() + 0.2 && l.t > this.at() - 5).at(-1) ?? null);
  private readonly questions = signal<{ t: number; name: string; text: string }[]>([]);
  protected readonly asked = computed(() => this.questions().filter((q) => q.t <= this.at() && q.t > this.at() - 6).at(-1) ?? null);
  private readonly audio = viewChild.required<ElementRef<HTMLAudioElement>>('audio'); private readonly rail = viewChild.required<ElementRef<HTMLElement>>('rail'); private readonly marks = viewChildren<ElementRef<HTMLElement>>('tag');
  private show: any = null; private gone = false;

  constructor() { afterNextRender(() => void this.begin()); }
  private async begin() {
    const o = this.o(), pts: { t: number; v: number }[] = o.report.attention, sc = byId(o.report.scenario) as any; this.room = [sc.name, o.report.topic].filter(Boolean).join(': '); this.end = Math.max(5, pts.at(-1)?.t ?? 5); this.shape = `M0 60 ${pts.map((p) => `L${((p.t / this.end) * 1000).toFixed(1)} ${(60 - p.v * 58).toFixed(1)}`).join(' ')} L1000 60Z`; this.at.set(this.from());
    void o.feedback.answers?.then((a) => a && this.questions.set(a.map(({ t, name, text }) => ({ t, name, text }))));
    if (!(await this.g.watch(sc.id).catch(() => false))) { if (!this.gone) this.trouble.set('The room didn’t load. Go back and try again.'); return; } if (this.gone) return;
    const sound = this.g.audio(), { stage } = this.g, au = this.audio().nativeElement; await sound.enter(sc, { noise: 0.5 }).catch(() => {}); if (this.gone) return sound.leave(); sound.murmur(0.06, 0.1); [stage.aim.yaw, stage.aim.pitch] = stage.venue.view.start;
    this.show = new Replay({ stage, sound, scenario: sc, report: o.report, landed: o.landed, moments: o.moments, onTags: (t: { name: string; act: string }[]) => this.tags.set(t) } as any); let told = 0;
    stage.onFrame = (dt: number, now: number) => {
      const t = Math.max(0, au.currentTime - (o.report.offset ?? 0)); this.show.update(dt, t, !au.paused); if (now > told) { told = now + 0.1; this.at.set(Math.min(t, this.end)); } if (t > this.end + 1.5 && !au.paused) au.pause();
      const at = this.show.places(); this.marks().forEach((m, i) => { const p = at[i], s = m.nativeElement.style; s.visibility = p ? 'visible' : 'hidden'; if (p) s.transform = `translate(${Math.max(m.nativeElement.offsetWidth / 2 + 8, Math.min(innerWidth - m.nativeElement.offsetWidth / 2 - 8, p.x)).toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`; });
    };
    this.seek(this.from()); void au.play().catch(() => {});
  }
  protected seek(t: number) { const x = Math.max(0, Math.min(this.end, t)); this.audio().nativeElement.currentTime = x + (this.o().report.offset ?? 0); this.at.set(x); }
  protected toggle() { const a = this.audio().nativeElement; if (!a.paused) return a.pause(); if (this.at() >= this.end - 0.3) this.seek(0); void a.play(); }
  protected drag(e: PointerEvent) { const el = this.rail().nativeElement, b = el.getBoundingClientRect(); if (e.type === 'pointerdown') el.setPointerCapture(e.pointerId); this.seek(((e.clientX - b.left) / b.width) * this.end); }
  /** To just before the next, or the previous, thing they reacted to. */
  protected skip(d: number) { const t = this.at(), all: Landed[] = this.o().landed, l = d > 0 ? all.find((x) => x.t - 2.5 > t + 0.5) : [...all].reverse().find((x) => x.t - 2.5 < t - 1.5); if (l) this.seek(l.t - 2.5); else if (d < 0) this.seek(0); }
  protected key(e: KeyboardEvent) { if (e.key === ' ' && (e.target as HTMLElement).closest?.('header')) return; if (e.key === 'Escape') this.close.emit(); else if (e.key === ' ') this.toggle(); else if (e.key === 'ArrowRight') this.seek(this.at() + 5); else if (e.key === 'ArrowLeft') this.seek(this.at() - 5); else return; e.preventDefault(); }
  ngOnDestroy() { this.gone = true; this.show?.stop(); this.g.unwatch(); }
}
