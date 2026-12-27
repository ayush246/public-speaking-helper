/** Webcam head tracking with MediaPipe, entirely on this computer. */
export class HeadTracker {
  constructor() { this.pose = null; this.zero = { yaw: 0, pitch: 0 }; }
  async open() {
    this.stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: 'user' } });
    try {
      const { FilesetResolver, FaceLandmarker } = await import('@mediapipe/tasks-vision');
      const base = new URL('wasm', document.baseURI).href;
      this.lm = await FaceLandmarker.createFromOptions(await FilesetResolver.forVisionTasks(base), { baseOptions: { modelAssetPath: 'models/face_landmarker.task', delegate: 'GPU' }, runningMode: 'VIDEO', numFaces: 1, outputFacialTransformationMatrixes: true, outputFaceBlendshapes: true });
    } catch (e) { this.close(); throw e; }
    this.video = Object.assign(document.createElement('video'), { srcObject: this.stream, muted: true, playsInline: true }); await this.video.play();
    this.timer = setInterval(() => this.read(), 50);
  }
  read() {
    if (this.video.readyState < 2) return;
    const r = this.lm.detectForVideo(this.video, performance.now()), m = r.facialTransformationMatrixes?.[0]?.data;
    if (!m) { this.pose = null; return; }
    const smile = r.faceBlendshapes?.[0]?.categories.filter((c) => c.categoryName.startsWith('mouthSmile')).reduce((s, c) => s + c.score / 2, 0) || 0;
    this.raw = { yaw: Math.atan2(m[8], m[10]), pitch: Math.atan2(m[9], Math.hypot(m[8], m[10])) };
    this.pose = { yaw: this.raw.yaw - this.zero.yaw, pitch: this.raw.pitch - this.zero.pitch, smile };
  }
  centre() { if (this.raw) this.zero = { ...this.raw }; }
  close() { clearInterval(this.timer); this.stream?.getTracks().forEach((t) => t.stop()); this.lm?.close(); this.lm = null; this.pose = null; }
}
