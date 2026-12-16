// Tiny synthesized sound effects with WebAudio — no audio files needed.
// Everything is a few oscillators and gain envelopes: a soft step tick, the
// rising "spotted" sting, a jewel chime, a coin blip and a clear jingle.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.stepFlip = false;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  toggle() {
    this.enabled = !this.enabled;
    return this.enabled;
  }

  tone(freq, dur, { type = 'sine', gain = 0.12, slideTo = null, delay = 0 } = {}) {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  step(sneaking) {
    this.stepFlip = !this.stepFlip;
    this.tone(this.stepFlip ? 140 : 118, 0.07, { type: 'triangle', gain: sneaking ? 0.015 : 0.045, slideTo: 70 });
  }

  suspicious() { this.tone(520, 0.12, { type: 'triangle', gain: 0.07, slideTo: 680 }); }

  alert() {
    this.tone(880, 0.16, { type: 'square', gain: 0.08 });
    this.tone(1174, 0.22, { type: 'square', gain: 0.08, delay: 0.1 });
  }

  caught() {
    this.tone(392, 0.3, { type: 'sawtooth', gain: 0.1, slideTo: 130 });
    this.tone(196, 0.5, { type: 'sawtooth', gain: 0.09, slideTo: 65, delay: 0.12 });
  }

  coin() {
    this.tone(987, 0.08, { type: 'sine', gain: 0.08 });
    this.tone(1318, 0.14, { type: 'sine', gain: 0.08, delay: 0.06 });
  }

  jewel() {
    [659, 880, 1108, 1318].forEach((f, i) =>
      this.tone(f, 0.22, { type: 'triangle', gain: 0.09, delay: i * 0.07 }));
  }

  locked() { this.tone(220, 0.14, { type: 'square', gain: 0.05, slideTo: 180 }); }

  clear() {
    [523, 659, 784, 1046, 1318].forEach((f, i) =>
      this.tone(f, 0.3, { type: 'triangle', gain: 0.1, delay: i * 0.09 }));
  }

  click() { this.tone(660, 0.06, { type: 'triangle', gain: 0.05 }); }
}
