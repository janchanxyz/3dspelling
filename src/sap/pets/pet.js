// The Pet class turns a built character into an animated one.
//
// Animation works on a `pose`: a flat set of numbers (how high the pet is,
// how far the arms are raised, and so on). Actions tween those numbers, and
// a gentle idle layer is added on top every frame. That keeps the idle
// motion alive even in the middle of an action.

import * as THREE from 'three';
import { Tweens, ease } from '../tween.js';
import { sfx } from '../sfx.js';
import { mesh } from './parts.js';

const REST = {
  rootX: 0,
  rootY: 0,
  rootZ: 0,
  rootRotY: 0,
  rootTiltZ: 0,
  stretch: 1,
  squash: 1,
  headX: 0,
  headY: 0,
  headZ: 0,
  armL: 0,
  armR: 0,
  armLX: 0,
  armRX: 0,
  earL: 0,
  earR: 0,
  tail: 0,
};

const clamp = THREE.MathUtils.clamp;

function makeApple() {
  const g = new THREE.Group();
  const body = mesh(new THREE.SphereGeometry(1, 20, 16), new THREE.MeshStandardMaterial({ color: 0xff5a5f, roughness: 0.5 }));
  body.scale.set(1, 0.92, 1);
  const stalk = mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.5, 6), new THREE.MeshStandardMaterial({ color: 0x7a5230 }));
  stalk.position.y = 1;
  const leaf = mesh(new THREE.SphereGeometry(0.3, 10, 8), new THREE.MeshStandardMaterial({ color: 0x6cc65a }));
  leaf.scale.set(1, 0.3, 0.6);
  leaf.position.set(0.3, 1.1, 0);
  leaf.rotation.z = 0.4;
  g.add(body, stalk, leaf);
  return g;
}

function makeBall() {
  const g = new THREE.Group();
  const ball = mesh(new THREE.SphereGeometry(0.36, 24, 18), new THREE.MeshStandardMaterial({ color: 0xff6b6b, roughness: 0.5 }));
  const band = mesh(new THREE.TorusGeometry(0.36, 0.05, 8, 32), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }));
  g.add(ball, band);
  return g;
}

export class Pet {
  /**
   * @param {() => object} build  one of the species builders
   * @param {Particles} particles  shared particle system
   * @param {THREE.Object3D} parent  group to add the pet to
   */
  constructor(build, particles, parent) {
    Object.assign(this, build());
    this.particles = particles;
    this.parent = parent;
    this.tw = new Tweens();
    this.pose = { ...REST };
    this.idle = { stretch: 0, squash: 0, headX: 0, headY: 0, headZ: 0, armL: 0, armR: 0, earL: 0, earR: 0, tail: 0 };

    this.eyeMode = 'open';
    this.mouthMode = 'smile';
    this.mood = 'normal'; // 'normal' | 'low' (hungry, bored or tired)
    this.talking = false;
    this.busy = false;

    this.time = Math.random() * 10;
    this.blink = { timer: 1 + Math.random() * 3, t: 0 };
    this.twitch = { timer: 2 + Math.random() * 4, t: 0, side: -1 };
    this.home = new THREE.Vector3();

    parent.add(this.root);
  }

  /** Puts the pet on a spot on the island. */
  place(x, y = 0, z = 0) {
    this.home.set(x, y, z);
    this.root.position.copy(this.home);
  }

  setFace(eyes, mouth) {
    this.eyeMode = eyes;
    this.mouthMode = mouth;
  }

  // ---- low level helpers -------------------------------------------------

  to(field, value, duration, easing) {
    const from = this.pose[field];
    return this.tw.run(duration, (k) => {
      this.pose[field] = from + (value - from) * k;
    }, easing);
  }

  /** Tweens every pose value back to its resting position. */
  relax(duration = 0.28) {
    const jobs = [];
    for (const key of Object.keys(REST)) {
      if (Math.abs(this.pose[key] - REST[key]) > 1e-4) jobs.push(this.to(key, REST[key], duration));
    }
    return Promise.all(jobs);
  }

  begin() {
    this.busy = true;
    this.tw.cancelAll();
  }

  end() {
    this.busy = false;
  }

  async settle(duration = 0.14) {
    await this.relax(duration);
  }

  /** Squash down before a jump. */
  anticipate() {
    return Promise.all([this.to('stretch', 0.86, 0.1, ease.outQuad), this.to('squash', 1.08, 0.1, ease.outQuad)]);
  }

  /** Rise into the air; resolves at the top. */
  rise(height, duration) {
    return this.tw.run(duration, (k) => {
      this.pose.rootY = height * k;
    }, ease.outQuad);
  }

  /** Fall back to the ground; resolves on touch-down. */
  fall(height, duration) {
    return this.tw.run(duration, (k) => {
      this.pose.rootY = height * (1 - k);
    }, ease.inQuad);
  }

  /** Squash on landing and spring back. */
  land() {
    return Promise.all([this.to('stretch', 0.88, 0.09, ease.outQuad), this.to('squash', 1.1, 0.09, ease.outQuad)]).then(() =>
      Promise.all([this.to('stretch', 1, 0.18, ease.outBack), this.to('squash', 1, 0.18, ease.outBack)]),
    );
  }

  async jump(height = 0.8, airTime = 0.45) {
    await this.anticipate();
    sfx.jump();
    await Promise.all([this.rise(height, airTime * 0.45), this.to('stretch', 1.1, airTime * 0.25, ease.outQuad), this.to('squash', 0.94, airTime * 0.25, ease.outQuad)]);
    await Promise.all([this.fall(height, airTime * 0.55), this.to('stretch', 1.03, airTime * 0.5)]);
    await this.land();
  }

  /** Spins the whole pet around once. */
  spin(duration, angle = Math.PI * 2) {
    const from = this.pose.rootRotY;
    return this.tw
      .run(duration, (k) => {
        this.pose.rootRotY = from + angle * k;
      }, ease.inOutQuad)
      .then(() => {
        this.pose.rootRotY = 0;
      });
  }

  headWorld(out = new THREE.Vector3()) {
    return this.head.getWorldPosition(out);
  }

  /** Emits particles above the head, or at `offset` from the head centre. */
  burst(kind, count, opts = {}, offset = [0, 0.9, 0.2]) {
    const p = this.headWorld();
    p.x += offset[0];
    p.y += offset[1];
    p.z += offset[2];
    this.particles.emit(kind, p, { count, ...opts });
  }

  // ---- actions -----------------------------------------------------------

  /** Pops out of the egg. */
  async appear() {
    this.begin();
    this.root.scale.setScalar(0.001);
    this.setFace('happy', 'open');
    await this.tw.run(0.45, (k) => this.root.scale.setScalar(Math.max(0.001, k)), ease.outBack);
    this.end();
    await this.happy(false);
  }

  /** Cheer for a correct answer: jump, arms up, spin, hearts. */
  async happy(big = false) {
    this.begin();
    await this.settle(0.12);
    this.setFace('happy', 'open');
    const arms = [this.to('armL', 1.9, 0.16, ease.outBack), this.to('armR', 1.9, 0.16, ease.outBack)];
    const cheer = () => this.burst('heart', big ? 6 : 4, { speed: 2.3, sideways: 1.1, size: 0.42, life: 1.1, spread: 0.35 });

    cheer();
    await Promise.all([this.jump(0.75, 0.42), ...arms]);
    this.burst('star', 4, { speed: 2.4, sideways: 1.3, size: 0.36, life: 0.9, spread: 0.3 });
    await Promise.all([this.jump(0.95, 0.48), this.spin(0.5)]);
    if (big) {
      cheer();
      await Promise.all([this.jump(1.15, 0.54), this.spin(0.56, -Math.PI * 2)]);
    }
    await Promise.all([this.to('armL', 0, 0.3), this.to('armR', 0, 0.3)]);
    this.setFace('open', 'smile');
    await this.relax(0.2);
    this.end();
  }

  /** Reaction to a wrong answer: droop, shake the head, shed a tear. */
  async sad() {
    this.begin();
    await this.settle(0.12);
    this.setFace('sad', 'frown');
    const droop = this.rest.droop;
    await Promise.all([
      this.to('headX', 0.3, 0.22),
      this.to('earL', droop, 0.22),
      this.to('earR', droop, 0.22),
      this.to('stretch', 0.93, 0.22),
      this.to('squash', 1.04, 0.22),
      this.to('armL', -0.15, 0.22),
      this.to('armR', -0.15, 0.22),
    ]);
    await this.to('headY', 0.42, 0.13, ease.inOutSine);
    await this.to('headY', -0.42, 0.26, ease.inOutSine);
    await this.to('headY', 0.28, 0.2, ease.inOutSine);
    await this.to('headY', 0, 0.15, ease.inOutSine);

    for (const eye of this.eyes) {
      const p = eye.group.getWorldPosition(new THREE.Vector3());
      this.particles.emit('tear', p, { count: 1, speed: 1.3, sideways: 0.5, size: 0.22, life: 0.8, spread: 0.03 });
    }
    await this.tw.wait(0.8);
    await this.relax(0.35);
    this.setFace('open', 'smile');
    this.end();
  }

  /** Munches an apple. */
  async eat() {
    this.begin();
    await this.settle(0.12);
    const apple = makeApple();
    this.root.add(apple);
    apple.position.set(0, this.rest.mouthY, this.rest.mouthZ);
    this.setFace('open', 'open');
    await Promise.all([
      this.tw.run(0.25, (k) => apple.scale.setScalar(Math.max(0.001, 0.36 * k)), ease.outBack),
      this.to('armL', 1.9, 0.25, ease.outBack),
      this.to('armR', 1.9, 0.25, ease.outBack),
      this.to('headX', 0.1, 0.25),
    ]);
    for (let i = 0; i < 4; i++) {
      sfx.munch();
      this.setFace('open', 'oh');
      this.burst('crumb', 3, { speed: 1.5, sideways: 0.9, size: 0.15, life: 0.7, spread: 0.15 }, [0, -0.3, 0.95]);
      const size = apple.scale.x;
      await Promise.all([
        this.to('headX', 0.2, 0.09),
        this.tw.run(0.12, (k) => apple.scale.setScalar(Math.max(0.001, size * (1 - 0.27 * k))), ease.linear),
      ]);
      this.setFace('open', 'open');
      await this.to('headX', 0.08, 0.1);
    }
    this.root.remove(apple);
    this.setFace('happy', 'smile');
    await Promise.all([this.jump(0.5, 0.34), this.to('armL', 0, 0.2), this.to('armR', 0, 0.2), this.to('headX', 0, 0.2)]);
    this.setFace('open', 'smile');
    this.end();
  }

  /** Chases a bouncing ball and heads it away. */
  async play() {
    this.begin();
    await this.settle(0.12);
    const ball = makeBall();
    const home = this.home.clone();
    this.parent.add(ball);
    const r = 0.36;
    const bx = home.x + 0.95;
    const bz = home.z + 1.35;
    const ground = home.y + r;

    this.setFace('open', 'oh');
    await this.tw.run(0.4, (k) => ball.position.set(bx, home.y + 5 - (5 - r) * k, bz), ease.inQuad);
    sfx.pop();
    const bounce = (h, d) =>
      this.tw.run(d, (k) => {
        ball.position.y = ground + h * Math.sin(k * Math.PI);
      }, ease.linear);
    await Promise.all([bounce(1.3, 0.42), this.to('headX', 0.12, 0.3)]);
    await bounce(0.55, 0.3);
    await bounce(0.15, 0.16);

    this.setFace('open', 'smile');
    await Promise.all([this.to('rootX', 0.45, 0.3), this.to('headX', 0.22, 0.3)]);
    await this.anticipate();
    sfx.jump();
    await Promise.all([this.rise(0.9, 0.22), this.to('headX', -0.4, 0.2), this.to('stretch', 1.1, 0.2)]);
    sfx.pop();
    this.setFace('happy', 'open');
    this.burst('star', 5, { speed: 2.2, sideways: 1.2, size: 0.34, life: 0.8, spread: 0.2 }, [0.9, 0.3, 1.1]);
    const launch = this.tw.run(0.6, (k) => {
      ball.position.set(bx + 3.4 * k, ground + 6.5 * k, bz + 0.4 * k);
      ball.rotation.z = -8 * k;
    }, ease.outQuad);
    await Promise.all([this.fall(0.9, 0.28), launch]);
    await this.land();
    this.parent.remove(ball);
    await Promise.all([this.to('rootX', 0, 0.3), this.to('headX', 0, 0.3)]);
    this.setFace('open', 'smile');
    await this.relax(0.25);
    this.end();
  }

  /** Dozes off for a moment, then wakes with a stretch. */
  async nap() {
    this.begin();
    await this.settle(0.15);
    this.setFace('closed', 'smile');
    const droop = this.rest.droop;
    await Promise.all([
      this.to('stretch', 0.82, 0.4),
      this.to('squash', 1.1, 0.4),
      this.to('headX', 0.26, 0.4),
      this.to('headZ', 0.2, 0.4),
      this.to('armL', -0.22, 0.4),
      this.to('armR', -0.22, 0.4),
      this.to('earL', droop * 0.6, 0.4),
      this.to('earR', droop * 0.6, 0.4),
    ]);
    for (let i = 0; i < 3; i++) {
      sfx.snore();
      this.burst('zzz', 1, { speed: 0.9, sideways: 0.25, size: 0.5, life: 1.5, spread: 0.05, jitter: 0 }, [0.7, 0.5, 0.5]);
      await this.tw.wait(0.95);
    }
    this.setFace('happy', 'open');
    await Promise.all([
      this.to('stretch', 1.13, 0.25, ease.outBack),
      this.to('squash', 0.94, 0.25),
      this.to('armL', 1.9, 0.25, ease.outBack),
      this.to('armR', 1.9, 0.25, ease.outBack),
      this.to('headX', -0.22, 0.25),
      this.to('headZ', 0, 0.25),
      this.to('earL', 0, 0.25),
      this.to('earR', 0, 0.25),
    ]);
    await this.tw.wait(0.35);
    this.setFace('open', 'smile');
    await this.relax(0.3);
    this.end();
  }

  /** End-of-game celebration with confetti. */
  async celebrate() {
    this.begin();
    await this.settle(0.1);
    this.setFace('happy', 'open');
    const arms = [this.to('armL', 1.9, 0.16, ease.outBack), this.to('armR', 1.9, 0.16, ease.outBack)];
    for (let i = 0; i < 3; i++) {
      this.burst('confetti', 18, { speed: 3.4, sideways: 2.2, size: 0.22, life: 1.8, spread: 0.5 }, [0, 1.2, 0.4]);
      this.burst('heart', 3, { speed: 2.2, sideways: 1.2, size: 0.4, life: 1.1, spread: 0.4 });
      await Promise.all([this.jump(0.9 + i * 0.15, 0.48), this.spin(0.5, i % 2 ? -Math.PI * 2 : Math.PI * 2), ...arms]);
    }
    await Promise.all([this.to('armL', 0, 0.3), this.to('armR', 0, 0.3)]);
    this.setFace('open', 'smile');
    await this.relax(0.2);
    this.end();
  }

  /** A happy wiggle when the player taps the pet. */
  async pat() {
    if (this.busy) return;
    this.begin();
    await this.settle(0.08);
    this.setFace('happy', 'smile');
    this.burst('heart', 3, { speed: 1.9, sideways: 0.9, size: 0.34, life: 0.9, spread: 0.3 });
    await this.to('rootTiltZ', 0.13, 0.12, ease.inOutSine);
    await this.to('rootTiltZ', -0.13, 0.22, ease.inOutSine);
    await this.to('rootTiltZ', 0, 0.14, ease.outBack);
    this.setFace('open', 'smile');
    this.end();
  }

  // ---- per-frame ---------------------------------------------------------

  updateIdle(dt) {
    this.time += dt;
    const t = this.time;
    const o = this.idle;
    const low = this.mood === 'low';
    const rate = low ? 0.6 : 1;

    const breath = Math.sin(t * 2.4 * rate);
    o.stretch = breath * 0.012;
    o.squash = -breath * 0.006;
    o.headY = Math.sin(t * 0.55) * 0.1 + Math.sin(t * 0.21 + 1) * 0.08;
    o.headZ = Math.sin(t * 0.9) * 0.03 + (low ? 0.07 : 0);
    o.headX = Math.sin(t * 1.3) * 0.02 + (low ? 0.2 : 0);
    o.armL = Math.sin(t * 2.4 * rate + 0.6) * 0.05 + breath * 0.03;
    o.armR = o.armL;
    o.tail = Math.sin(t * (low ? 2 : 5.5)) * (low ? 0.12 : 0.3);

    const droop = low ? this.rest.droop * 0.6 : 0;
    o.earL = droop;
    o.earR = droop;

    // An ear flicks now and then.
    this.twitch.timer -= dt;
    if (this.twitch.timer <= 0) {
      this.twitch.timer = 2.5 + Math.random() * 5;
      this.twitch.t = 0.28;
      this.twitch.side = Math.random() < 0.5 ? -1 : 1;
    }
    if (this.twitch.t > 0) {
      this.twitch.t -= dt;
      const bump = Math.sin((1 - this.twitch.t / 0.28) * Math.PI) * 0.22;
      if (this.twitch.side < 0) o.earL += bump;
      else o.earR += bump;
    }

    // Blink.
    this.blink.timer -= dt;
    if (this.blink.timer <= 0) {
      this.blink.timer = 2 + Math.random() * 3.5;
      this.blink.t = 0.16;
    }
    if (this.blink.t > 0) this.blink.t -= dt;

    if (this.talking) {
      o.headX += Math.sin(t * 10) * 0.035;
      o.armL += 0.2 + Math.sin(t * 6) * 0.1;
      o.armR += 0.2 + Math.sin(t * 6 + 1) * 0.1;
    }
  }

  applyPose() {
    const p = this.pose;
    const o = this.idle;
    const r = this.rest;

    // The whole pet (feet included) lifts off the ground when it jumps.
    this.root.position.set(this.home.x + p.rootX, this.home.y + p.rootY, this.home.z + p.rootZ);
    this.root.rotation.set(0, p.rootRotY, p.rootTiltZ);
    this.bodyPivot.scale.set(p.squash + o.squash, p.stretch + o.stretch, p.squash + o.squash);

    this.headPivot.rotation.set(p.headX + o.headX, p.headY + o.headY, p.headZ + o.headZ);
    this.armL.rotation.set(-p.armLX, 0, -(r.armTilt + p.armL + o.armL));
    this.armR.rotation.set(-p.armRX, 0, r.armTilt + p.armR + o.armR);

    if (this.earL) this.earL.rotation.z = r.earL + p.earL + o.earL;
    if (this.earR) this.earR.rotation.z = r.earR - p.earR - o.earR;
    if (this.tail) this.tail.rotation.y = p.tail + o.tail;

    // Blink squashes the open eye to a line for a moment.
    const blink = this.blink.t > 0 ? Math.sin((1 - this.blink.t / 0.16) * Math.PI) : 0;
    const open = clamp(1 - blink * 0.92, 0.08, 1);
    for (const eye of this.eyes) eye.open.scale.y = open;
  }

  applyFace() {
    for (const eye of this.eyes) {
      eye.open.visible = this.eyeMode === 'open' || this.eyeMode === 'sad';
      eye.happy.visible = this.eyeMode === 'happy';
      eye.closed.visible = this.eyeMode === 'closed';
      eye.brow.visible = this.eyeMode === 'sad';
    }
    if (!this.mouth) return;
    // While "talking", alternate between a small o and a smile.
    const talking = this.talking && this.eyeMode === 'open';
    const mode = talking ? (Math.floor(this.time * 7) % 2 ? 'oh' : 'smile') : this.mouthMode;
    this.mouth.smile.visible = mode === 'smile';
    this.mouth.frown.visible = mode === 'frown';
    this.mouth.open.visible = mode === 'open';
    this.mouth.oh.visible = mode === 'oh';
  }

  update(dt) {
    this.tw.update(dt);
    this.updateIdle(dt);
    this.applyPose();
    this.applyFace();
  }

  /** World position just above the head, for the speech bubble. */
  bubbleAnchor(out = new THREE.Vector3()) {
    this.headWorld(out);
    out.y += this.rest.top;
    return out;
  }

  dispose() {
    this.tw.cancelAll();
    this.parent.remove(this.root);
  }
}
