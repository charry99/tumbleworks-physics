// Tumbleworks bootstrap: builds the world, wires the toolbar, runs the frame
// loop, and stages screenshot scenes when ?shot= is in the URL. The simulation
// advances in fixed steps from an accumulator so play speed never depends on
// the display's refresh rate.

import { startChallenge } from './challenges.js';
import { FIELD, STEP } from './config.js';
import { createInput, spawnBody, TOOLS } from './input.js';
import { consumeEvents, drawFrame, initRenderer } from './render.js';
import { stageShot } from './shots.js';
import { createWorld } from './world.js';

const canvas = document.getElementById('stage');
canvas.width = FIELD.width;
canvas.height = FIELD.height;
const ctx = canvas.getContext('2d');
initRenderer(ctx);

const world = createWorld();
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || 1);

let challenge = null;
let paused = false;
let slowmo = false;
let accumulator = 0;
let lastTime = performance.now();

const ui = {
  setTool(id) {
    input.tool = id;
    input.pinFirst = null;
    for (const button of document.querySelectorAll('[data-tool]')) {
      button.classList.toggle('active', button.dataset.tool === id);
    }
  },
  togglePause() {
    paused = !paused;
    document.getElementById('pause').textContent = paused ? '▶ Play' : '⏸ Pause';
  },
  clearParts() {
    const keep = world.bodies.filter((b) => b.isStatic);
    world.bodies.length = 0;
    world.bodies.push(...keep);
    world.joints.length = 0;
    world.drag = null;
  },
  restartChallenge() {
    loadChallenge(challenge ? challenge.id : 'none');
  },
};

const input = createInput(canvas, world, ui);

function loadChallenge(id) {
  challenge = startChallenge(world, id);
  document.getElementById('hint').textContent = hintFor(id);
  document.getElementById('won').hidden = true;
  for (const button of document.querySelectorAll('[data-challenge]')) {
    button.classList.toggle('active', button.dataset.challenge === id);
  }
}

function hintFor(id) {
  const found = { none: 'Build anything. Wheels drive, rockets fly, bombs go boom.', tower: 'Knock the golden crate off the tower and onto the ground.', sink: 'Get the golden ball to rest inside the green bin.', wall: 'Carry the golden crate over the wall into the green zone.' };
  return found[id] || found.none;
}

function buildToolbar() {
  const bar = document.getElementById('tools');
  for (const tool of TOOLS) {
    const button = document.createElement('button');
    button.dataset.tool = tool.id;
    button.textContent = `${tool.label} ${tool.key}`;
    button.title = `Tool: ${tool.label} (key ${tool.key})`;
    button.addEventListener('click', () => ui.setTool(tool.id));
    bar.appendChild(button);
  }
  const materials = document.getElementById('materials');
  for (const name of ['wood', 'steel', 'rubber', 'foam', 'ice']) {
    const button = document.createElement('button');
    button.dataset.material = name;
    button.textContent = name[0].toUpperCase() + name.slice(1);
    button.addEventListener('click', () => {
      input.material = name;
      for (const b of materials.querySelectorAll('button')) b.classList.toggle('active', b.dataset.material === name);
    });
    materials.appendChild(button);
  }
  materials.querySelector('[data-material="wood"]').classList.add('active');

  const challenges = document.getElementById('challenges');
  for (const item of [
    ['none', 'Free Play'],
    ['tower', 'Topple the Tower'],
    ['sink', 'Sink the Ball'],
    ['wall', 'Over the Wall'],
  ]) {
    const button = document.createElement('button');
    button.dataset.challenge = item[0];
    button.textContent = item[1];
    button.addEventListener('click', () => loadChallenge(item[0]));
    challenges.appendChild(button);
  }

  document.getElementById('pause').addEventListener('click', ui.togglePause);
  document.getElementById('clear').addEventListener('click', ui.clearParts);
  document.getElementById('restart').addEventListener('click', ui.restartChallenge);
  document.getElementById('slowmo').addEventListener('click', (event) => {
    slowmo = !slowmo;
    event.target.classList.toggle('active', slowmo);
  });

  const gravity = document.getElementById('gravity');
  gravity.addEventListener('input', () => {
    const strength = Number(gravity.value);
    const dir = currentGravityDirection();
    world.gravity = { x: dir.x * strength, y: dir.y * strength };
  });
  for (const button of document.querySelectorAll('[data-gravity-dir]')) {
    button.addEventListener('click', () => {
      for (const b of document.querySelectorAll('[data-gravity-dir]')) b.classList.toggle('active', b === button);
      const strength = Number(gravity.value);
      const dir = currentGravityDirection();
      world.gravity = { x: dir.x * strength, y: dir.y * strength };
    });
  }
}

function currentGravityDirection() {
  const active = document.querySelector('[data-gravity-dir].active');
  const name = active ? active.dataset.gravityDir : 'down';
  if (name === 'up') return { x: 0, y: -1 };
  if (name === 'left') return { x: -1, y: 0 };
  if (name === 'right') return { x: 1, y: 0 };
  if (name === 'zero') return { x: 0, y: 0 };
  return { x: 0, y: 1 };
}

function frame(now) {
  requestAnimationFrame(frame);
  const elapsed = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  if (!paused) {
    accumulator += elapsed * (slowmo ? 0.25 : 1);
    while (accumulator >= STEP) {
      world.step(STEP);
      accumulator -= STEP;
    }
    if (challenge && !challenge.won && challenge.win(world)) {
      challenge.won = true;
      document.getElementById('won').hidden = false;
    }
  }
  consumeEvents(world);
  const ghost = ['drag', 'pin', 'freeze', 'erase'].includes(input.tool)
    ? null
    : spawnBody(input.tool, input.material, input.mouse.x, input.mouse.y);
  drawFrame(ctx, world, { goal: challenge ? challenge.goal : null, ghost }, elapsed);
  document.getElementById('count').textContent = `${world.bodies.filter((b) => !b.isStatic).length} parts`;
}

buildToolbar();
ui.setTool('drag');

if (shotName) {
  // Screenshot mode: stage synchronously, draw one frame, stop. The toolbar
  // stays visible so the shot shows the build controls too.
  const view = stageShot(shotName, world, seed);
  consumeEvents(world);
  drawFrame(ctx, world, { goal: view.goal, ghost: null }, STEP);
  document.title = `Tumbleworks shot ${shotName} ready`;
} else {
  loadChallenge('none');
  requestAnimationFrame(frame);
}
