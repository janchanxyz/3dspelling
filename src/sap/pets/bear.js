// Bear: round ears, a cream muzzle and a big dark nose.

import * as THREE from 'three';
import { addTail, ball, buildBase, mat } from './parts.js';

export function buildBear() {
  const fur = mat(0xb9824f);
  const cream = mat(0xf7e4c6);
  const inner = mat(0xe8b88a);
  const dark = mat(0x4a2d1c, { roughness: 0.45 });

  const s = buildBase({
    fur,
    belly: cream,
    face: { eyeX: 0.42, eyeY: 0.02, mouthY: -0.39, mouthLift: 0.11 },
  });

  // Round ears on pivots at their centre.
  [-1, 1].forEach((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.8, 0.64, -0.05);
    pivot.add(ball(0.33, fur, [1, 1, 0.62]));
    const inn = ball(0.2, inner, [1, 1, 0.5], { cast: false });
    inn.position.z = 0.13;
    pivot.add(inn);
    s.head.add(pivot);
    if (side < 0) s.earL = pivot;
    else s.earR = pivot;
  });
  s.rest.droop = 0.5;

  // Muzzle with the nose on top; the mouth sits on the muzzle's front.
  const muzzleZ = s.surf.z(0, -0.26) - 0.13;
  const muzzle = ball(0.36, cream, [1.2, 0.86, 0.72]);
  muzzle.position.set(0, -0.26, muzzleZ);
  s.head.add(muzzle);

  const nose = ball(0.1, dark, [1.35, 0.9, 0.8], { cast: false });
  nose.position.set(0, -0.17, muzzleZ + 0.25);
  s.head.add(nose);
  s.nose = nose;
  s.muzzle = muzzle;

  addTail(s, fur, ball(0.19, fur));

  s.species = 'bear';
  s.rest.top = 1.25;
  return s;
}
