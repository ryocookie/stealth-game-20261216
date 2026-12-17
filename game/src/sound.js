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

  // A guard's footstep, placed in the stereo field: louder as the guard
  // nears, panned toward the side the guard is on, so you can hear a
  // patrol coming around a corner before its cone swings into view.
  // distance is in world pixels; pan is -1 (left) .. 1 (right).
  guardStep(distance, pan, variant = 0) {
    if (!this.enabled) return;
    if (distance > 540) return; // beyond earshot
    const ctx = this.ensure();
    if (!ctx) return;
    if (!this.noiseBuffer) {
      const len = Math.floor(ctx.sampleRate * 0.09);
      this.noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const t0 = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420 + (variant % 3) * 90;
    const g = ctx.createGain();
    const loud = Math.max(0.004, 0.13 * (1 - distance / 560));
    g.gain.setValueAtTime(loud, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.09);
    let out = g;
    if (ctx.createStereoPanner) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.85, Math.min(0.85, pan));
      g.connect(panner);
      out = panner;
    }
    src.connect(filter).connect(g);
    out.connect(ctx.destination);
    src.start(t0);
    src.stop(t0 + 0.12);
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
