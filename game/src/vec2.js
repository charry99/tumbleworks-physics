// Tiny 2D vector helpers. Plain {x, y} objects everywhere; the few operations
// the engine needs as free functions so hot loops stay allocation-light.

export function vec(x = 0, y = 0) {
  return { x, y };
}

export function add(a, b) {
  return { x: a.x + b.x, y: a.y + b.y };
}

export function sub(a, b) {
  return { x: a.x - b.x, y: a.y - b.y };
}

export function scale(a, s) {
  return { x: a.x * s, y: a.y * s };
}

export function dot(a, b) {
  return a.x * b.x + a.y * b.y;
}

/** Scalar z of a x b (the 2D cross product). */
export function cross(a, b) {
  return a.x * b.y - a.y * b.x;
}

/** omega x r: the velocity of a point at offset r on a body spinning at omega. */
export function spinVelocity(omega, r) {
  return { x: -omega * r.y, y: omega * r.x };
}

export function length(a) {
  return Math.hypot(a.x, a.y);
}

export function normalize(a) {
  const len = Math.hypot(a.x, a.y);
  if (len === 0) return { x: 0, y: 0 };
  return { x: a.x / len, y: a.y / len };
}

/** Rotate a point by an angle (radians, counter-clockwise in math space). */
export function rotate(a, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: a.x * c - a.y * s, y: a.x * s + a.y * c };
}

/** Rotate a point by the inverse of an angle: world point into body space. */
export function rotateInverse(a, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: a.x * c + a.y * s, y: -a.x * s + a.y * c };
}

export function clamp(value, low, high) {
  return value < low ? low : value > high ? high : value;
}
