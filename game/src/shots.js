// Screenshot scenes behind ?shot=build|collapse|flight|challenge. Each one
// builds a real scene from the game's own parts, pins a vehicle together the
// way a player would, then steps the simulation a fixed number of frames so
// the same seed always lands on the same moment: a vehicle mid-climb, a tower
// mid-collapse, a rocket mid-flight, a challenge mid-attempt.

import { makeBox, makeCircle, makeStaticBox, resetIds } from './bodies.js';
import { startChallenge } from './challenges.js';
import { FIELD, GROUND, STEP } from './config.js';
import { makeRng, range } from './random.js';

const FLOOR = FIELD.height - GROUND;

function run(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) world.step(STEP);
}

/** A drivable vehicle: plank chassis, two motor wheels, a rocket, cargo. */
function buildVehicle(world, x, y) {
  const chassis = makeBox('plank', 'wood', x, y, 200, 16);
  world.add(chassis);
  const wheelA = makeCircle('wheel', 'rubber', x - 72, y + 30, 24);
  wheelA.motor = 1;
  world.add(wheelA);
  const wheelB = makeCircle('wheel', 'rubber', x + 72, y + 30, 24);
  wheelB.motor = 1;
  world.add(wheelB);
  world.pin(chassis, wheelA, { x: x - 72, y: y + 30 });
  world.pin(chassis, wheelB, { x: x + 72, y: y + 30 });
  const rocket = makeBox('rocket', 'steel', x - 86, y - 34, 30, 62);
  rocket.thrust = 1;
  rocket.angle = Math.PI / 2; // nose pointing right, pushing the vehicle along
  world.add(rocket);
  world.pin(chassis, rocket, { x: x - 86, y: y - 8 });
  const cargo = makeBox('crate', 'foam', x + 30, y - 34, 46, 46);
  world.add(cargo);
  world.pin(chassis, cargo, { x: x + 30, y: y - 10 });
  return chassis;
}

function stageBuild(world, rng) {
  // A long ramp the vehicle is climbing, parts scattered mid-build.
  const ramp = makeStaticBox(760, FLOOR - 120, 620, 18, -0.18);
  world.add(ramp);
  world.add(makeStaticBox(1080, FLOOR - 190, 200, 18));
  buildVehicle(world, 300, FLOOR - 90);
  // Loose parts waiting to be used, a small stack already built.
  world.add(makeBox('box', 'wood', 120, FLOOR - 24, 48, 48));
  world.add(makeBox('box', 'steel', 176, FLOOR - 24, 48, 48));
  world.add(makeBox('plank', 'wood', 148, FLOOR - 58, 170, 16));
  world.add(makeCircle('ball', 'rubber', 240 + range(rng, -8, 8), FLOOR - 110, 24));
  run(world, 2.6);
  return { goal: null };
}

function stageCollapse(world, rng) {
  // A tall tower, a steel ball already smashing through its base.
  const baseX = 820;
  const blockW = 56;
  const blockH = 36;
  for (let level = 0; level < 7; level++) {
    const y = FLOOR - blockH / 2 - level * (blockH + 2);
    if (level % 2 === 0) {
      world.add(makeBox('box', 'wood', baseX - blockW / 2 - 4, y, blockW, blockH));
      world.add(makeBox('box', 'wood', baseX + blockW / 2 + 4, y, blockW, blockH));
    } else {
      world.add(makeBox('plank', 'wood', baseX, y, blockW * 2 + 34, 16));
    }
  }
  const crate = makeBox('crate', 'wood', baseX, FLOOR - 7 * (blockH + 2) - 26, 46, 46);
  crate.golden = true;
  world.add(crate);
  const ball = makeCircle('ball', 'steel', 430, FLOOR - 60, 34);
  ball.vel.x = 640;
  world.add(ball);
  const bomb = makeCircle('bomb', 'steel', baseX + 90, FLOOR - 24, 22);
  bomb.fuse = 0.9;
  world.add(bomb);
  void rng;
  run(world, 1.15);
  return { goal: null };
}

function stageFlight(world, rng) {
  // A rocket cart launching off a ramp, explosion fresh behind it.
  const ramp = makeStaticBox(430, FLOOR - 110, 520, 18, -0.24);
  world.add(ramp);
  const cart = buildVehicle(world, 300, FLOOR - 170);
  cart.vel.x = 260;
  const bomb = makeCircle('bomb', 'steel', 210, FLOOR - 30, 22);
  bomb.fuse = 0.55;
  world.add(bomb);
  world.add(makeCircle('ball', 'rubber', 760 + range(rng, -10, 10), FLOOR - 26, 26));
  world.add(makeBox('box', 'foam', 860, FLOOR - 24, 48, 48));
  world.add(makeBox('box', 'foam', 916, FLOOR - 24, 48, 48));
  run(world, 0.95);
  return { goal: null };
}

function stageChallenge(world, rng) {
  // The Sink the Ball challenge with the golden ball mid-flight to the bin.
  const state = startChallenge(world, 'sink');
  const ball = state.golden;
  ball.pos.x = 620;
  ball.pos.y = FLOOR - 300;
  ball.vel.x = 330 + range(rng, -15, 15);
  ball.vel.y = -180;
  run(world, 0.55);
  return { goal: state.goal };
}

/**
 * Stage the named scene in a fresh world and return what the frame needs.
 * Unknown names stage the build scene.
 */
export function stageShot(name, world, seed) {
  resetIds();
  world.reset();
  const rng = makeRng(seed || 1);
  if (name === 'collapse') return stageCollapse(world, rng);
  if (name === 'flight') return stageFlight(world, rng);
  if (name === 'challenge') return stageChallenge(world, rng);
  return stageBuild(world, rng);
}
