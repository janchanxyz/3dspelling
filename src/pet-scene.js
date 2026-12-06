import * as THREE from 'three';
import { buildPet, PET_IDS } from './characters.js';

export class PetScene {
  /** @param {HTMLCanvasElement} canvas */
  constructor(canvas) {
    this.canvas = canvas;
    this.petId = 'bear';
    this.mood = 'idle';
    this.clock = new THREE.Clock();
    this.hearts = [];
    this.animT = 0;
    this.animDur = 0;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xb8e8ff);

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 50);
    this.camera.position.set(0, 1.1, 3.4);
    this.camera.lookAt(0, 0.75, 0);

    const hemi = new THREE.HemisphereLight(0xffffff, 0xffd6a5, 1.1);
    this.scene.add(hemi);
    const dir = new THREE.DirectionalLight(0xffffff, 0.85);
    dir.position.set(2, 4, 3);
    dir.castShadow = true;
    dir.shadow.mapSize.set(512, 512);
    this.scene.add(dir);

    this.stage = new THREE.Group();
    this.scene.add(this.stage);

    const shell = this.buildShell();
    this.stage.add(shell);

    this.petRoot = new THREE.Group();
    this.petRoot.position.y = 0.05;
    this.stage.add(this.petRoot);

    this.petMesh = buildPet(this.petId);
    this.petRoot.add(this.petMesh);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(1.35, 32),
      new THREE.MeshStandardMaterial({ color: 0xffe8f5, roughness: 0.9 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.02;
    floor.receiveShadow = true;
    this.stage.add(floor);

    this._boundResize = () => this.resize();
    window.addEventListener('resize', this._boundResize);
    this.resize();
    this.renderer.setAnimationLoop(() => this.tick());
  }

  buildShell() {
    const g = new THREE.Group();
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(1.15, 0.08, 12, 48),
      new THREE.MeshStandardMaterial({ color: 0xff6bb5, roughness: 0.4 }),
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.02;
    g.add(rim);
    const inner = new THREE.Mesh(
      new THREE.CylinderGeometry(1.05, 1.1, 0.12, 48),
      new THREE.MeshStandardMaterial({ color: 0xfff0f8, roughness: 0.85 }),
    );
    inner.position.y = -0.04;
    g.add(inner);
    return g;
  }

  resize() {
    const parent = this.canvas.parentElement;
    const w = parent?.clientWidth || 320;
    const h = parent?.clientHeight || 280;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setPet(id) {
    if (!PET_IDS.includes(id)) return;
    this.petId = id;
    this.petRoot.remove(this.petMesh);
    this.petMesh = buildPet(id);
    this.petRoot.add(this.petMesh);
    this.mood = 'idle';
    this.animT = 0;
  }

  cyclePet(dir = 1) {
    const i = PET_IDS.indexOf(this.petId);
    const next = PET_IDS[(i + dir + PET_IDS.length) % PET_IDS.length];
    this.setPet(next);
    return next;
  }

  playCorrect() {
    this.mood = 'happy';
    this.animT = 0;
    this.animDur = 1.8;
    this.spawnHearts(8);
  }

  playWrong() {
    this.mood = 'sad';
    this.animT = 0;
    this.animDur = 1.4;
  }

  setIdle() {
    this.mood = 'idle';
    this.animT = 0;
  }

  spawnHearts(count) {
    for (const h of this.hearts) this.stage.remove(h.mesh);
    this.hearts = [];
    const heartShape = new THREE.Shape();
    heartShape.moveTo(0, 0.2);
    heartShape.bezierCurveTo(0, 0.35, -0.25, 0.35, -0.25, 0.15);
    heartShape.bezierCurveTo(-0.25, -0.05, 0, -0.15, 0, -0.3);
    heartShape.bezierCurveTo(0, -0.15, 0.25, -0.05, 0.25, 0.15);
    heartShape.bezierCurveTo(0.25, 0.35, 0, 0.35, 0, 0.2);
    const extrude = { depth: 0.04, bevelEnabled: false };
    const geo = new THREE.ExtrudeGeometry(heartShape, extrude);
    geo.scale(0.06, 0.06, 0.06);
    geo.center();

    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshStandardMaterial({ color: 0xff4d8d, emissive: 0xff1a5c, emissiveIntensity: 0.35 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set((Math.random() - 0.5) * 0.6, 0.6 + Math.random() * 0.4, 0.2 + Math.random() * 0.3);
      this.stage.add(mesh);
      this.hearts.push({
        mesh,
        vy: 0.35 + Math.random() * 0.25,
        vx: (Math.random() - 0.5) * 0.2,
        life: 1.2 + Math.random() * 0.4,
        age: 0,
      });
    }
  }

  tick() {
    const dt = this.clock.getDelta();
    const t = this.clock.elapsedTime;
    this.animT += dt;

    const baseY = 0.05;
    const pet = this.petRoot;

    if (this.mood === 'idle') {
      pet.position.y = baseY + Math.sin(t * 2.2) * 0.04;
      pet.rotation.y = Math.sin(t * 0.6) * 0.12;
      pet.rotation.z = 0;
      pet.scale.setScalar(1);
    } else if (this.mood === 'happy') {
      const p = Math.min(1, this.animT / 0.35);
      const bounce = Math.sin(this.animT * 14) * (1 - Math.min(1, this.animT / this.animDur)) * 0.12;
      pet.position.y = baseY + bounce + p * 0.08;
      pet.rotation.y = Math.sin(this.animT * 8) * 0.25;
      pet.scale.setScalar(1 + Math.sin(this.animT * 10) * 0.03);
      if (this.animT > this.animDur) this.setIdle();
    } else if (this.mood === 'sad') {
      const shake = Math.sin(this.animT * 28) * 0.04 * (1 - this.animT / this.animDur);
      pet.rotation.z = shake;
      pet.position.y = baseY - Math.min(0.15, this.animT * 0.12);
      pet.rotation.x = Math.min(0.35, this.animT * 0.4);
      if (this.animT > this.animDur) {
        pet.rotation.x = 0;
        this.setIdle();
      }
    }

    this.stage.rotation.y = Math.sin(t * 0.15) * 0.05;

    for (let i = this.hearts.length - 1; i >= 0; i--) {
      const h = this.hearts[i];
      h.age += dt;
      h.mesh.position.y += h.vy * dt;
      h.mesh.position.x += h.vx * dt;
      h.mesh.rotation.z += dt * 2;
      const fade = 1 - h.age / h.life;
      h.mesh.material.opacity = Math.max(0, fade);
      h.mesh.material.transparent = true;
      if (h.age >= h.life) {
        this.stage.remove(h.mesh);
        this.hearts.splice(i, 1);
      }
    }

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    window.removeEventListener('resize', this._boundResize);
    this.renderer.setAnimationLoop(null);
    this.renderer.dispose();
  }
}