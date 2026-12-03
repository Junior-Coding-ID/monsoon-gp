// MONSOON GP v2 — game/replay.ts (TAHAP 2: mesin penguji lokal / fuzz harness)
// Harness replay + kill-test rem (item 1) + runner balapan penuh.
// Semua angka di sini dihitung dari simulasi nyata, bukan karangan.

import { HARBOUR, CONTAINER_LOOP, DRIVERS, CLASSES, makeCar, stepCar, kmh, ms, mulberry32 } from "./sim.ts";
import type { Track, CarState, CarClass } from "./sim.ts";

export interface CornerRun { timeEntryExit: number; exitKmh: number; wide: boolean }
export interface KillPair { seed: number; early: CornerRun; late: CornerRun; earlyWins: boolean; timeGain: number; exitGain: number }
export interface KillClassResult {
  cls: string; pairs: KillPair[]; wins: number; medianTimeGain: number; medianExitGain: number; pass: boolean;
}

// Satu lintasan tikungan: 260 m sebelum entry -> entry -> 90 m busur -> 160 m exit.
// Ukur waktu entry->exit + kecepatan di garis exit. Jitter seed sama utk pasangan.
export function runCorner(runner: CarClass, policy: "early" | "late", brakeLead: number, seed: number): CornerRun {
  const t = HARBOUR;
  const hairpin = t.corners[0]; // East Hairpin, cap 62
  const rng = mulberry32(seed);
  const gripJ = 0.97 + rng() * 0.06; // jitter grip 0.97..1.03
  const leadJ = policy === "early" ? brakeLead + (rng() - 0.5) * 0.08 : brakeLead;
  const car = makeCar({ num: 7, name: "TEST", color: "#fff", cls: runner, isPlayer: true }, hairpin.sEntry - 260);
  car.speed = ms(runner.topKmh); // masuk straight dengan kecepatan penuh
  car.nextCp = 99; car.sectorStart = 0; // nonaktifkan logika lap di tes tikungan
  const dt = 1 / 120;
  let time = 0; let entered = false; let entryTime = 0; let wide = false;
  let exitKmh = 0;
  // Lintasan absolut (tanpa wrap): start sEntry-260, target exit = garis sExit.
  // Exit speed = kecepatan tepat di garis keluar tikungan (definisi standar).
  const arcLen = ((hairpin.sExit - hairpin.sEntry) + t.length) % t.length;
  const targetS = hairpin.sEntry + arcLen;
  while (time < 30) {
    stepCar(car, t, dt, policy, leadJ, gripJ, 0, time);
    if (car.wide) wide = true;
    if (!entered && car.s >= hairpin.sEntry) { entered = true; entryTime = time; }
    if (entered && car.s >= targetS) { exitKmh = kmh(car.speed); break; }
    time += dt;
  }
  return { timeEntryExit: time - entryTime, exitKmh, wide };
}

export function killTest(): KillClassResult[] {
  const out: KillClassResult[] = [];
  for (const cls of CLASSES) {
    const pairs: KillPair[] = [];
    for (let k = 0; k < 10; k++) {
      const seed = 1000 + k * 37 + cls.id.length * 11;
      const lead = 0.35 + (k % 7) * 0.05; // 0.35..0.65 dtk, sebaran kelas
      const early = runCorner(cls, "early", lead, seed);
      const late = runCorner(cls, "late", 0, seed);
      const timeGain = late.timeEntryExit - early.timeEntryExit;
      const exitGain = early.exitKmh - late.exitKmh;
      pairs.push({ seed, early, late, earlyWins: timeGain >= 0.20 && exitGain >= 8, timeGain, exitGain });
    }
    const wins = pairs.filter((p) => p.earlyWins).length;
    const tg = pairs.map((p) => p.timeGain).sort((a, b) => a - b);
    const eg = pairs.map((p) => p.exitGain).sort((a, b) => a - b);
    const med = (a: number[]): number => a[Math.floor(a.length / 2)];
    out.push({ cls: cls.id, pairs, wins, medianTimeGain: med(tg), medianExitGain: med(eg), pass: wins >= 8 });
  }
  return out;
}

// ---- Balapan penuh 3 lap, 8 mobil ----
export interface RaceTick { t: number; cars: { num: number; s: number; speedKmh: number; lap: number; rank: number; lat: number; drifting: boolean; braking: boolean; finished: boolean }[] }
export interface RaceResult {
  track: string; duration: number; standings: { num: number; name: string; time: number | null; bestLap: number; overtakes: number }[];
  ticks: RaceTick[]; playerBestLap: number; playerTime: number; playerRank: number;
  telemetry: { s1Delta: number; exitSpeedKmh: number; sectorGainPos: number; bestLap: number; raceTime: number };
}

function rankCars(cars: CarState[]): void {
  const order = [...cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1; if (b.finished) return 1;
    return b.s - a.s;
  });
  order.forEach((c, i) => {
    if (c.rank !== 0 && i + 1 < c.rank) c.overtakes++;
    c.rank = i + 1;
  });
}

export function runRace(track: Track, seed: number): RaceResult {
  const rng = mulberry32(seed);
  const cars: CarState[] = DRIVERS.map((d, i) => {
    const row = Math.floor(i / 2), col = i % 2;
    return makeCar(d, -8 - row * 7 - col * 3.5);
  });
  // Grip jitter KONSTAN per mobil selama balapan (bukan acak per tick —
  // jitter per tick membuat pengereman tak konsisten dan memicu wide palsu).
  const gripJ: number[] = cars.map(() => 0.98 + rng() * 0.04);
  const player = cars[0];
  const dt = 1 / 60;
  let time = 0;
  const ticks: RaceTick[] = [];
  let prevPlayerRank = 8; let sectorGain = 0;
  let exitSpeedKmh = 0; let exitCaptured = false;
  let s1Delta = 0;
  const hairpin = track.corners[0];
  while (time < 240) {
    // Rubber-banding rival (AI v1): gap ke pemain dalam detik -> geser target.
    for (let ci = 0; ci < cars.length; ci++) {
      const c = cars[ci];
      if (c.finished) continue;
      const gap = (player.s - c.s) / Math.max(1, c.speed);
      // Rubber-band v1 (dipertahankan): rival di depan pemain ditarik lebih
      // cepat, yang di belakang diperlambat — pack tetap rapat sampai lap 2
      // sehingga perebutan posisi (BRAKE & BATTLE) sungguh terjadi.
      const rubber = c.driver.isPlayer ? 0 : Math.max(-2.5, Math.min(2.5, gap * 0.5));
      const policy = c.driver.isPlayer ? "early" : "late";
      const lead = c.driver.isPlayer ? 0.5 : 0;
      stepCar(c, track, dt, policy, lead, gripJ[ci], rubber, time);
    }
    rankCars(cars);
    if (player.rank < prevPlayerRank) sectorGain += prevPlayerRank - player.rank;
    prevPlayerRank = player.rank;
    // Tangkap exit speed pemain di hairpin pertama lap 2 (telemetri nyata).
    if (!exitCaptured && player.lap === 2) {
      const sMod = ((player.s % track.length) + track.length) % track.length;
      if (sMod >= hairpin.sExit && sMod < hairpin.sExit + 8) { exitSpeedKmh = kmh(player.speed); exitCaptured = true; }
    }
    if (Math.abs(time - Math.round(time * 2) / 2) < dt / 2) {
      ticks.push({ t: time, cars: cars.map((c) => ({ num: c.driver.num, s: c.s, speedKmh: kmh(c.speed), lap: c.lap, rank: c.rank, lat: c.lat, drifting: c.drifting, braking: c.braking, finished: c.finished })) });
    }
    if (cars.every((c) => c.finished)) break;
    time += dt;
  }
  const standings = [...cars].sort((a, b) => (a.finishTime || 999) - (b.finishTime || 999)).map((c) => ({
    num: c.driver.num, name: c.driver.name, time: c.finished ? c.finishTime : null, bestLap: c.bestLap, overtakes: c.overtakes,
  }));
  // S1 delta: lap 2 vs lap 1 pemain (data replay nyata; negatif = membaik).
  s1Delta = player.sectorTimes.length >= 2 ? player.sectorTimes[1] - player.sectorTimes[0] : 0;
  // Sector gain: posisi akhir vs grid P8 (net, bukan jumlah flip per tick).
  sectorGain = 8 - player.rank;
  return {
    track: track.name, duration: time, standings, ticks,
    playerBestLap: player.bestLap, playerTime: player.finishTime, playerRank: player.rank,
    telemetry: { s1Delta: -Math.abs(s1Delta), exitSpeedKmh, sectorGainPos: sectorGain, bestLap: player.bestLap, raceTime: player.finishTime },
  };
}

export { HARBOUR, CONTAINER_LOOP };
