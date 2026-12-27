import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { N8AOPass } from 'n8ao';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildVenue, disposeVenue, canvasTex } from './venues.js';
import { evict } from './assets.js';
import { Spring } from './motion.js';

const { clamp, damp } = THREE.MathUtils;
// How far you can walk to either side, in metres. At a table or a desk you stay where you are.
const FLOOR = { office: 0.5, auditorium: 2.2, square: 0.9, wedding: 1.3, pitch: 0.7, lesson: 1.5 };

/** Renderer, first-person camera and the current venue. */
export class Stage {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.NeutralToneMapping; // leaves the photographs as shot
    this.renderer.shadowMap.enabled = true;
    this.maxRatio = Math.min(window.devicePixelRatio, 1.75);
    this.ratio = this.maxRatio; this.quality = 'auto'; this.paused = false;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(58, 1, 0.05, 120); this.camera.rotation.order = 'YXZ';
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, target); this.plain = new RenderPass(this.scene, this.camera); this.plain.enabled = false; this.composer.addPass(this.plain);
    // Soft contact shadows where people meet chairs and tables
    this.ao = new N8AOPass(this.scene, this.camera, 1, 1); Object.assign(this.ao.configuration, { aoRadius: 0.45, distanceFalloff: 0.6, intensity: 2.6, gammaCorrection: false, halfRes: true, depthAwareUpsampling: true }); this.ao.setQualityMode('Medium'); this.ao.beautyRenderTarget.samples = 4; this.composer.addPass(this.ao);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.3, 0.5, 1.5); this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass());
    this.look = { yaw: 0, pitch: 0 }; this.aim = { yaw: 0, pitch: 0 };
    this.offset = 0; this.offsetNow = 0; this.walk = 0; this.spot = 0; this.feet = new Spring(); this.paces = 0; // walk: -1 left, 1 right
    this.time = 0; this.slow = 0; this.slides = []; this.slide = 0;
    this.onFrame = () => {};
    addEventListener('resize', () => this.resize()); this.resize();
    let last = performance.now(), beat = 16.7, every = 1;
    this.renderer.setAnimationLoop((now) => {
      // On fast screens draw every second or third refresh, evenly: the language model shares the graphics card.
      // Once chosen, the pace is kept: changing it back and forth is seen as stutter.
      const gap = now - (this.seen || now); this.seen = now; if (gap > 2 && gap < 40) beat += (gap - beat) * (gap < beat * 1.5 ? 0.02 : 0.002);
      const n = 20.5 / beat; if (n >= every + 1.1 || n < every - 0.1) every = Math.max(1, Math.floor(n)); if (now - last < (every - 0.5) * beat) return;
      const real = (now - last) / 1000, dt = Math.min(0.1, real); last = now; if (this.paused) { if (this.venue && !this.idle) this.composer.render(0); return; } this.time += dt;
      if (this.quality === 'auto') this.adapt(real, every * beat); this.frame(dt);
    });
  }
  resize() {
    this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(innerWidth, innerHeight, false); this.composer.setPixelRatio(this.ratio); this.composer.setSize(innerWidth, innerHeight);
    this.camera.aspect = innerWidth / innerHeight; this.camera.fov = this.camera.aspect < 1 ? 74 : 58; this.camera.updateProjectionMatrix(); this.offsetNow = NaN;
  }
  /** 'auto' adapts to the computer, 'high' never gives anything up, 'low' starts light. */
  setQuality(q) { if (q === this.quality) return; this.quality = q; const low = q === 'low'; this.ratio = low ? Math.min(0.8, this.maxRatio) : this.maxRatio; this.ao.enabled = !low; this.plain.enabled = low; this.slow = 0; this.resize(); }
  // Trade resolution for smoothness on slower machines.
  adapt(dt, due) {
    this.slow = dt > 0.5 ? this.slow : this.slow * 0.99 + (dt > due * 0.00135 ? 0.01 : 0); if (this.slow < 0.5) return; this.slow = 0;
    if (this.ratio > 0.8) { this.ratio = Math.max(0.8, this.ratio * 0.87); this.resize(); }
    else if (this.ao.enabled) { this.ao.enabled = false; this.plain.enabled = true; }
    else if (this.ratio > 0.6) { this.ratio = 0.6; this.resize(); }
  }
  /** Resolves true when the room is on screen, false if another was asked for meanwhile. */
  async load(id) {
    const ask = (this.ask = Symbol()); while (this.loading) await this.loading.catch(() => {}); if (ask !== this.ask) return false;
    this.loading = this.swap(id); try { await this.loading; } finally { this.loading = null; } return ask === this.ask;
  }
  async swap(id) {
    if (this.venue) { this.scene.remove(this.venue.group); this.scene.environment = null; disposeVenue(this.venue); this.venue = null; }
    this.renderer.clear(); await evict(); const v = await buildVenue(id);
    this.floor = FLOOR[id] || 0; this.walk = this.spot = 0; this.feet.set(0); this.dark = false;
    this.venue = v; this.scene.add(v.group); this.scene.environment = v.lighting; this.scene.environmentIntensity = v.view.envK; this.scene.environmentRotation.y = v.view.envYaw || 0;
    this.camera.position.set(0, v.view.eye, 0);
    [this.aim.yaw, this.aim.pitch] = v.view.start; this.look = { ...this.aim };
    this.showSlide(); this.slow = 0;
  }
  /** x, y in -1..1 across the window; the edges reach the ends of the room and a bit beyond. */
  aimAt(x, y) {
    const { yaw, start } = this.venue.view;
    this.aim.yaw = clamp(-x * (yaw + 0.35), -1.6, 1.6); this.aim.pitch = clamp(start[1] - y * 0.36, -0.7, 0.12);
  }
  setSlides(list) { this.slides = list; this.slide = 0; this.showSlide(); }
  title(text, sub) {
    this.setSlides([canvasTex(1280, 720, (g, w, h) => {
      g.fillStyle = '#f4f3ec'; g.fillRect(0, 0, w, h); g.fillStyle = '#1f4d3f'; g.fillRect(0, 0, 36, h);
      g.fillStyle = '#17231f'; g.font = '600 76px "Bricolage Grotesque Variable", sans-serif';
      let y = 250, line = ''; for (const word of text.split(' ')) { if (g.measureText(line + word).width > 1050) { g.fillText(line, 110, y); y += 88; line = ''; } line += word + ' '; } g.fillText(line, 110, y);
      g.fillStyle = '#5a6a63'; g.font = '400 38px "Bricolage Grotesque Variable", sans-serif'; g.fillText(sub, 110, 630);
    })]);
  }
  nextSlide(d) { this.slide = clamp(this.slide + d, 0, this.slides.length - 1); this.showSlide(); }
  showSlide() { for (const m of this.venue?.screens || []) { m.userData.lit ??= m.material.color.clone(); m.material.color.copy(m.userData.lit).multiplyScalar(this.dark ? 0.015 : 1); m.material.map = this.slides[this.slide] || null; m.material.needsUpdate = true; } }
  /** The projector gives up, or comes back. */
  blackout(on) { if (this.dark !== on) { this.dark = on; this.showSlide(); } }

  frame(dt) {
    if (!this.venue || this.idle) return; // nothing to draw behind the report
    const c = this.camera, L = this.look, t = this.time;
    L.yaw = damp(L.yaw, this.aim.yaw, 5, dt); L.pitch = damp(L.pitch, this.aim.pitch, 5, dt);
    c.rotation.set(L.pitch + 0.003 * Math.sin(t * 1.3), L.yaw + 0.003 * Math.sin(t * 0.7), 0);
    this.spot = clamp(this.spot + this.walk * 1.05 * dt, -this.floor, this.floor); const x = this.feet.to(this.spot, 6, dt), speed = Math.min(1, Math.abs(this.feet.v)); this.paces += dt * speed * 10.5; // steps you can feel, about 1.7 a second
    c.position.x = x + 0.012 * Math.sin(t * 0.55); c.position.y = this.venue.view.eye + 0.005 * Math.sin(t * 1.4) + 0.013 * speed * Math.sin(this.paces);
    if (this.offsetNow !== this.offset) {
      this.offsetNow = Number.isNaN(this.offsetNow) || Math.abs(this.offsetNow - this.offset) < 0.002 ? this.offset : damp(this.offsetNow, this.offset, 4, dt);
      if (this.offsetNow) c.setViewOffset(innerWidth, innerHeight, -this.offsetNow * innerWidth, this.offsetNow * 0.5 * innerHeight, innerWidth, innerHeight); else c.clearViewOffset();
    }
    for (const p of this.venue.people) p.update(t, dt, c.position);
    for (const k of this.venue.crowds) k.update(t, dt);
    for (const f of this.venue.tick) f(t);
    this.onFrame(dt, t);
    this.composer.render(dt);
  }
}
