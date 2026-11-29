// The constraint solver. Contacts and pin joints are solved with sequential
// impulses: many small passes, each pushing a pair of bodies apart along the
// contact normal (never pulling), with Coulomb friction along the tangent and
// a Baumgarte bias that bleeds leftover overlap away over a few frames.
// Accumulated impulses are kept between steps (warm starting) so stacks of
// boxes settle instead of buzzing.

import { BAUMGARTE, CONTACT_SLOP, MAX_BIAS_SPEED, REST_SPEED, SOLVER_PASSES } from './config.js';
import { cross, dot, spinVelocity, sub } from './vec2.js';

/** Velocity of a point on a body (linear + spin). */
function pointVelocity(body, r) {
  const spin = spinVelocity(body.angVel, r);
  return { x: body.vel.x + spin.x, y: body.vel.y + spin.y };
}

/** A frozen body is immovable for the solver: it takes no impulse at all. */
function effInvMass(body) {
  return body.frozen ? 0 : body.invMass;
}

function effInvInertia(body) {
  return body.frozen ? 0 : body.invInertia;
}

/** Apply an impulse at a world point on a body. */
export function applyImpulse(body, impulse, point) {
  if (body.frozen) return;
  if (body.invMass === 0 && body.invInertia === 0) return;
  body.vel.x += impulse.x * body.invMass;
  body.vel.y += impulse.y * body.invMass;
  const r = sub(point, body.pos);
  body.angVel += cross(r, impulse) * body.invInertia;
}

/** Effective mass along a direction at a contact point for a pair of bodies. */
function effectiveMass(a, b, ra, rb, dir) {
  const raCross = cross(ra, dir);
  const rbCross = cross(rb, dir);
  const k = effInvMass(a) + effInvMass(b) + effInvInertia(a) * raCross * raCross + effInvInertia(b) * rbCross * rbCross;
  return k > 0 ? 1 / k : 0;
}

/**
 * A prepared contact: everything the solver passes need, computed once per
 * sub-step. `key` lets the world warm-start from last step's impulses.
 */
export function prepareContact(a, b, manifold, key) {
  const contacts = [];
  manifold.points.forEach((point, index) => {
    const ra = sub(point, a.pos);
    const rb = sub(point, b.pos);
    const normal = manifold.normal;
    const tangent = { x: -normal.y, y: normal.x };
    const relVel = sub(pointVelocity(b, rb), pointVelocity(a, ra));
    const normalSpeed = dot(relVel, normal);
    const restitution = Math.min(a.restitution, b.restitution);
    // No Baumgarte velocity bias: overlap is fixed positionally after the
    // velocity passes (see correctPositions), which cannot pump energy into
    // a resting stack the way a velocity bias does.
    const bias = normalSpeed < -REST_SPEED ? -restitution * normalSpeed : 0;
    contacts.push({
      a,
      b,
      point,
      ra,
      rb,
      normal,
      tangent,
      massNormal: effectiveMass(a, b, ra, rb, normal),
      massTangent: effectiveMass(a, b, ra, rb, tangent),
      friction: Math.sqrt(a.friction * b.friction),
      velocityBias: bias,
      penetration: manifold.penetration,
      impulseNormal: 0,
      impulseTangent: 0,
      // Quantised point position: stable for resting contacts, new once the
      // contact slides somewhere else.
      key: `${key}:${Math.round(point.x / 6)},${Math.round(point.y / 6)}`,
    });
  });
  return contacts;
}

/** Re-apply last step's accumulated impulses so stacks start near-solved. */
export function warmStart(contact, saved) {
  if (!saved) return;
  contact.impulseNormal = saved.n;
  contact.impulseTangent = saved.t;
  const impulse = {
    x: contact.normal.x * saved.n + contact.tangent.x * saved.t,
    y: contact.normal.y * saved.n + contact.tangent.y * saved.t,
  };
  applyImpulse(contact.a, { x: -impulse.x, y: -impulse.y }, contact.point);
  applyImpulse(contact.b, impulse, contact.point);
}

function solveContact(contact) {
  const { a, b } = contact;
  // Normal impulse: push apart, never pull.
  let relVel = sub(pointVelocity(b, contact.rb), pointVelocity(a, contact.ra));
  const vn = dot(relVel, contact.normal);
  let lambda = contact.massNormal * (-vn + contact.velocityBias);
  const oldNormal = contact.impulseNormal;
  contact.impulseNormal = Math.max(0, oldNormal + lambda);
  lambda = contact.impulseNormal - oldNormal;
  let impulse = { x: contact.normal.x * lambda, y: contact.normal.y * lambda };
  applyImpulse(a, { x: -impulse.x, y: -impulse.y }, contact.point);
  applyImpulse(b, impulse, contact.point);

  // Friction impulse along the tangent, capped by mu * normal impulse.
  relVel = sub(pointVelocity(b, contact.rb), pointVelocity(a, contact.ra));
  const vt = dot(relVel, contact.tangent);
  lambda = contact.massTangent * -vt;
  const maxFriction = contact.friction * contact.impulseNormal;
  const oldTangent = contact.impulseTangent;
  contact.impulseTangent = Math.max(-maxFriction, Math.min(maxFriction, oldTangent + lambda));
  lambda = contact.impulseTangent - oldTangent;
  impulse = { x: contact.tangent.x * lambda, y: contact.tangent.y * lambda };
  applyImpulse(a, { x: -impulse.x, y: -impulse.y }, contact.point);
  applyImpulse(b, impulse, contact.point);
}

/**
 * A pin joint: two bodies held together at a shared anchor point. Solved as a
 * 2x2 block so the pair can swing like a hinge without stretching apart.
 * anchorA/anchorB are body-local points.
 */
export function makePinJoint(a, b, worldAnchor) {
  return {
    a,
    b,
    localA: toLocal(a, worldAnchor),
    localB: toLocal(b, worldAnchor),
    impulse: { x: 0, y: 0 },
    mass: null,
    bias: { x: 0, y: 0 },
  };
}

function toLocal(body, world) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  const dx = world.x - body.pos.x;
  const dy = world.y - body.pos.y;
  return { x: dx * c + dy * s, y: -dx * s + dy * c };
}

function toWorld(body, local) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return {
    x: body.pos.x + local.x * c - local.y * s,
    y: body.pos.y + local.x * s + local.y * c,
  };
}

export function preparePin(joint, dt) {
  const { a, b } = joint;
  const anchorA = toWorld(a, joint.localA);
  const anchorB = toWorld(b, joint.localB);
  joint.ra = sub(anchorA, a.pos);
  joint.rb = sub(anchorB, b.pos);
  // 2x2 effective mass matrix K = J M^-1 J^T for the point constraint.
  const ra = joint.ra;
  const rb = joint.rb;
  const m00 = effInvMass(a) + effInvMass(b) + effInvInertia(a) * ra.y * ra.y + effInvInertia(b) * rb.y * rb.y;
  const m11 = effInvMass(a) + effInvMass(b) + effInvInertia(a) * ra.x * ra.x + effInvInertia(b) * rb.x * rb.x;
  const m01 = -effInvInertia(a) * ra.x * ra.y - effInvInertia(b) * rb.x * rb.y;
  const det = m00 * m11 - m01 * m01;
  joint.mass = det > 0 ? { m00: m11 / det, m01: -m01 / det, m11: m00 / det } : { m00: 0, m01: 0, m11: 0 };
  const error = sub(anchorB, anchorA);
  // Baumgarte: aim the relative anchor velocity at -beta * error / dt so the
  // anchors converge. solvePin computes lambda = -K^-1 * (v_rel + bias), so
  // bias carries +beta * error / dt.
  joint.bias = { x: (0.2 * error.x) / dt, y: (0.2 * error.y) / dt };
  // Warm start with last step's impulse.
  applyImpulse(a, { x: -joint.impulse.x, y: -joint.impulse.y }, anchorA);
  applyImpulse(b, joint.impulse, anchorB);
  joint.anchorA = anchorA;
  joint.anchorB = anchorB;
}

function solvePin(joint) {
  const { a, b } = joint;
  const va = pointVelocity(a, joint.ra);
  const vb = pointVelocity(b, joint.rb);
  const rel = { x: vb.x - va.x + joint.bias.x, y: vb.y - va.y + joint.bias.y };
  const lambda = {
    x: -(joint.mass.m00 * rel.x + joint.mass.m01 * rel.y),
    y: -(joint.mass.m01 * rel.x + joint.mass.m11 * rel.y),
  };
  joint.impulse.x += lambda.x;
  joint.impulse.y += lambda.y;
  applyImpulse(a, { x: -lambda.x, y: -lambda.y }, joint.anchorA);
  applyImpulse(b, lambda, joint.anchorB);
}

/** Run all solver passes over contacts and joints for one sub-step. */
export function solveAll(contacts, joints) {
  for (let pass = 0; pass < SOLVER_PASSES; pass++) {
    for (const joint of joints) solvePin(joint);
    for (const contact of contacts) solveContact(contact);
  }
}

/**
 * Positional overlap correction, split by inverse mass. Runs after the
 * velocity passes and moves bodies directly, so it removes penetration
 * without adding velocity (and therefore without adding energy).
 */
export function correctPositions(contacts) {
  for (const contact of contacts) {
    const depth = contact.penetration - CONTACT_SLOP;
    if (depth <= 0) continue;
    const { a, b } = contact;
    const invA = effInvMass(a);
    const invB = effInvMass(b);
    const total = invA + invB;
    if (total === 0) continue;
    const push = Math.min(depth * BAUMGARTE * 4, MAX_BIAS_SPEED / 120);
    a.pos.x -= contact.normal.x * push * (invA / total);
    a.pos.y -= contact.normal.y * push * (invA / total);
    b.pos.x += contact.normal.x * push * (invB / total);
    b.pos.y += contact.normal.y * push * (invB / total);
  }
}
