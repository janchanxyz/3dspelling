// Sound effects synthesised with Web Audio, so the game ships no audio files.

class Sfx {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.noiseBuffer = null;
    this.loops = {};
  }

  /** Must be called from a user gesture (browsers block audio before that). */
  unlock() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  tone(freq, { duration = 0.15, type = 'sine', volume = 0.18, delay = 0, slideTo = 0 } = {}) {
    if (!this.enabled || !this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + duration);

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }


  /** Two seconds of white noise, shared by every noise sound. */
  buffer() {
    if (!this.noiseBuffer) {
      const length = Math.floor(this.ctx.sampleRate * 2);
      this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    }
    return this.noiseBuffer;
  }

  /** A short burst of filtered noise (leaves, a landing). */
  noise({ duration = 0.12, freq = 3000, q = 0.8, volume = 0.08, delay = 0 } = {}) {
    if (!this.enabled || !this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const source = ctx.createBufferSource();
    source.buffer = this.buffer();
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start(t0, Math.random() * 0.3);
    source.stop(t0 + duration + 0.02);
  }

  click() {
    this.tone(660, { duration: 0.06, type: 'triangle', volume: 0.1 });
  }

  pop() {
    this.tone(420, { duration: 0.09, type: 'sine', volume: 0.16, slideTo: 760 });
  }

  type() {
    this.tone(880, { duration: 0.04, type: 'triangle', volume: 0.07 });
  }

  correct() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.tone(f, { duration: 0.18, type: 'triangle', volume: 0.16, delay: i * 0.085 });
    });
  }

  wrong() {
    this.tone(300, { duration: 0.2, type: 'sawtooth', volume: 0.07, slideTo: 210 });
    this.tone(220, { duration: 0.26, type: 'sawtooth', volume: 0.07, delay: 0.16, slideTo: 150 });
  }

  jump() {
    this.tone(300, { duration: 0.16, type: 'sine', volume: 0.12, slideTo: 620 });
  }

  munch() {
    for (let i = 0; i < 3; i++) {
      this.tone(240 - i * 20, { duration: 0.07, type: 'square', volume: 0.05, delay: i * 0.16 });
    }
  }

  crack() {
    this.tone(900, { duration: 0.05, type: 'square', volume: 0.06, slideTo: 300 });
    this.tone(1200, { duration: 0.05, type: 'square', volume: 0.05, delay: 0.07, slideTo: 400 });
  }

  hatch() {
    [392, 523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      this.tone(f, { duration: 0.22, type: 'triangle', volume: 0.15, delay: i * 0.09 });
    });
  }

  fanfare() {
    const notes = [523.25, 523.25, 523.25, 659.25, 783.99, 659.25, 783.99, 1046.5];
    const times = [0, 0.14, 0.28, 0.42, 0.62, 0.82, 0.96, 1.16];
    notes.forEach((f, i) => {
      this.tone(f, { duration: i === notes.length - 1 ? 0.6 : 0.16, type: 'triangle', volume: 0.17, delay: times[i] });
    });
  }

  giggle(i = 0) {
    this.tone(880 + (i % 2) * 180, { duration: 0.07, type: 'triangle', volume: 0.1, slideTo: 1150 + (i % 2) * 150 });
  }

  sneeze() {
    this.tone(900, { duration: 0.22, type: 'sawtooth', volume: 0.08, slideTo: 220 });
    this.tone(170, { duration: 0.18, type: 'square', volume: 0.05, delay: 0.02, slideTo: 90 });
  }

  thud() {
    this.tone(140, { duration: 0.14, type: 'sine', volume: 0.22, slideTo: 60 });
  }

  boing() {
    this.tone(320, { duration: 0.16, type: 'sine', volume: 0.12, slideTo: 640 });
  }



  // ---- weather ----

  /**
   * A steady background sound such as rain or wind. Call it every frame with
   * the level (0 to 1); it fades in and out and stops when the sound is off.
   */
  ambience(name, level, freq, volume) {
    if (!this.ctx) return;
    let loop = this.loops[name];
    if (!loop) {
      if (!this.enabled || level < 0.02) return;
      const ctx = this.ctx;
      const source = ctx.createBufferSource();
      source.buffer = this.buffer();
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 0.7;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(filter).connect(gain).connect(ctx.destination);
      source.start();
      loop = this.loops[name] = { source, filter, gain };
    }
    const now = this.ctx.currentTime;
    const target = this.enabled && level > 0.02 ? Math.min(level, 1) * volume : 0;
    loop.gain.gain.setTargetAtTime(target, now, 0.4);
    loop.filter.frequency.setTargetAtTime(freq, now, 0.4);
  }

  thunder() {
    this.noise({ duration: 0.2, freq: 1800, q: 0.5, volume: 0.2 });
    this.noise({ duration: 1.6, freq: 110, q: 0.6, volume: 0.32, delay: 0.12 });
    this.tone(70, { duration: 1.2, type: 'sine', volume: 0.12, delay: 0.12, slideTo: 40 });
  }

  // ---- hidden animals ----

  rustle() {
    for (let i = 0; i < 3; i++) {
      this.noise({ duration: 0.09, freq: 2600 + Math.random() * 1800, q: 0.7, volume: 0.07, delay: i * 0.07 });
    }
  }

  land() {
    this.tone(180, { duration: 0.09, type: 'sine', volume: 0.09, slideTo: 90 });
  }

  chirp(voice) {
    if (voice === 'hoot') {
      this.tone(430, { duration: 0.22, type: 'sine', volume: 0.14, slideTo: 400 });
      this.tone(400, { duration: 0.32, type: 'sine', volume: 0.14, delay: 0.3, slideTo: 370 });
    } else if (voice === 'trill') {
      for (let i = 0; i < 5; i++) this.tone(3000 + (i % 2) * 300, { duration: 0.045, type: 'sine', volume: 0.08, delay: i * 0.06 });
    } else if (voice === 'warble') {
      [1900, 2500, 2100, 2700].forEach((f, i) => this.tone(f, { duration: 0.08, type: 'sine', volume: 0.09, delay: i * 0.09 }));
    } else {
      this.tone(2400, { duration: 0.07, type: 'sine', volume: 0.09, slideTo: 3200 });
      this.tone(2600, { duration: 0.07, type: 'sine', volume: 0.09, delay: 0.1, slideTo: 3400 });
    }
  }

  squeak() {
    this.tone(1500, { duration: 0.08, type: 'sine', volume: 0.1, slideTo: 2300 });
    this.tone(1700, { duration: 0.08, type: 'sine', volume: 0.09, delay: 0.11, slideTo: 2500 });
  }

  yip() {
    this.tone(620, { duration: 0.09, type: 'triangle', volume: 0.13, slideTo: 980 });
    this.tone(700, { duration: 0.1, type: 'triangle', volume: 0.12, delay: 0.14, slideTo: 1100 });
  }

  snore() {
    this.tone(220, { duration: 0.5, type: 'sine', volume: 0.06, slideTo: 160 });
    this.tone(330, { duration: 0.4, type: 'sine', volume: 0.05, delay: 0.7, slideTo: 440 });
  }
}

export const sfx = new Sfx();
