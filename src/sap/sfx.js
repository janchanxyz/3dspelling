// Sound effects synthesised with Web Audio, so the game ships no audio files.

class Sfx {
  constructor() {
    this.ctx = null;
    this.enabled = true;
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

  snore() {
    this.tone(220, { duration: 0.5, type: 'sine', volume: 0.06, slideTo: 160 });
    this.tone(330, { duration: 0.4, type: 'sine', volume: 0.05, delay: 0.7, slideTo: 440 });
  }
}

export const sfx = new Sfx();
