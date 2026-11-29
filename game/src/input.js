// Mouse and keyboard tools. The toolbar picks a tool; this module turns
// pointer events into world actions: spawn a part, drag one by a spring, pin
// two parts together, light a bomb, freeze a part in place, or erase it.

import { containsPoint, makeBox, makeCircle } from './bodies.js';
import { wake } from './world.js';

export const TOOLS = [
  { id: 'drag', label: 'Drag', key: '1' },
  { id: 'box', label: 'Box', key: '2' },
  { id: 'plank', label: 'Plank', key: '3' },
  { id: 'ball', label: 'Ball', key: '4' },
  { id: 'wheel', label: 'Wheel', key: '5' },
  { id: 'rocket', label: 'Rocket', key: '6' },
  { id: 'bomb', label: 'Bomb', key: '7' },
  { id: 'pin', label: 'Pin', key: '8' },
  { id: 'freeze', label: 'Freeze', key: '9' },
  { id: 'erase', label: 'Erase', key: '0' },
];

const SPAWN_SIZES = {
  box: { w: 48, h: 48 },
  plank: { w: 170, h: 16 },
  ball: { r: 26 },
  wheel: { r: 24 },
  rocket: { w: 30, h: 64 },
  bomb: { r: 22 },
};

/** The body a spawn tool would place at a point (also used as the ghost). */
export function spawnBody(tool, material, x, y) {
  const size = SPAWN_SIZES[tool];
  if (!size) return null;
  if (size.r) {
    const body = makeCircle(tool, material, x, y, size.r);
    if (tool === 'wheel') body.motor = 1;
    if (tool === 'bomb') body.fuse = 1.1;
    return body;
  }
  const body = makeBox(tool, material, x, y, size.w, size.h);
  if (tool === 'rocket') body.thrust = 1;
  return body;
}

/** Topmost dynamic body under a point, or null. */
export function bodyAt(world, point) {
  for (let i = world.bodies.length - 1; i >= 0; i--) {
    const body = world.bodies[i];
    if (body.isStatic) continue;
    if (containsPoint(body, point)) return body;
  }
  return null;
}

/** All dynamic bodies overlapping a point (for pinning two at once). */
function bodiesAt(world, point) {
  return world.bodies.filter((b) => !b.isStatic && containsPoint(b, point));
}

export function createInput(canvas, world, ui) {
  const input = {
    tool: 'drag',
    material: 'wood',
    mouse: { x: 0, y: 0 },
    pinFirst: null,
  };

  function toWorld(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  canvas.addEventListener('pointerdown', (event) => {
    const point = toWorld(event);
    input.mouse = point;
    canvas.setPointerCapture(event.pointerId);
    if (input.tool === 'drag') {
      const body = bodyAt(world, point);
      if (body) {
        const c = Math.cos(body.angle);
        const s = Math.sin(body.angle);
        const dx = point.x - body.pos.x;
        const dy = point.y - body.pos.y;
        world.drag = {
          body,
          local: { x: dx * c + dy * s, y: -dx * s + dy * c },
          target: point,
        };
        wake(body);
      }
    } else if (input.tool === 'pin') {
      const here = bodiesAt(world, point);
      if (input.pinFirst && here.length > 0 && here[0] !== input.pinFirst) {
        world.pin(input.pinFirst, here[0], point);
        input.pinFirst = null;
      } else if (here.length >= 2) {
        world.pin(here[0], here[1], point);
        input.pinFirst = null;
      } else if (here.length === 1) {
        input.pinFirst = here[0];
      }
    } else if (input.tool === 'freeze') {
      const body = bodyAt(world, point);
      if (body) {
        body.frozen = !body.frozen;
        if (!body.frozen) wake(body);
      }
    } else if (input.tool === 'erase') {
      const body = bodyAt(world, point);
      if (body) world.remove(body);
    } else {
      const body = spawnBody(input.tool, input.material, point.x, point.y);
      if (body) world.add(body);
    }
  });

  canvas.addEventListener('pointermove', (event) => {
    const point = toWorld(event);
    input.mouse = point;
    if (world.drag) world.drag.target = point;
  });

  canvas.addEventListener('pointerup', () => {
    world.drag = null;
  });

  window.addEventListener('keydown', (event) => {
    const tool = TOOLS.find((t) => t.key === event.key);
    if (tool) ui.setTool(tool.id);
    if (event.key === ' ') {
      event.preventDefault();
      ui.togglePause();
    }
    if (event.key.toLowerCase() === 'c') ui.clearParts();
    if (event.key.toLowerCase() === 'r') ui.restartChallenge();
  });

  return input;
}
