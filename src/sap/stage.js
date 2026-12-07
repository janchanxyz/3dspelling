// The 3D stage: renderer, camera, lights, a floating island and drifting
// clouds. The pet and the eggs are added to `stage.world` by the game.

import * as THREE from 'three';
import { Batch } from './batch.js';

const FOV = 34;
const TAN_HALF_FOV = Math.tan(THREE.MathUtils.degToRad(FOV / 2));

const mat = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0, ...opts });

// Scenery is low-poly and merged, so the whole island costs a handful of
// draw calls. Only the pet gets high-resolution shapes.
const lowSphere = (r) => new THREE.SphereGeometry(r, 12, 8);
const lowBall = (r, material, scale) => {
  const m = new THREE.Mesh(lowSphere(r), material);
  if (scale) m.scale.set(scale[0], scale[1], scale[2]);
  return m;
};

function mesh(geometry, material, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

function ball(r, material, scale) {
  const m = mesh(new THREE.SphereGeometry(r, 32, 20), material);
  if (scale) m.scale.set(scale[0], scale[1], scale[2]);
  return m;
}

// A few fixed pseudo-random numbers keep the island identical on every load.
function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// Quality steps down automatically on slow devices (school laptops, phones).
const QUALITY = [
  { pixelRatio: 2, shadowSize: 2048 },
  { pixelRatio: 1.25, shadowSize: 1024 },
  { pixelRatio: 1, shadowSize: 1024 },
];

export class Stage {
  /**
   * Builds the stage, retrying a few times if the browser cannot create the
   * WebGL view straight away. That sometimes fails on the very first page
   * load while the graphics system is still starting, and succeeds moments
   * later.
   */
  static async create(canvas) {
    // The high-performance GPU is often not ready on the very first page
    // load. Try a normal context first, then retry with a short backoff.
    const attempts = [
      { powerPreference: 'default', antialias: false },
      { powerPreference: 'low-power', antialias: false },
      { powerPreference: 'default', antialias: true },
      { powerPreference: 'high-performance', antialias: false },
      { powerPreference: 'default', antialias: true },
      { powerPreference: 'high-performance', antialias: true },
    ];
    let lastError;
    for (let i = 0; i < attempts.length; i++) {
      try {
        await new Promise((resolve) => requestAnimationFrame(() => resolve()));
        const stage = new Stage(canvas, attempts[i]);
        if (!stage.renderer.getContext()) {
          stage.renderer.dispose();
          throw new Error('WebGL context was not created');
        }
        return stage;
      } catch (err) {
        lastError = err;
        console.warn(`Could not start the 3D view (attempt ${i + 1} of ${attempts.length}):`, err && err.message);
        if (i < attempts.length - 1) await new Promise((resolve) => setTimeout(resolve, 400 * (i + 1)));
      }
    }
    throw lastError;
  }

  constructor(canvas, rendererOpts = {}) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: rendererOpts.antialias !== undefined ? rendererOpts.antialias : true,
      powerPreference: rendererOpts.powerPreference || 'default',
      failIfMajorPerformanceCaveat: false,
    });
    // Shadows stay off until after the first presented frame — compiling the
    // shadow map on a cold GPU is what left the canvas blank for many seconds.
    this.renderer.shadowMap.enabled = false;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this._shadowsWanted = true;
    this.firstFramePresented = false;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 200);
    this.raycaster = new THREE.Raycaster();

    // Everything that sits on the island lives in `world`, which bobs gently.
    this.world = new THREE.Group();
    this.scene.add(this.world);

    this.insets = { left: 0, right: 0, top: 0, bottom: 0 };
    this.subject = { width: 6.8, height: 3.1, targetY: 0.95 };
    this.view = { dist: 14, targetY: 0.95 };
    this.width = 1;
    this.height = 1;
    this.clouds = [];
    this.hideSpots = [];
    this.quality = 0;
    // The weather changes these: how much the island bobs, how fast the
    // clouds drift, and the materials that are tinted (ground and foliage).
    this.bob = 0.06;
    this.cloudSpeed = 1;
    this.mats = { grass: null, lip: null, soil: null, tuft: null, trees: [], bushes: [] };

    this.buildSky();
    this.buildLights();
    this.buildIsland();
    this.buildClouds();

    this.setQuality(0);
    this.resize();
    window.addEventListener('resize', () => this.resize());

    // A device can lose the 3D view (low memory, a long time in the
    // background). Say so instead of showing a frozen or blank picture.
    this.onContextLost = null;
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      if (this.onContextLost) this.onContextLost();
    });
    canvas.addEventListener('webglcontextrestored', () => window.location.reload());
  }

  buildSky() {
    const canvas = document.createElement('canvas');
    canvas.width = 8;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#7cc4ff');
    g.addColorStop(0.55, '#c6e9ff');
    g.addColorStop(1, '#fff1dc');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 8, 256);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.scene.background = tex;
    this.scene.fog = new THREE.Fog(0xd9efff, 30, 70);
    this.sky = { canvas, ctx, tex }; // the weather redraws the gradient
  }

  buildLights() {
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xd6e8c4, 1.7);
    this.scene.add(this.hemi);

    const sun = new THREE.DirectionalLight(0xfff2dc, 2.4);
    sun.position.set(5, 10, 7);
    sun.castShadow = true;
    const cam = sun.shadow.camera;
    cam.left = -6;
    cam.right = 6;
    cam.top = 6;
    cam.bottom = -6;
    cam.near = 1;
    cam.far = 30;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    this.sun = sun;
    this.scene.add(sun);

    const fill = new THREE.DirectionalLight(0xc4dcff, 0.7);
    fill.position.set(-7, 4, 4);
    this.scene.add(fill);
    this.fill = fill;

    const rim = new THREE.DirectionalLight(0xffe1f0, 0.8);
    rim.position.set(-2, 5, -8);
    this.scene.add(rim);
    this.rim = rim;
  }

  buildIsland() {
    const island = new THREE.Group();
    this.world.add(island);

    const grassMat = mat(0x9fe283);
    const grass = mesh(new THREE.CylinderGeometry(3.75, 3.65, 0.4, 64), grassMat);
    grass.position.y = -0.2;
    island.add(grass);

    const lipMat = mat(0x8fd674);
    const lip = mesh(new THREE.TorusGeometry(3.7, 0.13, 10, 64), lipMat);
    lip.rotation.x = Math.PI / 2;
    lip.position.y = -0.13;
    island.add(lip);

    const soilMat = mat(0xcf9f6e);
    const soil = mesh(new THREE.CylinderGeometry(3.6, 2.6, 1.0, 64), soilMat);
    soil.position.y = -0.9;
    island.add(soil);

    this.mats.grass = grassMat;
    this.mats.lip = lipMat;
    this.mats.soil = soilMat;

    const rock = mesh(new THREE.CylinderGeometry(2.6, 0.5, 1.5, 64), mat(0xb7885c));
    rock.position.y = -2.15;
    island.add(rock);

    // Everything below is built as plain meshes, then merged by material.
    const batch = new Batch();
    const rand = seeded(42);
    const spots = [];
    // Keep the middle clear for the pet and the eggs.
    const freeSpot = (x, z, r) => spots.every(([sx, sz, sr]) => Math.hypot(x - sx, z - sz) > r + sr);

    const place = (g, x, z, s = 1, radius = 0.3) => {
      g.position.set(x, 0, z);
      g.scale.setScalar(s);
      g.rotation.y = rand() * Math.PI;
      batch.absorb(g);
      spots.push([x, z, radius * s]);
    };

    const flower = (x, z, color, s = 1) => {
      const g = new THREE.Group();
      const stem = mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.36, 6), mat(0x5fb85a));
      stem.position.y = 0.18;
      g.add(stem);
      const petalMat = mat(color);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const petal = lowBall(0.085, petalMat, [1, 0.55, 1]);
        petal.position.set(Math.cos(a) * 0.11, 0.38, Math.sin(a) * 0.11);
        g.add(petal);
      }
      const centre = lowBall(0.07, mat(0xffd84a));
      centre.position.y = 0.41;
      g.add(centre);
      place(g, x, z, s, 0.25);
    };

    const mushroom = (x, z, s = 1) => {
      const g = new THREE.Group();
      const stem = mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.24, 10), mat(0xfff4e6));
      stem.position.y = 0.12;
      g.add(stem);
      const cap = mesh(new THREE.SphereGeometry(0.21, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xff6b6b));
      cap.position.y = 0.22;
      g.add(cap);
      const dotMat = mat(0xffffff);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + 0.4;
        const dot = lowBall(0.035, dotMat, [1, 0.5, 1]);
        dot.position.set(Math.cos(a) * 0.13, 0.22 + 0.17 * Math.cos(0.7), Math.sin(a) * 0.13);
        dot.lookAt(Math.cos(a) * 2, 2.5, Math.sin(a) * 2);
        dot.castShadow = false;
        g.add(dot);
      }
      place(g, x, z, s, 0.3);
    };

    const stone = (x, z, s = 1) => {
      const m = mesh(new THREE.IcosahedronGeometry(0.2, 1), mat(0xb9c0c9, { flatShading: true }));
      m.scale.set(s, s * 0.65, s);
      m.position.set(x, 0.08 * s, z);
      m.rotation.y = rand() * 3;
      batch.absorb(m);
      spots.push([x, z, 0.3 * s]);
    };

    // One material for every tuft, so they merge into a single mesh.
    const tuftMat = mat(0x6fc65f);
    this.mats.tuft = tuftMat;
    const tuft = (x, z) => {
      const g = new THREE.Group();
      const bladeMat = tuftMat;
      for (let i = 0; i < 3; i++) {
        const blade = mesh(new THREE.ConeGeometry(0.05, 0.22 + i * 0.04, 5), bladeMat, { cast: false });
        blade.position.set((i - 1) * 0.07, 0.11, (i % 2) * 0.04);
        blade.rotation.z = (i - 1) * -0.25;
        g.add(blade);
      }
      g.position.set(x, 0, z);
      batch.absorb(g);
      spots.push([x, z, 0.15]);
    };

    const tree = (x, z, s = 1) => {
      const g = new THREE.Group();
      const trunk = mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.2, 10), mat(0xa8744c));
      trunk.position.y = 0.6;
      g.add(trunk);
      const leafMat = mat(0x5cc46a);
      for (const [bx, by, bz, r] of [
        [0, 1.65, 0, 0.78],
        [-0.5, 1.3, 0.1, 0.52],
        [0.5, 1.35, -0.05, 0.56],
        [0.05, 2.2, 0, 0.5],
      ]) {
        const leaf = ball(r, leafMat);
        leaf.position.set(bx, by, bz);
        g.add(leaf);
      }
      place(g, x, z, s, 0.6);
      this.mats.trees.push(leafMat);
      this.hideSpots.push({ kind: 'tree', x, z, s });
    };

    const bush = (x, z, s = 1) => {
      const g = new THREE.Group();
      const leafMat = mat(0x6fd07a);
      for (const [bx, by, r] of [
        [0, 0.26, 0.36],
        [-0.3, 0.18, 0.26],
        [0.3, 0.2, 0.28],
      ]) {
        const leaf = ball(r, leafMat);
        leaf.position.set(bx, by, 0);
        g.add(leaf);
      }
      place(g, x, z, s, 0.5);
      this.mats.bushes.push(leafMat);
      this.hideSpots.push({ kind: 'bush', x, z, s });
    };

    // Hand-placed scenery: tall things behind, low things in front.
    tree(-2.55, -1.7, 1.05);
    bush(2.5, -1.9, 1.1);
    bush(-1.1, -2.7, 0.8);
    tree(1.75, -2.75, 0.7);
    // Two more at the front, where they stay in view beside the pet.
    bush(-1.9, 1.5, 1.0);
    bush(2.1, 2.1, 0.9);
    stone(2.9, -0.7, 1.2);
    stone(3.1, -0.25, 0.7);
    stone(-3.1, 0.4, 0.9);
    mushroom(2.55, 1.15, 1.1);
    mushroom(2.9, 1.45, 0.7);
    mushroom(-2.7, 1.6, 0.9);
    flower(-1.6, 2.7, 0xff8fb1, 1.1);
    flower(-1.15, 3.0, 0xffffff, 0.9);
    flower(0.9, 3.1, 0xc59bff, 1.0);
    flower(1.5, 2.8, 0xffd84a, 1.0);
    flower(-3.05, -0.5, 0xff8fb1, 0.9);
    flower(3.15, 0.3, 0xffffff, 0.9);
    flower(-0.2, -3.1, 0xffd84a, 0.9);
    flower(0.5, -3.2, 0xff8fb1, 0.9);
    for (let i = 0; i < 26; i++) {
      const a = rand() * Math.PI * 2;
      const r = 1.3 + rand() * 2.2;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (freeSpot(x, z, 0.15)) tuft(x, z);
    }
    batch.build(island);

    // Two little islands far away for depth.
    const far = (x, y, z, s, tint) => {
      const g = new THREE.Group();
      const top = mesh(new THREE.CylinderGeometry(1.2, 1.1, 0.2, 20), mat(tint), { cast: false, receive: false });
      const bottom = mesh(new THREE.CylinderGeometry(1.1, 0.2, 0.9, 20), mat(0xc79a6b), { cast: false, receive: false });
      bottom.position.y = -0.55;
      const trunk = mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.5, 6), mat(0xa8744c), { cast: false, receive: false });
      trunk.position.y = 0.35;
      const crown = lowBall(0.42, mat(0x6fd07a), [1, 1.1, 1]);
      crown.position.y = 0.85;
      g.add(top, bottom, trunk, crown);
      g.position.set(x, y, z);
      g.scale.setScalar(s);
      const farBatch = new Batch();
      farBatch.absorb(g);
      farBatch.build(this.scene);
    };
    far(-9.5, 1.2, -13, 1.2, 0x9fe283);
    far(10.5, -0.6, -16, 1.0, 0xa8e68c);
    far(4.5, 3.4, -20, 0.7, 0x9fe283);
  }

  buildClouds() {
    // Unlit, so the clouds stay pure white whatever the lighting does.
    this.cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const rand = seeded(7);
    const makeCloud = (x, y, z, s) => {
      const g = new THREE.Group();
      const puffs = 4 + Math.floor(rand() * 3);
      for (let i = 0; i < puffs; i++) {
        const r = 0.55 + rand() * 0.5;
        const puff = new THREE.Mesh(lowSphere(r), this.cloudMat);
        puff.position.set((i - (puffs - 1) / 2) * 0.75 + rand() * 0.2, rand() * 0.3, rand() * 0.5);
        g.add(puff);
      }
      // Each cloud has its own holder, so the weather can grow it in or out.
      const holder = new THREE.Group();
      holder.position.set(x, y, z);
      holder.scale.setScalar(s);
      new Batch().absorb(g).build(holder);
      this.scene.add(holder);
      this.clouds.push({ group: holder, speed: 0.12 + rand() * 0.22, scale: s });
    };
    makeCloud(-9, 5.2, -10, 1.3);
    makeCloud(3, 6.6, -14, 1.7);
    makeCloud(11, 4.4, -9, 1.1);
    makeCloud(-3, 8.2, -19, 2.0);
    makeCloud(-15, 7.0, -16, 1.6);
    makeCloud(16, 7.6, -18, 1.8);
    makeCloud(-6, 4.0, -8, 1.2);
    makeCloud(7.5, 3.6, -11, 1.5);
    makeCloud(-12, 4.2, -12, 1.4);
    makeCloud(0.5, 4.8, -9, 1.3);
    // The order in which clouds appear as the sky clouds over.
    this.clouds.forEach((cloud, i) => (cloud.rank = i / this.clouds.length));
  }

  /** 0 is best. Lower levels trade sharpness for speed. */
  setQuality(level) {
    this.quality = Math.max(0, Math.min(QUALITY.length - 1, level));
    const q = QUALITY[this.quality];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pixelRatio));
    this.renderer.setSize(this.width, this.height, false);
    if (this.sun.shadow.mapSize.x !== q.shadowSize) {
      this.sun.shadow.mapSize.set(q.shadowSize, q.shadowSize);
      if (this.sun.shadow.map) {
        this.sun.shadow.map.dispose();
        this.sun.shadow.map = null;
      }
    }
  }

  /**
   * Tells the stage which part of the canvas is covered by UI, so the pet is
   * centred in the space that is left. Values are CSS pixels.
   */
  setInsets(insets) {
    this.insets = { left: 0, right: 0, bottom: 0, top: 0, ...insets };
    this.updateCamera(true);
  }

  /** Sets the size of the subject that must stay visible (world units). */
  setSubject(subject) {
    this.subject = { ...this.subject, ...subject };
    this.updateCamera(false);
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.width = w;
    this.height = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.updateCamera(true);
  }

  updateCamera(snap) {
    const { width: w, height: h, insets, subject } = this;
    const freeW = Math.max(w - insets.left - insets.right, 80);
    const freeH = Math.max(h - insets.top - insets.bottom, 80);

    // Visible height at the subject's distance that fits the subject inside
    // the free rectangle.
    const needH = Math.max((subject.height * h) / freeH, (subject.width * h) / freeW / this.camera.aspect);
    const dist = THREE.MathUtils.clamp(needH / (2 * TAN_HALF_FOV), 5, 60);

    if (snap) {
      this.view.dist = dist;
      this.view.targetY = subject.targetY;
    }
    this.wantDist = dist;
    this.wantTargetY = subject.targetY;

    // Shift the projection so the subject lands in the middle of the free
    // rectangle instead of the middle of the canvas.
    const cx = insets.left + freeW / 2;
    const cy = insets.top + freeH / 2;
    this.camera.setViewOffset(w, h, w / 2 - cx, h / 2 - cy, w, h);
    this.camera.updateProjectionMatrix();
  }

  /** World position -> CSS pixel position on the canvas. */
  project(worldPos, target = new THREE.Vector3()) {
    target.copy(worldPos).project(this.camera);
    return {
      x: (target.x * 0.5 + 0.5) * this.width,
      y: (-target.y * 0.5 + 0.5) * this.height,
    };
  }

  /** Every object under a click at (clientX, clientY), nearest first. */
  pickAll(clientX, clientY, objects) {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    return this.raycaster.intersectObjects(objects, true);
  }

  /** The nearest object under a click at (clientX, clientY), or null. */
  pick(clientX, clientY, objects) {
    const hits = this.pickAll(clientX, clientY, objects);
    return hits.length ? hits[0] : null;
  }

  /**
   * The tree or bush under a point of the canvas, or null. Works in screen
   * space, so the whole crown or bush counts and a finger does not have to
   * land on a leaf exactly.
   */
  spotAt(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
    const centre = new THREE.Vector3();
    const edge = new THREE.Vector3();
    let best = null;
    let bestD = 1;
    for (const spot of this.hideSpots) {
      const tree = spot.kind === 'tree';
      const [halfW, halfH, y] = tree ? [1.0 * spot.s, 1.45 * spot.s, 1.35 * spot.s] : [0.62 * spot.s, 0.5 * spot.s, 0.3 * spot.s];
      this.world.localToWorld(centre.set(spot.x, y, spot.z));
      const c = this.project(centre);
      const rx = this.project(edge.copy(centre).addScaledVector(right, halfW)).x - c.x;
      const ry = this.project(edge.copy(centre).addScaledVector(up, halfH)).y - c.y;
      const d = ((px - c.x) / rx) ** 2 + ((py - c.y) / ry) ** 2;
      if (d <= 1 && d < bestD) {
        best = spot;
        bestD = d;
      }
    }
    return best;
  }

  /** True when a click at (clientX, clientY) hits any of `objects`. */
  hits(clientX, clientY, objects) {
    return !!this.pick(clientX, clientY, objects);
  }

  /**
   * Time-boxed first present. Never calls renderer.compile (that can stall a
   * cold GPU for tens of seconds). Resolves on the first render OR when the
   * budget expires — whichever comes first. Shadows stay off.
   */
  async warmUpFirstFrame(budgetMs = 4000) {
    this.resize();
    this.updateCamera(true);
    const deadline = performance.now() + Math.max(250, budgetMs);
    await new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(watchdog);
        resolve();
      };
      const watchdog = setTimeout(finish, budgetMs);
      const tick = () => {
        if (settled) return;
        try {
          this.renderer.render(this.scene, this.camera);
          this.firstFramePresented = true;
          finish();
          return;
        } catch (err) {
          console.warn('First render failed:', err && err.message);
        }
        if (performance.now() >= deadline) finish();
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  /** Turn shadows on after the loader is gone — never await this on boot. */
  enableShadows() {
    if (!this._shadowsWanted || this.renderer.shadowMap.enabled) return;
    this.renderer.shadowMap.enabled = true;
    // Compile off the critical path; failures just mean the next frame compiles lazily.
    setTimeout(() => {
      try {
        this.renderer.compile(this.scene, this.camera);
      } catch (err) {
        console.warn('Shadow shader compile failed:', err && err.message);
      }
    }, 0);
  }

  frame(dt, time) {
    const k = 1 - Math.exp(-dt * 3.5);
    this.view.dist += (this.wantDist - this.view.dist) * k;
    this.view.targetY += (this.wantTargetY - this.view.targetY) * k;
    this.camera.position.set(0, this.view.targetY + this.view.dist * 0.12, this.view.dist);
    this.camera.lookAt(0, this.view.targetY, 0);

    this.world.position.y = Math.sin(time * 0.8) * this.bob;

    for (const cloud of this.clouds) {
      cloud.group.position.x += cloud.speed * this.cloudSpeed * dt;
      if (cloud.group.position.x > 20) cloud.group.position.x = -20;
    }

    this.renderer.render(this.scene, this.camera);
    if (!this.firstFramePresented) this.firstFramePresented = true;
  }
}
