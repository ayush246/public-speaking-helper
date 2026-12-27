/** Long silences make the recogniser drift, and then it can miss the first words after them. So it hears at most two seconds
 *  of any silence. The last half second is always kept in hand, so the soft start of a word isn't lost. */
export class Gate {
  constructor({ quiet = 2, keep = 0.5, rate = 16000 } = {}) { Object.assign(this, { quiet: quiet * rate, keep: keep * rate, floor: null, calm: 0, held: [], size: 0 }); }
  /** @returns the pieces of sound to pass on now */
  pass(x) {
    let e = 0; for (const v of x) e += v * v; const rms = Math.sqrt(e / Math.max(1, x.length));
    this.floor = this.floor == null ? Math.min(rms, 0.01) : rms < this.floor ? rms : Math.min(this.floor * 1.004 + 1e-7, 0.02); // follows the quietest moments, and rises slowly in a room that gets louder
    if (rms > this.floor * 2 + 0.0004) { const out = [...this.held, x]; this.held = []; this.size = 0; this.calm = 0; return out; }
    this.calm += x.length; if (this.calm <= this.quiet) return [x];
    this.held.push(x); this.size += x.length; while (this.size - this.held[0].length >= this.keep) this.size -= this.held.shift().length; return [];
  }
}
