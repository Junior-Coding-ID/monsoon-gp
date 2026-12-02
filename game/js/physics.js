// Player physics: arcade model where corners reward braking early.
// Speed in world units/s; 1 world unit ~ 0.5 km/h at display scale.
import { clamp, angleDiff } from './random.js';
import { nearestOnTrack, cornerSpeed, TRACK_HALF } from './track.js';

export function makePlayerCar(def, track) {
  const s = { x: 0, y: 0, tx: 1, ty: 0 };
  // Grid slot: start/finish line, slightly behind, centre of track.
  const start = track.samples[0];
  return {
    def,
    x: start.x - start.tx * 40,
    y: start.y - start.ty * 40,
    angle: Math.atan2(start.ty, start.tx),
    speed: 0,
    lap: 1,
    progress: 0, // metres along track this lap
    totalProgress: 0,
    lastLapTime: 0,
    bestLap: 0,
    offTrack: false,
    drifting: false,
    slip: 0,
    braking: false,
    finished: false,
    finishTime: 0,
    checkpoint: 0, // next checkpoint index (8 per lap)
    wrongWay: false,
  };
}

// One fixed step. input: {throttle 0..1, brake 0..1, steer -1..1, handbrake bool}.
// marks: array to append tyre-mark segments {x1,y1,x2,y2,life} when drifting.
// Returns events {drifted, offTrack}.
export function stepPlayer(car, input, track, dt, grip, marks) {
  const def = car.def;
  const wet = grip; // 1 dry .. ~0.82 heavy rain
  const accel = def.accel * (input.throttle > 0 ? input.throttle : 0);
  const top = def.topSpeed * (0.92 + 0.08 * wet);
  // Steering: sharper at low speed, limited at high speed.
  const steerAuthority = clamp(1.6 - car.speed / 420, 0.55, 1.6) * def.steer;
  const targetTurn = input.steer * steerAuthority * (car.speed / 160 + 0.25);
  car.angle += targetTurn * dt * (car.speed >= 0 ? 1 : -1) * (car.speed > 8 ? 1 : 0.35);

  // Longitudinal.
  if (input.throttle > 0) car.speed += accel * dt * (1 - car.speed / top);
  if (input.brake > 0) {
    car.speed -= def.brake * input.brake * dt;
    car.braking = true;
  } else {
    car.braking = false;
  }
  // Drag + rolling resistance.
  car.speed -= car.speed * 0.12 * dt;
  car.speed -= 6 * dt * Math.sign(car.speed);
  if (Math.abs(car.speed) < 2 && input.throttle === 0) car.speed = 0;
  car.speed = clamp(car.speed, -60, top * 1.05);

  // Drift: hard steering at speed, or handbrake, breaks rear grip.
  const latDemand = Math.abs(input.steer) * car.speed;
  const gripBudget = 300 * def.grip * wet * (input.handbrake ? 0.45 : 1);
  const slipping = latDemand > gripBudget && car.speed > 140;
  car.drifting = slipping;
  car.slip = slipping ? clamp((latDemand - gripBudget) / 260, 0.15, 1) : 0;
  if (slipping) {
    // Drift scrubs speed but rotates the car more — the fast way through a hairpin.
    car.speed -= car.speed * 0.25 * dt;
    car.angle += input.steer * 0.9 * dt * car.slip;
    if (marks) {
      const bx = car.x - Math.cos(car.angle) * 14;
      const by = car.y - Math.sin(car.angle) * 14;
      marks.push({ x: bx, y: by, a: car.angle, life: 1, w: 4 });
    }
  }

  // Integrate.
  const nx = car.x + Math.cos(car.angle) * car.speed * dt;
  const ny = car.y + Math.sin(car.angle) * car.speed * dt;
  car.x = nx;
  car.y = ny;

  // Track limits: lateral distance from centreline.
  const near = nearestOnTrack(track, car.x, car.y);
  const half = TRACK_HALF;
  car.offTrack = Math.abs(near.lateral) > half - 6;
  if (Math.abs(near.lateral) > half + 20) {
    // Hard wall: push back PURELY laterally (toward the centreline along
    // the track normal) — never forward/backward, so the car can never get
    // pinned against it.
    const excess = Math.abs(near.lateral) - (half + 20);
    const side = Math.sign(near.lateral) || 1;
    car.x += near.ty * side * excess;
    car.y -= near.tx * side * excess;
    car.speed *= 0.85;
  } else if (car.offTrack) {
    // Run-off: heavy drag on the wet harbour apron.
    car.speed *= 1 - 0.9 * dt;
  }

  // Progress / laps / checkpoints.
  const prev = car.totalProgress;
  let d = near.d;
  // Handle wrap: total progress advances monotonically via nearest sample.
  const delta = d - (car._lastD ?? d);
  let adv = delta;
  if (adv < -track.length / 2) adv += track.length;
  if (adv > track.length / 2) adv -= track.length;
  car._lastD = d;
  car.totalProgress += adv;
  if (car.totalProgress < 0) car.totalProgress = 0;
  const lapLen = track.length;
  const newLap = Math.floor(car.totalProgress / lapLen) + 1;
  if (newLap !== car.lap && !car.finished) {
    car.lastLapTime = car._lapStart !== undefined ? car._raceTime - car._lapStart : 0;
    if (car.lastLapTime > 0 && (car.bestLap === 0 || car.lastLapTime < car.bestLap)) {
      car.bestLap = car.lastLapTime;
      car._bestLapNew = true;
    }
    car._lapStart = car._raceTime;
    car.lap = newLap;
    if (car.lap > track.laps) {
      car.finished = true;
      car.finishTime = car._raceTime;
    }
  }
  car.progress = car.totalProgress - (car.lap - 1) * lapLen;
  void prev;
  return { drifted: slipping, offTrack: car.offTrack };
}

// Safe speed for the corner ahead (used by the autopilot + brake lights).
export function speedForCorner(track, d) {
  return cornerSpeed(track.samples[Math.floor((d / track.length) * track.samples.length) % track.samples.length]?.curv ?? 0);
}
