/** Live transcript through the browser's built-in speech recognition. */
export class Transcriber {
  static supported = () => !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  constructor({ onText, onFail }) { this.onText = onText; this.onFail = onFail; this.text = ''; this.interim = ''; this.muted = false; }
  start() {
    const R = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!R) return this.onFail('unsupported');
    const r = (this.r = new R()); this.on = true; let errors = 0; const seen = new Set(), skip = new Set();
    r.continuous = true; r.interimResults = true; r.lang = navigator.language?.startsWith('en') ? navigator.language : 'en-US';
    r.onresult = (e) => {
      errors = 0; this.interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript.trim(); if (!t) continue;
        // Drop phrases that began while an audience member was talking; keep ones that merely finished then.
        if (!seen.has(i)) { seen.add(i); if (this.muted) skip.add(i); }
        if (skip.has(i)) continue;
        if (e.results[i].isFinal) { this.text += (this.text ? ' ' : '') + t; this.onText(t); } else this.interim += ' ' + t;
      }
    };
    r.onerror = (e) => { if (e.error === 'no-speech' || e.error === 'aborted') return; if (['not-allowed', 'service-not-allowed', 'language-not-supported'].includes(e.error) || ++errors > 2) { this.on = false; this.onFail(e.error); } };
    r.onstart = () => { seen.clear(); skip.clear(); };
    r.onend = () => { if (this.on) setTimeout(() => { if (this.on) try { r.start(); } catch { /* already running */ } }, 250 + errors * 800); }; // the service stops itself every minute or so
    r.start();
  }
  async stop() {
    if (this.on) { this.on = false; await new Promise((ok) => { const t = setTimeout(ok, 1500); this.r.onend = () => { clearTimeout(t); ok(); }; this.r.stop(); }); }
    return this.text;
  }
}
