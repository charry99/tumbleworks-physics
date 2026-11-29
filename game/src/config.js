// Shared numbers for Tumbleworks: the playfield, the simulation clock, and the
// solver's tuning. Everything the engine and the renderer both need lives here
// so no module has to reach into another for a magic constant.

/** The playfield in world pixels. The canvas is scaled to fit this. */
export const FIELD = { width: 1280, height: 720 };

/** Fixed simulation step. The world advances in whole steps only. */
export const STEP = 1 / 60;

/** Sub-steps per step: smaller slices keep stacks of boxes calm. */
export const SUBSTEPS = 2;

/** Solver passes over every contact and joint, per sub-step. */
export const SOLVER_PASSES = 10;

/** Default gravity in px/s^2, straight down. */
export const GRAVITY_DEFAULT = 900;

/** Contacts may overlap this many pixels before the solver pushes back. */
export const CONTACT_SLOP = 0.6;

/** How hard the solver corrects leftover overlap each pass (0..1). */
export const BAUMGARTE = 0.15;

/** Cap on the overlap-correction speed so deep overlaps cannot launch parts. */
export const MAX_BIAS_SPEED = 80;

/** Relative speed under which restitution is ignored (kills jitter). */
export const REST_SPEED = 60;

/** A body slower than this (px/s) for SLEEP_TIME seconds falls asleep. */
export const SLEEP_SPEED = 9;
export const SLEEP_SPIN = 0.18;
export const SLEEP_TIME = 0.55;

/** Hard cap on live bodies so the sandbox stays smooth. */
export const MAX_BODIES = 220;

/** Ground slab thickness in pixels; the floor's top sits at FIELD.height - GROUND. */
export const GROUND = 26;

/** Wall thickness for the invisible side bounds. */
export const WALL = 24;

/** Explosion reach and strength for a bomb body. */
export const BOMB_RADIUS = 260;
export const BOMB_FORCE = 260000;

/** Rocket thrust in px/s^2 of acceleration per unit mass, along its nose. */
export const ROCKET_THRUST = 1500;

/** Wheel motor target speed in rad/s and its torque cap. */
export const WHEEL_SPEED = 7.5;
export const WHEEL_TORQUE = 90000;

/** Mouse spring stiffness while dragging a body. */
export const DRAG_STIFFNESS = 14;
export const DRAG_DAMPING = 0.86;
