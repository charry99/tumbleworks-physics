// The three build challenges. Each one sets a scene, names a goal zone, and
// knows when the player has won. Free play is challenge "none": an empty yard
// and no goal. Scenes are built from the same parts the player can spawn, so
// anything in a challenge can be rebuilt, broken and improved.

import { makeBox, makeCircle, makeStaticBox } from './bodies.js';
import { FIELD, GROUND } from './config.js';

const FLOOR = FIELD.height - GROUND;

export const CHALLENGES = [
  {
    id: 'none',
    name: 'Free Play',
    hint: 'Build anything. Wheels drive, rockets fly, bombs go boom.',
  },
  {
    id: 'tower',
    name: 'Topple the Tower',
    hint: 'Knock the golden crate off the tower and onto the ground.',
  },
  {
    id: 'sink',
    name: 'Sink the Ball',
    hint: 'Get the golden ball to rest inside the green bin.',
  },
  {
    id: 'wall',
    name: 'Over the Wall',
    hint: 'Carry the golden crate over the wall into the green zone.',
  },
];

function towerScene(world) {
  const baseX = 980;
  const blockW = 54;
  const blockH = 34;
  // A 6-storey tower of alternating planks and blocks.
  for (let level = 0; level < 6; level++) {
    const y = FLOOR - blockH / 2 - level * (blockH + 2);
    if (level % 2 === 0) {
      world.add(makeBox('box', 'wood', baseX - blockW / 2 - 4, y, blockW, blockH));
      world.add(makeBox('box', 'wood', baseX + blockW / 2 + 4, y, blockW, blockH));
    } else {
      world.add(makeBox('plank', 'wood', baseX, y, blockW * 2 + 30, 16));
    }
  }
  const crate = makeBox('crate', 'wood', baseX, FLOOR - 6 * (blockH + 2) - 24, 44, 44);
  crate.golden = true;
  world.add(crate);
  // A heavy steel ball on a ramp, ready to roll.
  const ramp = makeStaticBox(330, FLOOR - 90, 340, 18, -0.22);
  world.add(ramp);
  world.add(makeCircle('ball', 'steel', 210, FLOOR - 210, 30));
  world.add(makeBox('plank', 'wood', 560, FLOOR - 12, 200, 16));
  return { golden: crate, goal: null, win: (w) => crate.pos.y > FLOOR - 60 };
}

function sinkScene(world) {
  // A bin on the right: two walls and the floor between them.
  const binX = 1010;
  const binW = 170;
  const wallH = 120;
  world.add(makeStaticBox(binX, FLOOR - wallH / 2, 18, wallH));
  world.add(makeStaticBox(binX + binW, FLOOR - wallH / 2, 18, wallH));
  // A seesaw plank on a fulcrum to launch from.
  world.add(makeStaticBox(430, FLOOR - 26, 60, 52));
  const seesaw = makeBox('plank', 'wood', 430, FLOOR - 62, 320, 16);
  world.add(seesaw);
  const ball = makeCircle('ball', 'rubber', 300, FLOOR - 120, 26);
  ball.golden = true;
  world.add(ball);
  world.add(makeBox('box', 'steel', 560, FLOOR - 130, 40, 40));
  const goal = { x: binX + 9, y: FLOOR - wallH, w: binW - 18, h: wallH, label: 'BIN' };
  return {
    golden: ball,
    goal,
    win: () => ball.pos.x > goal.x && ball.pos.x < goal.x + goal.w && ball.pos.y > FLOOR - 90 && Math.hypot(ball.vel.x, ball.vel.y) < 60,
  };
}

function wallScene(world) {
  // A tall wall in the middle; the crate starts on the left.
  world.add(makeStaticBox(640, FLOOR - 150, 26, 300));
  world.add(makeStaticBox(640, FLOOR - 308, 90, 16));
  const crate = makeBox('crate', 'wood', 300, FLOOR - 24, 46, 46);
  crate.golden = true;
  world.add(crate);
  // Parts to build a vehicle with: a plank, two wheels and a rocket.
  world.add(makeBox('plank', 'wood', 300, FLOOR - 80, 190, 16));
  const wheelA = makeCircle('wheel', 'rubber', 240, FLOOR - 26, 24);
  wheelA.motor = 1;
  world.add(wheelA);
  const wheelB = makeCircle('wheel', 'rubber', 360, FLOOR - 26, 24);
  wheelB.motor = 1;
  world.add(wheelB);
  const rocket = makeBox('rocket', 'steel', 460, FLOOR - 40, 30, 64);
  rocket.thrust = 1;
  world.add(rocket);
  world.add(makeBox('plank', 'wood', 470, FLOOR - 170, 260, 16));
  const goal = { x: 900, y: FLOOR - 150, w: 300, h: 150, label: 'GOAL' };
  return { golden: crate, goal, win: () => crate.pos.x > goal.x && crate.pos.y > FLOOR - 160 };
}

/** Build the named challenge into a fresh world; returns its live state. */
export function startChallenge(world, id) {
  world.reset();
  if (id === 'tower') return { id, ...towerScene(world), won: false };
  if (id === 'sink') return { id, ...sinkScene(world), won: false };
  if (id === 'wall') return { id, ...wallScene(world), won: false };
  // Free play: a starter pile so the yard is not empty.
  world.add(makeBox('box', 'wood', 320, FLOOR - 24, 48, 48));
  world.add(makeBox('box', 'wood', 380, FLOOR - 24, 48, 48));
  world.add(makeBox('plank', 'wood', 350, FLOOR - 60, 190, 16));
  world.add(makeCircle('ball', 'rubber', 520, FLOOR - 30, 28));
  return { id: 'none', golden: null, goal: null, win: () => false, won: false };
}
