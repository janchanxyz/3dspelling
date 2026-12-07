// Weather and atmosphere. Twelve scenes that the sky, the light, the scenery
// and the air cross-fade between: sunshine, cloud, rain, thunder, a rainbow,
// cherry blossom, autumn leaves, snow, sunset, sunrise, wind and butterflies.

import * as THREE from 'three';
import { ease } from './tween.js';
import { sfx } from './sfx.js';
import { mat, mesh, ball } from './pets/parts.js';

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const rand = (a, b) => a + Math.random() * (b - a);

// Everything a scene can set. A scene lists only what it changes; the rest
// comes from BASE. Values are colours ('#rrggbb') or numbers, so that two
// scenes can be blended.
const BASE = {
  skyTop: '#5cb6ff',
  skyMid: '#a9dcff',
  skyBottom: '#eaf7ff',
  fog: '#d9efff',
  fogNear: 30,
  fogFar: 70,
  sun: '#fff2dc',
  sunI: 2.4,
  sunX: 5,
  sunY: 10,
  sunZ: 7,
  hemiSky: '#ffffff',
  hemiGround: '#d6e8c4',
  hemiI: 1.7,
  fill: '#c4dcff',
  fillI: 0.7,
  rim: '#ffe1f0',
  rimI: 0.8,
  cloud: '#ffffff',
  cloudCover: 0.4, // how much of the sky is covered, 0 to 1
  cloudSpeed: 1,
  grass: '#9fe283',
  lip: '#8fd674',
  soil: '#cf9f6e',
  leafA: '#5cc46a', // the big tree
  leafB: '#5cc46a', // the small tree
  bush: '#6fd07a',
  tuft: '#6fc65f', // the little tufts of grass
  rain: 0,
  snow: 0,
  leaves: 0, // leaves drifting down
  petals: 0, // cherry petals drifting down
  wind: 0,
  butterflies: 0,
  rainbow: 0,
  snowman: 0,
  bloom: 0, // extra flowers opening
  lightning: 0,
  disc: 0, // the sun's glow near the horizon
  discX: -5.5,
  discY: 2.5,
  discZ: -18,
  discColor: '#fff1c9',
  bob: 0.06, // how much the island bobs
};

const SCENES = {
  sunny: { icon: '☀️', label: '晴天' },
  cloudy: {
    icon: '☁️',
    label: '多雲',
    skyTop: '#aebccb',
    skyMid: '#cdd7e1',
    skyBottom: '#e9eef3',
    fog: '#dfe6ec',
    sunI: 1.5,
    hemiI: 1.55,
    fillI: 0.5,
    cloud: '#eef2f6',
    cloudCover: 1,
    cloudSpeed: 1.2,
    grass: '#93d67c',
  },
  rain: {
    icon: '🌧️',
    label: '下雨',
    skyTop: '#6c7f93',
    skyMid: '#8fa0b2',
    skyBottom: '#b7c3ce',
    fog: '#aab7c3',
    fogNear: 20,
    fogFar: 55,
    sun: '#dfe8f2',
    sunI: 0.9,
    hemiSky: '#dbe6f2',
    hemiGround: '#b9cdb0',
    hemiI: 1.3,
    fillI: 0.4,
    rimI: 0.4,
    cloud: '#8f9cab',
    cloudCover: 1,
    cloudSpeed: 1.5,
    grass: '#86cf73',
    lip: '#78c468',
    rain: 0.7,
  },
  thunder: {
    icon: '⛈️',
    label: '雷暴',
    skyTop: '#3b4554',
    skyMid: '#576373',
    skyBottom: '#7b8694',
    fog: '#6f7a88',
    fogNear: 16,
    fogFar: 48,
    sun: '#cfd9e6',
    sunI: 0.55,
    hemiSky: '#c3cfdf',
    hemiGround: '#9fb09a',
    hemiI: 1.0,
    fillI: 0.3,
    rimI: 0.3,
    cloud: '#5d6876',
    cloudCover: 1,
    cloudSpeed: 2,
    grass: '#7cc46d',
    lip: '#6fb962',
    rain: 1,
    lightning: 1,
  },
  rainbow: {
    icon: '🌈',
    label: '彩虹',
    skyTop: '#4fa9f5',
    skyMid: '#9fd6ff',
    skyBottom: '#eef9ff',
    fog: '#dcf1ff',
    cloudCover: 0.55,
    rainbow: 1,
  },
  blossom: {
    icon: '🌸',
    label: '櫻花',
    skyTop: '#7cc4ff',
    skyMid: '#bfe4ff',
    skyBottom: '#fff0f5',
    fog: '#f3eefc',
    sunI: 2.2,
    hemiSky: '#fff5fa',
    leafA: '#ffb3d1',
    leafB: '#ff9ec6',
    bush: '#7fd487',
    grass: '#a6e88a',
    tuft: '#77cf66',
    petals: 1,
    bloom: 1,
  },
  autumn: {
    icon: '🍂',
    label: '秋天',
    skyTop: '#8fb6e0',
    skyMid: '#d9dfe0',
    skyBottom: '#fbe8cf',
    fog: '#f1e3d0',
    sun: '#ffe2b8',
    sunI: 2.1,
    hemiSky: '#fff1dc',
    hemiGround: '#d9c79a',
    grass: '#c3cf6b',
    lip: '#b4c25f',
    tuft: '#aebc58',
    leafA: '#f2a03d',
    leafB: '#e2622b',
    bush: '#d9a441',
    leaves: 1,
    leafKinds: ['leafOrange', 'leafRed', 'leafYellow'],
  },
  snow: {
    icon: '❄️',
    label: '下雪',
    skyTop: '#b9c9dc',
    skyMid: '#dbe5ef',
    skyBottom: '#f4f8fb',
    fog: '#e9f0f6',
    fogNear: 18,
    fogFar: 50,
    sun: '#f2f6ff',
    sunI: 1.6,
    hemiSky: '#f4f8ff',
    hemiGround: '#dfe8f0',
    hemiI: 1.75,
    fillI: 0.6,
    cloud: '#eef3f8',
    cloudCover: 0.9,
    cloudSpeed: 0.7,
    grass: '#f3f8ff',
    lip: '#e3ecf7',
    tuft: '#e4edf6',
    soil: '#b99477',
    leafA: '#e8f1f8',
    leafB: '#e8f1f8',
    bush: '#eef5fb',
    snow: 1,
    snowman: 1,
  },
  sunset: {
    icon: '🌇',
    label: '日落',
    skyTop: '#4b5cb5',
    skyMid: '#ff8f6b',
    skyBottom: '#ffd28c',
    fog: '#ffb894',
    fogNear: 22,
    fogFar: 60,
    sun: '#ffa866',
    sunI: 2.3,
    sunX: 9,
    sunY: 3.4,
    sunZ: 3,
    hemiSky: '#ffd2b8',
    hemiGround: '#c79a72',
    hemiI: 1.5,
    fill: '#ff9f80',
    fillI: 0.8,
    rim: '#ff6f91',
    rimI: 0.9,
    cloud: '#ffb6a0',
    cloudCover: 0.55,
    cloudSpeed: 0.8,
    disc: 1,
    discX: 5.5,
    discY: 2.6,
    discColor: '#ffd9a0',
  },
  sunrise: {
    icon: '🌅',
    label: '日出',
    skyTop: '#7fa8e8',
    skyMid: '#ffc2b0',
    skyBottom: '#ffe9bd',
    fog: '#ffe0cf',
    fogNear: 18,
    fogFar: 52,
    sun: '#ffd2a8',
    sunI: 2.1,
    sunX: -9,
    sunY: 3.4,
    sunZ: 3,
    hemiSky: '#ffe3d6',
    hemiGround: '#d9c8aa',
    hemiI: 1.55,
    fill: '#ffc2d0',
    fillI: 0.75,
    rim: '#fff0c0',
    rimI: 0.9,
    cloud: '#ffd9d0',
    cloudCover: 0.5,
    cloudSpeed: 0.7,
    disc: 1,
    discX: -5.5,
    discY: 2.4,
    discColor: '#fff0c9',
  },
  windy: {
    icon: '🌬️',
    label: '大風',
    skyTop: '#6db9f2',
    skyMid: '#b5defa',
    skyBottom: '#eef7fb',
    cloudCover: 0.75,
    cloudSpeed: 6,
    leaves: 1,
    leafKinds: ['leaf'],
    wind: 1,
    bob: 0.11,
  },
  butterflies: {
    icon: '🦋',
    label: '蝴蝶',
    skyTop: '#62b8ff',
    skyMid: '#b2e0ff',
    skyBottom: '#f0faff',
    sunI: 2.3,
    grass: '#a8e88c',
    bush: '#7ad486',
    butterflies: 1,
    bloom: 1,
  },
};

/** For the weather menu: id, icon and label of every scene. */
export const WEATHER_LIST = Object.entries(SCENES).map(([id, scene]) => ({ id, icon: scene.icon, label: scene.label }));

function params(scene) {
  const out = {};
  for (const [key, value] of Object.entries({ ...BASE, ...scene })) {
    if (typeof value === 'number') out[key] = value;
    else if (typeof value === 'string' && value[0] === '#') out[key] = new THREE.Color(value);
  }
  return out;
}

function copyParams(source) {
  const out = {};
  for (const [key, value] of Object.entries(source)) out[key] = value.isColor ? value.clone() : value;
  return out;
}

function blend(out, a, b, k) {
  for (const key of Object.keys(out)) {
    if (out[key].isColor) out[key].copy(a[key]).lerp(b[key], k);
    else out[key] = a[key] + (b[key] - a[key]) * k;
  }
}

// ---- rain -------------------------------------------------------------------

const RAIN_COUNT = 520;

function buildRain(parent) {
  const drops = new Float32Array(RAIN_COUNT * 3);
  const speed = new Float32Array(RAIN_COUNT);
  for (let i = 0; i < RAIN_COUNT; i++) {
    drops[i * 3] = rand(-9, 9);
    drops[i * 3 + 1] = rand(-2, 9);
    drops[i * 3 + 2] = rand(-6, 5);
    speed[i] = rand(11, 17);
  }
  const positions = new Float32Array(RAIN_COUNT * 6);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const lines = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: 0xdcecff, transparent: true, opacity: 0.6, depthWrite: false }));
  lines.frustumCulled = false;
  lines.visible = false;
  parent.add(lines);
  return { lines, drops, speed, positions };
}

function updateRain(rain, dt, level, wind) {
  if (level < 0.02) {
    rain.lines.visible = false;
    return;
  }
  rain.lines.visible = true;
  const count = Math.floor(RAIN_COUNT * Math.min(level, 1));
  const { drops, speed, positions } = rain;
  for (let i = 0; i < count; i++) {
    let x = drops[i * 3] + wind * 5 * dt;
    let y = drops[i * 3 + 1] - speed[i] * dt;
    if (y < -2) {
      y = rand(8, 10);
      x = rand(-9, 9);
      drops[i * 3 + 2] = rand(-6, 5);
    }
    drops[i * 3] = x;
    drops[i * 3 + 1] = y;
    const length = 0.26 + speed[i] * 0.014;
    positions[i * 6] = x;
    positions[i * 6 + 1] = y;
    positions[i * 6 + 2] = drops[i * 3 + 2];
    positions[i * 6 + 3] = x - wind * length * 0.6;
    positions[i * 6 + 4] = y + length;
    positions[i * 6 + 5] = drops[i * 3 + 2];
  }
  rain.lines.geometry.setDrawRange(0, count * 2);
  rain.lines.geometry.attributes.position.needsUpdate = true;
}

// ---- snow -------------------------------------------------------------------

const SNOW_COUNT = 420;

function softDot() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.9)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

function buildSnow(parent) {
  const flakes = new Float32Array(SNOW_COUNT * 4); // x, y, z, phase
  for (let i = 0; i < SNOW_COUNT; i++) {
    flakes[i * 4] = rand(-9, 9);
    flakes[i * 4 + 1] = rand(-2, 9);
    flakes[i * 4 + 2] = rand(-6, 5);
    flakes[i * 4 + 3] = rand(0, 6.28);
  }
  const positions = new Float32Array(SNOW_COUNT * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const points = new THREE.Points(geometry, new THREE.PointsMaterial({ size: 0.14, map: softDot(), transparent: true, depthWrite: false, opacity: 0.95 }));
  points.frustumCulled = false;
  points.visible = false;
  parent.add(points);
  return { points, flakes, positions };
}

function updateSnow(snow, dt, time, level, wind) {
  if (level < 0.02) {
    snow.points.visible = false;
    return;
  }
  snow.points.visible = true;
  const count = Math.floor(SNOW_COUNT * Math.min(level, 1));
  const { flakes, positions } = snow;
  for (let i = 0; i < count; i++) {
    const phase = flakes[i * 4 + 3];
    let x = flakes[i * 4] + (Math.sin(time * 1.3 + phase) * 0.4 + wind * 3) * dt;
    let y = flakes[i * 4 + 1] - (0.75 + (phase % 1) * 0.6) * dt;
    if (y < -2) {
      y = rand(8, 10);
      x = rand(-9, 9);
      flakes[i * 4 + 2] = rand(-6, 5);
    }
    if (x > 9) x -= 18;
    if (x < -9) x += 18;
    flakes[i * 4] = x;
    flakes[i * 4 + 1] = y;
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = flakes[i * 4 + 2];
  }
  snow.points.geometry.setDrawRange(0, count);
  snow.points.geometry.attributes.position.needsUpdate = true;
}

// ---- rainbow, sun glow, lightning --------------------------------------------

const RAINBOW_BANDS = ['#ff5a5a', '#ff9a3c', '#ffe14a', '#6fdc6f', '#4db8ff', '#6a6cff', '#b06cff'];

function buildRainbow(parent) {
  const group = new THREE.Group();
  RAINBOW_BANDS.forEach((color, i) => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(3.6 + i * 0.3, 3.9 + i * 0.3, 72, 1, 0, Math.PI),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, fog: false }),
    );
    group.add(ring);
  });
  group.position.set(0, -0.8, -11);
  group.visible = false;
  parent.add(group);
  return group;
}

function buildDisc(parent) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.22, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.28)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  sprite.scale.set(9, 9, 1);
  sprite.visible = false;
  parent.add(sprite);
  return sprite;
}

function buildBolt(parent) {
  const group = new THREE.Group();
  // Five lines side by side, so the bolt is not a hairline.
  for (let i = 0; i < 5; i++) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(10 * 3), 3));
    const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, fog: false }));
    line.frustumCulled = false;
    group.add(line);
  }
  group.visible = false;
  parent.add(group);
  return group;
}

function strikeBolt(bolt) {
  // In front of the clouds and behind the island, so nothing hides it.
  const start = rand(-4, 4);
  const zig = Array.from({ length: 10 }, () => rand(-0.45, 0.45));
  bolt.children.forEach((line, n) => {
    const position = line.geometry.attributes.position;
    let x = start + (n - 2) * 0.05;
    for (let i = 0; i < 10; i++) {
      position.setXYZ(i, x, 9 - i * 0.95, -6.5);
      x += zig[i];
    }
    position.needsUpdate = true;
  });
}

// ---- butterflies -------------------------------------------------------------

const BUTTERFLY_COLORS = [0xff922b, 0x4dabf7, 0xff6b9d, 0xffd43b, 0xffffff, 0xb197fc, 0xff6b6b, 0x63e6be];

function buildButterflies(parent) {
  const shape = new THREE.CircleGeometry(1, 14);
  shape.rotateX(-Math.PI / 2); // lie flat
  return BUTTERFLY_COLORS.map((color, i) => {
    const root = new THREE.Group();
    const body = mesh(new THREE.CapsuleGeometry(0.016, 0.12, 3, 6), mat(0x3a2f3f), { cast: false });
    body.rotation.x = Math.PI / 2;
    root.add(body);
    const wingMat = new THREE.MeshStandardMaterial({ color, roughness: 0.8, side: THREE.DoubleSide });
    const wings = [-1, 1].map((side) => {
      const pivot = new THREE.Group();
      const upper = new THREE.Mesh(shape, wingMat);
      upper.scale.set(0.085, 1, 0.075);
      upper.position.set(side * 0.08, 0, 0.045);
      const lower = new THREE.Mesh(shape, wingMat);
      lower.scale.set(0.06, 1, 0.055);
      lower.position.set(side * 0.058, 0, -0.07);
      pivot.add(upper, lower);
      root.add(pivot);
      return pivot;
    });
    root.scale.setScalar(0);
    root.visible = false;
    parent.add(root);
    return {
      root,
      wings,
      phase: i * 1.7,
      speed: 0.35 + (i % 4) * 0.08,
      cx: (i % 2 ? 1 : -1) * (0.5 + (i % 3) * 0.8),
      cz: -0.6 + (i % 5) * 0.55,
      rx: 1.1 + (i % 3) * 0.6,
      rz: 0.8 + (i % 2) * 0.7,
      cy: 0.8 + (i % 4) * 0.35,
      size: 1.5 + (i % 3) * 0.3,
    };
  });
}

function updateButterflies(list, time, level) {
  for (const b of list) {
    if (level < 0.02) {
      b.root.visible = false;
      continue;
    }
    b.root.visible = true;
    const a = time * b.speed + b.phase;
    let x = b.cx + Math.sin(a) * b.rx + Math.sin(a * 2.3) * 0.3;
    const z = b.cz + Math.cos(a * 0.8) * b.rz;
    const y = b.cy + Math.sin(a * 1.7) * 0.3 + Math.abs(Math.sin(a * 5)) * 0.06;
    // Keep clear of the pet in the middle.
    const dx = x;
    const dz = z - 0.3;
    const d = Math.hypot(dx, dz);
    if (d < 1.35) {
      const k = d > 1e-3 ? 1.35 / d : 0;
      x = d > 1e-3 ? dx * k : 1.35;
    }
    const mx = x - b.root.position.x;
    const mz = z - b.root.position.z;
    if (mx * mx + mz * mz > 1e-8) b.root.rotation.y = Math.atan2(mx, mz);
    b.root.position.set(x, y, z);
    const flap = 0.45 + (Math.sin(time * 16 + b.phase) * 0.5 + 0.5) * 0.95; // wings held up in a V
    b.wings[0].rotation.z = -flap;
    b.wings[1].rotation.z = flap;
    b.root.rotation.z = Math.sin(a * 1.3) * 0.35; // a little banking, so they are not seen edge-on
    b.root.scale.setScalar(b.size * level);
  }
}

// ---- snowman and extra flowers -----------------------------------------------

function buildSnowman(parent) {
  const root = new THREE.Group();
  const snow = mat(0xffffff, { roughness: 1 });
  const coal = mat(0x2a1f2d);
  const add = (m, x, y, z) => {
    m.position.set(x, y, z);
    root.add(m);
    return m;
  };
  add(ball(0.36, snow), 0, 0.3, 0);
  add(ball(0.26, snow), 0, 0.76, 0);
  add(ball(0.19, snow), 0, 1.12, 0);
  for (const side of [-1, 1]) add(ball(0.028, coal, null, { cast: false, seg: [8, 6] }), side * 0.07, 1.17, 0.168);
  const nose = mesh(new THREE.ConeGeometry(0.035, 0.16, 8), mat(0xff922b), { cast: false });
  nose.rotation.x = Math.PI / 2;
  add(nose, 0, 1.11, 0.24);
  for (const y of [0.66, 0.76, 0.86]) add(ball(0.025, coal, null, { cast: false, seg: [8, 6] }), 0, y, Math.sqrt(0.0676 - (y - 0.76) ** 2));
  const scarf = mesh(new THREE.TorusGeometry(0.17, 0.045, 8, 20), mat(0xff6b6b));
  scarf.rotation.x = Math.PI / 2;
  add(scarf, 0, 0.97, 0);
  const stick = mat(0x8a5a3c);
  for (const side of [-1, 1]) {
    const arm = mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.42, 6), stick);
    arm.rotation.z = side * 1.1;
    add(arm, side * 0.4, 0.86, 0);
  }
  const hat = mat(0x3b4a6b);
  add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 20), hat), 0, 1.29, 0);
  add(mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.16, 20), hat), 0, 1.38, 0);
  root.position.set(-2.75, 0, 0.75); // to the side, so it never stands in front of the pet
  root.scale.setScalar(0);
  root.visible = false;
  parent.add(root);
  return root;
}

// [x, z, petal colour]
const BLOOM_SPOTS = [
  [-0.6, 2.7, 0xff8fb1],
  [0.3, 3.25, 0xffffff],
  [-2.3, 2.5, 0xc59bff],
  [2.75, 2.3, 0xffd84a],
  [-3.35, -1.2, 0xff8fb1],
  [3.15, -1.55, 0xffffff],
  [-0.3, -2.3, 0xffd84a],
  [0.9, -2.5, 0xff8fb1],
  [-2.45, 2.45, 0xc59bff],
  [2.55, 0.3, 0xff8fb1],
];

function buildBlooms(parent) {
  return BLOOM_SPOTS.map(([x, z, color], i) => {
    const g = new THREE.Group();
    const stem = mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.36, 6), mat(0x5fb85a));
    stem.position.y = 0.18;
    g.add(stem);
    const petalMat = mat(color);
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2;
      const petal = ball(0.085, petalMat, [1, 0.55, 1], { seg: [10, 8] });
      petal.position.set(Math.cos(a) * 0.11, 0.38, Math.sin(a) * 0.11);
      g.add(petal);
    }
    const centre = ball(0.07, mat(0xffd84a), null, { seg: [10, 8] });
    centre.position.y = 0.41;
    g.add(centre);
    g.position.set(x, 0, z);
    g.rotation.y = i * 1.3;
    g.scale.setScalar(0);
    g.visible = false;
    parent.add(g);
    return { group: g, size: 1.15 + (i % 3) * 0.15 };
  });
}

// ---- the weather itself ------------------------------------------------------

export class Weather {
  constructor(stage, particles) {
    this.stage = stage;
    this.particles = particles;
    this.name = 'sunny';
    this.auto = true;
    this.timer = rand(45, 75); // seconds until the next change when on auto
    this.now = params(SCENES.sunny);
    this.from = copyParams(this.now);
    this.to = copyParams(this.now);
    this.k = 1;
    this.seconds = 1;
    this.flash = 0;
    this.strike = 3;
    this.boltTime = 0;
    this.leafClock = 0;
    this.petalClock = 0;
    this.streakClock = 0;
    this.skyKey = '';
    this.onChange = null;
    this.origin = new THREE.Vector3();

    this.rain = buildRain(stage.scene);
    this.snow = buildSnow(stage.scene);
    this.rainbow = buildRainbow(stage.scene);
    this.disc = buildDisc(stage.scene);
    this.bolt = buildBolt(stage.scene);
    this.butterflies = buildButterflies(stage.world);
    this.snowman = buildSnowman(stage.world);
    this.blooms = buildBlooms(stage.world);
    this.apply(0, true);
  }

  /** Changes the scene, cross-fading over `seconds`. */
  set(name, seconds = 4) {
    if (!SCENES[name] || name === this.name) return;
    this.name = name;
    this.from = copyParams(this.now);
    this.to = params(SCENES[name]);
    this.seconds = Math.max(seconds, 1e-3);
    this.k = seconds <= 0 ? 1 : 0;
    if (seconds <= 0) this.now = copyParams(this.to);
    if (this.onChange) this.onChange(name);
  }

  /** Picks a different scene at random. */
  random() {
    const names = Object.keys(SCENES).filter((n) => n !== this.name);
    this.set(names[Math.floor(Math.random() * names.length)]);
  }

  update(dt, time) {
    if (this.k < 1) {
      this.k = Math.min(1, this.k + dt / this.seconds);
      blend(this.now, this.from, this.to, ease.inOutSine(this.k));
    }
    if (this.auto) {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.timer = rand(45, 80);
        this.random();
      }
    }
    this.updateLightning(dt);
    this.flash = Math.max(0, this.flash - dt * 4);
    this.apply(dt, false);
    this.updateEffects(dt, time);
  }

  updateLightning(dt) {
    if (this.boltTime > 0) {
      this.boltTime -= dt;
      this.bolt.visible = this.boltTime > 0;
    }
    if (this.now.lightning < 0.5) return;
    this.strike -= dt;
    if (this.strike > 0) return;
    this.strike = rand(2.5, 7);
    this.flash = 1;
    this.boltTime = 0.22;
    strikeBolt(this.bolt);
    this.bolt.visible = true;
    sfx.thunder();
  }

  /** Puts the blended values into the sky, the lights and the scenery. */
  apply(dt, snap) {
    const { stage, now: p } = this;
    this.drawSky();
    const fog = stage.scene.fog;
    fog.color.copy(p.fog);
    fog.near = p.fogNear;
    fog.far = p.fogFar;

    const { sun, hemi, fill, rim, mats } = stage;
    sun.color.copy(p.sun);
    sun.intensity = p.sunI + this.flash * 3.5;
    sun.position.set(p.sunX, p.sunY, p.sunZ);
    hemi.color.copy(p.hemiSky);
    hemi.groundColor.copy(p.hemiGround);
    hemi.intensity = p.hemiI + this.flash * 2.2;
    fill.color.copy(p.fill);
    fill.intensity = p.fillI;
    rim.color.copy(p.rim);
    rim.intensity = p.rimI;

    stage.cloudMat.color.copy(p.cloud);
    const follow = snap ? 1 : 1 - Math.exp(-dt * 2.5);
    for (const cloud of stage.clouds) {
      const want = cloud.rank < p.cloudCover ? cloud.scale : 0;
      const s = cloud.group.scale.x + (want - cloud.group.scale.x) * follow;
      cloud.group.scale.setScalar(s);
      cloud.group.visible = s > 0.03;
    }

    mats.grass.color.copy(p.grass);
    mats.lip.color.copy(p.lip);
    mats.soil.color.copy(p.soil);
    if (mats.trees[0]) mats.trees[0].color.copy(p.leafA);
    if (mats.trees[1]) mats.trees[1].color.copy(p.leafB);
    for (const m of mats.bushes) m.color.copy(p.bush);
    if (mats.tuft) mats.tuft.color.copy(p.tuft);

    stage.bob = p.bob;
    stage.cloudSpeed = p.cloudSpeed;
  }

  drawSky() {
    const { canvas, ctx, tex } = this.stage.sky;
    const { skyTop, skyMid, skyBottom } = this.now;
    const key = `${skyTop.getHexString()}${skyMid.getHexString()}${skyBottom.getHexString()}${Math.round(this.flash * 10)}`;
    if (key === this.skyKey) return;
    this.skyKey = key;
    const white = new THREE.Color(0xffffff);
    const css = (c) => `#${c.clone().lerp(white, this.flash * 0.3).getHexString()}`;
    const g = ctx.createLinearGradient(0, 0, 0, canvas.height);
    g.addColorStop(0, css(skyTop));
    g.addColorStop(0.55, css(skyMid));
    g.addColorStop(1, css(skyBottom));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    tex.needsUpdate = true;
  }

  updateEffects(dt, time) {
    const { now: p, particles } = this;
    updateRain(this.rain, dt, p.rain, p.wind);
    updateSnow(this.snow, dt, time, p.snow, p.wind);
    updateButterflies(this.butterflies, time, p.butterflies);

    // The rainbow and the sun's glow.
    this.rainbow.visible = p.rainbow > 0.02;
    for (const ring of this.rainbow.children) ring.material.opacity = p.rainbow * 0.72;
    this.disc.visible = p.disc > 0.02;
    this.disc.material.opacity = p.disc;
    this.disc.material.color.copy(p.discColor);
    this.disc.position.set(p.discX, p.discY, p.discZ);

    // The snowman pops up out of the snow.
    this.snowman.visible = p.snowman > 0.02;
    this.snowman.scale.setScalar(Math.max(ease.outBack(clamp01(p.snowman)), 0.001));

    // Extra flowers open one after another.
    this.blooms.forEach((flower, i) => {
      const k = clamp01(p.bloom * 1.9 - i * 0.08);
      flower.group.visible = k > 0.01;
      flower.group.scale.setScalar(Math.max(ease.outBack(k) * flower.size, 0.001));
    });

    // Leaves, petals and streaks of wind drift across the island.
    const scene = SCENES[this.name];
    const kinds = scene.leafKinds || ['leaf'];
    if (p.leaves > 0.02) {
      this.leafClock += dt * 9 * p.leaves;
      while (this.leafClock >= 1) {
        this.leafClock -= 1;
        this.origin.set(rand(-6, 4), rand(3.2, 4.8), rand(-3.5, 3.5));
        particles.emit(kinds[Math.floor(Math.random() * kinds.length)], this.origin, { count: 1, spread: 0, speed: 0.3, sideways: 0.5, life: 2.2, size: 0.24, drift: [p.wind * 5, 0, 0] });
      }
    }
    if (p.petals > 0.02) {
      this.petalClock += dt * 10 * p.petals;
      while (this.petalClock >= 1) {
        this.petalClock -= 1;
        this.origin.set(rand(-5, 5), rand(3.2, 4.8), rand(-3.5, 3.5));
        particles.emit('petal', this.origin, { count: 1, spread: 0, speed: 0.2, sideways: 0.7, life: 3, size: 0.17, drift: [p.wind * 5, 0, 0] });
      }
    }
    if (p.wind > 0.02) {
      this.streakClock += dt * 8 * p.wind;
      while (this.streakClock >= 1) {
        this.streakClock -= 1;
        this.origin.set(rand(-8, -3), rand(0.6, 5), rand(-4, 3));
        particles.emit('streak', this.origin, { count: 1, spread: 0, speed: 0, sideways: 0, life: 1.2, size: 1.1, jitter: 0, drift: [rand(8, 11), 0, 0] });
      }
    }

    sfx.ambience('rain', p.rain, 2200, 0.05);
    sfx.ambience('wind', p.wind, 520 + 240 * Math.sin(time * 0.7), 0.07);
  }
}
