// The simulated world: bodies, pin joints, gravity, and the step that moves
// everything. Each step integrates forces, finds contacts, runs the impulse
// solver, then integrates positions. Sleeping bodies skip the work until
// something awake bumps them, which keeps big piles cheap and still.

import { bodyAabb, makeStaticBox } from './bodies.js';
import { collide } from './collide.js';
import {
  BOMB_FORCE,
  BOMB_RADIUS,
  DRAG_DAMPING,
  DRAG_STIFFNESS,
  FIELD,
  GRAVITY_DEFAULT,
  GROUND,
  MAX_BODIES,
  ROCKET_THRUST,
  SLEEP_SPIN,
  SLEEP_SPEED,
  SLEEP_TIME,
  SOLVER_PASSES,
  STEP,
  SUBSTEPS,
  WALL,
  WHEEL_SPEED,
  WHEEL_TORQUE,
} from './config.js';
import { applyImpulse, correctPositions, makePinJoint, prepareContact, preparePin, solveAll, warmStart } from './solver.js';
import { clamp, rotate, sub } from './vec2.js';

export function createWorld() {
  const world = {
    bodies: [],
    joints: [],
    gravity: { x: 0, y: GRAVITY_DEFAULT },
    time: 0,
    events: [], // {type: 'explosion'|'impact', x, y, strength} for effects
    drag: null, // {body, point (local), target}
    savedImpulses: new Map(),
    nextJointId: 1,
  };

  world.reset = function reset() {
    world.bodies.length = 0;
    world.joints.length = 0;
    world.events.length = 0;
    world.drag = null;
    world.savedImpulses.clear();
    world.time = 0;
    world.gravity = { x: 0, y: GRAVITY_DEFAULT };
    addBounds(world);
  };

  world.add = function add(body) {
    if (world.bodies.length >= MAX_BODIES) return null;
    world.bodies.push(body);
    return body;
  };

  world.remove = function remove(body) {
    const index = world.bodies.indexOf(body);
    if (index >= 0) world.bodies.splice(index, 1);
    world.joints = world.joints.filter((j) => j.a !== body && j.b !== body);
    if (world.drag && world.drag.body === body) world.drag = null;
  };

  world.pin = function pin(a, b, worldAnchor) {
    const joint = makePinJoint(a, b, worldAnchor);
    joint.id = world.nextJointId++;
    world.joints.push(joint);
    wake(a);
    wake(b);
    return joint;
  };

  world.step = function step(dt = STEP) {
    const sub = dt / SUBSTEPS;
    for (let i = 0; i < SUBSTEPS; i++) substep(world, sub);
    world.time += dt;
  };

  world.explode = function explode(x, y) {
    explodeAt(world, x, y);
  };

  world.reset();
  return world;
}

/** Ground slab plus invisible side walls and a ceiling far above. */
function addBounds(world) {
  const floorY = FIELD.height - GROUND / 2;
  world.bodies.push(makeStaticBox(FIELD.width / 2, floorY, FIELD.width + WALL * 2, GROUND));
  world.bodies.push(makeStaticBox(-WALL / 2, FIELD.height / 2, WALL, FIELD.height * 3));
  world.bodies.push(makeStaticBox(FIELD.width + WALL / 2, FIELD.height / 2, WALL, FIELD.height * 3));
  world.bodies.push(makeStaticBox(FIELD.width / 2, -FIELD.height, FIELD.width + WALL * 2, WALL));
}

export function wake(body) {
  body.asleep = false;
  body.sleepTimer = 0;
}

function isAwake(body) {
  return !body.isStatic && !body.frozen && !body.asleep;
}

function substep(world, dt) {
  const bodies = world.bodies;

  // Forces: gravity, rockets, wheel motors, drag spring.
  for (const body of bodies) {
    if (!isAwake(body)) continue;
    body.vel.x += world.gravity.x * dt;
    body.vel.y += world.gravity.y * dt;
    if (body.part === 'rocket' && body.thrust > 0) {
      const nose = rotate({ x: 0, y: -1 }, body.angle);
      body.vel.x += nose.x * ROCKET_THRUST * dt;
      body.vel.y += nose.y * ROCKET_THRUST * dt;
    }
    if (body.part === 'wheel' && body.motor !== 0) {
      const target = body.motor * WHEEL_SPEED;
      const delta = target - body.angVel;
      const torque = clamp(delta * body.inertia * 8, -WHEEL_TORQUE, WHEEL_TORQUE);
      body.angVel += torque * body.invInertia * dt;
    }
    if (body.part === 'bomb' && body.fuse > 0) {
      body.fuse -= dt;
      if (body.fuse <= 0) {
        explodeAt(world, body.pos.x, body.pos.y);
        world.remove(body);
        continue;
      }
    }
  }
  applyDrag(world, dt);

  // Broad phase + narrow phase.
  const contacts = [];
  const aabbs = bodies.map(bodyAabb);
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i];
      const b = bodies[j];
      if (a.isStatic && b.isStatic) continue;
      if (a.asleep && b.asleep) continue;
      if (a.frozen && b.frozen) continue;
      const boxA = aabbs[i];
      const boxB = aabbs[j];
      if (boxA.maxX < boxB.minX || boxB.maxX < boxA.minX || boxA.maxY < boxB.minY || boxB.maxY < boxA.minY) continue;
      const manifold = collide(a, b);
      if (!manifold) continue;
      // A sleeping body hit by a moving one wakes up.
      wakeOnImpact(a, b);
      wakeOnImpact(b, a);
      const key = a.id < b.id ? `${a.id}:${b.id}` : `${b.id}:${a.id}`;
      const prepared = prepareContact(a, b, manifold, key);
      for (const contact of prepared) {
        warmStart(contact, world.savedImpulses.get(contact.key));
        contacts.push(contact);
      }
    }
  }

  for (const joint of world.joints) preparePin(joint, dt);
  solveAll(contacts, world.joints);
  correctPositions(contacts);

  // Remember impulses for the next sub-step's warm start.
  world.savedImpulses.clear();
  for (const contact of contacts) {
    world.savedImpulses.set(contact.key, { n: contact.impulseNormal, t: contact.impulseTangent });
    if (contact.impulseNormal > 400) {
      world.events.push({ type: 'impact', x: contact.point.x, y: contact.point.y, strength: contact.impulseNormal });
    }
  }

  // Integrate positions and manage sleep.
  for (const body of bodies) {
    if (!isAwake(body)) continue;
    body.pos.x += body.vel.x * dt;
    body.pos.y += body.vel.y * dt;
    body.angle += body.angVel * dt;
    // Mild air drag so runaway spins calm down.
    body.vel.x *= 0.999;
    body.vel.y *= 0.999;
    body.angVel *= 0.998;
    const speed = Math.hypot(body.vel.x, body.vel.y);
    if (speed < SLEEP_SPEED && Math.abs(body.angVel) < SLEEP_SPIN && world.drag?.body !== body) {
      body.sleepTimer += dt;
      if (body.sleepTimer >= SLEEP_TIME) {
        body.asleep = true;
        body.vel.x = 0;
        body.vel.y = 0;
        body.angVel = 0;
      }
    } else {
      body.sleepTimer = 0;
    }
  }
}

function wakeOnImpact(sleeper, other) {
  if (!sleeper.asleep || sleeper.isStatic || sleeper.frozen) return;
  const speed = Math.hypot(other.vel.x, other.vel.y);
  if (speed > 40) wake(sleeper);
}

/** The mouse drag spring: pulls the grabbed point toward the cursor. */
function applyDrag(world, dt) {
  const drag = world.drag;
  if (!drag) return;
  const body = drag.body;
  if (body.isStatic || body.frozen) return;
  wake(body);
  const anchor = {
    x: body.pos.x + drag.local.x * Math.cos(body.angle) - drag.local.y * Math.sin(body.angle),
    y: body.pos.y + drag.local.x * Math.sin(body.angle) + drag.local.y * Math.cos(body.angle),
  };
  const offset = sub(drag.target, anchor);
  const impulse = {
    x: offset.x * DRAG_STIFFNESS * body.mass * dt,
    y: offset.y * DRAG_STIFFNESS * body.mass * dt,
  };
  applyImpulse(body, impulse, anchor);
  body.vel.x *= DRAG_DAMPING;
  body.vel.y *= DRAG_DAMPING;
  body.angVel *= 0.92;
}

/** Radial blast: every body in reach gets pushed away from the centre. */
function explodeAt(world, x, y) {
  world.events.push({ type: 'explosion', x, y, strength: 1 });
  for (const body of world.bodies) {
    if (body.isStatic || body.frozen) continue;
    const d = sub(body.pos, { x, y });
    const dist = Math.max(24, Math.hypot(d.x, d.y));
    if (dist > BOMB_RADIUS) continue;
    wake(body);
    const falloff = 1 - dist / BOMB_RADIUS;
    const impulse = {
      x: (d.x / dist) * BOMB_FORCE * falloff * 0.016,
      y: (d.y / dist) * BOMB_FORCE * falloff * 0.016 - 60 * falloff * body.mass * 0.016,
    };
    applyImpulse(body, impulse, body.pos);
  }
}

export { SOLVER_PASSES };
