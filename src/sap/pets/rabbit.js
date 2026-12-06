// Rabbit: long upright ears, pink nose, buck teeth and a fluffy tail.

import * as THREE from 'three';
import { addTail, ball, buildBase, mat, mesh } from './parts.js';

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
    face: { eyeX: 0.4, eyeY: -0.02, eyeSize: 0.15, cheekX: 0.64, cheekY: -0.31, cheekSize: 0.15, mouthY: -0.37, mouthScale: 0.9 },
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

  // Buck teeth: white on white fur needs a dark outline behind them.
  const teeth = new THREE.Group();
  s.surf.place(teeth, 0, -0.5, 0.005);
  const backing = mesh(new THREE.BoxGeometry(0.18, 0.125, 0.02), mat(0x5a2a33), { cast: false });
  teeth.add(backing);
  [-1, 1].forEach((side) => {
    const tooth = mesh(new THREE.BoxGeometry(0.068, 0.092, 0.03), mat(0xffffff, { roughness: 0.4 }), { cast: false });
    tooth.position.set(side * 0.038, -0.004, 0.012);
    teeth.add(tooth);
  });
  s.head.add(teeth);

  addTail(s, fur, ball(0.23, fur), [0, 0.4, -0.62]);

  s.rest.top = 2.15;
  return s;
}
