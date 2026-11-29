// Bodies and materials. A body is a circle or a box with mass, inertia, a
// material, and optionally a job: wheel (motor), rocket (thrust), bomb (fuse),
// or plain part. The world module moves them; this module only makes them.

/**
 * The five build materials. density feeds mass; friction and restitution feed
 * the solver; the colours feed the renderer (procedural textures in render.js).
 */
export const MATERIALS = {
  wood: { density: 0.0016, friction: 0.55, restitution: 0.18, base: '#b07a3f', dark: '#7c5226', light: '#d29a5b', label: 'Wood' },
  steel: { density: 0.006, friction: 0.32, restitution: 0.08, base: '#8d99ae', dark: '#5b6577', light: '#c3cedd', label: 'Steel' },
  rubber: { density: 0.0012, friction: 0.9, restitution: 0.72, base: '#c4453c', dark: '#8c2b25', light: '#e07a6d', label: 'Rubber' },
  foam: { density: 0.00035, friction: 0.45, restitution: 0.3, base: '#e8c85a', dark: '#b99a35', light: '#f7e39a', label: 'Foam' },
  ice: { density: 0.0011, friction: 0.04, restitution: 0.22, base: '#a8d8ea', dark: '#6fa8c4', light: '#e3f5fc', label: 'Ice' },
};

export const MATERIAL_NAMES = Object.keys(MATERIALS);

let nextId = 1;

/** Reset the id counter (screenshot scenes want the same ids every run). */
export function resetIds() {
  nextId = 1;
}

function baseBody(kind, part, material, x, y) {
  const mat = MATERIALS[material] || MATERIALS.wood;
  return {
    id: nextId++,
    kind, // 'circle' | 'box'
    part, // 'box' | 'plank' | 'ball' | 'wheel' | 'rocket' | 'bomb' | 'crate' | 'static'
    material,
    pos: { x, y },
    vel: { x: 0, y: 0 },
    angle: 0,
    angVel: 0,
    force: { x: 0, y: 0 },
    torque: 0,
    mass: 0,
    invMass: 0,
    inertia: 0,
    invInertia: 0,
    friction: mat.friction,
    restitution: mat.restitution,
    isStatic: false,
    frozen: false,
    asleep: false,
    sleepTimer: 0,
    // circle
    r: 0,
    // box (half extents + full size)
    hw: 0,
    hh: 0,
    w: 0,
    h: 0,
    // jobs
    motor: 0, // wheel: target spin direction, -1/0/1
    thrust: 0, // rocket: 1 while burning
    fuse: -1, // bomb: seconds left, -1 unlit
    golden: false, // challenge crate marker
  };
}

function finishMass(body, area) {
  const mat = MATERIALS[body.material] || MATERIALS.wood;
  body.mass = mat.density * area;
  body.invMass = body.mass > 0 ? 1 / body.mass : 0;
  if (body.kind === 'circle') {
    body.inertia = 0.5 * body.mass * body.r * body.r;
  } else {
    body.inertia = (body.mass * (body.w * body.w + body.h * body.h)) / 12;
  }
  body.invInertia = body.inertia > 0 ? 1 / body.inertia : 0;
  return body;
}

/** A circular body: ball, wheel or bomb. */
export function makeCircle(part, material, x, y, r) {
  const body = baseBody('circle', part, material, x, y);
  body.r = r;
  return finishMass(body, Math.PI * r * r);
}

/** A rectangular body: box, plank, rocket body or crate. */
export function makeBox(part, material, x, y, w, h) {
  const body = baseBody('box', part, material, x, y);
  body.w = w;
  body.h = h;
  body.hw = w / 2;
  body.hh = h / 2;
  return finishMass(body, w * h);
}

/** An immovable box (ground, walls, ramps, challenge scenery). */
export function makeStaticBox(x, y, w, h, angle = 0) {
  const body = makeBox('static', 'steel', x, y, w, h);
  body.isStatic = true;
  body.angle = angle;
  body.mass = 0;
  body.invMass = 0;
  body.inertia = 0;
  body.invInertia = 0;
  body.friction = 0.7;
  body.restitution = 0.05;
  return body;
}

/** The four world corners of a box body, in order. */
export function boxCorners(body) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  const local = [
    { x: -body.hw, y: -body.hh },
    { x: body.hw, y: -body.hh },
    { x: body.hw, y: body.hh },
    { x: -body.hw, y: body.hh },
  ];
  return local.map((p) => ({
    x: body.pos.x + p.x * c - p.y * s,
    y: body.pos.y + p.x * s + p.y * c,
  }));
}

/** Axis-aligned bounds of a body, for the broad phase. */
export function bodyAabb(body) {
  if (body.kind === 'circle') {
    return { minX: body.pos.x - body.r, minY: body.pos.y - body.r, maxX: body.pos.x + body.r, maxY: body.pos.y + body.r };
  }
  const corners = boxCorners(body);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of corners) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY };
}

/** Is a world point inside this body? Used by the mouse tools. */
export function containsPoint(body, point) {
  if (body.kind === 'circle') {
    const dx = point.x - body.pos.x;
    const dy = point.y - body.pos.y;
    return dx * dx + dy * dy <= body.r * body.r;
  }
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  const dx = point.x - body.pos.x;
  const dy = point.y - body.pos.y;
  const lx = dx * c + dy * s;
  const ly = -dx * s + dy * c;
  return Math.abs(lx) <= body.hw && Math.abs(ly) <= body.hh;
}
