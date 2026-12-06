// Rabbit: long upright ears, pink nose, buck teeth and a fluffy tail.
//
// The teeth are part of the mouth, not a separate piece under it: the mouth
// is a small dark half-moon and the two teeth hang from its top edge, so they
// stay inside the mouth in every expression.

import * as THREE from 'three';
import { addTail, ball, buildBase, mat, mesh } from './parts.js';

const MOUTH_LINE = mat(0x5a2a33, { roughness: 0.6 });
const CAVITY = mat(0x7a2a3a, { roughness: 0.7 });
const TONGUE = mat(0xff8fa3, { roughness: 0.7 });
const TOOTH = mat(0xffffff, { roughness: 0.4 });

/**
 * A half-moon mouth (flat top, round bottom) with two buck teeth under the
 * top edge. `frown` flips it so the round side is up.
 */
function bunnyMouth({ width, depth, frown = false, tongue = false }) {
  const g = new THREE.Group();

  // Lower half of a sphere: flat edge at y = 0, round at the bottom.
  const cavity = mesh(new THREE.SphereGeometry(width, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), CAVITY, { cast: false });
  cavity.scale.set(1, depth / width, 0.3);
  if (frown) cavity.rotation.z = Math.PI;
  g.add(cavity);

  if (tongue) {
    const t = ball(0.055, TONGUE, [1.1, 0.7, 0.5], { cast: false });
    t.position.set(0, -depth * 0.7, 0.03);
    g.add(t);
  }

  // Teeth hang from the top edge and sit just in front of the dark cavity.
  // In the frown the top edge is a curve, so they start a little lower to
  // stay inside the dark shape.
  const top = frown ? depth - 0.022 : 0;
  const toothW = width * 0.34;
  const toothH = depth * (frown ? 0.5 : 0.6);
  [-1, 1].forEach((side) => {
    const tooth = mesh(new THREE.BoxGeometry(toothW, toothH, 0.03), TOOTH, { cast: false });
    tooth.position.set(side * (toothW / 2 + 0.004), top - toothH / 2 + 0.006, 0.02);
    g.add(tooth);
  });
  return g;
}

export function buildRabbit() {
  const fur = mat(0xfffaf2);
  const tummy = mat(0xffe9ee);
  const pink = mat(0xf9b9cb);
  const noseMat = mat(0xf08aa5, { roughness: 0.6 });

  const s = buildBase({
    fur,
    belly: tummy,
    bodyR: 0.66,
    bodyScale: [1, 1.05, 0.92],
    bodyY: 0.7,
    bellyR: 0.5,
    bellyZ: 0.38,
    feet: { r: 0.27, scale: [1, 0.6, 1.6], x: 0.33, y: 0.13, z: 0.22 },
    face: { eyeX: 0.4, eyeY: -0.02, eyeSize: 0.15, cheekX: 0.64, cheekY: -0.31, cheekSize: 0.15, mouthY: -0.36, mouthScale: 0.9 },
  });

  // Long ears on pivots at their base, so they can flop down.
  [-1, 1].forEach((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.36, 0.8, -0.04);
    pivot.rotation.z = -side * 0.13;
    const ear = ball(0.2, fur, [0.95, 3.1, 0.6]);
    ear.position.y = 0.6;
    const inner = ball(0.115, pink, [0.9, 3.6, 0.4], { cast: false });
    inner.position.set(0, 0.6, 0.075);
    pivot.add(ear, inner);
    s.head.add(pivot);
    if (side < 0) s.earL = pivot;
    else s.earR = pivot;
  });
  s.rest.earL = 0.13;
  s.rest.earR = -0.13;
  s.rest.droop = 1.35;

  const nose = ball(0.065, noseMat, [1.3, 0.85, 0.7], { cast: false });
  nose.position.set(0, -0.2, s.surf.z(0, -0.2) + 0.03);
  s.head.add(nose);
  s.nose = nose;

  // A short line from the nose down to the mouth, as rabbits are drawn.
  const line = mesh(new THREE.CapsuleGeometry(0.011, 0.1, 4, 8), MOUTH_LINE, { cast: false });
  s.surf.place(line, 0, -0.285, 0.004);
  s.head.add(line);

  // Swap the generic mouth shapes for rabbit ones that include the teeth.
  const { mouth } = s;
  const swap = (key, replacement) => {
    mouth.group.remove(mouth[key]);
    mouth[key] = replacement;
    mouth.group.add(replacement);
  };
  swap('smile', bunnyMouth({ width: 0.12, depth: 0.1 }));
  swap('frown', bunnyMouth({ width: 0.12, depth: 0.09, frown: true }));
  swap('open', bunnyMouth({ width: 0.15, depth: 0.135, tongue: true }));
  swap('oh', bunnyMouth({ width: 0.08, depth: 0.068 }));

  addTail(s, fur, ball(0.23, fur), [0, 0.4, -0.62]);

  s.species = 'rabbit';
  s.rest.top = 2.15;
  return s;
}
