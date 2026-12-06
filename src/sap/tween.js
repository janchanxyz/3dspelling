// A tiny tween manager. Every animation in the game (pet actions, egg
// hatching, camera moves) is built from these.

export const ease = {
  linear: (t) => t,
  inQuad: (t) => t * t,
  outQuad: (t) => 1 - (1 - t) * (1 - t),
  inOutQuad: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  inOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
  outBack: (t) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
  inBack: (t) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return c3 * t * t * t - c1 * t * t;
  },
  outElastic: (t) => {
    if (t === 0 || t === 1) return t;
    return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
  },
};

export class Tweens {
  constructor() {
    this.active = new Set();
  }

  /**
   * Runs onUpdate(k) with k going from 0 to 1 over `duration` seconds.
   * Resolves when finished. A cancelled tween never resolves, which simply
   * abandons whatever async action was waiting for it.
   */
  run(duration, onUpdate, easing = ease.inOutQuad, delay = 0) {
    return new Promise((resolve) => {
      const tween = { elapsed: -delay, duration: Math.max(duration, 1e-4), onUpdate, easing, resolve };
      this.active.add(tween);
    });
  }

  wait(seconds) {
    return this.run(seconds, () => {}, ease.linear);
  }

  update(dt) {
    for (const tween of this.active) {
      tween.elapsed += dt;
      if (tween.elapsed < 0) continue;
      const k = Math.min(tween.elapsed / tween.duration, 1);
      tween.onUpdate(tween.easing(k));
      if (k >= 1) {
        this.active.delete(tween);
        tween.resolve();
      }
    }
  }

  /** Stops every running tween. Their promises stay pending on purpose. */
  cancelAll() {
    this.active.clear();
  }

  get busy() {
    return this.active.size > 0;
  }
}
