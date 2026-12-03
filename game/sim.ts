// MONSOON GP v2 — game/sim.ts (TAHAP 1: pondasi + TAHAP 3: inti mekanik)
// Ditulis fresh di sesi build tercatat ini dari desain matang di luar sesi.
// Mekanik sentral v2: BRAKE & BATTLE — rem tepat sebelum tikungan + perebutan
// posisi. Wet-Line Duel DICABUT permanen dari scope v2.
// AI rival v1 DIPERTAHANKAN: racing line + rubber-banding (tanpa input posisi pemain).
// Lap/finish: checkpoint BERURUTAN, tanpa finish paksa, waktu rival DISIMULASI.

export type Vec = { x: number; y: number };

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const kmh = (ms: number): number => ms * 3.6;
export const ms = (k: number): number => k / 3.6;

// ---- Kelas mobil: karakter braking terukur (item 8 disiapkan, R2 pakai 3 kelas) ----
export interface CarClass {
  id: string; name: string;
  topKmh: number; accel: number; brake: number; grip: number;
}
export const CLASSES: CarClass[] = [
  { id: "sprint", name: "Sprint", topKmh: 212, accel: 11.5, brake: 14.0, grip: 1.0 },
  { id: "gt", name: "GT", topKmh: 198, accel: 10.0, brake: 12.0, grip: 1.02 },
  { id: "touring", name: "Touring", topKmh: 186, accel: 9.0, brake: 10.5, grip: 1.06 },
];

// ---- Trek: polyline tertutup + tikungan (entry/exit dihitung dari panjang busur) ----
export interface Corner { name: string; sEntry: number; sExit: number; capKmh: number; centerS: number }
export interface Track {
  name: string; pts: Vec[]; cum: number[]; length: number; corners: Corner[];
  widthM: number;
}

function buildTrack(name: string, pts: Vec[], cornerSpec: { at: number; halfLen: number; capKmh: number; name: string }[], widthM: number): Track {
  const cum: number[] = [0];
  for (let i = 1; i <= pts.length; i++) {
    const a = pts[i - 1], b = pts[i % pts.length];
    cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const length = cum[pts.length];
  const corners = cornerSpec.map((c) => {
    const centerS = cum[c.at];
    return { name: c.name, centerS, sEntry: (centerS - c.halfLen + length) % length, sExit: (centerS + c.halfLen) % length, capKmh: c.capKmh };
  });
  return { name, pts, cum, length, corners, widthM };
}

export const HARBOUR: Track = buildTrack("Harbour Hairpin", [
  { x: 0, y: 0 }, { x: 90, y: 0 }, { x: 180, y: 0 },
  { x: 205, y: 15 }, { x: 210, y: 35 }, { x: 200, y: 55 }, { x: 175, y: 68 },
  { x: 90, y: 70 }, { x: 0, y: 70 },
  { x: -25, y: 55 }, { x: -30, y: 35 }, { x: -20, y: 15 }, { x: -5, y: 2 },
], [
  { at: 4, halfLen: 42, capKmh: 62, name: "East Hairpin" },
  { at: 10, halfLen: 40, capKmh: 68, name: "West Hairpin" },
], 11);

export const CONTAINER_LOOP: Track = buildTrack("Container Loop", [
  { x: 0, y: 0 }, { x: 70, y: 0 }, { x: 130, y: 8 }, { x: 165, y: 30 },
  { x: 150, y: 62 }, { x: 95, y: 78 }, { x: 40, y: 70 }, { x: 5, y: 45 },
  { x: -12, y: 22 },
], [
  { at: 3, halfLen: 34, capKmh: 70, name: "Crane S" },
  { at: 5, halfLen: 36, capKmh: 58, name: "Yard Hairpin" },
], 10);

// Posisi dunia pada jarak busur s (loop tertutup), + offset lateral (meter).
export function pointAt(t: Track, s: number, lat: number): Vec {
  const L = t.length;
  let x = ((s % L) + L) % L;
  let i = 0;
  while (i < t.pts.length - 1 && t.cum[i + 1] < x) i++;
  const a = t.pts[i], b = t.pts[(i + 1) % t.pts.length];
  const seg = t.cum[i + 1] - t.cum[i] || 1;
  const f = (x - t.cum[i]) / seg;
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len; // normal kiri
  return { x: a.x + dx * f + nx * lat, y: a.y + dy * f + ny * lat };
}

// ---- Pembalap ----
export interface Driver {
  num: number; name: string; color: string; cls: CarClass; isPlayer: boolean;
}
export const DRIVERS: Driver[] = [
  { num: 7, name: "YONO", color: "#ffd23f", cls: CLASSES[1], isPlayer: true },
  { num: 11, name: "ARUN", color: "#ff5a3c", cls: CLASSES[0], isPlayer: false },
  { num: 23, name: "MIRA", color: "#2ec4ff", cls: CLASSES[1], isPlayer: false },
  { num: 34, name: "DARA", color: "#7CFC66", cls: CLASSES[2], isPlayer: false },
  { num: 45, name: "BIMO", color: "#ff8ad8", cls: CLASSES[0], isPlayer: false },
  { num: 52, name: "SARI", color: "#ffffff", cls: CLASSES[2], isPlayer: false },
  { num: 63, name: "REZA", color: "#9b7bff", cls: CLASSES[1], isPlayer: false },
  { num: 88, name: "KALA", color: "#ff9f1c", cls: CLASSES[2], isPlayer: false },
];

export interface CarState {
  driver: Driver; s: number; speed: number; // m/s
  lap: number; nextCp: number; lat: number; finished: boolean; finishTime: number;
  drifting: boolean; wide: boolean; wideTimer: number; braking: boolean;
  overtakes: number; rank: number; sectorStart: number; sectorTimes: number[];
  lastLapTime: number; bestLap: number; cpTimes: number[];
}

export const CHECKPOINTS = 8; // checkpoint berurutan 0..7, lap sah hanya bila urut
export const TOTAL_LAPS = 3;

export function makeCar(d: Driver, gridS: number): CarState {
  return {
    driver: d, s: gridS, speed: 0, lap: 1, nextCp: 1, lat: (d.num % 3 - 1) * 2.2,
    finished: false, finishTime: 0, drifting: false, wide: false, wideTimer: 0,
    braking: false, overtakes: 0, rank: 0, sectorStart: 0, sectorTimes: [],
    lastLapTime: 0, bestLap: 0, cpTimes: [],
  };
}

function cornerAhead(t: Track, sMod: number): { c: Corner; dist: number } | null {
  let best: { c: Corner; dist: number } | null = null;
  for (const c of t.corners) {
    const d = (c.sEntry - sMod + t.length) % t.length;
    if (!best || d < best.dist) best = { c, dist: d };
  }
  return best;
}

function insideCorner(t: Track, sMod: number): Corner | null {
  for (const c of t.corners) {
    // entry->exit bisa membungkus 0
    const inSeg = c.sEntry <= c.sExit
      ? (sMod >= c.sEntry && sMod <= c.sExit)
      : (sMod >= c.sEntry || sMod <= c.sExit);
    if (inSeg) return c;
  }
  return null;
}

// Satu tick fisika. policy: "early" rem 0.35-0.65 dtk sebelum turn-in,
// "late" rem di turn-in (terlambat). rubberBand: target kecepatan rival
// digeser oleh jarak ke pemain (AI v1 dipertahankan, tanpa posisi pemain
// sebagai input langkah — hanya gap waktu, seperti v1).
export function stepCar(car: CarState, t: Track, dt: number, policy: "early" | "late",
  brakeLead: number, gripJitter: number, rubberGap: number, time: number): void {
  const cls = car.driver.cls;
  const sMod = ((car.s % t.length) + t.length) % t.length;
  const ahead = cornerAhead(t, sMod);
  const corner = insideCorner(t, sMod);
  const top = ms(cls.topKmh) * (1 + rubberGap * 0.02);
  let target = top;
  let braking = false;
  if (ahead) {
    const cap = ms(ahead.c.capKmh) * cls.grip * gripJitter;
    const v = car.speed;
    const dBrake = Math.max(0, (v * v - cap * cap) / (2 * cls.brake * gripJitter));
    const leadDist = policy === "early" ? v * brakeLead : 0;
    const threshold = policy === "early" ? dBrake + leadDist : dBrake * 0.55; // late: baru rem di turn-in -> masuk tikungan terlalu cepat
    if (ahead.dist <= threshold && v > cap) { braking = true; target = cap; }
    else if (ahead.dist < 25) target = Math.min(target, cap * 1.15);
  }
  if (corner) {
    // Di dalam tikungan: sebelum apex tahan di cap; sesudah apex gas penuh
    // (early-braker sudah di apex dengan kecepatan ideal dan berakselerasi
    // lebih dulu — di sinilah keunggulan exit speed lahir).
    const arcLen = ((corner.sExit - corner.sEntry) + t.length) % t.length;
    const distInto = ((sMod - corner.sEntry) + t.length) % t.length;
    if (distInto <= arcLen / 2) target = Math.min(target, ms(corner.capKmh) * cls.grip * gripJitter);
  }
  car.braking = braking;
  if (braking) car.speed = Math.max(ms(30), car.speed - cls.brake * gripJitter * dt);
  else if (car.speed < target) car.speed = Math.min(target, car.speed + cls.accel * dt);
  else if (car.speed > target) car.speed = Math.max(target, car.speed - cls.brake * 0.5 * dt);

  // Masuk tikungan terlalu cepat -> melebar (wide). Hanya SEBELUM apex:
  // sesudah apex mobil memang berakselerasi keluar, itu bukan overspeed.
  car.drifting = false;
  if (corner) {
    const cap = ms(corner.capKmh) * cls.grip * gripJitter;
    const arcLen = ((corner.sExit - corner.sEntry) + t.length) % t.length;
    const distInto = ((sMod - corner.sEntry) + t.length) % t.length;
    if (distInto <= arcLen / 2 && car.speed > cap * 1.02 && !car.wide) { car.wide = true; car.wideTimer = 6.0; }
    if (car.speed > cap * 0.8) car.drifting = true;
  }
  let progress = car.speed;
  if (car.wide) {
    // Wide berakhir saat mobil kembali ke jalur di 55% busur: cukup lama agar
    // exit speed telat tetap >=8 km/jam lebih rendah, cukup pendek agar
    // balapan tetap kompetitif (kill-test menuntut >=0,20 dtk & >=8 km/jam,
    // bukan penalti sebesar-besarnya).
    if (corner) {
      const arcLen = ((corner.sExit - corner.sEntry) + t.length) % t.length;
      const distInto = ((sMod - corner.sEntry) + t.length) % t.length;
      if (distInto > arcLen * 0.55) car.wide = false;
    }
    car.wideTimer -= dt;
    if (car.wideTimer <= 0) car.wide = false;
  }
  if (car.wide) {
    car.speed = Math.max(ms(corner ? corner.capKmh * 0.75 : 50), car.speed - cls.brake * 1.6 * dt);
    progress = car.speed * 0.72; // jalur melebar = jarak tempuh efektif lebih jauh
    car.lat += (car.lat >= 0 ? 1 : -1) * 6 * dt;
  } else {
    car.lat += (0 - car.lat) * 0.4 * dt; // kembali ke racing line
  }
  car.lat = Math.max(-4.2, Math.min(4.2, car.lat));
  car.s += progress * dt;

  // Checkpoint BERURUTAN + lap sah (integritas item 4).
  const cpLen = t.length / CHECKPOINTS;
  const cpIdx = Math.floor((((car.s % t.length) + t.length) % t.length) / cpLen);
  if (cpIdx === car.nextCp % CHECKPOINTS) {
    car.cpTimes.push(time);
    car.nextCp++;
    if (car.nextCp % CHECKPOINTS === 0) {
      const lapTime = time - car.sectorStart;
      car.sectorTimes.push(lapTime);
      car.lastLapTime = lapTime;
      if (!car.bestLap || lapTime < car.bestLap) car.bestLap = lapTime;
      car.sectorStart = time;
      car.lap++;
    }
    if (car.nextCp >= CHECKPOINTS * TOTAL_LAPS && !car.finished) {
      car.finished = true; car.finishTime = time;
    }
  }
}
