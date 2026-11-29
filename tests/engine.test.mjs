// Engine tests for Tumbleworks, run with: node tests/engine.test.mjs
// These exercise the pure simulation modules (no DOM): falling, stacking,
// driving, pinning, exploding, and determinism.

import { makeBox, makeCircle, makeStaticBox } from '../game/src/bodies.js';
import { FIELD, GROUND, STEP } from '../game/src/config.js';
import { createWorld } from '../game/src/world.js';

const FLOOR = FIELD.height - GROUND;
let passed = 0;
let failed = 0;

function check(name, condition, detail = '') {
  if (condition) {
    passed++;
    console.log(`PASS ${name}`);
  } else {
    failed++;
    console.log(`FAIL ${name} ${detail}`);
  }
}

function run(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) world.step(STEP);
}

// 1. A dropped ball falls and rests on the floor.
{
  const world = createWorld();
  const ball = makeCircle('ball', 'rubber', 400, 100, 24);
  world.add(ball);
  run(world, 3);
  check('ball rests on floor', Math.abs(ball.pos.y - (FLOOR - 24)) < 4, `y=${ball.pos.y.toFixed(1)}`);
  check('ball is calm at rest', Math.hypot(ball.vel.x, ball.vel.y) < 20, `v=${Math.hypot(ball.vel.x, ball.vel.y).toFixed(1)}`);
}

// 2. A stack of boxes stands without exploding apart.
{
  const world = createWorld();
  const boxes = [];
  for (let i = 0; i < 5; i++) {
    const box = makeBox('box', 'wood', 600, FLOOR - 25 - i * 51, 50, 50);
    world.add(box);
    boxes.push(box);
  }
  run(world, 4);
  const top = boxes[4];
  check('box stack stands', Math.abs(top.pos.x - 600) < 12 && top.pos.y < FLOOR - 200, `top=(${top.pos.x.toFixed(0)},${top.pos.y.toFixed(0)})`);
  check('box stack is calm', Math.hypot(top.vel.x, top.vel.y) < 25, `v=${Math.hypot(top.vel.x, top.vel.y).toFixed(1)}`);
}

// 3. A pinned vehicle with motor wheels drives forward and stays upright.
{
  const world = createWorld();
  const chassis = makeBox('plank', 'wood', 300, FLOOR - 70, 200, 16);
  world.add(chassis);
  const wheelA = makeCircle('wheel', 'rubber', 228, FLOOR - 26, 24);
  wheelA.motor = 1;
  world.add(wheelA);
  const wheelB = makeCircle('wheel', 'rubber', 372, FLOOR - 26, 24);
  wheelB.motor = 1;
  world.add(wheelB);
  world.pin(chassis, wheelA, { x: 228, y: FLOOR - 26 });
  world.pin(chassis, wheelB, { x: 372, y: FLOOR - 26 });
  const startX = chassis.pos.x;
  run(world, 3);
  check('vehicle drives forward', chassis.pos.x > startX + 120, `dx=${(chassis.pos.x - startX).toFixed(0)}`);
  check('vehicle stays upright', Math.abs(chassis.angle) < 0.35, `angle=${chassis.angle.toFixed(2)}`);
}

// 4. A rocket lifts its body off the ground.
{
  const world = createWorld();
  const rocket = makeBox('rocket', 'steel', 500, FLOOR - 34, 30, 64);
  rocket.thrust = 1;
  world.add(rocket);
  run(world, 1.2);
  check('rocket lifts off', rocket.pos.y < FLOOR - 120, `y=${rocket.pos.y.toFixed(0)}`);
}

// 5. A bomb explosion throws nearby bodies and consumes the bomb.
{
  const world = createWorld();
  const bomb = makeCircle('bomb', 'steel', 500, FLOOR - 24, 22);
  bomb.fuse = 0.5;
  world.add(bomb);
  const crate = makeBox('box', 'foam', 580, FLOOR - 24, 46, 46);
  world.add(crate);
  run(world, 1.6);
  check('bomb is consumed', !world.bodies.includes(bomb));
  check('explosion moves crate', crate.pos.x > 620 || crate.pos.y < FLOOR - 80, `crate=(${crate.pos.x.toFixed(0)},${crate.pos.y.toFixed(0)})`);
}

// 6. Determinism: the same scene stepped twice lands identically.
{
  function scene() {
    const world = createWorld();
    world.add(makeBox('box', 'wood', 500, 200, 50, 50));
    world.add(makeBox('box', 'steel', 560, 120, 44, 44));
    world.add(makeCircle('ball', 'rubber', 430, 80, 24));
    world.add(makeStaticBox(700, FLOOR - 60, 300, 16, -0.2));
    run(world, 3);
    return world.bodies.map((b) => `${b.pos.x.toFixed(3)},${b.pos.y.toFixed(3)},${b.angle.toFixed(4)}`).join('|');
  }
  check('simulation is deterministic', scene() === scene());
}

// 7. Ice slides further than rubber on the same slope (friction works).
{
  function slide(material) {
    const world = createWorld();
    world.add(makeStaticBox(640, FLOOR - 140, 900, 16, 0.18));
    const box = makeBox('box', material, 320, FLOOR - 260, 44, 44);
    world.add(box);
    run(world, 1.4);
    return box.pos.x;
  }
  check('ice out-slides rubber', slide('ice') > slide('rubber') + 30, `ice=${slide('ice').toFixed(0)} rubber=${slide('rubber').toFixed(0)}`);
}

// 8. A pinned pair swings together without separating.
{
  const world = createWorld();
  const anchor = makeBox('box', 'steel', 640, 200, 40, 40);
  anchor.frozen = true;
  world.add(anchor);
  const bob = makeCircle('ball', 'steel', 760, 200, 22);
  world.add(bob);
  world.pin(anchor, bob, { x: 700, y: 200 });
  run(world, 2);
  const dist = Math.hypot(bob.pos.x - 700, bob.pos.y - 200);
  check('pin holds its distance', dist < 95, `dist=${dist.toFixed(0)}`);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exitCode = failed > 0 ? 1 : 0;
