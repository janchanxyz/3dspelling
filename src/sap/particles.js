// Lightweight sprite particles: hearts, stars, tears, sleepy Zs, sparkles,
// crumbs and confetti. All textures are drawn on a canvas at start-up.

import * as THREE from 'three';

const SIZE = 128;

function canvasTexture(draw) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  draw(ctx);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function heart(ctx) {
  ctx.translate(SIZE / 2, SIZE / 2 + 6);
  ctx.scale(1.25, 1.25);
  ctx.beginPath();
  ctx.moveTo(0, 30);
  ctx.bezierCurveTo(-48, -2, -30, -44, 0, -18);
  ctx.bezierCurveTo(30, -44, 48, -2, 0, 30);
  ctx.closePath();
  ctx.fillStyle = '#ff5c8a';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#e03a6b';
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(-15, -14, 7, 5, -0.6, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fill();
}

function star(ctx) {
  ctx.translate(SIZE / 2, SIZE / 2);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 52 : 23;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fillStyle = '#ffd43b';
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#f5a623';
  ctx.stroke();
}

function tear(ctx) {
  ctx.translate(SIZE / 2, SIZE / 2);
  ctx.beginPath();
  ctx.moveTo(0, -46);
  ctx.bezierCurveTo(30, -6, 34, 14, 0, 44);
  ctx.bezierCurveTo(-34, 14, -30, -6, 0, -46);
  ctx.closePath();
  ctx.fillStyle = '#7cc8ff';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#4aa3e8';
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(-9, 10, 5, 9, 0.3, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fill();
}

function zzz(ctx) {
  ctx.font = '900 96px "Arial Rounded MT Bold", "Trebuchet MS", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 12;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#ffffff';
  ctx.strokeText('Z', SIZE / 2, SIZE / 2 + 6);
  ctx.fillStyle = '#6f8cff';
  ctx.fillText('Z', SIZE / 2, SIZE / 2 + 6);
}

function sparkle(ctx) {
  ctx.translate(SIZE / 2, SIZE / 2);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? 54 : 11;
    const a = (i * Math.PI) / 4;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fillStyle = '#fff3a8';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#ffd24a';
  ctx.stroke();
}

function crumb(ctx) {
  ctx.beginPath();
  ctx.arc(SIZE / 2, SIZE / 2, 34, 0, Math.PI * 2);
  ctx.fillStyle = '#e0a458';
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#b97a34';
  ctx.stroke();
}

function note(ctx) {
  ctx.translate(SIZE / 2, SIZE / 2);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const draw = () => {
    ctx.beginPath();
    ctx.ellipse(-14, 28, 21, 16, -0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(4, 24);
    ctx.lineTo(4, -40);
    ctx.quadraticCurveTo(30, -32, 30, -4);
    ctx.lineWidth = 10;
    ctx.stroke();
  };
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  draw();
  ctx.strokeStyle = '#8b5cf6';
  ctx.fillStyle = '#8b5cf6';
  draw();
}


function leaf(ctx) {
  ctx.translate(SIZE / 2, SIZE / 2);
  ctx.rotate(-0.6);
  ctx.beginPath();
  ctx.moveTo(-46, 0);
  ctx.quadraticCurveTo(-8, -36, 46, 0);
  ctx.quadraticCurveTo(-8, 36, -46, 0);
  ctx.closePath();
  ctx.fillStyle = '#5cc46a';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#3f9e50';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-44, 0);
  ctx.lineTo(40, 0);
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#3f9e50';
  ctx.stroke();
}


function leafShape(fill, stroke) {
  return (ctx) => {
    ctx.translate(SIZE / 2, SIZE / 2);
    ctx.rotate(-0.6);
    ctx.beginPath();
    ctx.moveTo(-46, 0);
    ctx.quadraticCurveTo(-8, -36, 46, 0);
    ctx.quadraticCurveTo(-8, 36, -46, 0);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = stroke;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-44, 0);
    ctx.lineTo(40, 0);
    ctx.lineWidth = 4;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  };
}

function petal(ctx) {
  ctx.translate(SIZE / 2, SIZE / 2);
  ctx.rotate(0.5);
  ctx.beginPath();
  ctx.moveTo(0, 44);
  ctx.bezierCurveTo(40, 10, 30, -44, 0, -44);
  ctx.bezierCurveTo(-30, -44, -40, 10, 0, 44);
  ctx.closePath();
  ctx.fillStyle = '#ffc2dc';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#ff9ec6';
  ctx.stroke();
}

function streak(ctx) {
  const g = ctx.createLinearGradient(0, 0, SIZE, 0);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.7)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(4, 64);
  ctx.quadraticCurveTo(64, 50, 124, 64);
  ctx.quadraticCurveTo(64, 72, 4, 64);
  ctx.fill();
}

function dust(ctx) {
  const g = ctx.createRadialGradient(SIZE / 2, SIZE / 2, 4, SIZE / 2, SIZE / 2, 54);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, SIZE, SIZE);
}

const CONFETTI = ['#ff6b81', '#ffd43b', '#4dabf7', '#69db7c', '#b197fc', '#ffa94d'];

function makeTextures() {
  const tex = {
    heart: canvasTexture(heart),
    star: canvasTexture(star),
    tear: canvasTexture(tear),
    zzz: canvasTexture(zzz),
    note: canvasTexture(note),
    sparkle: canvasTexture(sparkle),
    crumb: canvasTexture(crumb),
    dust: canvasTexture(dust),
    leaf: canvasTexture(leaf),
    leafOrange: canvasTexture(leafShape('#f2a03d', '#c97a22')),
    leafRed: canvasTexture(leafShape('#e2622b', '#b4471a')),
    leafYellow: canvasTexture(leafShape('#f2cf4a', '#c9a52a')),
    petal: canvasTexture(petal),
    streak: canvasTexture(streak),
  };
  CONFETTI.forEach((color, i) => {
    tex[`confetti${i}`] = canvasTexture((ctx) => {
      ctx.translate(SIZE / 2, SIZE / 2);
      ctx.rotate(0.5);
      ctx.fillStyle = color;
      ctx.fillRect(-34, -16, 68, 32);
    });
  });
  return tex;
}

const POOL_SIZE = 160;
const GRAVITY = { tear: 5.5, crumb: 6, confetti: 2.2, zzz: -0.5, note: -0.5, heart: -0.6, star: -0.4, sparkle: -0.2, dust: 0.4, leaf: 2.2, leafOrange: 2.2, leafRed: 2.2, leafYellow: 2.2, petal: 1.1 };

export class Particles {
  constructor(parent) {
    this.textures = makeTextures();
    this.pool = [];
    this.group = new THREE.Group();
    parent.add(this.group);
    for (let i = 0; i < POOL_SIZE; i++) {
      const material = new THREE.SpriteMaterial({ transparent: true, depthWrite: false });
      const sprite = new THREE.Sprite(material);
      sprite.visible = false;
      this.group.add(sprite);
      this.pool.push({ sprite, alive: false });
    }
    this.cursor = 0;
  }

  /**
   * Emits `count` particles of a kind around `origin`.
   *
   * spread: random horizontal offset, speed: initial upward speed,
   * life: seconds, size: sprite size in world units.
   */
  emit(kind, origin, { count = 1, spread = 0.3, speed = 1.5, sideways = 1, life = 1, size = 0.4, jitter = 0.5, drift = null } = {}) {
    for (let n = 0; n < count; n++) {
      const p = this.pool[this.cursor];
      this.cursor = (this.cursor + 1) % this.pool.length;

      const name = kind === 'confetti' ? `confetti${Math.floor(Math.random() * CONFETTI.length)}` : kind;
      p.sprite.material.map = this.textures[name];
      p.sprite.material.rotation = kind === 'zzz' || kind === 'streak' ? 0 : (Math.random() - 0.5) * 0.8;
      p.sprite.material.opacity = 1;
      p.sprite.material.needsUpdate = true;
      p.sprite.visible = true;
      p.sprite.position.set(
        origin.x + (Math.random() - 0.5) * spread * 2,
        origin.y + (Math.random() - 0.5) * spread,
        origin.z + (Math.random() - 0.5) * spread * 0.6 + 0.3,
      );
      p.vel = new THREE.Vector3(
        (Math.random() - 0.5) * sideways * 2,
        speed * (1 - jitter * Math.random()),
        (Math.random() - 0.5) * sideways,
      );
      if (drift) {
        p.vel.x += drift[0];
        p.vel.y += drift[1];
        p.vel.z += drift[2];
      }
      p.gravity = GRAVITY[kind] ?? 0;
      p.life = life * (0.75 + Math.random() * 0.5);
      p.age = 0;
      p.size = size * (0.75 + Math.random() * 0.5);
      p.spin = kind === 'zzz' || kind === 'streak' ? 0 : kind === 'confetti' || kind.startsWith('leaf') ? (Math.random() - 0.5) * 9 : (Math.random() - 0.5) * 2;
      p.kind = kind;
      p.alive = true;
    }
  }

  update(dt) {
    for (const p of this.pool) {
      if (!p.alive) continue;
      p.age += dt;
      const t = p.age / p.life;
      if (t >= 1) {
        p.alive = false;
        p.sprite.visible = false;
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.sprite.position.addScaledVector(p.vel, dt);
      p.sprite.material.rotation += p.spin * dt;
      // Pop in quickly, then fade out over the last third of the life.
      const grow = Math.min(t / 0.15, 1);
      const s = p.size * (0.4 + 0.6 * grow);
      p.sprite.scale.set(s, s, 1);
      p.sprite.material.opacity = t < 0.65 ? 1 : 1 - (t - 0.65) / 0.35;
    }
  }
}
