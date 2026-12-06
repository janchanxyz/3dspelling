// Cat: pointed ears, tabby stripes, whiskers and a long curling tail.

import * as THREE from 'three';
import { addTail, ball, buildBase, mat, mesh } from './parts.js';

export function buildCat() {
  const fur = mat(0xf7a04a);
  const cream = mat(0xfff3e2);
  const stripe = mat(0xdc7d2a);
  const pink = mat(0xf58aa0);
  const whisker = mat(0x8a5632, { roughness: 0.6 });

  const s = buildBase({
    fur,
    belly: cream,
    arms: { paw: cream },
    feet: { mat: cream },
    face: { eyeX: 0.4, eyeY: -0.02, eyeSize: 0.155, mouthY: -0.41, mouthLift: 0.05 },
  });

  // Pointed ears, tilted outwards.
  [-1, 1].forEach((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.58, 0.62, -0.02);
    pivot.rotation.z = -side * 0.32;
    const outer = mesh(new THREE.ConeGeometry(0.37, 0.72, 28), fur);
    outer.scale.z = 0.55;
    outer.position.y = 0.3;
    const inner = mesh(new THREE.ConeGeometry(0.22, 0.46, 24), pink, { cast: false });
    inner.scale.z = 0.4;
    inner.position.set(0, 0.22, 0.1);
    pivot.add(outer, inner);
    s.head.add(pivot);
    if (side < 0) s.earL = pivot;
    else s.earR = pivot;
  });
  s.rest.earL = 0.32;
  s.rest.earR = -0.32;
  s.rest.droop = 0.75;

  // Three tabby stripes on the forehead.
  for (const [x, y, len] of [[0, 0.68, 0.2], [-0.2, 0.64, 0.16], [0.2, 0.64, 0.16]]) {
    const mark = ball(1, stripe, [0.055, len, 0.03], { cast: false });
    s.surf.place(mark, x, y, -0.004);
    s.head.add(mark);
  }

  // Two soft muzzle pads, a pink nose and whiskers.
  [-1, 1].forEach((side) => {
    const pad = ball(0.17, cream, [1.1, 0.85, 0.7], { cast: false });
    pad.position.set(side * 0.13, -0.34, s.surf.z(0.13, -0.34) - 0.05);
    s.head.add(pad);

    [0.16, -0.1].forEach((tilt) => {
      const w = mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.5, 6), whisker, { cast: false });
      w.rotation.z = Math.PI / 2 + tilt;
      w.position.set(side * 0.72, -0.3 + tilt * 0.3, s.surf.z(0.5, -0.3) + 0.02);
      s.head.add(w);
    });
  });
  const nose = ball(0.062, pink, [1.3, 0.85, 0.7], { cast: false });
  nose.position.set(0, -0.22, s.surf.z(0, -0.22) + 0.03);
  s.head.add(nose);
  s.nose = nose;

  // Tail curls up beside the body so it is visible from the front.
  const base = [-0.25, 0.3, -0.5];
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  const curve = new THREE.CatmullRomCurve3([v(0, 0, 0), v(-0.55, 0.05, -0.1), v(-0.95, 0.45, 0.15), v(-1.1, 1.0, 0.45), v(-0.95, 1.3, 0.6)]);
  const tailShape = new THREE.Group();
  tailShape.add(mesh(new THREE.TubeGeometry(curve, 28, 0.105, 12, false), fur));
  const tip = ball(0.13, cream);
  tip.position.set(-0.95, 1.3, 0.6);
  tailShape.add(tip);
  addTail(s, fur, tailShape, base);

  s.species = 'cat';
  s.rest.top = 1.35;
  return s;
}
