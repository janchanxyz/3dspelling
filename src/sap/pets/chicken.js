// Chicken: sunny yellow feathers, a red comb, an orange beak and feet, small
// wings and a fan of tail feathers.
//
// A chicken has no lips, so the beak is its mouth: the lower beak drops open
// for the "open" and "oh" faces and shows a dark mouth inside. The two side
// lobes of the comb stand in for ears: they flick when tapped and droop when
// the pet is sad. The upper beak carries the nostrils, so it counts as the
// nose when tapped.

import * as THREE from 'three';
import { addTail, ball, buildBase, mat, mesh } from './parts.js';

export function buildChicken() {
  const feathers = mat(0xffd45e);
  const tummy = mat(0xfff1b8);
  const wingTip = mat(0xf5b83a);
  const red = mat(0xe8484a, { roughness: 0.6 });
  const orange = mat(0xff9f2e, { roughness: 0.6 });
  const cavity = mat(0x7a2a3a, { roughness: 0.7 });
  const tongue = mat(0xff8fa3, { roughness: 0.7 });

  const s = buildBase({
    fur: feathers,
    belly: tummy,
    bodyR: 0.68,
    bodyScale: [1, 1.02, 0.95],
    bodyY: 0.72,
    bellyR: 0.5,
    bellyZ: 0.4,
    headR: 0.95,
    headScale: [1.04, 0.96, 0.98],
    arms: { r: 0.24, scale: [0.5, 1.65, 0.92], x: 0.68, y: 1.0, z: 0.02, tilt: 0.3, paw: wingTip },
    feet: { mat: orange, r: 0.22, scale: [1.25, 0.36, 1.5], x: 0.3, y: 0.08, z: 0.22 },
    face: { eyeX: 0.4, eyeY: 0.04, eyeSize: 0.15, mouth: false },
  });

  // The comb: a middle lobe and two side lobes on pivots.
  const comb = ball(0.2, red, [0.55, 1.05, 0.42], { cast: false });
  comb.position.set(0, 0.9, 0.04);
  s.head.add(comb);
  [-1, 1].forEach((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.21, 0.8, 0.04);
    pivot.rotation.z = -side * 0.34;
    const lobe = ball(0.19, red, [0.55, 1.05, 0.42], { cast: false });
    lobe.position.y = 0.17;
    pivot.add(lobe);
    s.head.add(pivot);
    if (side < 0) s.earL = pivot;
    else s.earR = pivot;
  });
  s.rest.earL = 0.34;
  s.rest.earR = -0.34;
  s.rest.droop = 0.6;

  // The beak. The upper half is the nose; the lower half is the mouth and
  // hangs from a hinge, so it can drop open.
  const beakZ = s.surf.z(0, -0.14);
  const upper = mesh(new THREE.ConeGeometry(0.17, 0.36, 24), orange);
  upper.rotation.x = Math.PI / 2;
  upper.scale.set(1.2, 1, 0.55);
  upper.position.set(0, -0.11, beakZ + 0.12);
  s.head.add(upper);
  s.nose = upper;

  const jaw = new THREE.Group();
  jaw.position.set(0, -0.2, beakZ - 0.04);
  const lower = mesh(new THREE.ConeGeometry(0.13, 0.28, 20), orange);
  lower.rotation.x = Math.PI / 2;
  lower.scale.set(1.15, 1, 0.45);
  lower.position.set(0, -0.01, 0.12);
  jaw.add(lower);
  s.head.add(jaw);
  s.muzzle = jaw;

  // From the front the lower beak is only a thin strip under the upper one,
  // so the mouth gets its own (invisible) touch target just below the beak.
  const target = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 0.2), new THREE.MeshBasicMaterial());
  target.visible = false;
  target.position.set(0, -0.11, 0.17);
  jaw.add(target);
  s.mouthProxy = target;

  // The mouth has the same four shapes as every other pet, but two of them
  // are empty: a closed beak is the smile and the frown.
  const mouth = { group: new THREE.Group() };
  mouth.group.position.set(0, -0.2, beakZ + 0.06);
  mouth.smile = new THREE.Group();
  mouth.frown = new THREE.Group();
  mouth.open = new THREE.Group();
  const inside = ball(0.085, cavity, [1.1, 0.5, 1.3], { cast: false });
  inside.position.set(0, -0.02, 0.05);
  const tip = ball(0.05, tongue, [1, 0.6, 1.2], { cast: false });
  tip.position.set(0, -0.05, 0.1);
  mouth.open.add(inside, tip);
  mouth.oh = ball(0.045, cavity, [1.1, 0.8, 1.2], { cast: false });
  mouth.oh.position.set(0, -0.03, 0.08);
  mouth.open.visible = false;
  mouth.oh.visible = false;
  mouth.group.add(mouth.smile, mouth.frown, mouth.open, mouth.oh);
  s.head.add(mouth.group);
  s.mouth = mouth;
  s.faceHook = (mode) => {
    jaw.rotation.x = mode === 'open' ? 0.6 : mode === 'oh' ? 0.25 : 0;
  };

  // A fan of tail feathers, swept out to one side so it can be seen and tapped.
  const base = [0.32, 0.5, -0.52];
  const fan = new THREE.Group();
  for (const [lean, length] of [[0.5, 1.3], [0.85, 1.45], [1.2, 1.25]]) {
    const feather = ball(0.16, feathers, [0.75, length * 2.6, 0.3]);
    feather.position.set(base[0] + Math.sin(lean) * 0.5 * length, base[1] + Math.cos(lean) * 0.5 * length, base[2]);
    feather.rotation.z = -lean;
    const end = ball(0.1, wingTip, [0.9, 1.2, 0.5], { cast: false });
    end.position.set(base[0] + Math.sin(lean) * 0.9 * length, base[1] + Math.cos(lean) * 0.9 * length, base[2] + 0.02);
    end.rotation.z = -lean;
    fan.add(feather, end);
  }
  addTail(s, feathers, fan, base);

  s.species = 'chicken';
  s.rest.top = 1.35;
  s.rest.mouthY = 1.66;
  s.rest.mouthZ = 1.12;
  return s;
}
