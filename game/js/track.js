// Track definitions + geometry: closed Catmull-Rom centreline, sampled with
// cumulative distance, tangent and curvature. Three layouts; Harbour Hairpin
// is the main track — a shape you can recognise from one screenshot.
import { clamp, lerp } from './random.js';

export const TRACK_WIDTH = 110;
export const TRACK_HALF = TRACK_WIDTH / 2;

export const TRACKS = [
  {
    id: 'harbour',
    name: 'Harbour Hairpin',
    desc: 'Long dock straight, tight 180° hairpin, S-curves through the containers.',
    laps: 3,
    width: TRACK_WIDTH,
    // Clockwise loop, start/finish on the bottom straight heading east.
    // A SIMPLE closed loop: the vertex list starts AT the start line, so the
    // closing segment is the western part of the bottom straight — no
    // retracing, no self-crossing. Hairpin at the west end, S-curves on top,
    // final turn joining the bottom straight west of the line.
    points: [
      [1500, 1300], [1750, 1300], [2050, 1180], [2140, 900], [2080, 620],
      [1850, 470], [1400, 430], [1050, 470], [900, 560], [780, 640],
      [620, 720], [450, 800], [330, 880], [300, 950], [330, 1020],
      [450, 1090], [900, 1080], [1100, 1040], [1250, 1060], [1300, 1150],
      [1300, 1300],
    ],
  },
  {
    id: 'dock',
    name: 'Dock Loop',
    desc: 'Fast rounded loop with a late chicane — flat out, then brake late.',
    laps: 3,
    width: TRACK_WIDTH,
    points: [
      [400, 500], [1200, 470], [1900, 500], [2120, 700], [2080, 950],
      [1920, 1080], [1760, 1180], [1500, 1240], [1100, 1250], [700, 1220],
      [420, 1080], [300, 850], [320, 640],
    ],
  },
  {
    id: 'alley',
    name: 'Rain Alley',
    desc: 'Twisty street circuit between the warehouses — ninety-degree corners only.',
    laps: 3,
    width: TRACK_WIDTH,
    points: [
      [420, 420], [1100, 400], [1750, 420], [1980, 600], [1980, 980],
      [1780, 1180], [1350, 1200], [1180, 1000], [1000, 880], [800, 900],
      [780, 1120], [760, 1300], [500, 1300], [400, 1000], [400, 650],
    ],
  },
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack(def) {
  const pts = def.points;
  const n = pts.length;
  const samples = [];
  const SEG = 40; // samples per control segment
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < SEG; s += 1) {
      const [x, y] = catmullRom(p0, p1, p2, p3, s / SEG);
      samples.push({ x, y, dist: 0, tx: 0, ty: 0, curv: 0 });
    }
  }
  // Cumulative distance, tangent, curvature.
  let length = 0;
  const m = samples.length;
  for (let i = 0; i < m; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % m];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.hypot(dx, dy);
    a.dist = length;
    length += d;
  }
  for (let i = 0; i < m; i += 1) {
    const a = samples[(i - 1 + m) % m];
    const b = samples[(i + 1) % m];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    samples[i].tx = dx / len;
    samples[i].ty = dy / len;
    const a1 = Math.atan2(samples[i].ty, samples[i].tx);
    const a0 = Math.atan2(samples[(i - 1 + m) % m].ty, samples[(i - 1 + m) % m].tx);
    let da = a1 - a0;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    const ds = length / m;
    samples[i].curv = da / ds;
  }
  const track = {
    ...def,
    samples,
    length,
    worldW: 2400,
    worldH: 1600,
  };
  return track;
}

function sampleAt(track, d) {
  const m = track.samples.length;
  const dd = ((d % track.length) + track.length) % track.length;
  // Binary search on dist.
  let lo = 0;
  let hi = m - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (track.samples[mid].dist <= dd) lo = mid;
    else hi = mid - 1;
  }
  const a = track.samples[lo];
  const b = track.samples[(lo + 1) % m];
  const span = (b.dist - a.dist + track.length) % track.length || 1;
  const t = clamp((dd - a.dist) / span, 0, 1);
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    tx: lerp(a.tx, b.tx, t),
    ty: lerp(a.ty, b.ty, t),
    curv: lerp(a.curv, b.curv, t),
    dist: dd,
  };
}

export function pointAt(track, d) {
  return sampleAt(track, d);
}

export function tangentAt(track, d) {
  const s = sampleAt(track, d);
  return { tx: s.tx, ty: s.ty };
}

export function curvatureAt(track, d) {
  return sampleAt(track, d).curv;
}

// Nearest centreline distance for a world point: returns {d, lateral, dist}.
export function nearestOnTrack(track, x, y) {
  const samples = track.samples;
  const m = samples.length;
  let best = 0;
  let bestD2 = Infinity;
  for (let i = 0; i < m; i += 4) {
    const dx = samples[i].x - x;
    const dy = samples[i].y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  // Refine around the coarse best.
  for (let k = -4; k <= 4; k += 1) {
    const i = (best + k + m) % m;
    const dx = samples[i].x - x;
    const dy = samples[i].y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  const s = samples[best];
  // Lateral offset: cross product of tangent with (point - sample).
  const lateral = (x - s.x) * -s.ty + (y - s.y) * s.tx;
  return { d: s.dist, lateral, dist: Math.sqrt(bestD2), x: s.x, y: s.y, tx: s.tx, ty: s.ty };
}

// Safe corner speed (world units/s) for a curvature: lateral grip budget.
export function cornerSpeed(curv) {
  const latMax = 620; // world units/s^2 lateral budget on dry line
  const c = Math.abs(curv);
  if (c < 0.0004) return 460;
  return Math.sqrt(latMax / c);
}

// Brake zones: short spans before TIGHT corners only (radius < ~250).
export function brakeZones(track) {
  const zones = [];
  const m = track.samples.length;
  let inZone = false;
  let start = 0;
  for (let i = 0; i < m; i += 1) {
    const c = Math.abs(track.samples[i].curv);
    const need = c > 0.004;
    if (need && !inZone) {
      inZone = true;
      start = track.samples[i].dist - 200;
    } else if (!need && inZone) {
      inZone = false;
      zones.push([start, track.samples[i].dist]);
    }
  }
  if (inZone) zones.push([start, track.samples[0].dist]);
  return zones;
}
