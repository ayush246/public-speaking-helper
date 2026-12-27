/** Microphone: feature frames, optional recording, and your own voice in the room. */
export class Mic {
  constructor(ctx) { this.ctx = ctx; this.onFrame = () => {}; this.onPcm = () => {}; }
  async open({ deviceId, headphones }) {
    this.close();
    // Level matters here, so no automatic gain. Echo cancellation only when speakers could leak in.
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: deviceId ? { exact: deviceId } : undefined, echoCancellation: !headphones, noiseSuppression: false, autoGainControl: false } });
    await this.ctx.resume();
    await (this.mod ||= this.ctx.audioWorklet.addModule('mic-worklet.js'));
    this.src = this.ctx.createMediaStreamSource(this.stream);
    this.node = new AudioWorkletNode(this.ctx, 'mic-features', { numberOfOutputs: 0 });
    this.node.port.onmessage = (e) => (e.data.pcm ? this.onPcm(e.data.pcm) : this.onFrame(e.data));
    this.src.connect(this.node);
  }
  static async devices() { return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput' && d.deviceId); }
  /** Send the voice into the venue's reverb and PA. Headphones only, or it would howl. */
  monitor(sound, sc) {
    const room = this.ctx.createGain(), pa = this.ctx.createGain(), slap = this.ctx.createDelay(0.5);
    room.gain.value = 0.18 + sc.pa * 0.5; pa.gain.value = sc.pa * 0.3; slap.delayTime.value = 0.05;
    this.src.connect(room).connect(sound.reverb); this.src.connect(slap).connect(pa).connect(sound.master); this.mon = [room, pa];
  }
  record() {
    if (!window.MediaRecorder) return;
    this.chunks = []; this.rec = new MediaRecorder(this.stream); this.rec.ondataavailable = (e) => e.data.size && this.chunks.push(e.data); this.rec.start(1000);
  }
  stopRecording() {
    return new Promise((ok) => { if (!this.rec || this.rec.state === 'inactive') return ok(null); this.rec.onstop = () => ok(this.chunks.length ? new Blob(this.chunks, { type: this.rec.mimeType }) : null); this.rec.stop(); });
  }
  close() { this.stream?.getTracks().forEach((t) => t.stop()); this.node?.disconnect(); this.src?.disconnect(); this.mon?.forEach((n) => n.disconnect()); this.mon = this.src = this.node = this.stream = null; }
}
