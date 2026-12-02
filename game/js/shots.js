// Deterministic screenshot staging (?shot=start|drift|finish|select&seed=N).
// Each scene plays the REAL rules forward from a fresh world for a fixed
// number of steps, steered by a simple autopilot — so the frame is what a
// short game really looks like, and the same seed always gives the same frame.
import { pointAt, curvatureAt, cornerSpeed, nearestOnTrack } from './track.js';
import { clamp } from './random.js';

const STEP = 1 / 60;
const DRIFT_SECONDS = 26;
const FINISH_LIMIT_SECONDS = 420;

// Autopilot: steer toward a lookahead point on the racing line, brake when
// the corner ahead is faster than the car can take. The target is computed
// from the car's NEAREST track position (fresh every step), not from an
// accumulated progress value — so it recovers instead of chord-cutting.
// Off the racing line, it aims at the line itself first.
export function autopilotInput(race, car) {
  const track = race.track;
  const near = nearestOnTrack(track, car.x, car.y);
  const look = 70 + car.speed * 0.3;
  const targetD = Math.abs(near.lateral) > 25 ? near.d + 30 : near.d + look;
  const p = pointAt(track, targetD);
  const dx = p.x - car.x;
  const dy = p.y - car.y;
  const want = Math.atan2(dy, dx);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = clamp(diff * 1.8, -1, 1);
  // Corner ahead: what's the safe speed there?
  const curv = Math.abs(curvatureAt(track, near.d + look));
  const safe = cornerSpeed(curv) * 0.94;
  const brake = car.speed > safe ? 1 : 0;
  const throttle = brake ? 0 : 1;
  return { throttle, brake, steer, handbrake: false };
}

// Distance band of the hairpin for shot staging: the westernmost bulge of
// the track (smallest x) — geometry, not curvature, because the spline's
// curvature estimate is too noisy to tell the hairpin from the final-turn join.
export function hairpinBand(track) {
  let xmin = Infinity;
  for (const s of track.samples) xmin = Math.min(xmin, s.x);
  let lo = Infinity;
  let hi = -Infinity;
  for (const s of track.samples) {
    if (s.x < xmin + 180) {
      lo = Math.min(lo, s.dist);
      hi = Math.max(hi, s.dist);
    }
  }
  if (!Number.isFinite(lo)) return [0, track.length];
  return [Math.max(0, lo - 120), Math.min(track.length, hi + 120)];
}

function runSteps(race, seconds, horizon) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    race.step(STEP, autopilotInput(race, race.player));
    if (race.player.finished) break;
  }
  void horizon;
}

// Stage the named scene on a fresh race; returns {screen, best}.
export function stageShot(name, race) {
  race.reset();
  if (name === 'select') {
    race.screen = 'menu';
    return { screen: 'menu', best: 0 };
  }
  if (name === 'finish') {
    // Full race on autopilot; freeze at the results screen.
    race.startRace();
    race.skipCountdown();
    runSteps(race, FINISH_LIMIT_SECONDS);
    if (!race.results) {
      // Safety net: if the autopilot never finished (it should), force the
      // results from the current order rather than shipping a blank frame.
      race.player.finished = true;
      race.player.finishTime = race.raceTime;
      race.results = race.buildResults();
    }
    // Project unfinished rivals to the line (order is real — measured at the
    // moment the player finished; gaps are projected at 280 u/s) so the
    // results table shows all eight times, as a real race would.
    for (const r of race.rivals) {
      if (!r.finished) {
        r.finished = true;
        r.finishTime = race.player.finishTime + (race.player.totalProgress - r.totalProgress) / 280;
      }
    }
    race.results = race.buildResults();
    race.screen = 'results';
    race.snapCam = true;
    return { screen: 'results', best: race.player.bestLap };
  }
  if (name === 'drift') {
    // Race until the player is mid-hairpin, braking AND drifting, with
    // rivals close by — then freeze there. Two passes: find the best step,
    // then reset (same seed) and re-run to exactly that step.
    race.startRace();
    race.skipCountdown();
    race.camZoom = 0.8;
    let bestStep = -1;
    let bestScore = -1;
    const [hairLo, hairHi] = hairpinBand(race.track);
    const total = Math.floor(DRIFT_SECONDS / STEP);
    for (let i = 0; i < total; i += 1) {
      race.step(STEP, autopilotInput(race, race.player));
      if (race.player.finished) break;
      // Hairpin sector: progress in the hairpin's distance band.
      const inHairpin = race.player.progress > hairLo && race.player.progress < hairHi;
      if (!inHairpin || race.player.slip < 0.15 || !race.player.braking) continue;
      let near = 0;
      for (const r of race.rivals) {
        const dx = r.x - race.player.x;
        const dy = r.y - race.player.y;
        if (dx * dx + dy * dy < 450 * 450) near += 1;
      }
      const score = near * 10 + race.player.slip;
      if (score > bestScore) {
        bestScore = score;
        bestStep = i;
      }
    }
    const target = bestStep >= 0 ? bestStep : Math.floor(total / 2);
    race.reset();
    race.startRace();
    race.skipCountdown();
    race.camZoom = 0.8;
    for (let i = 0; i <= target; i += 1) {
      race.step(STEP, autopilotInput(race, race.player));
    }
    race.screen = 'race';
    race.snapCam = true;
    return { screen: 'race', best: race.player.bestLap };
  }
  // Default: start — grid, all three gantry lights red, countdown about to go.
  // Wide camera so the whole Harbour Hairpin reads in one frame.
  race.startRace();
  race.screen = 'countdown';
  race.countdown = 3;
  race.countdownT = 2.9;
  race.shotZoom = 0.68;
  race.shotCam = { x: 1150, y: 880 };
  return { screen: 'countdown', best: 0 };
}
