import { Injectable, computed, signal } from '@angular/core';
import { Stage } from '../core/scene/stage.js';
import { canvasTex } from '../core/scene/venues.js';
import { Sound } from '../core/audio/sound.js';
import { Mic } from '../core/audio/mic.js';
import { Transcriber } from '../core/audio/transcriber.js';
import { HeadTracker } from '../core/vision.js';
import { Link } from '../core/live/link.js';
import { Session } from '../core/live/session.js';
import { MOODS, SCENARIOS, byId } from '../core/scenarios.js';

export type Screen = 'home' | 'check' | 'live' | 'report';
export type MoodId = 'friendly' | 'neutral' | 'tough';
export interface Config { venue: string; mood: MoodId; minutes: number; name: string; brief: string; notes: string; qa: boolean; surprises: boolean; cues: boolean; gauges: boolean; headphones: boolean; camera: boolean; transcript: boolean; device: string; }
export interface Past { venue: string; when: number; score: number | null; scores: Record<string, number | null>; }
export interface View { phase: string; live: boolean; canFinish: boolean; action: string; coach: string; caption: string; speaker: string; left: number; volume: number | null; pace: number | null; room: number; points: string; }
export interface Landed { t: number; text: string; kind: string; room: string; who: { name: string; role: string; act: string }[]; }
export interface Review { message: string; strongest: string; why: string; unclear: string; tips: string[]; }
export interface Comment { name: string; role: string; voice: number; about: string; text: string; }
export interface Answer { t: number; name: string; role: string; text: string; answer: string; verdict?: 'answered' | 'partly' | 'missed' | 'none'; advice?: string; }
export interface Feedback { review: Promise<Review | null> | null; points: Promise<{ text: string; done: boolean }[]> | null; comments: Promise<Comment[]> | null; answers: Promise<Answer[]> | null; cancel(): void; }
export interface Outcome { report: any; moments: { t: number; kind: string; text: string }[]; landed: Landed[]; feedback: Feedback; audio: Blob | null; scribeError?: boolean; past: number[]; }
export interface Local { hear: boolean; speak: boolean; mind: boolean; }

const store = {
  get<T>(k: string, d: T): T { try { return JSON.parse(localStorage.getItem('greenroom.' + k)!) ?? d; } catch { return d; } },
  set(k: string, v: unknown) { try { localStorage.setItem('greenroom.' + k, JSON.stringify(v)); } catch { /* storage full or blocked */ } },
};
const BLANK: View = { phase: 'arrive', live: false, canFinish: false, action: 'Finish', coach: '', caption: '', speaker: '', left: 0, volume: null, pace: null, room: 0.5, points: '' };

/** Holds the room, the sound and the settings, and moves between screens. */
@Injectable({ providedIn: 'root' })
export class Greenroom {
  readonly rooms = SCENARIOS as any[];
  readonly moods = Object.entries(MOODS).map(([id, m]) => ({ id: id as MoodId, ...(m as any) }));
  readonly screen = signal<Screen>('home');
  readonly loading = signal(false);
  readonly cfg = signal<Config>({ venue: 'office', mood: 'neutral', minutes: 2, name: '', brief: '', notes: '', qa: true, surprises: true, cues: true, gauges: true, headphones: false, camera: false, transcript: true, device: '', ...store.get<Partial<Config>>('settings', {}) });
  readonly room = computed(() => byId(this.cfg().venue) as any);
  readonly sessions = signal<Past[]>(store.get<Past[]>('sessions', []));
  readonly local = signal<Local | null>(null);
  readonly view = signal<View>(BLANK);
  readonly outcome = signal<Outcome | null>(null);
  readonly slideCount = signal(0);
  readonly browserSpeech = Transcriber.supported();

  stage!: any; sound: any; mic: any; head: any = null; link: any = new Link(); session: any = null; cal: any = null;
  private slides: any[] = [];

  start(canvas: HTMLCanvasElement) {
    this.stage = new Stage(canvas); this.show('home'); this.loadRoom(); void this.checkLocal();
    addEventListener('pointermove', (e) => { if (this.screen() !== 'live' || !this.stage.venue || this.head?.pose || (e.target as Element).closest?.('button')) return; if (this.session) this.session.looked = true; this.stage.aimAt((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1); });
    if (location.hash === '#debug') (window as any).__greenroom = this;
  }
  async checkLocal() { this.local.set(await this.link.status()); }
  show(s: Screen) { this.screen.set(s); this.stage.offset = s === 'home' && innerWidth > 900 ? 0.19 : 0; this.stage.idle = s === 'report'; scrollTo(0, 0); }
  set(patch: Partial<Config>) { this.cfg.update((c) => ({ ...c, ...patch })); store.set('settings', this.cfg()); }

  async loadRoom() {
    const id = this.cfg().venue; if (this.stage.venue && this.stage.at === id) return this.dress();
    this.loading.set(true); this.stage.at = null; try { if (!(await this.stage.load(id))) return; this.stage.at = id; } catch (e) { console.error(e); } this.loading.set(false); await this.dress();
  }
  /** What is on the screen in the room: your slides, or a title card. */
  async dress() { if (!this.stage.venue) return; const c = this.cfg(), sc = this.room(); if (this.slides.length) return this.stage.setSlides(this.slides); await document.fonts.load('600 76px "Bricolage Grotesque Variable"').catch(() => {}); this.stage.title(c.brief || sc.briefs[0], c.name || sc.name); }
  choose(id: string) { if (id !== this.cfg().venue) this.set({ venue: id, brief: '' }); void this.loadRoom(); }
  async readSlides(files: File[]) {
    files.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })); const out: any[] = [];
    for (const f of files) try { const img = await createImageBitmap(f); out.push(canvasTex(1280, 720, (g: CanvasRenderingContext2D, w: number, h: number) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); const k = Math.min(w / img.width, h / img.height); g.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) / 2, img.width * k, img.height * k); })); } catch { /* reported by the count */ }
    this.slides = out; this.slideCount.set(out.length); void this.dress(); return out.length;
  }

  /** Opens the microphone (and webcam). Called again when the device changes. */
  async openInputs() { this.sound ||= new Sound(); this.mic ||= new Mic(this.sound.ctx); await this.mic.open({ deviceId: this.cfg().device, headphones: this.cfg().headphones }); }
  async openHead() { if (this.head) return; const t = new HeadTracker(); await t.open(); this.head = t; }
  closeInputs() { if (this.mic) { this.mic.onFrame = this.mic.onPcm = () => {}; this.mic.close(); } this.head?.close(); this.head = null; }

  async perform() {
    this.view.set({ ...BLANK, left: this.cfg().minutes * 60 }); this.show('live'); await this.loadRoom(); await this.checkLocal(); await this.link.open().catch(() => false);
    if (this.screen() !== 'live') return;
    const s = (this.session = new Session({
      stage: this.stage, sound: this.sound, mic: this.mic, link: this.link, head: this.head, cfg: this.cfg(), cal: this.cal,
      on: { view: (p: Partial<View>) => this.view.update((v) => ({ ...v, ...p })), done: (o: Omit<Outcome, 'past'>) => this.finished(o) },
    } as any)) as any;
    try { await s.start(); } catch (e) { console.error(e); if (this.session === s) this.leave(); }
  }
  private finished(o: Omit<Outcome, 'past'>) {
    this.session = null; this.closeInputs(); this.link.close(); const venue = o.report.scenario, past = this.sessions().filter((x) => x.venue === venue && x.score != null).map((x) => x.score!);
    if (o.report.enough) { this.sessions.update((a) => [...a, { venue, when: Date.now(), score: o.report.score, scores: Object.fromEntries(o.report.readings.map((r: any) => [r.id, r.score])) }].slice(-200)); store.set('sessions', this.sessions()); }
    this.outcome.set({ ...o, past }); this.show('report');
  }
  /** Say something in one of the audience's voices, after the performance. Resolves when it has been said. */
  async voice(text: string, voice: number) {
    this.hush(); if (!(await this.link.open().catch(() => false))) return; await this.sound.ctx.resume(); const { ctx } = this.sound, take = this.link.synth(text, voice, 1), out = ctx.createGain(), srcs: any[] = []; out.connect(ctx.destination); let stop = () => {}; const stopped = new Promise<void>((ok) => { stop = ok; });
    this.quiet = () => { take.cancel(); srcs.forEach((s) => s.stop()); out.disconnect(); stop(); }; await Promise.race([take.done, stopped]); let at = ctx.currentTime + 0.05;
    for (const c of take.chunks) { const b = ctx.createBuffer(1, c.length, take.rate), s = ctx.createBufferSource(); b.copyToChannel(c, 0); s.buffer = b; s.connect(out); s.start(at); at += b.duration; srcs.push(s); }
    await Promise.race([new Promise((ok) => setTimeout(ok, (at - ctx.currentTime) * 1000)), stopped]);
  }
  private quiet = () => {};
  hush() { this.quiet(); this.quiet = () => {}; }
  leave() { const s = this.session; this.session = null; s?.stop(); void this.mic?.stopRecording(); this.closeInputs(); this.link.close(); this.show('home'); }
}
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
