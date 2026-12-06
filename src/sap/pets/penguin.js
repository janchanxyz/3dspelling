// Penguin: black and white with an orange beak, flippers and a red scarf.
// The white face is painted onto the head with a small canvas texture.

import * as THREE from 'three';
import { addTail, ball, buildBase, mat, mesh } from './parts.js';

const COAT = '#3a4660';

function faceTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = COAT;
  ctx.fillRect(0, 0, 1024, 512);

  // The front of the sphere is at u = 0.25.
  const cx = 256;
  const cy = 258;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx - 56, cy - 6, 84, 0, Math.PI * 2);
  ctx.arc(cx + 56, cy - 6, 84, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(cx, cy + 60, 134, 98, 0, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildPenguin() {
  const coat = mat(0x3a4660);
  const white = mat(0xffffff);
  const orange = mat(0xffa42e, { roughness: 0.6 });
  const scarf = mat(0xee5a66);

  const s = buildBase({
    fur: coat,
    belly: white,
    bodyR: 0.74,
    bodyScale: [1, 1.1, 0.92],
    bodyY: 0.81,
    bellyR: 0.6,
    bellyZ: 0.42,
    headR: 0.93,
    headScale: [1.06, 0.95, 0.98],
    arms: { r: 0.25, scale: [0.42, 1.75, 0.85], x: 0.72, y: 1.2, z: 0.02, tilt: 0.3 },
    feet: { mat: orange, r: 0.24, scale: [1.15, 0.42, 1.45], x: 0.3, y: 0.09, z: 0.26 },
    face: { eyeX: 0.34, eyeY: 0.07, eyeSize: 0.14, cheekX: 0.62, cheekY: -0.2, cheekSize: 0.12, mouth: false },
  });

  s.headMesh.material = mat(0xffffff, { map: faceTexture() });

  const beak = mesh(new THREE.ConeGeometry(0.15, 0.36, 24), orange, { cast: false });
  beak.rotation.x = Math.PI / 2;
  beak.scale.set(1.25, 1, 0.7);
  beak.position.set(0, -0.15, s.surf.z(0, -0.15) + 0.1);
  s.head.add(beak);
  s.muzzle = beak;

  // Scarf: a ring around the neck and one hanging end.
  const ring = mesh(new THREE.TorusGeometry(0.64, 0.115, 12, 40), scarf);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 1.2;
  s.bodyPivot.add(ring);
  const end = mesh(new THREE.BoxGeometry(0.2, 0.46, 0.09), scarf);
  end.position.set(0.5, 0.95, 0.42);
  end.rotation.z = -0.2;
  // Grouped so a tap on the scarf counts as a tap on the neck.
  s.scarf = new THREE.Group();
  s.scarf.add(ring, end);
  s.bodyPivot.add(s.scarf);

  addTail(s, coat, ball(0.17, coat, [1, 0.7, 1.3]), [0, 0.28, -0.64]);

  s.rest.droop = 0;
  s.species = 'penguin';
  s.rest.top = 1.1;
  return s;
}
