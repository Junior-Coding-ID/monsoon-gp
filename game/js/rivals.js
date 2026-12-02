// Seven rival AIs: they follow the racing line, brake for corners, and
// rubber-band so the field stays close for a whole race (criterion 2).
import { clamp, range } from './random.js';
import { pointAt, cornerSpeed, nearestOnTrack, TRACK_HALF } from './track.js';

export function makeRivals(track, rng, defs, colors) {
  const rivals = [];
  for (let i = 0; i < 7; i += 1) {
    const def = defs[i % defs.length];
    rivals.push({
      def,
      color: colors[i % colors.length],
      number: i + 2,
      // Grid: two columns behind the line, staggered.
      gridSlot: i,
      x: 0,
      y: 0,
      angle: 0,
      speed: 0,
      lap: 1,
      totalProgress: 0,
      skill: range(rng, 0.96, 1.04), // target-speed factor
      lateral: range(rng, -28, 28), // preferred line offset
      finished: false,
      finishTime: 0,
      bestLap: 0,
      _lapStart: 0,
      _lastD: 0,
      wobble: range(rng, 0, Math.PI * 2),
    });
  }
  return rivals;
}

export function placeOnGrid(cars, track) {
  // cars[0] is the player; rivals follow in grid slots, 2 per row.
  const s0 = track.samples[0];
  for (let i = 0; i < cars.length; i += 1) {
    const row = Math.floor(i / 2);
    const col = i % 2 === 0 ? -1 : 1;
    // Stagger each column so no two cars share a progress value (clean P1..P8).
    // Shallow grid (max back 164) so all 8 cars sit on the start straight.
    const back = 20 + row * 44 + (col === 1 ? 12 : 0);
    const d = (track.length - back + track.length) % track.length;
    const p = pointAt(track, d);
    // Lateral offset: left/right of centreline.
    const nx = -p.ty;
    const ny = p.tx;
    cars[i].x = p.x + nx * col * 26;
    cars[i].y = p.y + ny * col * 26;
    cars[i].angle = Math.atan2(p.ty, p.tx);
    cars[i].speed = 0;
    cars[i].totalProgress = -back;
    cars[i]._lastD = d;
    cars[i].lap = 1;
    cars[i].finished = false;
  }
}

// One fixed step for all rivals. playerProgress is the player's totalProgress.
export function stepRivals(rivals, track, dt, playerProgress, grip) {
  for (const r of rivals) {
    if (r.finished) continue;
    // Look ahead along the centreline.
    const ahead = 140 + r.speed * 0.4;
    const p = pointAt(track, r.totalProgress + ahead);
    const pNear = pointAt(track, r.totalProgress + 40);
    // Desired heading toward the lookahead point, with personal lateral offset.
    const nx = -p.ty;
    const ny = p.tx;
    const tx = p.x + nx * r.lateral - r.x;
    const ty = p.y + ny * r.lateral - r.y;
    const want = Math.atan2(ty, tx);
    let diff = want - r.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const steerRate = clamp(3.2 - r.speed / 500, 1.4, 3.2);
    r.angle += clamp(diff, -steerRate * dt, steerRate * dt);

    // Target speed: corner ahead + skill + rubber-banding.
    const curv = Math.abs(pointAt(track, r.totalProgress + ahead).curv);
    let target = cornerSpeed(curv) * r.skill * (0.9 + 0.1 * grip);
    target = Math.min(target, r.def.topSpeed * r.skill);
    // Rubber-band: chase the player when behind, ease off when far ahead.
    const gap = playerProgress - r.totalProgress;
    if (gap > 160) target *= 1.10;
    else if (gap < -220) target *= 0.92;
    // Gentle wobble so rivals don't look glued to the line.
    r.wobble += dt;
    target *= 1 + Math.sin(r.wobble * 0.7) * 0.012;

    if (r.speed < target) r.speed += r.def.accel * dt * 0.95;
    else r.speed -= r.def.brake * 0.55 * dt;
    r.braking = r.speed > target * 1.02;
    r.speed = clamp(r.speed, 0, r.def.topSpeed * 1.05);
    r.x += Math.cos(r.angle) * r.speed * dt;
    r.y += Math.sin(r.angle) * r.speed * dt;

    // Wall: same clamp as the player — rivals stay on the asphalt.
    const near = nearestOnTrack(track, r.x, r.y);
    if (Math.abs(near.lateral) > TRACK_HALF + 20) {
      const over = Math.abs(near.lateral) - (TRACK_HALF + 14);
      const k = over / Math.abs(near.lateral);
      r.x += (near.x - r.x) * k;
      r.y += (near.y - r.y) * k;
      r.speed *= 0.85;
    }

    // Progress: only the along-track component of motion counts, so a rival
    // pointed off-line (after a wobble) does not gain phantom distance.
    const along = Math.cos(r.angle - Math.atan2(pNear.ty, pNear.tx));
    r.totalProgress += r.speed * dt * Math.max(0.35, along);
    if (r.totalProgress < 0) r.totalProgress = 0;
    const lapLen = track.length;
    const newLap = Math.floor(r.totalProgress / lapLen) + 1;
    if (newLap !== r.lap) {
      const lapTime = (r._raceTime || 0) - (r._lapStart || 0);
      // Only a real lap counts (a spurious sub-second flip at the line is not a lap).
      if (lapTime > 5 && (r.bestLap === 0 || lapTime < r.bestLap)) r.bestLap = lapTime;
      r._lapStart = r._raceTime || 0;
      r.lap = newLap;
      if (r.lap > track.laps) {
        r.finished = true;
        r.finishTime = r._raceTime || 0;
      }
    }
  }
}
