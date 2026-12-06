// Shared building blocks for the pets: materials, the body skeleton and the
// face (eyes, cheeks, mouth). Every pet is made from simple rounded shapes so
// the whole cast can be generated in code with no model files.

import * as THREE from 'three';

const Z_AXIS = new THREE.Vector3(0, 0, 1);

/** Height of the neck joint above the ground. */
export const NECK_Y = 1.12;

export const mat = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...opts });

export function mesh(geometry, material, { cast = true, receive = false } = {}) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

export function ball(r, material, scale, opts = {}) {
  const [w, h] = opts.seg || [24, 16];
  const m = mesh(new THREE.SphereGeometry(r, w, h), material, opts);
  if (scale) m.scale.set(scale[0], scale[1], scale[2]);
  return m;
}

const eyeMat = mat(0x2a1f2d, { roughness: 0.12 });
const browMat = mat(0x5a3a2e, { roughness: 0.7 });
const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

/**
 * Maps (x, y) coordinates on the front of the head to points on its surface,
 * so eyes, cheeks and mouths sit on the curve instead of floating.
 */
export class HeadSurface {
  constructor(rx, ry, rz) {
    this.rx = rx;
    this.ry = ry;
    this.rz = rz;
  }

  z(x, y) {
    const k = 1 - (x / this.rx) ** 2 - (y / this.ry) ** 2;
    return this.rz * Math.sqrt(Math.max(k, 0));
  }

  normal(x, y) {
    const z = this.z(x, y);
    return new THREE.Vector3(x / this.rx ** 2, y / this.ry ** 2, z / this.rz ** 2).normalize();
  }

  point(x, y, lift = 0) {
    return new THREE.Vector3(x, y, this.z(x, y)).addScaledVector(this.normal(x, y), lift);
  }

  /** Positions `obj` on the surface and turns its local +z outwards. */
  place(obj, x, y, lift = 0) {
    obj.position.copy(this.point(x, y, lift));
    obj.quaternion.setFromUnitVectors(Z_AXIS, this.normal(x, y));
    return obj;
  }
}

/**
 * One eye with four looks: open (with two glints), happy (^), closed (sleep)
 * and sad (open plus a worried brow).
 */
function buildEye(surf, x, y, size) {
  const group = new THREE.Group();
  surf.place(group, x, y, -size * 0.12);

  const open = new THREE.Group();
  const eyeball = ball(size, eyeMat, [0.92, 1.12, 0.55], { cast: false });
  const big = ball(size * 0.34, glintMat, [1, 1, 0.4], { cast: false });
  big.position.set(-size * 0.26, size * 0.36, size * 0.48);
  const small = ball(size * 0.17, glintMat, [1, 1, 0.4], { cast: false });
  small.position.set(size * 0.28, -size * 0.3, size * 0.48);
  open.add(eyeball, big, small);

  const arc = new THREE.TorusGeometry(size * 0.8, size * 0.2, 10, 24, Math.PI);
  const happy = mesh(arc, eyeMat, { cast: false });
  happy.position.set(0, -size * 0.25, size * 0.2);
  happy.visible = false;
  const closed = mesh(arc, eyeMat, { cast: false });
  closed.rotation.z = Math.PI;
  closed.position.set(0, size * 0.3, size * 0.2);
  closed.visible = false;

  const brow = mesh(new THREE.CapsuleGeometry(size * 0.13, size * 0.9, 4, 8), browMat, { cast: false });
  brow.rotation.z = Math.PI / 2 + (x < 0 ? 0.4 : -0.4);
  brow.position.set(0, size * 1.3, size * 0.3);
  brow.visible = false;

  group.add(open, happy, closed, brow);
  return { group, open, happy, closed, brow };
}

/** Mouth with four shapes: smile, frown, wide open and a small "o". */
function buildMouth(surf, x, y, scale, lift) {
  const group = new THREE.Group();
  surf.place(group, x, y, lift);

  const line = mat(0x5a2a33, { roughness: 0.6 });
  const arc = new THREE.TorusGeometry(0.1 * scale, 0.024 * scale, 8, 20, Math.PI);

  const smile = mesh(arc, line, { cast: false });
  smile.rotation.z = Math.PI;
  smile.position.y = 0.04 * scale;

  const frown = mesh(arc, line, { cast: false });
  frown.position.y = -0.08 * scale;
  frown.visible = false;

  const open = new THREE.Group();
  const cavity = ball(0.13 * scale, mat(0x7a2a3a, { roughness: 0.7 }), [1.05, 0.9, 0.3], { cast: false });
  const tongue = ball(0.075 * scale, mat(0xff8fa3), [1.1, 0.8, 0.5], { cast: false });
  tongue.position.set(0, -0.055 * scale, 0.03 * scale);
  open.add(cavity, tongue);
  open.visible = false;

  const oh = ball(0.055 * scale, line, [1, 1.1, 0.4], { cast: false });
  oh.visible = false;

  group.add(smile, frown, open, oh);
  return { group, smile, frown, open, oh };
}

const FACE_DEFAULTS = {
  eyeX: 0.4,
  eyeY: -0.04,
  eyeSize: 0.15,
  cheekX: 0.66,
  cheekY: -0.33,
  cheekSize: 0.13,
  mouthX: 0,
  mouthY: -0.4,
  mouthScale: 1,
  mouthLift: 0.02,
  mouth: true,
};

/**
 * Builds the shared body: root -> bodyPivot -> (body, belly, arms, tail,
 * headPivot -> head -> face and ears). Pet-specific builders add the details
 * that make each animal recognisable.
 */
export function buildBase({ fur, belly, bodyR = 0.7, bodyScale = [1, 1.03, 0.92], bodyY = 0.72, bellyR = 0.52, bellyZ = 0.4, headR = 1, headScale = [1.08, 0.94, 0.98], arms = {}, feet = {}, face = {} }) {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const body = ball(bodyR, fur, bodyScale, { receive: true, seg: [36, 24] });
  body.position.y = bodyY;
  const tummy = ball(bellyR, belly, [1, 1.05, 0.55], { receive: true, seg: [28, 18] });
  tummy.position.set(0, bodyY - 0.04, bellyZ);
  bodyPivot.add(body, tummy);

  // Arms hang from shoulder pivots so they can be raised for cheering.
  const armCfg = { r: 0.21, scale: [0.95, 1.55, 0.95], x: 0.6, y: 1.02, z: 0.1, tilt: 0.35, paw: null, ...arms };
  const armPivots = [-1, 1].map((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * armCfg.x, armCfg.y, armCfg.z);
    const arm = ball(armCfg.r, fur, armCfg.scale);
    arm.position.y = -0.26;
    pivot.add(arm);
    if (armCfg.paw) {
      const paw = ball(armCfg.r * 0.74, armCfg.paw, [1, 0.85, 1]);
      paw.position.y = -0.26 - armCfg.r * armCfg.scale[1] * 0.66;
      pivot.add(paw);
    }
    bodyPivot.add(pivot);
    return pivot;
  });

  const footCfg = { r: 0.25, scale: [1, 0.62, 1.35], x: 0.32, y: 0.13, z: 0.2, ...feet };
  const footMat = footCfg.mat || fur;
  const footMeshes = [-1, 1].map((side) => {
    const foot = ball(footCfg.r, footMat, footCfg.scale, { receive: true });
    foot.position.set(side * footCfg.x, footCfg.y, footCfg.z);
    root.add(foot);
    return foot;
  });

  const headPivot = new THREE.Group();
  headPivot.position.set(0, NECK_Y, 0);
  bodyPivot.add(headPivot);
  const head = new THREE.Group();
  head.position.set(0, 0.72, 0.05);
  headPivot.add(head);

  const headMesh = ball(headR, fur, headScale, { receive: true, seg: [40, 28] });
  head.add(headMesh);

  const surf = new HeadSurface(headR * headScale[0], headR * headScale[1], headR * headScale[2]);
  const f = { ...FACE_DEFAULTS, ...face };

  const eyes = [-1, 1].map((side) => {
    const eye = buildEye(surf, side * f.eyeX, f.eyeY, f.eyeSize);
    head.add(eye.group);
    return eye;
  });

  if (f.cheeks !== false) {
    const cheekMat = mat(f.cheekColor ?? 0xff9fb4, { roughness: 1 });
    [-1, 1].forEach((side) => {
      const cheek = ball(f.cheekSize, cheekMat, [1, 0.62, 0.25], { cast: false });
      surf.place(cheek, side * f.cheekX, f.cheekY, -0.01);
      head.add(cheek);
    });
  }

  let mouth = null;
  if (f.mouth) {
    mouth = buildMouth(surf, f.mouthX, f.mouthY, f.mouthScale, f.mouthLift);
    head.add(mouth.group);
  }

  return {
    root,
    bodyPivot,
    body,
    tummy,
    headPivot,
    head,
    headMesh,
    surf,
    armL: armPivots[0],
    armR: armPivots[1],
    footL: footMeshes[0],
    footR: footMeshes[1],
    earL: null,
    earR: null,
    tail: null,
    eyes,
    mouth,
    // Resting values the animation system adds its pose on top of.
    rest: { neckY: NECK_Y, armTilt: armCfg.tilt, earL: 0, earR: 0, droop: 0.5, top: 1.15, mouthY: 1.42, mouthZ: 1.25 },
  };
}

/** Adds a little tail on a pivot so it can wag. */
export function addTail(s, material, shape, base = [0, 0.42, -0.66]) {
  const pivot = new THREE.Group();
  pivot.position.set(base[0], base[1], base[2]);
  shape.position.set(-base[0], -base[1], -base[2]);
  pivot.add(shape);
  s.bodyPivot.add(pivot);
  s.tail = pivot;
  return pivot;
}
