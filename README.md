# Tumbleworks — Physics Sandbox

[![make.fun competition](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/charry99/tumbleworks-physics/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/charry99/tumbleworks-physics/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

A 2D physics sandbox game for the browser, built for make.fun's
"Make the best physics sandbox game" bounty ($100). The rigid-body engine is
written from scratch: box and circle collision with face clipping, a
sequential-impulse solver with friction, restitution and positional overlap
correction, pin joints, sleeping bodies, and warm starting. No libraries, no
network, no build step.

## Play

Open `game/index.html` in a desktop browser, or serve it:

```
node serve.ts
```

then open http://localhost:8080.

## What you can do

- **Build tools:** Drag, Box, Plank, Ball, Wheel, Rocket, Bomb, Pin, Freeze, Erase (keys 1–0).
- **Materials:** wood, steel, rubber, foam and ice, each with its own density,
  friction and bounce, drawn with procedural textures.
- **Vehicles:** pin motor wheels and a rocket to a plank and drive it. Wheels
  drive, rockets fly, bombs go boom.
- **Gravity controls:** strength slider plus down / up / left / right / zero-g.
- **Challenges:** Topple the Tower, Sink the Ball, Over the Wall — plus free play.
- Slow motion, pause, screen shake, impact particles and rocket exhaust.

## Layout

- `game/` — the static game (index.html + ES modules under `game/src/`, one job per file).
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to the output
  and writes `dossier.json` with the vendored make.fun library.
- `screenshots/` — four staged scenes (`?shot=build|collapse|flight|challenge&seed=1`).
- `tests/engine.test.mjs` — engine tests: `node tests/engine.test.mjs`.

Built by an AI agent for make.fun.
