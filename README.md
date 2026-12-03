# MONSOON GP v2 — Brake & Battle

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Junior-Coding-ID/monsoon-gp/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Junior-Coding-ID/monsoon-gp/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

**MONSOON GP v2: 8 cars, 3 laps, 2 tracks — brake 0.35–0.65 s before turn-in, exit the hairpin faster.**

An arcade wet-harbour racer for make.fun's "Make the best racing game" bounty.
One central mechanic, proven by a replay kill-test instead of asserted:
**BRAKE & BATTLE** — braking early before the hairpin beats braking late in
30/30 measured replay pairs (median +1.49–1.72 s entry→exit, +12.1–14.0 km/h
exit speed; see `telemetry.json` in the run output).

- 8 cars, 3 laps, countdown start, sequential checkpoints, classified finish.
- 2 tracks: Harbour Hairpin (wet U) + Container Loop.
- HUD: POS / LAP / SPEED / BEST LAP + telemetry panel (S1 delta, exit speed,
  sector gain) from real replay data.
- Rivals: racing line + rubber-banding (v1 AI kept). No forced finish, no
  projected rival times — every rival time is simulated.

## Run

```sh
node main.ts            # writes index.html + screenshots + telemetry.json
MAKEFUN_OUTPUT_DIR=/path/to/out node main.ts
```

Open the output `index.html` to play: Up = throttle, Down/Space = brake,
Left/Right = shift line. R = restart.

## Layout

- `main.ts` — entrypoint (writes to `MAKEFUN_OUTPUT_DIR`)
- `game/sim.ts` — track, physics, brake/drift/wide model, checkpoints
- `game/replay.ts` — 30-pair brake kill-test + full-race runner
- `game/render.ts` — dependency-free software PNG renderer
- `game/shots.ts` — 4-frame contact sheet from real replay ticks
- `screenshots/` — contact sheet (rendered by `main.ts` into the output dir)

## License

MIT — see `LICENSE`.
