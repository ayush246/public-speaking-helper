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
import { FOCUS } from '../core/analysis/engine.js';
import { Take, takes } from './takes';

export type Screen = 'home' | 'check' | 'live' | 'report' | 'drills' | 'progress';
export type MoodId = 'friendly' | 'neutral' | 'tough';
export interface Config { venue: string; mood: MoodId; minutes: number; name: string; brief: string; notes: string; qa: boolean; surprises: boolean; cues: boolean; gauges: boolean; headphones: boolean; camera: boolean; transcript: boolean; device: string; focus: string; sound: number; quality: 'auto' | 'high' | 'low'; captions: boolean; keep: boolean; welcomed: boolean; }
/** A prepared talk, kept for next time. */
export interface Talk { id: number; venue: string; brief: string; notes: string; minutes: number; }
export interface Past { venue: string; when: number; score: number | null; scores: Record<string, number | null>; id?: number; secs?: number; topic?: string; }
export interface DrillRun { id: string; when: number; score: number | null; }
export interface View { phase: string; live: boolean; canFinish: boolean; action: string; coach: string; caption: string; speaker: string; left: number; volume: number | null; pace: number | null; room: number; points: string; aim: string; side: string; }
export interface Landed { t: number; text: string; kind: string; room: string; who: { name: string; role: string; act: string }[]; }
export interface Review { message: string; strongest: string; why: string; unclear: string; tips: string[]; }
export interface Comment { name: string; role: string; voice: number; about: string; text: string; }
export interface Answer { t: number; name: string; role: string; text: string; answer: string; verdict?: 'answered' | 'partly' | 'missed' | 'none'; advice?: string; }
export interface Feedback { review: Promise<Review | null> | null; points: Promise<{ text: string; done: boolean }[]> | null; comments: Promise<Comment[]> | null; answers: Promise<Answer[]> | null; cancel(): void; }
export interface Outcome { report: any; moments: { t: number; kind: string; text: string }[]; landed: Landed[]; feedback: Feedback; audio: Blob | null; scribeError?: boolean; past: number[]; when: number; saved?: boolean; }
export interface Local { hear: boolean; speak: boolean; mind: boolean; review?: string; model?: string; }

const store = {
  get<T>(k: string, d: T): T { try { return JSON.parse(localStorage.getItem('greenroom.' + k)!) ?? d; } catch { return d; } },
  set(k: string, v: unknown) { try { localStorage.setItem('greenroom.' + k, JSON.stringify(v)); } catch { /* storage full or blocked */ } },
};
const BLANK: View = { phase: 'arrive', live: false, canFinish: false, action: 'Finish', coach: '', caption: '', speaker: '', left: 0, volume: null, pace: null, room: 0.5, points: '', aim: '', side: '' };

/** Holds the room, the sound and the settings, and moves between screens. */
@Injectable({ providedIn: 'root' })
export class Greenroom {
  readonly rooms = SCENARIOS as any[];
  readonly moods = Object.entries(MOODS).map(([id, m]) => ({ id: id as MoodId, ...(m as any) }));
  readonly screen = signal<Screen>('home');
  readonly loading = signal(false);
  readonly cfg = signal<Config>({ venue: 'office', mood: 'neutral', minutes: 2, name: '', brief: '', notes: '', qa: true, surprises: true, cues: true, gauges: true, headphones: false, camera: false, transcript: true, device: '', focus: '', sound: 100, quality: 'auto', captions: true, keep: true, welcomed: false, ...store.get<Partial<Config>>('settings', {}) });
  readonly room = computed(() => byId(this.cfg().venue) as any);
  readonly sessions = signal<Past[]>(store.get<Past[]>('sessions', []));
  readonly local = signal<Local | null>(null);
  readonly view = signal<View>(BLANK);
  readonly outcome = signal<Outcome | null>(null);
  /** A finished talk is being played back to the room. */
  readonly watching = signal(false);
  readonly slideCount = signal(0); readonly slide = signal(0); readonly paused = signal(false);
  readonly talks = signal<Talk[]>(store.get<Talk[]>('talks', []));
  readonly drillRuns = signal<DrillRun[]>(store.get<DrillRun[]>('drills', []));
  /** The drill to open first, when one was recommended. */
  readonly wanted = signal('');
  readonly focuses = Object.entries(FOCUS).map(([id, f]) => ({ id, name: f.name, goal: f.goal }));
  /** What has scored lowest over the last few talks. */
  readonly weakest = computed(() => { const last = this.sessions().slice(-5), avg = this.focuses.map((f) => { const v = last.map((s) => s.scores[f.id]).filter((x): x is number => x != null); return { ...f, v: v.length >= 2 ? v.reduce((a, b) => a + b, 0) / v.length : 1 }; }).sort((a, b) => a.v - b.v)[0]; return avg && avg.v < 0.75 ? avg : null; });
  readonly browserSpeech = Transcriber.supported();

  stage!: any; sound: any; mic: any; head: any = null; link: any = new Link(); session: any = null; cal: any = null;
  private slides: any[] = [];

  start(canvas: HTMLCanvasElement) {
    this.stage = new Stage(canvas); this.stage.setQuality(this.cfg().quality); this.show('home'); this.choose(this.room().id); void this.checkLocal();
    addEventListener('pointermove', (e) => { if (this.screen() !== 'live' && !this.watching() || !this.stage.venue || this.head?.pose || (e.target as Element).closest?.('button')) return; if (this.session) this.session.looked = true; this.stage.aimAt((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1); });
    addEventListener('visibilitychange', () => { if (document.hidden) this.pause(); });
    if (location.hash === '#debug') (window as any).__greenroom = this;
  }
  async checkLocal() { this.local.set(await this.link.status()); }
  show(s: Screen) { this.screen.set(s); this.stage.offset = s === 'home' && innerWidth > 900 ? 0.19 : 0; this.stage.idle = s === 'report' || s === 'drills' || s === 'progress'; scrollTo(0, 0); }
  set(patch: Partial<Config>) { if (patch.venue) patch = { ...patch, venue: byId(patch.venue).id }; this.cfg.update((c) => ({ ...c, ...patch })); store.set('settings', this.cfg()); if (patch.device != null || patch.headphones != null) this.cal = null; if (patch.quality) this.stage?.setQuality(patch.quality); if (patch.sound != null) this.sound?.setLevel(patch.sound); }

  async loadRoom() {
    const id = this.cfg().venue; if (this.stage.venue && this.stage.at === id) return this.dress();
    this.loading.set(true); this.stage.at = null; try { if (!(await this.stage.load(id))) return; this.stage.at = id; } catch (e) { console.error(e); } this.loading.set(false); await this.dress();
  }
  /** What is on the screen in the room: your slides, or a title card. */
  async dress() { if (!this.stage.venue) return; const c = this.cfg(), sc = this.room(); if (this.slides.length) return this.stage.setSlides(this.slides); await document.fonts.load('600 76px "Bricolage Grotesque Variable"').catch(() => {}); this.stage.title(c.brief || sc.briefs[0], c.name || sc.name); }
  choose(id: string) { if (id !== this.cfg().venue) this.set({ venue: id, brief: '' }); void this.loadRoom(); }
  async readSlides(files: File[]) {
    files.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })); const out: any[] = [];
    const add = (img: ImageBitmap | HTMLCanvasElement) => out.push(canvasTex(1280, 720, (g: CanvasRenderingContext2D, w: number, h: number) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); const k = Math.min(w / img.width, h / img.height); g.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) / 2, img.width * k, img.height * k); }));
    for (const f of files) try { if (/pdf$/i.test(f.type || f.name)) for (const page of await pdfPages(f)) add(page); else add(await createImageBitmap(f)); } catch (e) { console.warn('Couldn’t read', f.name, e); }
    for (const t of this.slides) t.dispose(); this.slides = out.slice(0, 80); this.slideCount.set(this.slides.length); void this.dress(); return this.slides.length;
  }

  /** Opens the microphone (and webcam). Called again when the device changes. */
  async openInputs() { this.audio(); this.mic ||= new Mic(this.sound.ctx); await this.mic.open({ deviceId: this.cfg().device, headphones: this.cfg().headphones }); }
  /** The sound of the app. The browser allows it only after a click. */
  audio() { if (!this.sound) { this.sound = new Sound(); this.sound.setLevel(this.cfg().sound); } return this.sound; }
  async openHead() { if (this.head) return; const t = new HeadTracker(); await t.open(); this.head = t; }
  closeHead() { this.head?.close(); this.head = null; }
  closeInputs() { if (this.mic) { this.mic.onFrame = this.mic.onPcm = () => {}; this.mic.close(); } this.head?.close(); this.head = null; }

  /** Straight into the room if we know your voice and microphone already, otherwise by way of the sound check. */
  async enter() {
    if (!this.cal || this.cfg().camera) return this.show('check'); this.show('live'); this.view.set({ ...BLANK, left: this.cfg().minutes * 60 });
    try { await this.openInputs(); } catch { if (this.screen() === 'live') this.show('check'); return; } if (this.screen() !== 'live') return this.closeInputs(); await this.perform();
  }
  /** The room as it was during a talk, to watch it back. */
  async watch(venue: string) { this.watching.set(true); this.stage.idle = false; this.stage.offset = 0; scrollTo(0, 0); if (this.stage.at !== venue) { this.loading.set(true); this.stage.at = null; try { if (await this.stage.load(venue)) this.stage.at = venue; } finally { this.loading.set(false); } } return this.watching() && this.stage.at === venue; }
  unwatch() { this.watching.set(false); this.stage.idle = this.screen() !== 'live' && this.screen() !== 'home' && this.screen() !== 'check'; void this.loadRoom(); }

  async perform() {
    this.view.set({ ...BLANK, left: this.cfg().minutes * 60 }); this.paused.set(false); this.slide.set(0); this.stage.slide = 0; this.show('live'); await this.loadRoom(); await this.checkLocal(); await this.link.open().catch(() => false);
    if (this.screen() !== 'live') return;
    const s = (this.session = new Session({
      stage: this.stage, sound: this.sound, mic: this.mic, link: this.link, head: this.head, cfg: this.cfg(), cal: this.cal,
      on: { view: (p: Partial<View>) => this.view.update((v) => ({ ...v, ...p })), done: (o: Omit<Outcome, 'past'>) => this.finished(o) },
    } as any)) as any;
    try { await s.start(); } catch (e) { console.error(e); if (this.session === s) this.leave(); }
  }
  private finished(o: Omit<Outcome, 'past'>) {
    this.session = null; this.closeInputs(); this.link.close(); const venue = o.report.scenario, when = Date.now(), past = this.sessions().filter((x) => x.venue === venue && x.score != null).map((x) => x.score!);
    if (o.report.enough) { this.sessions.update((a) => [...a, { venue, when, id: when, secs: Math.round(o.report.duration), topic: this.cfg().brief, score: o.report.score, scores: Object.fromEntries(o.report.readings.map((r: any) => [r.id, r.score])) }].slice(-200)); store.set('sessions', this.sessions()); }
    if (o.report.enough && this.cfg().keep) void this.keep({ id: when, venue, report: o.report, moments: o.moments, landed: o.landed, audio: o.audio, review: null, points: null, comments: null, answers: null }, o.feedback);
    this.outcome.set({ ...o, past, when }); this.show('report');
  }
  /** Save the report at once, and again when the feedback has been written. */
  private async keep(t: Take, f: Feedback) { try { await takes.put(t); const [review, points, comments, answers] = await Promise.all([f.review, f.points, f.comments, f.answers]); await takes.put({ ...t, review, points, comments, answers }); await takes.prune(40); } catch (e) { console.warn('The report couldn’t be saved', e); } }
  /** Open the report of an earlier talk. */
  async reopen(id: number) {
    const t = await takes.get(id).catch(() => null); if (!t) return false; const past = this.sessions().filter((x) => x.venue === t.venue && x.score != null && x.when < id).map((x) => x.score!), some = <T>(v: T | null) => (v ? Promise.resolve(v) : null);
    this.outcome.set({ report: t.report, moments: t.moments, landed: t.landed, audio: t.audio, past, when: id, saved: true, feedback: { review: some(t.review), points: some(t.points), comments: some(t.comments), answers: some(t.answers), cancel() {} } }); this.show('report'); return true;
  }
  async forget(id: number) { await takes.remove(id).catch(() => {}); this.sessions.update((a) => a.filter((s) => s.when !== id)); store.set('sessions', this.sessions()); }
  async forgetAll() { await takes.clear().catch(() => {}); this.sessions.set([]); this.drillRuns.set([]); this.talks.set([]); for (const k of ['sessions', 'drills', 'talks']) store.set(k, []); }

  drilled(id: string, score: number | null) { this.drillRuns.update((a) => [...a, { id, when: Date.now(), score }].slice(-300)); store.set('drills', this.drillRuns()); }
  drill(id = '') { this.wanted.set(id); this.show('drills'); }
  saveTalk(t: Omit<Talk, 'id'>) { this.talks.update((a) => [{ ...t, id: Date.now() }, ...a.filter((x) => x.venue !== t.venue || x.brief !== t.brief)].slice(0, 30)); store.set('talks', this.talks()); }
  useTalk(t: Talk) { this.set({ venue: t.venue, brief: t.brief, notes: t.notes, minutes: t.minutes }); void this.loadRoom(); }
  dropTalk(id: number) { this.talks.update((a) => a.filter((t) => t.id !== id)); store.set('talks', this.talks()); }

  turnSlide(d: number) { this.stage.nextSlide(d); this.slide.set(this.stage.slide); }
  /** Freeze everything. False if this isn't a moment that can wait, such as the applause. */
  pause() { if (!this.session?.pause(true)) return false; this.paused.set(true); return true; }
  resume() { this.session?.pause(false); this.paused.set(false); }
  /** The same talk again from the introduction, without another sound check. */
  async restart() { const s = this.session; this.session = null; s?.stop(); this.paused.set(false); void this.mic.stopRecording(); this.stage.spot = 0; await this.perform(); }
  /** Say something in one of the audience's voices, after the performance. Resolves when it has been said. */
  async voice(text: string, voice: number) {
    this.hush(); if (!(await this.link.open().catch(() => false))) return; await this.sound.ctx.resume(); const { ctx } = this.sound, take = this.link.synth(text, voice, 1), out = ctx.createGain(), srcs: any[] = []; out.connect(this.sound.out); let stop = () => {}; const stopped = new Promise<void>((ok) => { stop = ok; });
    this.quiet = () => { take.cancel(); srcs.forEach((s) => s.stop()); out.disconnect(); stop(); }; await Promise.race([take.done, stopped]); let at = ctx.currentTime + 0.05;
    for (const c of take.chunks) { const b = ctx.createBuffer(1, c.length, take.rate), s = ctx.createBufferSource(); b.copyToChannel(c, 0); s.buffer = b; s.connect(out); s.start(at); at += b.duration; srcs.push(s); }
    await Promise.race([new Promise((ok) => setTimeout(ok, (at - ctx.currentTime) * 1000)), stopped]);
  }
  private quiet = () => {};
  hush() { this.quiet(); this.quiet = () => {}; }
  leave() { const s = this.session; this.session = null; this.paused.set(false); s?.stop(); void this.mic?.stopRecording(); this.closeInputs(); this.link.close(); this.show('home'); }
}
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** The pages of a PDF as pictures. The reader is only loaded when somebody needs it. */
async function pdfPages(f: File) {
  const pdf = await import('pdfjs-dist'); pdf.GlobalWorkerOptions.workerSrc = 'wasm/pdf.worker.min.mjs'; const task = pdf.getDocument({ data: await f.arrayBuffer() }), doc = await task.promise, out: HTMLCanvasElement[] = [];
  for (let i = 1; i <= Math.min(80, doc.numPages); i++) { const page = await doc.getPage(i), at1 = page.getViewport({ scale: 1 }), viewport = page.getViewport({ scale: Math.min(1280 / at1.width, 720 / at1.height) }), canvas = document.createElement('canvas'); canvas.width = Math.round(viewport.width); canvas.height = Math.round(viewport.height); await page.render({ canvas, viewport }).promise; out.push(canvas); }
  await task.destroy(); return out;
}
