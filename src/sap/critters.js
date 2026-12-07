// Hidden animals that sometimes jump out of the trees and bushes when the
// player taps them: a fox, a squirrel and a few kinds of bird. Whether one
// appears at all, and which one it is, is random every time.

import * as THREE from 'three';
import { Tweens, ease } from './tween.js';
import { sfx } from './sfx.js';
import { mat, mesh, ball } from './pets/parts.js';

// How often a tap on a tree or bush brings an animal out.
const CHANCE = 0.45;
// Seconds before the same tree or bush can bring out another, and before any
// tap at all can.
const SPOT_COOLDOWN = 2.5;
const GLOBAL_COOLDOWN = 0.8;
const MAX_ACTIVE = 3;
// Ground animals keep this far from the middle, where the pet and eggs stand.
const MIDDLE = new THREE.Vector3(0, 0, 0.3);
const CLEAR = 1.75;

// [kind, how likely]
const KINDS = [
  ['fox', 2],
  ['squirrel', 3],
  ['bluebird', 2],
  ['robin', 2],
  ['canary', 2],
  ['owl', 1],
];

const BIRDS = {
  bluebird: { r: 0.16, back: 0x4dabf7, belly: 0xeaf6ff, beak: 0xffb347, flap: 26, speed: 2.7, wobble: 0.2, voice: 'chirp' },
  robin: { r: 0.18, back: 0x8d6e5a, belly: 0xff7043, beak: 0x5a4636, flap: 22, speed: 2.5, wobble: 0.13, voice: 'warble' },
  canary: { r: 0.15, back: 0xffd43b, belly: 0xfff3bf, beak: 0xff922b, flap: 30, speed: 2.3, wobble: 0.32, voice: 'trill' },
  owl: { r: 0.25, back: 0x9c7a5b, belly: 0xead9c2, beak: 0xe0a458, flap: 11, speed: 1.9, wobble: 0.04, voice: 'hoot' },
};

const darkMat = mat(0x2a1f2d, { roughness: 0.15 });
const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
const SHARED = new Set([darkMat, glintMat]);

function addEyes(parent, x, y, z, size) {
  for (const side of [-1, 1]) {
    const eye = ball(size, darkMat, [1, 1.15, 0.6], { cast: false, seg: [12, 8] });
    eye.position.set(side * x, y, z);
    const glint = ball(size * 0.36, glintMat, [1, 1, 0.5], { cast: false, seg: [8, 6] });
    glint.position.set(side * x - size * 0.3, y + size * 0.4, z + size * 0.55);
    parent.add(eye, glint);
  }
}

/** All animals face +z (towards the player) and stand on y = 0. */
function buildFox() {
  const fur = mat(0xf28c38);
  const cream = mat(0xfff1dc);
  const sock = mat(0x4a2f27);
  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  const body = new THREE.Group();
  root.add(body);

  const torso = ball(0.2, fur, [1, 0.92, 1.75], { seg: [20, 14] });
  torso.position.y = 0.34;
  const chest = ball(0.15, cream, [0.85, 0.8, 1.1], { seg: [16, 12] });
  chest.position.set(0, 0.27, 0.17);
  body.add(torso, chest);

  const head = new THREE.Group();
  head.position.set(0, 0.53, 0.37);
  head.add(ball(0.19, fur, [1.08, 0.95, 1], { seg: [20, 14] }));
  const snout = ball(0.1, cream, [0.95, 0.75, 1.25], { seg: [14, 10] });
  snout.position.set(0, -0.06, 0.16);
  const nose = ball(0.032, sock, [1, 0.8, 0.8], { cast: false, seg: [10, 8] });
  nose.position.set(0, -0.035, 0.285);
  head.add(snout, nose);
  addEyes(head, 0.085, 0.035, 0.165, 0.032);
  const ears = [-1, 1].map((side) => {
    const ear = mesh(new THREE.ConeGeometry(0.085, 0.2, 12), fur);
    ear.position.set(side * 0.115, 0.2, -0.01);
    ear.rotation.z = -side * 0.22;
    const inner = mesh(new THREE.ConeGeometry(0.05, 0.13, 10), sock, { cast: false });
    inner.position.set(0, -0.015, 0.035);
    ear.add(inner);
    head.add(ear);
    return ear;
  });
  body.add(head);

  const tail = new THREE.Group();
  tail.position.set(0, 0.38, -0.3);
  const brush = ball(0.13, fur, [0.95, 0.95, 2.1], { seg: [16, 12] });
  brush.position.set(0, 0.05, -0.22);
  const tip = ball(0.095, cream, [1, 1, 1.2], { seg: [12, 10] });
  tip.position.set(0, 0.07, -0.47);
  tail.add(brush, tip);
  tail.rotation.x = 0.35;
  body.add(tail);

  const legs = [[-0.1, 0.2], [0.1, 0.2], [-0.1, -0.2], [0.1, -0.2]].map(([x, z]) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.25, z);
    const leg = ball(0.055, sock, [1, 2.3, 1], { seg: [10, 8] });
    leg.position.y = -0.13;
    pivot.add(leg);
    body.add(pivot);
    return pivot;
  });

  return { kind: 'fox', size: 0.8, root, body, head, tail, legs, ears, mode: 'idle', phase: Math.random() * 6, gait: 0, sit: 0 };
}

function buildSquirrel() {
  const fur = mat(0xc9743a);
  const cream = mat(0xffe8c9);
  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  const body = new THREE.Group();
  root.add(body);

  const torso = ball(0.14, fur, [0.95, 1.2, 1.15], { seg: [18, 12] });
  torso.position.y = 0.21;
  const tummy = ball(0.105, cream, [0.85, 1.05, 0.7], { seg: [14, 10] });
  tummy.position.set(0, 0.19, 0.085);
  body.add(torso, tummy);
  for (const side of [-1, 1]) {
    const paw = ball(0.035, fur, [1, 1, 1.2], { seg: [10, 8] });
    paw.position.set(side * 0.075, 0.2, 0.13);
    const foot = ball(0.05, fur, [0.9, 0.5, 1.5], { seg: [10, 8] });
    foot.position.set(side * 0.09, 0.035, 0.05);
    body.add(paw, foot);
  }

  const head = new THREE.Group();
  head.position.set(0, 0.4, 0.08);
  head.add(ball(0.125, fur, [1.05, 1, 1.05], { seg: [18, 12] }));
  const cheeks = ball(0.085, cream, [1.25, 0.7, 0.9], { seg: [14, 10] });
  cheeks.position.set(0, -0.045, 0.07);
  const nose = ball(0.022, darkMat, [1, 0.8, 0.8], { cast: false, seg: [8, 6] });
  nose.position.set(0, -0.02, 0.16);
  head.add(cheeks, nose);
  addEyes(head, 0.062, 0.025, 0.108, 0.026);
  for (const side of [-1, 1]) {
    const ear = mesh(new THREE.ConeGeometry(0.045, 0.13, 10), fur);
    ear.position.set(side * 0.078, 0.125, -0.01);
    ear.rotation.z = -side * 0.2;
    const tuft = mesh(new THREE.ConeGeometry(0.02, 0.07, 6), cream, { cast: false });
    tuft.position.y = 0.08;
    ear.add(tuft);
    head.add(ear);
  }
  body.add(head);

  // A big bushy tail that curls up over the back.
  const tail = new THREE.Group();
  tail.position.set(0, 0.12, -0.12);
  const plume = ball(0.115, fur, [0.9, 2.3, 1], { seg: [16, 12] });
  plume.position.set(0, 0.24, -0.05);
  const curl = ball(0.105, fur, [1, 1, 1.1], { seg: [14, 10] });
  curl.position.set(0, 0.5, 0.04);
  const curlTip = ball(0.07, cream, [1, 1, 1], { seg: [12, 8] });
  curlTip.position.set(0, 0.52, 0.12);
  tail.add(plume, curl, curlTip);
  tail.rotation.x = -0.25;
  body.add(tail);

  return { kind: 'squirrel', size: 1, root, body, head, tail, mode: 'idle', phase: Math.random() * 6, gait: 0, sit: 0 };
}

function buildBird(kind) {
  const cfg = BIRDS[kind];
  if (!cfg) return null;
  const back = mat(cfg.back);
  const belly = mat(cfg.belly);
  const beakMat = mat(cfg.beak);
  const r = cfg.r;
  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  const body = new THREE.Group();
  root.add(body);

  const torso = ball(r, back, [1, 0.95, 1.25], { seg: [18, 12] });
  const tummy = ball(r * 0.82, belly, [0.92, 0.86, 0.95], { seg: [14, 10] });
  tummy.position.set(0, -r * 0.28, r * 0.32);
  body.add(torso, tummy);

  const head = new THREE.Group();
  head.position.set(0, r * 0.72, r * 0.85);
  head.add(ball(r * 0.78, back, [1, 1, 1], { seg: [18, 12] }));
  const owl = kind === 'owl';
  const beak = mesh(new THREE.ConeGeometry(r * (owl ? 0.15 : 0.2), r * (owl ? 0.36 : 0.5), 10), beakMat, { cast: false });
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, -r * (owl ? 0.12 : 0.06), r * (owl ? 0.92 : 0.98));
  head.add(beak);
  if (owl) {
    // A pale face disc, big round eyes and ear tufts.
    const disc = ball(r * 0.6, belly, [1.4, 1.05, 0.4], { cast: false, seg: [14, 10] });
    disc.position.set(0, r * 0.02, r * 0.62);
    head.add(disc);
    const iris = mat(0xffd43b, { roughness: 0.3 });
    for (const side of [-1, 1]) {
      const eye = ball(r * 0.24, iris, [1, 1, 0.5], { cast: false, seg: [12, 8] });
      eye.position.set(side * r * 0.3, r * 0.08, r * 0.8);
      const pupil = ball(r * 0.13, darkMat, [1, 1, 0.5], { cast: false, seg: [10, 8] });
      pupil.position.set(side * r * 0.3, r * 0.08, r * 0.9);
      const tuft = mesh(new THREE.ConeGeometry(r * 0.2, r * 0.42, 8), back);
      tuft.position.set(side * r * 0.5, r * 0.72, -r * 0.05);
      tuft.rotation.z = -side * 0.35;
      head.add(eye, pupil, tuft);
    }
  } else {
    // A bird's eyes sit on the sides of its head, so they show in flight.
    for (const side of [-1, 1]) {
      const eye = ball(r * 0.16, darkMat, [0.55, 1.15, 1], { cast: false, seg: [12, 8] });
      eye.position.set(side * r * 0.6, r * 0.12, r * 0.42);
      const glint = ball(r * 0.06, glintMat, [0.5, 1, 1], { cast: false, seg: [8, 6] });
      glint.position.set(side * r * 0.68, r * 0.19, r * 0.47);
      head.add(eye, glint);
    }
  }
  body.add(head);

  // Wings hang from shoulder pivots so they can flap.
  const wings = [-1, 1].map((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * r * 0.7, r * 0.25, -r * 0.05);
    const wing = ball(r * 0.8, back, [1.35, 0.16, 0.95], { seg: [12, 8] });
    wing.position.set(side * r * 0.85, 0, -r * 0.1);
    pivot.add(wing);
    body.add(pivot);
    return pivot;
  });

  const tail = ball(r * 0.5, back, [0.9, 0.16, 1.5], { seg: [10, 8] });
  tail.position.set(0, r * 0.05, -r * 1.4);
  body.add(tail);

  return { kind, size: 1, root, body, head, wings, cfg, mode: 'fly', phase: Math.random() * 6, gait: 0, sit: 0 };
}

export class Critters {
  constructor(stage, particles) {
    this.stage = stage;
    this.parent = stage.world; // the island group, which bobs gently
    this.particles = particles;
    this.tw = new Tweens();
    this.active = new Set();
    this.lastSpot = new Map();
    this.lastAny = -100;
    this.lastKind = null;
    this.time = 0;
    this.spawned = 0;
  }

  update(dt) {
    this.time += dt;
    this.tw.update(dt);
    for (const c of this.active) this.animate(c, dt);
  }

  /**
   * A tap on a tree or bush. It always rustles; now and then a random animal
   * jumps out. Returns the kind that appeared, or null.
   */
  tap(spot, random = Math.random) {
    if (!spot) return null;
    this.rustle(spot);
    const now = this.time;
    if (now - this.lastAny < GLOBAL_COOLDOWN) return null;
    if (now - (this.lastSpot.get(spot) ?? -100) < SPOT_COOLDOWN) return null;
    if (this.active.size >= MAX_ACTIVE) return null;
    if (random() >= CHANCE) return null;
    this.lastAny = now;
    this.lastSpot.set(spot, now);
    const kind = this.pickKind(random);
    this.lastKind = kind;
    this.spawn(kind, spot, random);
    return kind;
  }

  pickKind(random) {
    const total = KINDS.reduce((sum, [, weight]) => sum + weight, 0);
    let kind = KINDS[0][0];
    // Re-roll once if it is the same as last time, so new animals keep turning up.
    for (let attempt = 0; attempt < 2; attempt++) {
      let roll = random() * total;
      for (const [id, weight] of KINDS) {
        roll -= weight;
        if (roll < 0) {
          kind = id;
          break;
        }
      }
      if (kind !== this.lastKind) break;
    }
    return kind;
  }

  /** Makes a tree or bush shed a few leaves, with a rustle. */
  rustle(spot) {
    const centre = this.parent.localToWorld(new THREE.Vector3(spot.x, spot.kind === 'tree' ? 1.65 * spot.s : 0.3 * spot.s, spot.z));
    this.particles.emit('leaf', centre, { count: spot.kind === 'tree' ? 6 : 5, spread: spot.s * 0.45, speed: 0.9, sideways: 0.9, size: 0.26, life: 1.3 });
    sfx.rustle();
  }

  /** Brings one animal out of a tree or bush, whatever the dice said. */
  spawn(kind, spot, random = Math.random) {
    const c = kind === 'fox' ? buildFox() : kind === 'squirrel' ? buildSquirrel() : buildBird(kind);
    if (!c) return;
    c.root.visible = false;
    this.parent.add(c.root);
    this.active.add(c);
    this.spawned++;
    const script = c.wings ? this.runBird(c, spot, random) : c.kind === 'fox' ? this.runFox(c, spot, random) : this.runSquirrel(c, spot, random);
    script.catch((err) => console.error(err)).finally(() => this.remove(c));
  }

  remove(c) {
    this.active.delete(c);
    this.parent.remove(c.root);
    c.root.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.dispose();
      if (!SHARED.has(o.material)) o.material.dispose();
    });
  }

  // ---- places --------------------------------------------------------------

  /** Where an animal hides inside a tree or bush. */
  hidePoint(spot, kind) {
    if (spot.kind !== 'tree') return new THREE.Vector3(spot.x, kind === 'bird' ? 0.3 * spot.s : 0.1, spot.z);
    if (kind === 'fox') return new THREE.Vector3(spot.x, 0, spot.z + 0.1 * spot.s); // behind the trunk
    return new THREE.Vector3(spot.x, 1.35 * spot.s, spot.z); // in the leaves
  }

  /** The way out: towards the middle of the island and a little towards the player. */
  outOf(spot) {
    return new THREE.Vector3(-spot.x * 0.8, 0, 0.7 - spot.z * 0.12).normalize();
  }

  /** A point on the ground a little way out from a tree or bush. */
  frontOf(spot, dist) {
    const out = this.outOf(spot);
    return new THREE.Vector3(spot.x + out.x * dist, 0, spot.z + out.z * dist);
  }

  /** The bush a ground animal runs to. From the front of the island it is a long way round, so it goes back in. */
  exitFor(spot, random) {
    if (spot.kind === 'bush' && (spot.z > 0 || random() < 0.35)) return spot;
    const others = this.stage.hideSpots.filter((s) => s.kind === 'bush' && s !== spot);
    return others.length ? others[Math.floor(random() * others.length)] : spot;
  }

  /** A route between two places on the ground that keeps clear of the middle. */
  route(from, to) {
    const a = from.clone().setY(0);
    const b = to.clone().setY(0);
    const ab = b.clone().sub(a);
    const length = ab.length();
    if (length < 1e-3) return [a, b];
    const t = THREE.MathUtils.clamp(MIDDLE.clone().sub(a).dot(ab) / (length * length), 0, 1);
    const away = a.clone().addScaledVector(ab, t).sub(MIDDLE).setY(0);
    const distance = away.length();
    if (distance >= CLEAR) return [a, b];
    if (distance < 1e-3) away.set(1, 0, 0);
    else away.divideScalar(distance);
    return [a, MIDDLE.clone().addScaledVector(away, CLEAR + 0.25), b];
  }

  inView(position) {
    const p = this.stage.project(this.parent.localToWorld(position.clone()));
    const margin = 70;
    return p.x > -margin && p.x < this.stage.width + margin && p.y > -margin && p.y < this.stage.height + margin;
  }

  // ---- movement ------------------------------------------------------------

  face(root, dx, dz) {
    if (Math.hypot(dx, dz) > 1e-4) root.rotation.y = Math.atan2(dx, dz);
  }

  /** A jump from one place to another, growing or shrinking on the way. */
  async leap(c, from, to, { height, time, scaleFrom = 1, scaleTo = 1 }) {
    const { root, body } = c;
    this.face(root, to.x - from.x, to.z - from.z);
    await this.tw.run(time, (k) => {
      root.position.lerpVectors(from, to, k);
      root.position.y += Math.sin(k * Math.PI) * height;
      root.rotation.x = -Math.cos(k * Math.PI) * 0.5; // nose up, then down
      root.scale.setScalar(c.size * (scaleFrom + (scaleTo - scaleFrom) * k));
      body.scale.set(1, 1 + Math.sin(k * Math.PI) * 0.1, 1);
    }, ease.linear);
    root.rotation.x = 0;
    root.scale.setScalar(c.size * scaleTo);
    body.scale.set(1, 1, 1);
  }

  /** A soft landing: squash down, then spring back. */
  async squash(c, amount, time) {
    const { body } = c;
    await this.tw.run(time, (k) => {
      const wide = 1 + (1 - amount) * 0.5 * k;
      body.scale.set(wide, amount + (1 - amount) * k, wide);
    }, ease.outQuad);
    await this.tw.run(0.12, (k) => {
      const wide = 1 + (1 - amount) * 0.5 * (1 - k);
      body.scale.set(wide, 1 - (1 - amount) * 0.3 * k, wide);
    }, ease.outQuad);
    body.scale.set(1, 1, 1);
  }

  /** Runs along a list of points on the ground. */
  async travel(c, points, speed) {
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      const length = a.distanceTo(b);
      if (length < 0.05) continue;
      this.face(c.root, b.x - a.x, b.z - a.z);
      await this.tw.run(length / speed, (k) => c.root.position.lerpVectors(a, b, k), ease.linear);
    }
  }

  // ---- the animals ---------------------------------------------------------

  async runFox(c, spot, random) {
    const { root } = c;
    const from = this.hidePoint(spot, 'fox');
    const to = this.frontOf(spot, 1.05 + random() * 0.3);
    root.position.copy(from);
    root.scale.setScalar(c.size * 0.4);
    root.visible = true;
    await this.tw.wait(0.2 + random() * 0.25); // the rustle comes first
    sfx.yip();
    await this.leap(c, from, to, { height: 0.7, time: 0.5, scaleFrom: 0.4, scaleTo: 1 });
    sfx.land();
    await this.squash(c, 0.72, 0.1);
    await this.tw.wait(0.55 + random() * 0.4); // a moment to look around
    const target = this.exitFor(spot, random);
    const entry = this.frontOf(target, 0.8);
    c.mode = 'trot';
    await this.travel(c, this.route(to, entry), 2.3 + random() * 0.5);
    c.mode = 'idle';
    await this.leap(c, entry, this.hidePoint(target, 'fox'), { height: 0.4, time: 0.34, scaleFrom: 1, scaleTo: 0.45 });
    this.rustle(target);
  }

  async runSquirrel(c, spot, random) {
    const { root, head } = c;
    const from = this.hidePoint(spot, 'squirrel');
    const to = this.frontOf(spot, 0.8 + random() * 0.3);
    root.position.copy(from);
    root.scale.setScalar(c.size * 0.4);
    root.visible = true;
    await this.tw.wait(0.15 + random() * 0.25);
    sfx.squeak();
    await this.leap(c, from, to, { height: 0.5, time: 0.45, scaleFrom: 0.4, scaleTo: 1 });
    sfx.land();
    await this.squash(c, 0.7, 0.09);
    // Sits up and looks from side to side.
    await this.tw.run(0.18, (k) => (c.sit = -0.6 * k), ease.outQuad);
    head.rotation.y = 0.5;
    await this.tw.wait(0.25);
    head.rotation.y = -0.5;
    await this.tw.wait(0.25);
    head.rotation.y = 0;
    await this.tw.run(0.15, (k) => (c.sit = -0.6 * (1 - k)));

    if (random() < 0.5) {
      // Up a tree trunk and into the leaves.
      const trees = this.stage.hideSpots.filter((s) => s.kind === 'tree');
      const tree = spot.kind === 'tree' && random() < 0.6 ? spot : trees[Math.floor(random() * trees.length)];
      const base = new THREE.Vector3(tree.x, 0, tree.z + 0.27 * tree.s);
      c.mode = 'scurry';
      await this.travel(c, this.route(to, base), 2.8 + random() * 0.6);
      c.mode = 'idle';
      root.rotation.y = 0; // back to the trunk, facing the player
      await this.tw.run(0.12, (k) => (root.rotation.x = (-Math.PI / 2) * k));
      const top = new THREE.Vector3(tree.x, 1.3 * tree.s, tree.z + 0.25 * tree.s);
      await this.tw.run(0.42, (k) => {
        root.position.lerpVectors(base, top, k);
        root.scale.setScalar(c.size * (1 - 0.5 * k));
      }, ease.inQuad);
      this.rustle(tree);
    } else {
      // A dash across the grass and into a bush.
      const target = this.exitFor(spot, random);
      const entry = this.frontOf(target, 0.65);
      c.mode = 'scurry';
      await this.travel(c, this.route(to, entry), 2.8 + random() * 0.6);
      c.mode = 'idle';
      await this.leap(c, entry, this.hidePoint(target, 'squirrel'), { height: 0.35, time: 0.3, scaleFrom: 1, scaleTo: 0.45 });
      this.rustle(target);
    }
  }

  async runBird(c, spot, random) {
    const { root } = c;
    const from = this.hidePoint(spot, 'bird');
    root.position.copy(from);
    root.scale.setScalar(c.size * 0.4);
    root.visible = true;
    await this.tw.wait(0.12 + random() * 0.2);
    sfx.chirp(c.cfg.voice);
    // Mostly across the island and gently up, so it stays in view against the sky.
    const side = Math.sign(spot.x) || 1;
    const inward = random() < 0.8 ? -side : side;
    const away = new THREE.Vector3(inward * (0.8 + random() * 0.6), 0.5 + random() * 0.4, -0.15 + random() * 0.4)
      .normalize()
      .multiplyScalar(c.cfg.speed);
    // The owl first rises out of the leaves facing the player, then turns and flies off.
    const owl = c.kind === 'owl';
    const rise = new THREE.Vector3(0, 1, 0.12).multiplyScalar(c.cfg.speed * 0.55);
    let t = 0;
    const step = (dt) => {
      t += dt;
      const turn = owl ? THREE.MathUtils.smoothstep(t, 1.0, 1.5) : 1;
      const velocity = rise.clone().lerp(away, turn);
      root.position.addScaledVector(velocity, dt);
      root.position.y += Math.sin(t * 7) * c.cfg.wobble * Math.min(t, 1) * dt * 7;
      root.scale.setScalar(c.size * (0.4 + 0.6 * Math.min(t / 0.35, 1)));
      const heading = Math.atan2(velocity.x, velocity.z);
      root.rotation.y = heading;
      root.rotation.x = -0.2 - 0.25 * (1 - Math.min(t / 1.2, 1)); // nose up at first, then level
    };
    step(0);
    while (this.inView(root.position) && t < 7) await this.tw.run(0.1, () => step(0.1), ease.linear);
  }

  /** The small repeating movements: wings, legs, tails. */
  animate(c, dt) {
    c.phase += dt;
    if (c.wings) {
      const up = 0.25 + Math.sin(c.phase * c.cfg.flap) * 0.95;
      c.wings[0].rotation.z = -up;
      c.wings[1].rotation.z = up;
      return;
    }
    if (c.kind === 'fox') {
      const trotting = c.mode === 'trot';
      if (trotting) c.gait += dt * 17;
      const swing = trotting ? Math.sin(c.gait) * 0.75 : 0;
      c.legs[0].rotation.x = swing;
      c.legs[3].rotation.x = swing;
      c.legs[1].rotation.x = -swing;
      c.legs[2].rotation.x = -swing;
      c.body.position.y = trotting ? Math.abs(Math.sin(c.gait)) * 0.03 : 0;
      c.tail.rotation.y = Math.sin(c.phase * (trotting ? 9 : 5)) * (trotting ? 0.3 : 0.5);
      const twitch = trotting ? 0 : Math.max(0, Math.sin(c.phase * 13) - 0.6) * 0.9;
      c.ears[0].rotation.x = twitch;
      c.ears[1].rotation.x = twitch;
      return;
    }
    // Squirrel
    const scurrying = c.mode === 'scurry';
    if (scurrying) c.gait += dt * 22;
    c.body.rotation.x = scurrying ? Math.sin(c.gait) * 0.22 : c.sit;
    c.body.position.y = scurrying ? Math.abs(Math.sin(c.gait)) * 0.05 : 0;
    c.tail.rotation.x = -0.25 + (scurrying ? Math.sin(c.gait + 1) * 0.3 : Math.sin(c.phase * 6) * 0.12);
  }
}
