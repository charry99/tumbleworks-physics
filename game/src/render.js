// Rendering. Everything is drawn on one 2D canvas: a dusk workshop backdrop,
// bodies filled with procedural material textures (wood grain, steel rivets,
// rubber speckle, foam bubbles, ice sheen), pin joints as bolts, particles
// for impacts and explosions, and a soft shadow under every part so weight
// reads at a glance. Textures are generated once and reused as patterns.

import { MATERIALS } from './bodies.js';
import { FIELD, GROUND } from './config.js';
import { makeRng, range } from './random.js';

let backdrop = null;
const patterns = {};
let particles = [];
let rings = [];
let shake = 0;

function buildBackdrop(w, h) {
  backdrop = document.createElement('canvas');
  backdrop.width = w;
  backdrop.height = h;
  const g = backdrop.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#1d2b4f');
  sky.addColorStop(0.55, '#3a4a7a');
  sky.addColorStop(0.82, '#8a6a8e');
  sky.addColorStop(1, '#d99a6c');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  // Low sun glow.
  const sun = g.createRadialGradient(w * 0.78, h * 0.62, 10, w * 0.78, h * 0.62, w * 0.34);
  sun.addColorStop(0, 'rgba(255, 205, 130, 0.55)');
  sun.addColorStop(1, 'rgba(255, 205, 130, 0)');
  g.fillStyle = sun;
  g.fillRect(0, 0, w, h);
  // Distant workshop skyline: cranes, tanks, rooftops.
  const rng = makeRng(97);
  g.fillStyle = 'rgba(24, 30, 58, 0.75)';
  let x = -10;
  while (x < w + 10) {
    const bw = range(rng, 46, 130);
    const bh = range(rng, h * 0.1, h * 0.3);
    g.fillRect(x, h - GROUND - bh, bw, bh);
    if (rng() > 0.6) g.fillRect(x + bw * 0.3, h - GROUND - bh - 16, bw * 0.4, 16);
    x += bw + range(rng, 4, 26);
  }
  // Crane silhouette.
  g.strokeStyle = 'rgba(18, 24, 48, 0.85)';
  g.lineWidth = 5;
  const cx = w * 0.14;
  const top = h * 0.16;
  g.beginPath();
  g.moveTo(cx, h - GROUND);
  g.lineTo(cx, top);
  g.lineTo(cx + w * 0.2, top);
  g.moveTo(cx + w * 0.16, top);
  g.lineTo(cx + w * 0.16, top + 52);
  g.stroke();
  g.fillStyle = 'rgba(18, 24, 48, 0.85)';
  g.fillRect(cx + w * 0.16 - 9, top + 52, 18, 14);
  // Ground slab.
  g.fillStyle = '#232a3d';
  g.fillRect(0, h - GROUND, w, GROUND);
  g.fillStyle = '#39415c';
  g.fillRect(0, h - GROUND, w, 3);
  // Faint measurement grid on the playfield.
  g.strokeStyle = 'rgba(180, 200, 255, 0.05)';
  g.lineWidth = 1;
  for (let gx = 0; gx < w; gx += 64) {
    g.beginPath();
    g.moveTo(gx, 0);
    g.lineTo(gx, h - GROUND);
    g.stroke();
  }
  for (let gy = 0; gy < h - GROUND; gy += 64) {
    g.beginPath();
    g.moveTo(0, gy);
    g.lineTo(w, gy);
    g.stroke();
  }
}

function makeTexture(material) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext('2d');
  const mat = MATERIALS[material];
  const rng = makeRng(material.length * 131 + 7);
  g.fillStyle = mat.base;
  g.fillRect(0, 0, size, size);
  if (material === 'wood') {
    g.strokeStyle = mat.dark;
    g.globalAlpha = 0.35;
    for (let i = 0; i < 9; i++) {
      const y = (i / 9) * size + range(rng, -4, 4);
      g.lineWidth = range(rng, 1, 2.6);
      g.beginPath();
      g.moveTo(0, y);
      g.bezierCurveTo(size * 0.3, y + range(rng, -5, 5), size * 0.7, y + range(rng, -5, 5), size, y);
      g.stroke();
    }
    g.globalAlpha = 1;
  } else if (material === 'steel') {
    g.strokeStyle = mat.dark;
    g.globalAlpha = 0.5;
    g.lineWidth = 2;
    g.strokeRect(6, 6, size - 12, size - 12);
    g.globalAlpha = 1;
    g.fillStyle = mat.light;
    for (const [rx, ry] of [[14, 14], [size - 14, 14], [14, size - 14], [size - 14, size - 14], [size / 2, size / 2]]) {
      g.beginPath();
      g.arc(rx, ry, 4, 0, Math.PI * 2);
      g.fill();
    }
  } else if (material === 'rubber') {
    g.fillStyle = mat.dark;
    for (let i = 0; i < 90; i++) {
      g.globalAlpha = range(rng, 0.15, 0.4);
      g.beginPath();
      g.arc(range(rng, 0, size), range(rng, 0, size), range(rng, 1, 3), 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  } else if (material === 'foam') {
    g.strokeStyle = mat.dark;
    for (let i = 0; i < 26; i++) {
      g.globalAlpha = range(rng, 0.25, 0.5);
      g.lineWidth = 1.4;
      g.beginPath();
      g.arc(range(rng, 0, size), range(rng, 0, size), range(rng, 3, 9), 0, Math.PI * 2);
      g.stroke();
    }
    g.globalAlpha = 1;
  } else if (material === 'ice') {
    g.strokeStyle = mat.light;
    g.globalAlpha = 0.7;
    g.lineWidth = 1.6;
    for (let i = 0; i < 7; i++) {
      const x = range(rng, 0, size);
      const y = range(rng, 0, size);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + range(rng, -34, 34), y + range(rng, -34, 34));
      g.stroke();
    }
    g.globalAlpha = 1;
  }
  return canvas;
}

export function initRenderer(ctx) {
  buildBackdrop(FIELD.width, FIELD.height);
  for (const name of Object.keys(MATERIALS)) {
    patterns[name] = ctx.createPattern(makeTexture(name), 'repeat');
  }
}

/** Spawn a burst of particles (explosions, hard impacts, rocket exhaust). */
export function burst(x, y, count, color, speed, life, gravity = 300) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.7);
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * v,
      vy: Math.sin(angle) * v - speed * 0.25,
      life: life * (0.5 + Math.random() * 0.5),
      age: 0,
      color,
      size: 2 + Math.random() * 3.5,
      gravity,
    });
  }
}

export function explosionRing(x, y) {
  rings.push({ x, y, radius: 12, alpha: 0.85 });
  shake = Math.min(14, shake + 9);
}

function stepEffects(dt) {
  particles = particles.filter((p) => (p.age += dt) < p.life);
  for (const p of particles) {
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  rings = rings.filter((r) => (r.radius += 620 * dt) < 300);
  for (const r of rings) r.alpha = Math.max(0, 0.85 * (1 - r.radius / 300));
  shake *= Math.pow(0.001, dt);
  if (shake < 0.1) shake = 0;
}

function drawBody(ctx, body, time) {
  const mat = MATERIALS[body.material] || MATERIALS.wood;
  ctx.save();
  ctx.translate(body.pos.x, body.pos.y);
  ctx.rotate(body.angle);
  // Soft shadow blob under the part.
  ctx.save();
  ctx.rotate(-body.angle);
  ctx.fillStyle = 'rgba(8, 10, 20, 0.28)';
  ctx.beginPath();
  const sr = body.kind === 'circle' ? body.r : Math.max(body.hw, body.hh);
  ctx.ellipse(3, sr * 0.92, sr * 1.02, sr * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (body.kind === 'box') {
    const r = Math.min(5, body.hw, body.hh);
    ctx.beginPath();
    ctx.roundRect(-body.hw, -body.hh, body.w, body.h, r);
    ctx.fillStyle = body.golden ? '#e8b53a' : patterns[body.material];
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = body.golden ? '#9a7414' : mat.dark;
    ctx.stroke();
    // Top-edge highlight so parts read as solid, not flat stickers.
    ctx.beginPath();
    ctx.moveTo(-body.hw + 3, -body.hh + 2.5);
    ctx.lineTo(body.hw - 3, -body.hh + 2.5);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (body.part === 'plank') {
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(-body.hw + 6, -2, body.w - 12, 4);
    }
    if (body.part === 'rocket') drawRocket(ctx, body, time);
    if (body.golden) {
      ctx.fillStyle = '#7a5a08';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', 0, 1);
    }
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, body.r, 0, Math.PI * 2);
    ctx.fillStyle = body.golden ? '#e8b53a' : patterns[body.material];
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = body.golden ? '#9a7414' : mat.dark;
    ctx.stroke();
    // A spoke so spin is visible.
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(body.r * 0.85, 0);
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(3, body.r * 0.18), 0, Math.PI * 2);
    ctx.fillStyle = mat.dark;
    ctx.fill();
    if (body.part === 'bomb') drawBomb(ctx, body, time);
    if (body.part === 'wheel') {
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = `bold ${Math.max(11, body.r * 0.55)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(body.motor < 0 ? '↺' : '↻', 0, 1);
    }
  }
  if (body.frozen) {
    ctx.strokeStyle = 'rgba(140, 220, 255, 0.9)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 4]);
    if (body.kind === 'circle') {
      ctx.beginPath();
      ctx.arc(0, 0, body.r + 3, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.strokeRect(-body.hw - 3, -body.hh - 3, body.w + 6, body.h + 6);
    }
    ctx.setLineDash([]);
  }
  ctx.restore();
}

function drawRocket(ctx, body, time) {
  // Nose cone and fins; flame flickers while thrusting.
  ctx.fillStyle = '#d94f3d';
  ctx.beginPath();
  ctx.moveTo(-body.hw, -body.hh);
  ctx.lineTo(0, -body.hh - 14);
  ctx.lineTo(body.hw, -body.hh);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#8c2b25';
  ctx.beginPath();
  ctx.moveTo(-body.hw, body.hh);
  ctx.lineTo(-body.hw - 8, body.hh + 8);
  ctx.lineTo(-body.hw + 4, body.hh);
  ctx.closePath();
  ctx.moveTo(body.hw, body.hh);
  ctx.lineTo(body.hw + 8, body.hh + 8);
  ctx.lineTo(body.hw - 4, body.hh);
  ctx.closePath();
  ctx.fill();
  if (body.thrust > 0) {
    const flicker = 16 + Math.sin(time * 40 + body.id) * 6;
    const flame = ctx.createLinearGradient(0, body.hh, 0, body.hh + flicker + 14);
    flame.addColorStop(0, '#ffe08a');
    flame.addColorStop(0.5, '#ff9a3d');
    flame.addColorStop(1, 'rgba(255, 90, 40, 0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-body.hw * 0.55, body.hh);
    ctx.lineTo(0, body.hh + flicker + 14);
    ctx.lineTo(body.hw * 0.55, body.hh);
    ctx.closePath();
    ctx.fill();
  }
}

function drawBomb(ctx, body, time) {
  ctx.fillStyle = '#2b2f38';
  ctx.beginPath();
  ctx.arc(0, 0, body.r * 0.92, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#11141a';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#f2d06b';
  ctx.font = `bold ${Math.max(12, body.r * 0.7)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('✸', 0, 1);
  if (body.fuse > 0 && Math.sin(time * 18) > 0) {
    ctx.fillStyle = '#ff5a3d';
    ctx.beginPath();
    ctx.arc(0, -body.r * 0.55, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Draw one frame. `view` carries the challenge goal zone (or null), the drag
 * line target, and the ghost preview for the current spawn tool.
 */
export function drawFrame(ctx, world, view, dt) {
  stepEffects(dt);
  ctx.save();
  if (shake > 0) {
    ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  }
  ctx.drawImage(backdrop, 0, 0);

  if (view.goal) {
    const g = view.goal;
    ctx.fillStyle = 'rgba(90, 230, 150, 0.18)';
    ctx.fillRect(g.x, g.y, g.w, g.h);
    ctx.strokeStyle = 'rgba(90, 230, 150, 0.85)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(g.x, g.y, g.w, g.h);
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(190, 255, 215, 0.95)';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(g.label || 'GOAL', g.x + g.w / 2, g.y - 8);
  }

  // Static scenery first, then dynamic parts.
  for (const body of world.bodies) if (body.isStatic && body.part !== 'static') drawBody(ctx, body, world.time);
  for (const body of world.bodies) if (body.isStatic && body.part === 'static') drawScenery(ctx, body);
  for (const body of world.bodies) if (!body.isStatic) drawBody(ctx, body, world.time);

  // Pin joints as bolts.
  for (const joint of world.joints) {
    const anchor = joint.anchorA || joint.a.pos;
    ctx.fillStyle = '#e8eef7';
    ctx.strokeStyle = '#39415c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(anchor.x, anchor.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#39415c';
    ctx.beginPath();
    ctx.arc(anchor.x, anchor.y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  if (view.ghost) {
    ctx.save();
    ctx.globalAlpha = 0.45;
    drawBody(ctx, view.ghost, world.time);
    ctx.restore();
  }

  if (world.drag) {
    const body = world.drag.body;
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(body.pos.x, body.pos.y);
    ctx.lineTo(world.drag.target.x, world.drag.target.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  for (const ring of rings) {
    ctx.strokeStyle = `rgba(255, 170, 80, ${ring.alpha})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

/** Static scenery: ramps, walls, bins. Drawn as riveted steel. */
function drawScenery(ctx, body) {
  // The four world bounds are invisible (they sit outside the field mostly).
  if (body.pos.y > FIELD.height || body.pos.x < 0 || body.pos.x > FIELD.width || body.pos.y < -100) return;
  ctx.save();
  ctx.translate(body.pos.x, body.pos.y);
  ctx.rotate(body.angle);
  ctx.fillStyle = patterns.steel;
  ctx.strokeStyle = '#5b6577';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-body.hw, -body.hh, body.w, body.h, 4);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** Turn world events into particles and rings. Called once per frame. */
export function consumeEvents(world) {
  for (const event of world.events) {
    if (event.type === 'explosion') {
      burst(event.x, event.y, 46, '#ffb35c', 420, 0.9);
      burst(event.x, event.y, 26, '#ff6a3d', 300, 0.7);
      burst(event.x, event.y, 18, '#5a5f6e', 140, 1.6, -60);
      explosionRing(event.x, event.y);
    } else if (event.type === 'impact') {
      burst(event.x, event.y, 5, '#d8dee9', 120, 0.35);
    }
  }
  world.events.length = 0;
  // Rocket exhaust trails.
  for (const body of world.bodies) {
    if (body.part === 'rocket' && body.thrust > 0 && !body.asleep) {
      const tail = {
        x: body.pos.x - Math.sin(body.angle) * -body.hh * -1,
        y: body.pos.y,
      };
      const back = { x: Math.sin(body.angle), y: -Math.cos(body.angle) };
      burst(body.pos.x - back.x * body.hh, body.pos.y - back.y * body.hh, 2, '#ffc46b', 60, 0.4, -40);
      void tail;
    }
  }
}
