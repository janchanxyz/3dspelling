import * as THREE from 'three';

/** Low-poly Tamagotchi-style pets from primitives. */
export const PET_IDS = ['bear', 'cat', 'penguin', 'rabbit'];

function mat(color, roughness = 0.65) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.05 });
}

function addShadow(mesh) {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function buildBear() {
  const g = new THREE.Group();
  g.name = 'bear';
  const body = addShadow(new THREE.Mesh(new THREE.SphereGeometry(0.55, 24, 20), mat(0xc47a3a)));
  body.scale.set(1, 0.92, 0.88);
  body.position.y = 0.45;
  g.add(body);

  const head = addShadow(new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 20), mat(0xd4904a)));
  head.position.set(0, 0.98, 0);
  g.add(head);

  const snout = addShadow(new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), mat(0xf0c8a8)));
  snout.position.set(0, 0.9, 0.32);
  g.add(snout);

  const earGeo = new THREE.SphereGeometry(0.14, 12, 10);
  for (const x of [-0.28, 0.28]) {
    const ear = addShadow(new THREE.Mesh(earGeo, mat(0xa65f2e)));
    ear.position.set(x, 1.28, 0);
    g.add(ear);
  }

  const eyeGeo = new THREE.SphereGeometry(0.05, 10, 8);
  const eyeMat = mat(0x1a1a1a);
  for (const x of [-0.14, 0.14]) {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(x, 1.02, 0.36);
    g.add(eye);
  }

  const pawGeo = new THREE.SphereGeometry(0.12, 12, 10);
  for (const [x, z] of [
    [-0.32, 0.22],
    [0.32, 0.22],
    [-0.28, -0.18],
    [0.28, -0.18],
  ]) {
    const paw = addShadow(new THREE.Mesh(pawGeo, mat(0xa65f2e)));
    paw.position.set(x, 0.08, z);
    g.add(paw);
  }
  return g;
}

export function buildCat() {
  const g = new THREE.Group();
  g.name = 'cat';
  const body = addShadow(new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 20), mat(0xffa55c)));
  body.scale.set(1, 0.85, 0.9);
  body.position.y = 0.42;
  g.add(body);

  const head = addShadow(new THREE.Mesh(new THREE.SphereGeometry(0.38, 24, 20), mat(0xffb878)));
  head.position.set(0, 0.92, 0.05);
  g.add(head);

  const earShape = new THREE.ConeGeometry(0.12, 0.22, 4);
  for (const x of [-0.2, 0.2]) {
    const ear = addShadow(new THREE.Mesh(earShape, mat(0xff8c42)));
    ear.position.set(x, 1.18, 0);
    ear.rotation.z = x > 0 ? -0.35 : 0.35;
    g.add(ear);
  }

  const tail = addShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.45, 8), mat(0xff8c42)),
  );
  tail.position.set(0, 0.55, -0.42);
  tail.rotation.x = Math.PI / 3;
  g.add(tail);

  for (const x of [-0.12, 0.12]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), mat(0x2d5016));
    eye.position.set(x, 0.96, 0.32);
    g.add(eye);
  }
  return g;
}

export function buildPenguin() {
  const g = new THREE.Group();
  g.name = 'penguin';
  const body = addShadow(new THREE.Mesh(new THREE.SphereGeometry(0.48, 24, 20), mat(0x2b2d42)));
  body.scale.set(0.9, 1.1, 0.85);
  body.position.y = 0.52;
  g.add(body);

  const belly = addShadow(new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 16), mat(0xf5f5f5)));
  belly.position.set(0, 0.48, 0.22);
  belly.scale.set(0.85, 1, 0.5);
  g.add(belly);

  const head = addShadow(new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 16), mat(0x2b2d42)));
  head.position.set(0, 1.05, 0);
  g.add(head);

  const beak = addShadow(new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.14, 6), mat(0xff9f1c)));
  beak.position.set(0, 0.98, 0.28);
  beak.rotation.x = Math.PI / 2;
  g.add(beak);

  const wingGeo = new THREE.SphereGeometry(0.14, 12, 10);
  for (const x of [-0.42, 0.42]) {
    const wing = addShadow(new THREE.Mesh(wingGeo, mat(0x1a1c2e)));
    wing.scale.set(0.5, 1.2, 0.8);
    wing.position.set(x, 0.55, 0.05);
    g.add(wing);
  }

  const footGeo = new THREE.BoxGeometry(0.14, 0.05, 0.22);
  for (const x of [-0.14, 0.14]) {
    const foot = addShadow(new THREE.Mesh(footGeo, mat(0xff9f1c)));
    foot.position.set(x, 0.02, 0.08);
    g.add(foot);
  }

  for (const x of [-0.1, 0.1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), mat(0xffffff));
    eye.position.set(x, 1.08, 0.24);
    g.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 4), mat(0x111111));
    pupil.position.set(x, 1.08, 0.27);
    g.add(pupil);
  }
  return g;
}

export function buildRabbit() {
  const g = new THREE.Group();
  g.name = 'rabbit';
  const body = addShadow(new THREE.Mesh(new THREE.SphereGeometry(0.48, 24, 20), mat(0xf0ebe3)));
  body.scale.set(1, 0.9, 0.95);
  body.position.y = 0.4;
  g.add(body);

  const head = addShadow(new THREE.Mesh(new THREE.SphereGeometry(0.34, 20, 16), mat(0xffffff)));
  head.position.set(0, 0.88, 0.08);
  g.add(head);

  const earGeo = new THREE.CapsuleGeometry(0.07, 0.45, 6, 10);
  for (const x of [-0.12, 0.12]) {
    const ear = addShadow(new THREE.Mesh(earGeo, mat(0xffd6e8)));
    ear.position.set(x, 1.35, -0.05);
    ear.rotation.z = x > 0 ? 0.15 : -0.15;
    g.add(ear);
    const inner = addShadow(new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.35, 4, 8), mat(0xffb3c6)));
    inner.position.copy(ear.position);
    inner.position.z += 0.02;
    inner.rotation.copy(ear.rotation);
    g.add(inner);
  }

  const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), mat(0xffc4d6));
  for (const x of [-0.16, 0.16]) {
    const c = cheek.clone();
    c.position.set(x, 0.82, 0.28);
    g.add(c);
  }

  for (const x of [-0.1, 0.1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), mat(0x3d2c29));
    eye.position.set(x, 0.92, 0.3);
    g.add(eye);
  }

  const tail = addShadow(new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), mat(0xffffff)));
  tail.position.set(0, 0.35, -0.38);
  g.add(tail);
  return g;
}

export function buildPet(id) {
  switch (id) {
    case 'cat':
      return buildCat();
    case 'penguin':
      return buildPenguin();
    case 'rabbit':
      return buildRabbit();
    default:
      return buildBear();
  }
}