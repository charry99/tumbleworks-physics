// Collision detection. Given two bodies, produce a manifold: a normal pointing
// from A to B, a penetration depth, and up to two contact points. Circles are
// easy; box-box uses the separating-axis test with face clipping so a box
// resting on another gets two stable contact points instead of one wobbly one.

import { boxCorners } from './bodies.js';
import { clamp, dot, rotateInverse, sub } from './vec2.js';

/**
 * A manifold: { normal, penetration, points: [{x, y}] } or null.
 * The normal always points from body A toward body B.
 */
export function collide(a, b) {
  if (a.kind === 'circle' && b.kind === 'circle') return circleCircle(a, b);
  if (a.kind === 'circle' && b.kind === 'box') return circleBox(a, b, false);
  if (a.kind === 'box' && b.kind === 'circle') return circleBox(b, a, true);
  return boxBox(a, b);
}

function circleCircle(a, b) {
  const d = sub(b.pos, a.pos);
  const distSq = d.x * d.x + d.y * d.y;
  const radius = a.r + b.r;
  if (distSq >= radius * radius) return null;
  const dist = Math.sqrt(distSq);
  const normal = dist > 0.0001 ? { x: d.x / dist, y: d.y / dist } : { x: 0, y: -1 };
  const point = {
    x: a.pos.x + normal.x * (a.r - (radius - dist) / 2),
    y: a.pos.y + normal.y * (a.r - (radius - dist) / 2),
  };
  return { normal, penetration: radius - dist, points: [point] };
}

/**
 * Circle vs box. `flipped` means the caller passed (box, circle) and wants the
 * normal from box to circle, so the result is mirrored at the end.
 */
function circleBox(circle, box, flipped) {
  const local = rotateInverse(sub(circle.pos, box.pos), box.angle);
  const closest = { x: clamp(local.x, -box.hw, box.hw), y: clamp(local.y, -box.hh, box.hh) };
  const inside = closest.x === local.x && closest.y === local.y;

  let normalLocal;
  let penetration;
  let pointLocal;
  if (inside) {
    // Centre is inside the box: push out along the shallowest face.
    const dx = box.hw - Math.abs(local.x);
    const dy = box.hh - Math.abs(local.y);
    if (dx < dy) {
      normalLocal = { x: local.x >= 0 ? 1 : -1, y: 0 };
      penetration = circle.r + dx;
      pointLocal = { x: local.x + normalLocal.x * dx, y: local.y };
    } else {
      normalLocal = { x: 0, y: local.y >= 0 ? 1 : -1 };
      penetration = circle.r + dy;
      pointLocal = { x: local.x, y: local.y + normalLocal.y * dy };
    }
  } else {
    const d = { x: local.x - closest.x, y: local.y - closest.y };
    const distSq = d.x * d.x + d.y * d.y;
    if (distSq >= circle.r * circle.r) return null;
    const dist = Math.sqrt(distSq);
    normalLocal = { x: d.x / dist, y: d.y / dist };
    penetration = circle.r - dist;
    pointLocal = closest;
  }

  const c = Math.cos(box.angle);
  const s = Math.sin(box.angle);
  const normalWorld = {
    x: normalLocal.x * c - normalLocal.y * s,
    y: normalLocal.x * s + normalLocal.y * c,
  };
  const pointWorld = {
    x: box.pos.x + pointLocal.x * c - pointLocal.y * s,
    y: box.pos.y + pointLocal.x * s + pointLocal.y * c,
  };
  // normalWorld points from box toward circle.
  if (flipped) return { normal: normalWorld, penetration, points: [pointWorld] };
  return { normal: { x: -normalWorld.x, y: -normalWorld.y }, penetration, points: [pointWorld] };
}

/** Project box corners on an axis; returns [min, max]. */
function project(corners, axis) {
  let min = Infinity;
  let max = -Infinity;
  for (const p of corners) {
    const v = dot(p, axis);
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return [min, max];
}

/** The two face axes of a box (its local x and y in world space). */
function boxAxes(box) {
  const c = Math.cos(box.angle);
  const s = Math.sin(box.angle);
  return [
    { x: c, y: s },
    { x: -s, y: c },
  ];
}

/** Keep the part of segment [p1, p2] on the kept side of a plane. */
function clipSegment(points, normal, offset) {
  const out = [];
  if (points.length === 0) return out;
  const d0 = dot(normal, points[0]) - offset;
  const d1 = dot(normal, points[1]) - offset;
  if (d0 <= 0) out.push(points[0]);
  if (d1 <= 0) out.push(points[1]);
  if (d0 * d1 < 0) {
    const t = d0 / (d0 - d1);
    out.push({
      x: points[0].x + (points[1].x - points[0].x) * t,
      y: points[0].y + (points[1].y - points[0].y) * t,
    });
  }
  return out;
}

function boxBox(a, b) {
  const cornersA = boxCorners(a);
  const cornersB = boxCorners(b);
  const axes = [...boxAxes(a), ...boxAxes(b)];
  const centreDelta = sub(b.pos, a.pos);

  let bestOverlap = Infinity;
  let bestAxis = null;
  for (const axis of axes) {
    const [minA, maxA] = project(cornersA, axis);
    const [minB, maxB] = project(cornersB, axis);
    const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
    if (overlap <= 0) return null; // separated on this axis
    if (overlap < bestOverlap) {
      bestOverlap = overlap;
      bestAxis = axis;
    }
  }

  // Normal from A to B along the shallowest axis.
  let normal = bestAxis;
  if (dot(normal, centreDelta) < 0) normal = { x: -normal.x, y: -normal.y };

  // Reference face on the box whose axis won; clip the other box's deepest
  // face against it to get up to two contact points.
  const fromA = Math.abs(dot(normal, boxAxes(a)[0])) > 0.999 || Math.abs(dot(normal, boxAxes(a)[1])) > 0.999;
  const ref = fromA ? a : b;
  const inc = fromA ? b : a;
  const refNormal = fromA ? normal : { x: -normal.x, y: -normal.y };
  const refCorners = fromA ? cornersA : cornersB;
  const incCorners = fromA ? cornersB : cornersA;

  // Reference face: the two corners furthest along refNormal.
  const sortedRef = [...refCorners].sort((p, q) => dot(q, refNormal) - dot(p, refNormal));
  const face = [sortedRef[0], sortedRef[1]];
  const faceOffset = dot(refNormal, face[0]);
  const tangent = { x: -refNormal.y, y: refNormal.x };
  const t0 = dot(tangent, face[0]);
  const t1 = dot(tangent, face[1]);
  const tMin = Math.min(t0, t1);
  const tMax = Math.max(t0, t1);

  // Incident face: the two corners deepest against refNormal.
  const sortedInc = [...incCorners].sort((p, q) => dot(p, refNormal) - dot(q, refNormal));
  let clipped = [sortedInc[0], sortedInc[1]];
  clipped = clipSegment(clipped, { x: -tangent.x, y: -tangent.y }, -tMin);
  if (clipped.length >= 2) clipped = clipSegment(clipped, tangent, tMax);

  const points = [];
  for (const p of clipped) {
    if (dot(refNormal, p) - faceOffset <= 0.5) points.push(p);
  }
  if (points.length === 0) {
    // Fall back to the midpoint between centres pulled to the surface.
    points.push({
      x: (a.pos.x + b.pos.x) / 2,
      y: (a.pos.y + b.pos.y) / 2,
    });
  }
  void ref;
  void inc;
  return { normal, penetration: bestOverlap, points };
}
