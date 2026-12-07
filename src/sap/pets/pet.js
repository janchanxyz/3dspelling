// The Pet class turns a built character into an animated one.
//
// Animation works on a `pose`: a flat set of numbers (how high the pet is,
// how far the arms are raised, and so on). Three layers are added together
// every frame:
//
//   1. the pose, which actions tween (jumping, cheering, eating, ...);
//   2. the idle layer, a continuous motion that depends on the pet's mood;
//   3. gestures, short mood-driven movements (a yawn, a tummy rumble, a
//      waddle) that play while nothing else is going on.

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
  headLift: 0,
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
  footL: 0,
  footR: 0,
};

const GESTURE_REST = {
  rootX: 0,
  rootY: 0,
  rootRotY: 0,
  rootTiltZ: 0,
  stretch: 0,
  squash: 0,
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
  tap: 0,
  shake: 0,
};

export const MOODS = ['joyful', 'content', 'hungry', 'bored', 'sleepy'];

// How each mood moves, breathes and holds itself.
//   rate: breathing speed, droop: ears (0..1 of full droop), slump: how far
//   the body sags, sway/bounce: continuous side-to-side and up-and-down
//   motion, wave: arm movement, tail/tailSpeed: tail wag, lids: how far the
//   eyelids close (0 open, 1 shut), look: how much it follows the pointer,
//   belly: 1 = arms held over the tummy.
const MOOD_IDLE = {
  joyful: { rate: 1.25, droop: 0, slump: 0, sway: 0.05, bounce: 0.045, wave: 0.3, tail: 0.5, tailSpeed: 8, lids: 0, look: 1, belly: 0 },
  content: { rate: 1, droop: 0, slump: 0, sway: 0.03, bounce: 0, wave: 0.05, tail: 0.3, tailSpeed: 5.5, lids: 0, look: 1, belly: 0 },
  hungry: { rate: 0.8, droop: 0.45, slump: 0.04, sway: 0.02, bounce: 0, wave: 0, tail: 0.1, tailSpeed: 2, lids: 0.2, look: 0.5, belly: 1 },
  bored: { rate: 0.7, droop: 0.35, slump: 0.06, sway: 0.05, bounce: 0, wave: 0, tail: 0.08, tailSpeed: 1.5, lids: 0.45, look: 0.4, belly: 0 },
  sleepy: { rate: 0.55, droop: 0.5, slump: 0.05, sway: 0.06, bounce: 0, wave: 0, tail: 0.05, tailSpeed: 1.2, lids: 0.65, look: 0.2, belly: 0 },
};
const MOOD_KEYS = Object.keys(MOOD_IDLE.content);

// Short gestures that play now and then in each mood, and how often
// (seconds between two gestures).
const GESTURES = {
  joyful: { every: [2.2, 4], list: ['hop', 'sway', 'wiggle', 'hum'] },
  content: { every: [4, 8], list: ['lookAround', 'stretch'] },
  hungry: { every: [3, 5.5], list: ['rumble', 'lookAtBelly', 'sniff'] },
  bored: { every: [3.5, 6.5], list: ['yawn', 'sigh', 'tapFoot'] },
  sleepy: { every: [3, 5], list: ['nodOff', 'doze', 'yawn'] },
};

// Habits that only one species has.
const SPECIES_GESTURES = {
  bear: { joyful: ['bellyPat'], content: ['bellyPat'], hungry: ['bellyPat'], bored: ['headScratch'] },
  cat: { joyful: ['tailSwish'], content: ['tailSwish', 'lickPaw'], bored: ['lickPaw', 'tailSwish'] },
  penguin: { joyful: ['flap', 'waddle'], content: ['waddle'] },
  rabbit: { joyful: ['noseTwitch'], content: ['noseTwitch', 'earFlop'], hungry: ['noseTwitch'], bored: ['thump'], sleepy: ['earFlop'] },
  chicken: { joyful: ['flap', 'peck'], content: ['peck', 'scratch'], hungry: ['peck'], bored: ['scratch'] },
  dog: { joyful: ['playBow', 'tailSwish'], content: ['headTilt'], hungry: ['sniff'], bored: ['headTilt'] },
};

const clamp = THREE.MathUtils.clamp;
const PROXY_MATERIAL = new THREE.MeshBasicMaterial();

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
    const parts = build();
    this.species = parts.species || (build.name || '').replace(/^build/, '').toLowerCase();
    Object.assign(this, parts);
    this.particles = particles;
    this.parent = parent;
    this.tw = new Tweens();
    this.pose = { ...REST };
    this.gesture = { ...GESTURE_REST };
    this.idle = { stretch: 0, squash: 0, headX: 0, headY: 0, headZ: 0, armL: 0, armR: 0, armLX: 0, armRX: 0, earL: 0, earR: 0, tail: 0, tilt: 0, rootY: 0, tap: 0 };

    this.eyeMode = 'open';
    this.mouthMode = 'smile';
    this.mood = 'content'; // one of MOODS
    this.moodBlend = { ...MOOD_IDLE.content };
    this.talking = false;
    this.busy = false; // a full action (jump, eat, ...) is playing
    this.minor = false; // a short mood gesture is playing
    this.gestureTimer = 2 + Math.random() * 2;
    this.lids = 0;

    this.time = Math.random() * 10;
    this.blink = { timer: 1 + Math.random() * 3, t: 0 };
    this.twitch = { timer: 2 + Math.random() * 4, t: 0, side: -1 };
    this.look = { x: 0, y: 0, targetX: 0, targetY: 0 };
    this.home = new THREE.Vector3();
    this.footBaseY = this.footR ? this.footR.position.y : 0;
    this.tailSide = this.tail && this.tail.position.x < 0 ? -1 : 1;
    this.lastTouch = {};
    this.tagZones();

    parent.add(this.root);
  }

  /** Labels every mesh with the body part it belongs to, for touch reactions. */
  tagZones() {
    const tag = (object, zone) => {
      if (object) {
        object.traverse((o) => {
          if (o.isMesh) o.userData.zone = zone;
        });
      }
    };
    // Broad parts first, then the specific ones they contain.
    tag(this.root, 'body');
    tag(this.bodyPivot, 'body');
    tag(this.tummy, 'belly');
    tag(this.scarf, 'neck');
    tag(this.footL, 'legL');
    tag(this.footR, 'legR');
    tag(this.head, 'head');
    tag(this.earL, 'earL');
    tag(this.earR, 'earR');
    tag(this.armL, 'armL');
    tag(this.armR, 'armR');
    tag(this.tail, 'tail');
    tag(this.muzzle, 'mouth');
    if (this.mouth) tag(this.mouth.group, 'mouth');
    for (const eye of this.eyes) tag(eye.group, 'eye');
    tag(this.nose, 'nose');
    // Small parts get an invisible, slightly larger stand-in so a finger
    // does not have to hit them exactly.
    this.addTailProxy();
    this.addProxy(this.earL, 'earL', 0.08);
    this.addProxy(this.earR, 'earR', 0.08);
    this.addProxy(this.nose, 'nose', 0.05);
    this.addProxy(this.mouthProxy || (this.mouth && this.mouth.group), 'mouth', 0.05);
    for (const eye of this.eyes) this.addProxy(eye.group, 'eye', 0.05);
  }

  /**
   * A tail is thin, so it gets a row of invisible balls along its length.
   * They are never drawn; a tap that lands on one counts as a tap on the tail.
   */
  addTailProxy() {
    if (!this.tail) return;
    this.root.updateMatrixWorld(true);
    const spots = [];
    this.tail.traverse((o) => {
      if (!o.isMesh || o.userData.zone !== 'tail' || o.geometry.attributes.position.count < 4) return;
      const pos = o.geometry.attributes.position;
      const step = Math.max(1, Math.floor(pos.count / 24));
      for (let i = 0; i < pos.count; i += step) {
        const v = o.localToWorld(new THREE.Vector3().fromBufferAttribute(pos, i));
        // Only the part that sticks out from behind the body: balls next to
        // the body would catch taps meant for the arms or the tummy.
        const local = this.root.worldToLocal(v.clone());
        if (Math.abs(local.x) < 0.85 && local.y < 1.0) continue;
        if (spots.every((p) => p.distanceTo(v) > 0.24)) spots.push(v);
      }
    });
    for (const v of spots) {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), PROXY_MATERIAL);
      ball.visible = false;
      ball.userData.zone = 'tail';
      ball.userData.proxy = true;
      ball.position.copy(v);
      this.tail.attach(ball); // moves with the tail
    }
  }

  /**
   * Adds an invisible box around `object`, tagged with the same zone. It is
   * never drawn, but a tap that lands on it counts as a tap on the part.
   */
  addProxy(object, zone, pad) {
    if (!object) return;
    this.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(object);
    const size = box.getSize(new THREE.Vector3()).addScalar(pad * 2);
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), PROXY_MATERIAL);
    proxy.visible = false;
    proxy.userData.zone = zone;
    proxy.userData.proxy = true;
    object.attach(proxy); // moves and turns with the part
  }

  /**
   * Which part of the body a click hit: head, earL/earR, eye, mouth, nose,
   * neck, armL/armR, legL/legR, belly, tail or body. Takes one hit or the
   * whole list of hits under the click, nearest first.
   */
  zoneOf(hit) {
    const hits = Array.isArray(hit) ? hit : [hit];
    const zone = hits[0].object.userData.zone;
    if (!zone) return null;
    // The nose's helper box hangs over the mouth when the head tilts down,
    // so a click that reaches the mouth through it counts as the mouth.
    if (zone === 'nose' && hits[0].object.userData.proxy) {
      const mouth = hits.find((h) => h.object.userData.zone === 'mouth' && h.distance - hits[0].distance < 0.2);
      if (mouth) return 'mouth';
    }
    if (zone !== 'body' && zone !== 'belly') return zone;
    // The upper part of the body (or of the tummy patch), just under the
    // head, counts as the neck.
    return this.root.worldToLocal(hits[0].point.clone()).y > 0.85 ? 'neck' : zone;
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

  /** Changes the mood; the idle motion blends over to the new one. */
  setMood(mood) {
    if (!MOOD_IDLE[mood] || mood === this.mood) return;
    this.mood = mood;
    if (this.minor) {
      // A gesture for the old mood is playing: drop it.
      this.minor = false;
      this.tw.cancelAll();
      this.releaseGesture();
    }
    this.gestureTimer = 1.2 + Math.random() * 1.5;
  }

  /** Makes the pet look towards a point on screen (-1..1 on both axes). */
  lookAt(x, y) {
    this.look.targetX = clamp(x, -1, 1);
    this.look.targetY = clamp(y, -1, 1);
  }

  // ---- low level helpers -------------------------------------------------

  to(field, value, duration, easing) {
    const from = this.pose[field];
    return this.tw.run(duration, (k) => {
      this.pose[field] = from + (value - from) * k;
    }, easing);
  }

  /** Tweens one gesture value. */
  g(field, value, duration, easing) {
    const from = this.gesture[field];
    return this.tw.run(duration, (k) => {
      this.gesture[field] = from + (value - from) * k;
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

  /** Fades any gesture out. */
  releaseGesture(duration = 0.15) {
    const jobs = [];
    for (const key of Object.keys(GESTURE_REST)) {
      if (Math.abs(this.gesture[key] - GESTURE_REST[key]) > 1e-4) jobs.push(this.g(key, GESTURE_REST[key], duration));
    }
    return Promise.all(jobs);
  }

  begin() {
    this.busy = true;
    this.minor = false;
    this.tw.cancelAll();
    this.releaseGesture();
  }

  end() {
    this.busy = false;
    this.gestureTimer = 1.5 + Math.random() * 2;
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

  /** Waves hello. */
  async greet() {
    this.begin();
    await this.settle(0.12);
    this.setFace('happy', 'open');
    // The arm waves out to the side, where the big head does not hide it.
    await Promise.all([this.to('armR', 1.8, 0.14, ease.outBack), this.to('armL', 0.5, 0.14)]);
    for (let i = 0; i < 3; i++) {
      await this.to('armR', 1.3, 0.13, ease.inOutSine);
      await this.to('armR', 1.8, 0.13, ease.inOutSine);
    }
    await Promise.all([this.to('armR', 0, 0.3), this.to('armL', 0, 0.3)]);
    this.setFace('open', 'smile');
    await this.relax(0.2);
    this.end();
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
    this.burst('heart', 3, { speed: 1.8, sideways: 0.9, size: 0.34, life: 1, spread: 0.3 });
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

  // ---- touch reactions ---------------------------------------------------
  // Each body part reacts in its own way when the player taps it.

  /**
   * Reacts to a tap on a body part (see zoneOf). Returns false when nothing
   * happened, either because the pet is busy or because that part was just
   * tapped a moment ago.
   */
  react(zone) {
    if (this.busy || !zone) return false;
    const now = performance.now();
    if (now - (this.lastTouch[zone] || 0) < 1200) return false;
    this.lastTouch[zone] = now;

    const side = zone.endsWith('L') ? -1 : zone.endsWith('R') ? 1 : 0;
    const part = zone.replace(/[LR]$/, '');
    const reactions = {
      head: () => this.rubHead(),
      ear: () => this.earFlick(side),
      eye: () => this.eyePoke(side),
      mouth: () => this.giggle(),
      nose: () => this.sneeze(),
      neck: () => this.neckTickle(),
      arm: () => this.highFive(side),
      leg: () => this.stomp(side),
      tail: () => this.tailFlick(),
      belly: () => this.pat(),
      body: () => this.pat(),
    };
    (reactions[part] || reactions.body)();
    return true;
  }

  /** Head: leans into a rub. */
  async rubHead() {
    this.begin();
    await this.settle(0.08);
    this.setFace('closed', 'smile');
    sfx.pop();
    this.burst('heart', 2, { speed: 1.7, sideways: 0.8, size: 0.34, life: 1, spread: 0.3 });
    for (let i = 0; i < 2; i++) {
      await Promise.all([this.to('headZ', 0.18, 0.3, ease.inOutSine), this.to('rootTiltZ', 0.04, 0.3, ease.inOutSine)]);
      await Promise.all([this.to('headZ', -0.18, 0.5, ease.inOutSine), this.to('rootTiltZ', -0.04, 0.5, ease.inOutSine)]);
    }
    await Promise.all([this.to('headZ', 0, 0.3), this.to('rootTiltZ', 0, 0.3)]);
    this.setFace('open', 'smile');
    await this.relax(0.2);
    this.end();
  }

  /** Ear: the ear that was touched flicks, and the head leans towards it. */
  async earFlick(side) {
    this.begin();
    await this.settle(0.08);
    this.setFace('closed', 'smile');
    const ear = side < 0 ? 'earL' : 'earR';
    const amount = Math.max(0.5, this.rest.droop * 0.7);
    await this.to('headZ', side < 0 ? 0.14 : -0.14, 0.12);
    for (let i = 0; i < 3; i++) {
      sfx.boing();
      await this.to(ear, amount, 0.08, ease.outQuad);
      await this.to(ear, 0, 0.12, ease.outBack);
    }
    this.burst('sparkle', 2, { speed: 1.4, sideways: 0.6, size: 0.26, life: 0.6, spread: 0.1 }, [side * 0.9, 0.9, 0.3]);
    await this.to('headZ', 0, 0.2);
    this.setFace('open', 'smile');
    await this.relax(0.2);
    this.end();
  }

  /** Eye: blinks hard, pulls back and rubs it with a paw. */
  async eyePoke(side) {
    this.begin();
    await this.settle(0.06);
    this.setFace('closed', 'oh');
    sfx.pop();
    await Promise.all([this.to('headX', -0.22, 0.12, ease.outQuad), this.to('rootZ', -0.18, 0.12, ease.outQuad)]);
    const arm = side < 0 ? 'armL' : 'armR';
    const armX = side < 0 ? 'armLX' : 'armRX';
    await Promise.all([this.to(armX, 2.0, 0.22, ease.outBack), this.to(arm, -0.25, 0.22), this.to('headX', 0.05, 0.22)]);
    for (let i = 0; i < 3; i++) {
      await this.to(armX, 1.8, 0.09);
      await this.to(armX, 2.0, 0.09);
    }
    const eye = this.eyes[side < 0 ? 0 : 1];
    this.particles.emit('tear', eye.group.getWorldPosition(new THREE.Vector3()), { count: 1, speed: 1.2, sideways: 0.4, size: 0.2, life: 0.7, spread: 0.03 });
    this.setFace('open', 'oh');
    await Promise.all([this.to(armX, 0, 0.25), this.to(arm, 0, 0.25), this.to('headX', 0, 0.25), this.to('rootZ', 0, 0.25)]);
    this.setFace('open', 'smile');
    await this.relax(0.15);
    this.end();
  }

  /** Mouth: a fit of giggles. */
  async giggle() {
    this.begin();
    await this.settle(0.06);
    this.setFace('happy', 'open');
    await Promise.all([this.to('armL', 0.45, 0.1), this.to('armR', 0.45, 0.1)]);
    for (let i = 0; i < 5; i++) {
      sfx.giggle(i);
      await Promise.all([this.to('rootY', 0.1, 0.07, ease.outQuad), this.to('headZ', i % 2 ? -0.07 : 0.07, 0.07), this.to('stretch', 1.04, 0.07)]);
      await Promise.all([this.to('rootY', 0, 0.08, ease.inQuad), this.to('stretch', 0.97, 0.08)]);
    }
    await Promise.all([this.to('headZ', 0, 0.15), this.to('stretch', 1, 0.15), this.to('armL', 0, 0.15), this.to('armR', 0, 0.15)]);
    this.setFace('open', 'smile');
    await this.relax(0.15);
    this.end();
  }

  /** Nose: ah, ah, choo. */
  async sneeze() {
    this.begin();
    await this.settle(0.08);
    this.setFace('open', 'oh');
    await Promise.all([this.to('headX', -0.16, 0.22, ease.inOutSine), this.to('stretch', 1.04, 0.22)]);
    await this.to('headX', -0.02, 0.14);
    await Promise.all([this.to('headX', -0.28, 0.25, ease.inOutSine), this.to('armL', 0.6, 0.25), this.to('armR', 0.6, 0.25), this.to('stretch', 1.08, 0.25)]);
    await this.tw.wait(0.18);
    this.setFace('closed', 'open');
    sfx.sneeze();
    this.burst('dust', 4, { speed: 1.6, sideways: 1.2, size: 0.4, life: 0.8, spread: 0.15 }, [0, -0.35, 1.0]);
    await Promise.all([this.to('headX', 0.38, 0.1, ease.outQuad), this.to('stretch', 0.9, 0.1), this.to('squash', 1.06, 0.1), this.to('armL', 0, 0.1), this.to('armR', 0, 0.1)]);
    await this.tw.wait(0.35);
    this.setFace('open', 'smile');
    await this.relax(0.3);
    this.end();
  }

  /** Neck: scrunches up, then bursts into giggles. */
  async neckTickle() {
    this.begin();
    await this.settle(0.06);
    this.setFace('closed', 'oh');
    sfx.pop();
    await Promise.all([
      this.to('headLift', -0.16, 0.14),
      this.to('stretch', 0.93, 0.14),
      this.to('headZ', 0.1, 0.14),
      this.to('armLX', 0.9, 0.14),
      this.to('armRX', 0.9, 0.14),
      this.to('armL', -0.2, 0.14),
      this.to('armR', -0.2, 0.14),
    ]);
    await this.tw.wait(0.5);
    await Promise.all([
      this.to('headLift', 0, 0.15),
      this.to('stretch', 1, 0.15),
      this.to('headZ', 0, 0.15),
      this.to('armLX', 0, 0.15),
      this.to('armRX', 0, 0.15),
      this.to('armL', 0, 0.15),
      this.to('armR', 0, 0.15),
    ]);
    this.end();
    await this.giggle();
  }

  /** Arm: a high five with the arm that was touched. */
  async highFive(side) {
    this.begin();
    await this.settle(0.06);
    this.setFace('happy', 'open');
    const arm = side < 0 ? 'armL' : 'armR';
    const armX = side < 0 ? 'armLX' : 'armRX';
    await Promise.all([this.to(arm, 1.5, 0.16, ease.outBack), this.to(armX, 0.5, 0.16)]);
    await this.to(armX, 1.1, 0.08, ease.outQuad);
    sfx.pop();
    const paw = this[arm].getWorldPosition(new THREE.Vector3());
    this.particles.emit('star', paw, { count: 3, speed: 1.6, sideways: 0.9, size: 0.3, life: 0.7, spread: 0.1 });
    await this.to(armX, 0.5, 0.16);
    await Promise.all([this.to(arm, 0, 0.25), this.to(armX, 0, 0.25)]);
    this.setFace('open', 'smile');
    await this.relax(0.15);
    this.end();
  }

  /** Leg: lifts the foot that was touched and stomps it. */
  async stomp(side) {
    this.begin();
    await this.settle(0.06);
    this.setFace('open', 'oh');
    const foot = side < 0 ? 'footL' : 'footR';
    await this.to(foot, 0.22, 0.14, ease.outQuad);
    for (let i = 0; i < 2; i++) {
      await this.to(foot, 0, 0.07, ease.inQuad);
      sfx.thud();
      await Promise.all([this.to('stretch', 0.95, 0.06), this.to('squash', 1.04, 0.06)]);
      await Promise.all([this.to('stretch', 1, 0.1), this.to('squash', 1, 0.1)]);
      if (i === 0) await this.to(foot, 0.22, 0.14, ease.outQuad);
    }
    this.setFace('happy', 'smile');
    await this.relax(0.15);
    this.end();
  }

  /** Tail: swishes it and looks round. */
  async tailFlick() {
    this.begin();
    await this.settle(0.06);
    this.setFace('open', 'oh');
    await this.to('headY', this.tailSide * 0.55, 0.2, ease.inOutSine);
    for (let i = 0; i < 3; i++) {
      sfx.boing();
      await this.to('tail', 0.9, 0.09);
      await this.to('tail', -0.9, 0.09);
    }
    this.setFace('happy', 'smile');
    await Promise.all([this.to('tail', 0, 0.12), this.to('headY', 0, 0.25)]);
    await this.relax(0.15);
    this.end();
  }

  // ---- mood gestures -----------------------------------------------------
  // Small movements that play while the pet is idle. They are cancelled the
  // moment a real action starts.

  gestureList() {
    const base = GESTURES[this.mood] || GESTURES.content;
    const extra = (SPECIES_GESTURES[this.species] || {})[this.mood] || [];
    return extra.concat(base.list);
  }

  /** Plays one gesture by name, for example `pet.startGesture('yawn')`. */
  async startGesture(name) {
    if (this.busy || this.minor || typeof this[`gesture_${name}`] !== 'function') return;
    this.minor = true;
    try {
      await this[`gesture_${name}`].call(this);
      await this.releaseGesture(0.25);
    } finally {
      if (this.minor) {
        this.minor = false;
        const [min, max] = (GESTURES[this.mood] || GESTURES.content).every;
        this.gestureTimer = min + Math.random() * (max - min);
      }
    }
  }

  // joyful
  async gesture_hop() {
    this.setFace('happy', 'open');
    for (let i = 0; i < 2; i++) {
      await Promise.all([this.g('rootY', 0.3, 0.16, ease.outQuad), this.g('armL', 0.8, 0.16), this.g('armR', 0.8, 0.16), this.g('stretch', 0.06, 0.16)]);
      await Promise.all([this.g('rootY', 0, 0.18, ease.inQuad), this.g('armL', 0, 0.18), this.g('armR', 0, 0.18), this.g('stretch', 0, 0.18)]);
    }
  }

  async gesture_sway() {
    this.setFace('happy', 'open');
    await Promise.all([this.g('rootTiltZ', 0.09, 0.22, ease.inOutSine), this.g('armL', 0.8, 0.22), this.g('armR', 0.8, 0.22)]);
    await this.g('rootTiltZ', -0.09, 0.44, ease.inOutSine);
    await this.g('rootTiltZ', 0.09, 0.44, ease.inOutSine);
    await this.g('rootTiltZ', 0, 0.22, ease.inOutSine);
  }

  async gesture_wiggle() {
    this.setFace('happy', 'smile');
    for (let i = 0; i < 4; i++) {
      await Promise.all([this.g('rootRotY', 0.2, 0.11, ease.inOutSine), this.g('tail', 0.6, 0.11)]);
      await Promise.all([this.g('rootRotY', -0.2, 0.11, ease.inOutSine), this.g('tail', -0.6, 0.11)]);
    }
  }

  async gesture_hum() {
    this.setFace('happy', 'oh');
    for (let i = 0; i < 3; i++) {
      this.burst('note', 1, { speed: 1.3, sideways: 0.5, size: 0.4, life: 1.3, spread: 0.1, jitter: 0.2 }, [0.8, 0.3, 0.5]);
      await this.g('headZ', i % 2 ? -0.13 : 0.13, 0.3, ease.inOutSine);
    }
  }

  // content
  async gesture_lookAround() {
    await this.g('headY', 0.45, 0.35, ease.inOutSine);
    await this.tw.wait(0.5);
    await this.g('headY', -0.45, 0.6, ease.inOutSine);
    await this.tw.wait(0.5);
  }

  async gesture_stretch() {
    this.setFace('closed', 'smile');
    await Promise.all([this.g('armL', 1.5, 0.35, ease.outBack), this.g('armR', 1.5, 0.35, ease.outBack), this.g('stretch', 0.07, 0.35), this.g('headX', -0.12, 0.35)]);
    await this.tw.wait(0.5);
  }

  // hungry
  async gesture_rumble() {
    this.setFace('sad', 'oh');
    await this.g('shake', 0.03, 0.1);
    await this.tw.wait(0.55);
  }

  async gesture_lookAtBelly() {
    this.setFace('sad', 'oh');
    await this.g('headX', 0.42, 0.3, ease.inOutSine);
    await this.tw.wait(0.8);
  }

  async gesture_sniff() {
    for (let i = 0; i < 3; i++) {
      await this.g('headX', 0.08, 0.08);
      await this.g('headX', -0.03, 0.08);
    }
  }

  // bored and sleepy
  async gesture_yawn() {
    this.setFace('closed', 'open');
    await Promise.all([this.g('headX', -0.28, 0.35, ease.inOutSine), this.g('armL', 1.1, 0.35), this.g('armR', 1.1, 0.35), this.g('stretch', 0.05, 0.35)]);
    await this.tw.wait(0.6);
    this.burst('tear', 1, { speed: 0.9, sideways: 0.3, size: 0.18, life: 0.7, spread: 0.02 }, [0.5, -0.25, 0.9]);
    await Promise.all([this.g('headX', 0, 0.3), this.g('armL', 0, 0.3), this.g('armR', 0, 0.3), this.g('stretch', 0, 0.3)]);
  }

  async gesture_sigh() {
    this.setFace('closed', 'oh');
    await Promise.all([this.g('stretch', -0.05, 0.4), this.g('headX', 0.18, 0.4)]);
    this.burst('dust', 1, { speed: 0.5, sideways: 0.5, size: 0.35, life: 0.9, spread: 0.05, jitter: 0 }, [0, -0.4, 1.0]);
    await this.tw.wait(0.4);
  }

  async gesture_tapFoot() {
    for (let i = 0; i < 5; i++) {
      await this.g('tap', 0.09, 0.09, ease.outQuad);
      await this.g('tap', 0, 0.09, ease.inQuad);
    }
  }

  async gesture_nodOff() {
    this.setFace('closed', 'smile');
    await this.g('headX', 0.4, 1.2, ease.inOutSine);
    this.burst('zzz', 1, { speed: 0.8, sideways: 0.2, size: 0.42, life: 1.4, spread: 0.05, jitter: 0 }, [0.7, 0.4, 0.5]);
    await this.tw.wait(0.7);
    // Wake with a start.
    this.setFace('open', 'oh');
    await this.g('headX', -0.06, 0.12, ease.outQuad);
    await this.tw.wait(0.45);
  }

  async gesture_doze() {
    this.setFace('closed', 'smile');
    await this.g('headX', 0.3, 0.6, ease.inOutSine);
    for (let i = 0; i < 2; i++) {
      this.burst('zzz', 1, { speed: 0.8, sideways: 0.2, size: 0.45, life: 1.5, spread: 0.05, jitter: 0 }, [0.7, 0.45, 0.5]);
      await this.tw.wait(0.8);
    }
  }

  // species habits
  async gesture_bellyPat() {
    this.setFace('happy', 'smile');
    await Promise.all([this.g('armLX', 0.95, 0.25), this.g('armRX', 0.95, 0.25), this.g('armL', -0.3, 0.25), this.g('armR', -0.3, 0.25), this.g('headX', 0.15, 0.25)]);
    for (let i = 0; i < 4; i++) {
      await Promise.all([this.g('armLX', 0.6, 0.1), this.g('armRX', 0.6, 0.1)]);
      await Promise.all([this.g('armLX', 0.95, 0.1), this.g('armRX', 0.95, 0.1)]);
    }
  }

  async gesture_headScratch() {
    this.setFace('closed', 'smile');
    // The arm reaches out beside the big head, which tilts towards it.
    await Promise.all([this.g('armR', 1.45, 0.3, ease.outBack), this.g('headZ', -0.16, 0.3)]);
    for (let i = 0; i < 4; i++) {
      await this.g('armR', 1.2, 0.1);
      await this.g('armR', 1.45, 0.1);
    }
  }

  async gesture_lickPaw() {
    this.setFace('closed', 'smile');
    // The paw comes up to the chin and the head turns down towards it.
    await Promise.all([this.g('armRX', 2.0, 0.3, ease.outBack), this.g('armR', -0.3, 0.3), this.g('headX', 0.25, 0.3), this.g('headY', 0.35, 0.3)]);
    for (let i = 0; i < 3; i++) {
      await this.g('headX', 0.38, 0.14);
      await this.g('headX', 0.25, 0.14);
    }
  }

  async gesture_tailSwish() {
    await this.g('tail', -0.8, 0.45, ease.inOutSine);
    await this.g('tail', 0.8, 0.6, ease.inOutSine);
    await this.g('tail', -0.5, 0.5, ease.inOutSine);
  }

  async gesture_waddle() {
    this.setFace('happy', 'open');
    for (let i = 0; i < 3; i++) {
      await Promise.all([this.g('rootTiltZ', 0.12, 0.2, ease.inOutSine), this.g('armL', 0.6, 0.2), this.g('armR', -0.1, 0.2), this.g('rootY', 0.05, 0.1)]);
      await Promise.all([this.g('rootTiltZ', -0.12, 0.2, ease.inOutSine), this.g('armL', -0.1, 0.2), this.g('armR', 0.6, 0.2), this.g('rootY', 0, 0.1)]);
    }
  }

  async gesture_flap() {
    this.setFace('happy', 'open');
    for (let i = 0; i < 4; i++) {
      await Promise.all([this.g('armL', 1.1, 0.11), this.g('armR', 1.1, 0.11), this.g('rootY', 0.06, 0.11)]);
      await Promise.all([this.g('armL', 0.2, 0.11), this.g('armR', 0.2, 0.11), this.g('rootY', 0, 0.11)]);
    }
  }

  async gesture_noseTwitch() {
    for (let i = 0; i < 5; i++) {
      await Promise.all([this.g('headX', 0.06, 0.06), this.g('earL', 0.06, 0.06), this.g('earR', 0.06, 0.06)]);
      await Promise.all([this.g('headX', -0.02, 0.06), this.g('earL', 0, 0.06), this.g('earR', 0, 0.06)]);
    }
  }

  async gesture_earFlop() {
    await this.g('earL', 1.2, 0.25, ease.inOutSine);
    await this.tw.wait(0.3);
    await this.g('earL', 0, 0.35, ease.outBack);
  }

  async gesture_thump() {
    for (let i = 0; i < 2; i++) {
      await this.g('tap', 0.17, 0.1, ease.outQuad);
      await this.g('tap', 0, 0.14, ease.inQuad);
      await this.tw.wait(0.15);
    }
  }

  async gesture_peck() {
    // Three quick pecks at the ground.
    await this.g('headX', 0.2, 0.2);
    for (let i = 0; i < 3; i++) {
      await Promise.all([this.g('headX', 0.5, 0.09, ease.inQuad), this.g('stretch', -0.04, 0.09)]);
      await Promise.all([this.g('headX', 0.12, 0.12, ease.outQuad), this.g('stretch', 0, 0.12)]);
    }
  }

  async gesture_scratch() {
    // Leans forward and scratches the ground with a foot.
    await this.g('headX', 0.3, 0.25);
    for (let i = 0; i < 4; i++) {
      await this.g('tap', 0.14, 0.08, ease.outQuad);
      await this.g('tap', 0, 0.09, ease.inQuad);
    }
  }

  async gesture_headTilt() {
    // The classic puzzled tilt, first one way, then the other.
    this.setFace('open', 'oh');
    await this.g('headZ', 0.32, 0.25, ease.inOutSine);
    await this.tw.wait(0.6);
    await this.g('headZ', -0.32, 0.35, ease.inOutSine);
    await this.tw.wait(0.5);
  }

  async gesture_playBow() {
    // Chest down, paws out, tail wagging: "play with me".
    this.setFace('happy', 'open');
    await Promise.all([this.g('headX', 0.3, 0.25), this.g('armLX', 0.7, 0.25), this.g('armRX', 0.7, 0.25), this.g('stretch', -0.05, 0.25)]);
    for (let i = 0; i < 4; i++) {
      await this.g('tail', 0.8, 0.08);
      await this.g('tail', -0.8, 0.08);
    }
  }

  // ---- per-frame ---------------------------------------------------------

  updateIdle(dt) {
    this.time += dt;
    const t = this.time;
    const o = this.idle;

    // Blend the current mood's settings in and out.
    const target = MOOD_IDLE[this.mood] || MOOD_IDLE.content;
    const m = this.moodBlend;
    const k = 1 - Math.exp(-dt * 3);
    for (const key of MOOD_KEYS) m[key] += (target[key] - m[key]) * k;

    // Follow the pointer with the head.
    const look = this.look;
    const lk = 1 - Math.exp(-dt * 5);
    look.x += (look.targetX - look.x) * lk;
    look.y += (look.targetY - look.y) * lk;

    const breath = Math.sin(t * 2.4 * m.rate);
    o.stretch = breath * 0.012 - m.slump;
    o.squash = -breath * 0.006 + m.slump * 0.5;
    o.headY = (Math.sin(t * 0.55) * 0.1 + Math.sin(t * 0.21 + 1) * 0.08) * m.look + look.x * 0.35 * m.look;
    o.headZ = Math.sin(t * 0.9) * 0.03;
    o.headX = Math.sin(t * 1.3) * 0.02 + m.slump * 2.2 - look.y * 0.18 * m.look;
    o.tilt = Math.sin(t * (this.mood === 'joyful' ? 2.6 : 1.1)) * m.sway;
    o.rootY = Math.abs(Math.sin(t * 5.2)) * m.bounce;

    if (this.mood === 'joyful') o.armL = o.armR = 0.55 + Math.sin(t * 5.2) * m.wave;
    else o.armL = o.armR = Math.sin(t * 2.4 * m.rate + 0.6) * 0.05 + breath * 0.03;
    // Holding the tummy.
    o.armL -= 0.3 * m.belly;
    o.armR -= 0.3 * m.belly;
    o.armLX = o.armRX = 0.55 * m.belly;

    o.tail = Math.sin(t * m.tailSpeed) * m.tail;
    o.earL = o.earR = m.droop * this.rest.droop;
    o.tap = 0;
    this.lids = m.lids;

    // An ear flicks now and then.
    this.twitch.timer -= dt;
    if (this.twitch.timer <= 0) {
      this.twitch.timer = (this.mood === 'joyful' ? 1.2 : 2.5) + Math.random() * 5;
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
    const g = this.gesture;
    const r = this.rest;

    // The whole pet (feet included) lifts off the ground when it jumps.
    this.root.position.set(
      this.home.x + p.rootX + g.rootX + Math.sin(this.time * 46) * g.shake,
      this.home.y + p.rootY + g.rootY + o.rootY,
      this.home.z + p.rootZ,
    );
    this.root.rotation.set(0, p.rootRotY + g.rootRotY, p.rootTiltZ + g.rootTiltZ + o.tilt);

    const squash = p.squash + o.squash + g.squash;
    const stretch = p.stretch + o.stretch + g.stretch;
    this.bodyPivot.scale.set(squash, stretch, squash);

    this.headPivot.position.y = r.neckY + p.headLift;
    this.headPivot.rotation.set(p.headX + o.headX + g.headX, p.headY + o.headY + g.headY, p.headZ + o.headZ + g.headZ);
    this.armL.rotation.set(-(p.armLX + o.armLX + g.armLX), 0, -(r.armTilt + p.armL + o.armL + g.armL));
    this.armR.rotation.set(-(p.armRX + o.armRX + g.armRX), 0, r.armTilt + p.armR + o.armR + g.armR);

    if (this.earL) this.earL.rotation.z = r.earL + p.earL + o.earL + g.earL;
    if (this.earR) this.earR.rotation.z = r.earR - p.earR - o.earR - g.earR;
    if (this.tail) this.tail.rotation.y = p.tail + o.tail + g.tail;

    // A tapping, thumping or stomping foot.
    if (this.footL) {
      this.footL.position.y = this.footBaseY + p.footL;
      this.footL.rotation.x = -p.footL * 2.5;
    }
    if (this.footR) {
      const lift = p.footR + o.tap + g.tap;
      this.footR.position.y = this.footBaseY + lift;
      this.footR.rotation.x = -lift * 2.5;
    }

    // Blink and droopy eyelids squash the open eye to a line.
    const blink = this.blink.t > 0 ? Math.sin((1 - this.blink.t / 0.16) * Math.PI) : 0;
    const open = clamp((1 - blink * 0.92) * (1 - this.lids * 0.55), 0.08, 1);
    for (const eye of this.eyes) eye.open.scale.y = open;
  }

  /** The face the pet wears when nothing else is going on. */
  moodFace() {
    switch (this.mood) {
      case 'joyful':
        // Happy eyes most of the time, with a look around in between.
        return Math.floor(this.time / 2.6) % 2 ? { eyes: 'open', mouth: 'open' } : { eyes: 'happy', mouth: 'open' };
      case 'hungry':
        return { eyes: 'sad', mouth: 'frown' };
      case 'bored':
        return { eyes: 'open', mouth: 'frown' };
      default:
        return { eyes: 'open', mouth: 'smile' };
    }
  }

  applyFace() {
    const idle = !this.busy && !this.minor;
    const base = idle ? this.moodFace() : { eyes: this.eyeMode, mouth: this.mouthMode };
    const eyes = base.eyes;
    // While "talking", alternate between a small o and a smile.
    const mouth = this.talking && eyes === 'open' ? (Math.floor(this.time * 7) % 2 ? 'oh' : 'smile') : base.mouth;

    for (const eye of this.eyes) {
      eye.open.visible = eyes === 'open' || eyes === 'sad';
      eye.happy.visible = eyes === 'happy';
      eye.closed.visible = eyes === 'closed';
      eye.brow.visible = eyes === 'sad';
    }
    if (!this.mouth) {
      if (this.faceHook) this.faceHook(mouth);
      return;
    }
    this.mouth.smile.visible = mouth === 'smile';
    this.mouth.frown.visible = mouth === 'frown';
    this.mouth.open.visible = mouth === 'open';
    this.mouth.oh.visible = mouth === 'oh';
    // Some pets (the chicken) change the face in their own way as well.
    if (this.faceHook) this.faceHook(mouth);
  }

  update(dt) {
    this.tw.update(dt);
    this.updateIdle(dt);

    if (!this.busy && !this.minor && !this.talking) {
      this.gestureTimer -= dt;
      if (this.gestureTimer <= 0) {
        const list = this.gestureList();
        this.startGesture(list[Math.floor(Math.random() * list.length)]).catch((err) => console.error(err));
      }
    }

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
