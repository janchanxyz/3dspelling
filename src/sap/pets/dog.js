// Dog: a golden retriever puppy with floppy darker ears, a big black nose
// and a red collar with a gold tag. The tail is swept out to one side, like
// the cat's, so it can be seen and tapped.

import * as THREE from 'three';
import { addTail, ball, buildBase, mat, mesh } from './parts.js';

export function buildDog() {
  const fur = mat(0xe8b04f);
  const earMat = mat(0xcf9238);
  const cream = mat(0xfff0cf);
  const dark = mat(0x2a1f2d, { roughness: 0.4 });
  const collar = mat(0xe8484a);
  const gold = mat(0xffd43b, { roughness: 0.4 });

  const s = buildBase({
    fur,
    belly: cream,
    arms: { paw: cream },
    feet: { mat: cream },
    face: { eyeX: 0.42, eyeY: 0.02, eyeSize: 0.155, mouthY: -0.4, mouthLift: 0.11 },
  });

  // Floppy ears: they hang from pivots at the top of the head. A hanging ear
  // swings outwards with the opposite sign to a standing one, hence the
  // negative droop.
  [-1, 1].forEach((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.78, 0.56, -0.02);
    pivot.rotation.z = side * 0.22;
    const ear = ball(0.3, earMat, [0.62, 1.75, 0.95]);
    ear.position.set(side * 0.3, -0.5, 0.06);
    pivot.add(ear);
    s.head.add(pivot);
    if (side < 0) s.earL = pivot;
    else s.earR = pivot;
  });
  s.rest.earL = -0.22;
  s.rest.earR = 0.22;
  s.rest.droop = -0.5;

  // Muzzle with the nose on top; the mouth sits on the muzzle's front.
  const muzzleZ = s.surf.z(0, -0.26) - 0.13;
  const muzzle = ball(0.36, cream, [1.2, 0.86, 0.72]);
  muzzle.position.set(0, -0.26, muzzleZ);
  s.head.add(muzzle);
  s.muzzle = muzzle;

  const nose = ball(0.11, dark, [1.35, 0.9, 0.8], { cast: false });
  nose.position.set(0, -0.16, muzzleZ + 0.26);
  s.head.add(nose);
  s.nose = nose;

  // Collar: it sits just under the head, where the big head does not hide it.
  // Grouped so a tap on it counts as a tap on the neck.
  const ring = mesh(new THREE.TorusGeometry(0.66, 0.09, 12, 40), collar);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.98;
  const tag = ball(0.1, gold, [1, 1, 0.5]);
  tag.position.set(0, 0.85, 0.74);
  s.scarf = new THREE.Group();
  s.scarf.add(ring, tag);
  s.bodyPivot.add(s.scarf);

  // Tail curls up beside the body so it is visible from the front.
  const base = [0.25, 0.3, -0.5];
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  const curve = new THREE.CatmullRomCurve3([v(0, 0, 0), v(0.55, 0.05, -0.1), v(0.95, 0.45, 0.15), v(1.1, 1.0, 0.45), v(0.95, 1.3, 0.6)]);
  const tailShape = new THREE.Group();
  tailShape.add(mesh(new THREE.TubeGeometry(curve, 28, 0.105, 12, false), fur));
  const tip = ball(0.13, cream);
  tip.position.set(0.95, 1.3, 0.6);
  tailShape.add(tip);
  addTail(s, fur, tailShape, base);

  s.species = 'dog';
  s.rest.top = 1.25;
  return s;
}
