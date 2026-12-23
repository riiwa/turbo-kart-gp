# Turbo Kart GP

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/riiwa/turbo-kart-gp/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/riiwa/turbo-kart-gp/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

A top-down kart racer for the make.fun best-kart-racer-game bounty: 3 laps, 8 karts
on the grid, item boxes, drift mini-turbos, boost pads, shells and oil slicks, a lap
counter, a live position readout, a minimap and a results screen.

## Play

Serve `game/` with any static server (`node serve.ts`, then http://localhost:8080)
and open it in a desktop browser. No network requests, no build step.

- **Arrows / WASD** — drive and steer
- **Space** — drift; release on a corner for a mini-turbo
- **E** — use the held item (boost, shell, oil)
- **P** — pause · **M** — mute

## How it works

- `game/src/track.js` — the closed loop, sampled from control points; nearest-point
  and progress maths, grid slots, decorations.
- `game/src/kart.js` — arcade kart physics, drift, spin-outs, AI steering.
- `game/src/items.js` — item boxes, shells and oil slicks.
- `game/src/world.js` — countdown, laps, positions, hits, the finish.
- `game/src/render.js` — camera, track, karts, HUD, minimap and screens.
- `game/src/audio.js` — WebAudio engine hum and effects, synthesized live.
- `game/src/input.js` — keyboard and pointer input.
- `game/src/shots.js` — staged screenshot scenes (`?shot=start|play|end&seed=N`).
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to `/output`
  and writes `/output/dossier.json`.

## Screenshots

`?shot=start` shows the grid under the title, `?shot=play` a mid-race lap 2,
`?shot=end` the results screen after the autopilot finishes all 3 laps. The same
seed always gives the same frame.
