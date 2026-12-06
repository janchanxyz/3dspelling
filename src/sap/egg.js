// The egg a player picks on the title screen. It wobbles, then cracks open
// into a top and a bottom shell that fly apart.

import * as THREE from 'three';
import { Tweens, ease } from './tween.js';
import { sfx } from './sfx.js';
import { mesh } from './pets/parts.js';
import { Batch } from './batch.js';

const R = 0.8;
const TALL = 1.2;
const TAPER = 0.17;

function eggPoint(theta, phi) {
  const t = Math.cos(theta);
  const w = 1 - TAPER * t;
  return new THREE.Vector3(R * w * Math.sin(theta) * Math.cos(phi), R * TALL * t, R * w * Math.sin(theta) * Math.sin(phi));
}

function eggNormal(theta, phi) {
  const t = Math.cos(theta);
  const w = 1 - TAPER * t;
  return new THREE.Vector3(Math.sin(theta) * Math.cos(phi) / w, t / TALL, Math.sin(theta) * Math.sin(phi) / w).normalize();
}

/** Reshapes a unit sphere into an egg (narrower at the top). */
function eggGeometry(thetaStart, thetaLength) {
  const geo = new THREE.SphereGeometry(R, 32, 14, 0, Math.PI * 2, thetaStart, thetaLength);
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const theta = Math.acos(THREE.MathUtils.clamp(v.y / R, -1, 1));
    const phi = Math.atan2(v.z, v.x);
    const p = eggPoint(theta, phi);
    pos.setXYZ(i, p.x, p.y, p.z);
    n.copy(eggNormal(theta, phi));
    nor.setXYZ(i, n.x, n.y, n.z);
  }
  return geo;
}

export class Egg {
  constructor({ base, spot }, parent, phase = 0) {
    this.tw = new Tweens();
    this.parent = parent;
    this.group = new THREE.Group();
    this.time = phase;
    this.hatching = false;
    this.size = 1;

    const shell = new THREE.MeshStandardMaterial({ color: base, roughness: 0.55, side: THREE.DoubleSide });
    const spotMat = new THREE.MeshStandardMaterial({ color: spot, roughness: 0.6 });
    // Each half is built from a shell plus spots, then merged into one mesh
    // per material.
    const topParts = new THREE.Group();
    const bottomParts = new THREE.Group();
    topParts.add(mesh(eggGeometry(0, Math.PI / 2), shell));
    bottomParts.add(mesh(eggGeometry(Math.PI / 2, Math.PI / 2), shell));

    // Coloured spots, mostly on the side facing the player.
    const spots = [
      [0.32, 0.38, 0.2],
      [0.55, 0.75, 0.15],
      [0.42, 1.25, 0.17],
      [0.62, 1.6, 0.2],
      [0.78, 0.55, 0.14],
      [0.8, 1.15, 0.16],
      [1.12, 0.3, 0.18],
      [1.12, 0.85, 0.15],
      [1.08, 1.4, 0.19],
      [0.5, 2.4, 0.16],
      [1.0, 2.6, 0.15],
    ];
    const zAxis = new THREE.Vector3(0, 0, 1);
    for (const [theta, phi, size] of spots) {
      const s = mesh(new THREE.SphereGeometry(size, 12, 8), spotMat, { cast: false });
      s.scale.set(1, 1, 0.22);
      s.position.copy(eggPoint(theta * Math.PI, phi * Math.PI)).multiplyScalar(0.995);
      s.quaternion.setFromUnitVectors(zAxis, eggNormal(theta * Math.PI, phi * Math.PI));
      (theta < 0.5 ? topParts : bottomParts).add(s);
    }
    this.top = new THREE.Group();
    this.bottom = new THREE.Group();
    new Batch().absorb(topParts).build(this.top);
    new Batch().absorb(bottomParts).build(this.bottom);
    this.group.add(this.top, this.bottom);

    parent.add(this.group);
  }

  place(x, z) {
    this.group.position.set(x, R * TALL, z);
  }

  setSize(size) {
    this.size = size;
    this.group.scale.setScalar(size);
  }

  update(dt) {
    this.tw.update(dt);
    if (this.hatching) return;
    this.time += dt;
    // A gentle rock so the eggs look alive.
    this.group.rotation.z = Math.sin(this.time * 1.6) * 0.06;
    this.group.position.y = R * TALL + Math.abs(Math.sin(this.time * 1.6)) * 0.04;
  }

  /** Slides the egg to a new x position. */
  slideTo(x, duration = 0.5) {
    const from = this.group.position.x;
    return this.tw.run(duration, (k) => {
      this.group.position.x = from + (x - from) * k;
    }, ease.inOutQuad);
  }

  /** Shrinks away (used for the eggs that were not chosen). */
  vanish() {
    this.hatching = true;
    this.group.rotation.z = 0;
    const scale = this.group.scale.x;
    return this.tw.run(0.35, (k) => {
      this.group.scale.setScalar(Math.max(0.001, scale * (1 - k)));
    }, ease.inQuad).then(() => {
      this.group.visible = false;
    });
  }

  /** Wobbles, hops and cracks open. Resolves when the shell is gone. */
  async hatch() {
    this.hatching = true;
    const tw = this.tw;
    const baseY = R * TALL;

    for (let i = 0; i < 6; i++) {
      const amp = 0.09 + i * 0.04;
      if (i === 2 || i === 4) sfx.crack();
      // eslint-disable-next-line no-await-in-loop
      await tw.run(0.11, (k) => {
        this.group.rotation.z = amp * Math.sin(k * Math.PI) * (i % 2 ? -1 : 1);
      }, ease.linear);
    }
    this.group.rotation.z = 0;

    sfx.crack();
    await tw.run(0.2, (k) => {
      this.group.position.y = baseY + Math.sin(k * Math.PI) * 0.4;
      this.group.scale.setScalar(this.size * (1 + Math.sin(k * Math.PI) * 0.08));
    }, ease.linear);

    sfx.hatch();
    await Promise.all([
      tw.run(0.75, (k) => {
        this.top.position.set(0, 1.1 * Math.sin(k * Math.PI * 0.85) + 0.3 * k, -1.9 * k);
        this.top.rotation.x = -2.8 * k;
        this.top.scale.setScalar(1 - 0.7 * k);
      }, ease.outQuad),
      tw.run(0.55, (k) => {
        this.bottom.rotation.x = 1.3 * k;
        this.bottom.position.z = 1.0 * k;
        this.bottom.scale.setScalar(1 - 0.9 * k);
      }, ease.inQuad),
    ]);
    this.group.visible = false;
  }
}
