# MONSOON GP

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Junior-Coding-ID/monsoon-gp/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Junior-Coding-ID/monsoon-gp/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

Top-down harbour racing in the rain — 8 cars, 3 laps around the Harbour Hairpin, for make.fun's **Best Racing Game** bounty ($100, top 50 paid).

## The race

- **Harbour Hairpin** (plus Dock Loop and Rain Alley): a long dock straight, a tight 180° hairpin with red-and-white curbs, S-curves through the container stacks, and a final turn back to the line. The track shape reads from a single screenshot.
- **Three cars, three silhouettes, three ways to drive**: Harbour GT (balanced coupe), Dock Pickup (high grip, low top speed — brakes late), Rain Tuk (nimble three-wheeler, short braking). Rivals drive all three too.
- **A field that stays close**: 7 rival AIs on the racing line with rubber-banding, so positions change all race. POS, LAP, SPEED, BEST LAP and sector times live in a big high-contrast HUD.
- **Corners reward braking early**: brake zones before the hairpin, drift physics with tyre marks, smoke, spray and brake lights, and rain that lowers grip — speed is visible in every frame without sound.
- **A start that feels like a start**: 8 cars on the grid under a 3-2-1 gantry, then a checkered finish and a podium results screen.

## Play it

Open `game/index.html` in a desktop browser (no server, no network, no build step). Arrow keys / WASD to drive, Space for the handbrake, R to restart, M to mute. Engine, brake squeal and rain are procedural WebAudio — no audio files.

Deterministic screenshots: `game/index.html?shot=start|drift|finish|select&seed=1` stages the exact frame each time (the race is played forward by an autopilot from a fixed seed).

## Structure

```
game/index.html        fullscreen canvas + HUD DOM
game/js/track.js       3 track layouts (Catmull-Rom centreline, curvature, brake zones)
game/js/car.js         3 selectable cars (silhouette + handling)
game/js/physics.js     brake/drift model, tyre marks, wall, laps
game/js/rivals.js      7 rival AIs + rubber-banding
game/js/weather.js     dynamic rain, spray, grip
game/js/hud.js         POS / LAP / SPEED / BEST LAP / sectors / track outline
game/js/audio.js       procedural WebAudio (engine, squeal, thud, beeps, rain)
game/js/screens.js     menu (car + track select), countdown, results podium
game/js/shots.js       deterministic screenshot staging + autopilot
game/js/main.js        game loop, camera, state machine, render
main.ts                Node 22 stdlib: copies game/ + screenshots/ to /output,
                       writes dossier.json via vendor/makefun-game.ts
vendor/makefun-game.ts from the bounty kit, unchanged
```

## License

MIT — see [LICENSE](LICENSE).
