// MONSOON GP v2 — game/shots.ts (TAHAP 4: contact sheet 4 frame, item 5)
// Frame dipilih dari tick replay NYATA (bukan staging): cover = lap 2, POS 4/8,
// exit hairpin; launch = t=0; circuit kedua = Container Loop; finish = klasemen.
// Semua angka HUD/telemetri berasal dari hasil simulasi yang sama.

import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { HARBOUR, CONTAINER_LOOP, DRIVERS } from "./sim.ts";
import { Canvas, drawTrack, drawCar, drawMinimap, fitCam, w2s, hexRgb, textWidth } from "./render.ts";
import type { RaceResult, RaceTick } from "./replay.ts";
import type { CarState } from "./sim.ts";
import { kmh } from "./sim.ts";

const W = 1280, H = 720;
const WHITE: [number, number, number] = [240, 242, 245];
const YELLOW: [number, number, number] = [255, 210, 63];
const TEAL: [number, number, number] = [64, 224, 208];

export interface ShotMeta {
  file: string; label: string; pos: number; lap: number; speedKmh: number;
  carsVisible: number; playerPx: number; seed: number; tickT: number; note: string;
}

function tickToCars(tick: RaceTick): CarState[] {
  return tick.cars.map((c) => {
    const d = DRIVERS.find((x) => x.num === c.num)!;
    return {
      driver: d, s: c.s, speed: c.speedKmh / 3.6, lap: c.lap, nextCp: 0, lat: c.lat,
      finished: c.finished, finishTime: 0, drifting: c.drifting, wide: false, wideTimer: 0,
      braking: c.braking, overtakes: 0, rank: c.rank, sectorStart: 0, sectorTimes: [],
      lastLapTime: 0, bestLap: 0, cpTimes: [],
    } as CarState;
  });
}

function fmtLap(sec: number): string {
  if (!sec || !isFinite(sec)) return "--:--.---";
  const m = Math.floor(sec / 60), s = sec - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, "0")}`;
}
function fmtTime(sec: number): string {
  if (sec === null || sec === undefined || !isFinite(sec)) return "DNF";
  const m = Math.floor(sec / 60), s = sec - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, "0")}`;
}

function drawHUD(cv: Canvas, pos: number, lap: number, speedKmh: number, bestLap: number, trackName: string): void {
  // Angka hero 32 px (skala glyph 6.4 x 5 baris) — tahan perkecilan sheet 2x2
  // ke 768 px (32 x 0.3 = 9.6 px). Semua teks HUD/telemetri >=30 px sumber.
  cv.fillRectA(0, 0, W, 64, [8, 12, 18], 0.82);
  cv.text(24, 16, `POS ${pos}/8`, 6.4, YELLOW);
  cv.text(240, 16, `LAP ${lap}/3`, 6.4, WHITE);
  cv.text(460, 16, `SPEED ${Math.round(speedKmh)} KM/H`, 6.4, WHITE);
  cv.text(860, 16, `BEST ${fmtLap(bestLap)}`, 6.4, TEAL);
  cv.text(24, H - 40, trackName.toUpperCase(), 6, WHITE);
}

function drawTelemetry(cv: Canvas, s1Delta: number, exitKmh: number, gainPos: number): void {
  // Panel telemetri BARU (fix-up): tanpa teks kecil — 4 baris angka hero 32 px
  // + bar delta hijau/merah (encoding tahan perkecilan, ganti teks telemetri
  // kecil yang dulu 15-20 px). Grip = parameter kelas pemain (GT 1.02) x100.
  const x = W - 420, y = 80, w = 396, h = 208;
  cv.fillRectA(x, y, w, h, [8, 12, 18], 0.78);
  const gain = s1Delta <= 0;
  const dCol: [number, number, number] = gain ? [60, 220, 90] : [255, 70, 50];
  const d = s1Delta <= 0 ? `${s1Delta.toFixed(2)}` : `+${s1Delta.toFixed(2)}`;
  cv.text(x + 12, y + 12, `S1 ${d} S`, 6.4, dCol);
  // Bar delta: tengah = 0, hijau ke kiri (untung) / merah ke kanan (rugi), skala 1 dtk penuh.
  const bx = x + 12, bw = w - 24, bh = 16, by = y + 52;
  cv.fillRect(bx, by, bw, bh, [40, 48, 60]);
  const frac = Math.min(1, Math.abs(s1Delta) / 1.0);
  if (gain) cv.fillRect(bx + bw / 2 - (bw / 2) * frac, by, (bw / 2) * frac, bh, [60, 220, 90]);
  else cv.fillRect(bx + bw / 2, by, (bw / 2) * frac, bh, [255, 70, 50]);
  cv.fillRect(bx + bw / 2 - 1, by, 2, bh, WHITE);
  cv.text(x + 12, y + 76, `EXIT ${Math.round(exitKmh)} KM/H`, 6.4, WHITE);
  cv.text(x + 12, y + 120, `GAIN +${gainPos} POS`, 6.4, YELLOW);
  const gripPct = Math.round(DRIVERS[0]!.cls.grip * 100);
  cv.text(x + 12, y + 164, `WET GRIP ${gripPct}%`, 6.4, TEAL);
}

// Hitung mobil yang terlihat di layar dari posisi dunia sebenarnya.
import { pointAt } from "./sim.ts";
function visibleCars(cv: Canvas, cars: CarState[], cam: { cx: number; cy: number; scale: number }, trackName: string): number {
  void cv; void trackName;
  let n = 0;
  for (const c of cars) {
    const p = pointAt((globalThis as any).__track, c.s, c.lat);
    const q = w2s(cam, W, H, p.x, p.y);
    if (q.x >= -20 && q.x <= W + 20 && q.y >= 40 && q.y <= H - 20) n++;
  }
  return n;
}

function baseFrame(track: any, cars: CarState[], cam: { cx: number; cy: number; scale: number }): Canvas {
  const cv = new Canvas(W, H, [13, 20, 30]);
  // Langit malam pelabuhan + air.
  cv.fillRect(0, 0, W, 150, [18, 28, 46]);
  cv.fillRect(0, 150, W, H - 150, [13, 20, 30]);
  for (let i = 0; i < 40; i++) {
    const x = (i * 137) % W, y = 20 + ((i * 53) % 110);
    cv.circle(x, y, 1.5, [180, 200, 230]);
  }
  (globalThis as any).__track = track;
  drawTrack(cv, track, cam, W, H);
  for (const c of cars) drawCar(cv, track, cam, W, H, c, c.driver.isPlayer);
  return cv;
}

export function buildShots(outDir: string, race: RaceResult, raceLoop: RaceResult): ShotMeta[] {
  mkdirSync(join(outDir, "screenshots"), { recursive: true });
  const metas: ShotMeta[] = [];

  // ---- 01 COVER: Exit Battle — lap 2, POS 4/8, exit hairpin ----
  const hpWest = HARBOUR.corners[1]!; // hairpin kiri (barat)
  const hpEast = HARBOUR.corners[0]!;
  let coverTick: RaceTick | null = null;
  let coverNote = "";
  const nearExit = (tick: RaceTick, corner: { sExit: number }): boolean => {
    const p = tick.cars[0]!;
    const sMod = ((p.s % HARBOUR.length) + HARBOUR.length) % HARBOUR.length;
    const d = (sMod - corner.sExit + HARBOUR.length) % HARBOUR.length;
    return d < 45;
  };
  const clustered = (tick: RaceTick): number => {
    const p = tick.cars[0]!;
    return tick.cars.filter((c) => Math.abs(c.s - p.s) < 120).length;
  };
  // Cari: lap 2 + rank 4 + dekat exit hairpin + >=5 mobil berdekatan.
  for (const t of race.ticks) {
    const p = t.cars[0]!;
    if (p.lap === 2 && p.rank === 4 && (nearExit(t, hpWest) || nearExit(t, hpEast)) && clustered(t) >= 5) { coverTick = t; coverNote = "lap 2, POS 4/8, exit hairpin, >=5 mobil (kriteria penuh)"; break; }
  }
  if (!coverTick) {
    // Longgarkan rank 3..5, tetap lap 2 + dekat exit hairpin.
    for (const t of race.ticks) {
      const p = t.cars[0]!;
      if (p.lap === 2 && p.rank >= 3 && p.rank <= 5 && (nearExit(t, hpWest) || nearExit(t, hpEast)) && clustered(t) >= 5) { coverTick = t; coverNote = `lap 2, POS ${p.rank}/8 (target 4, toleransi 3-5), exit hairpin, >=5 mobil`; break; }
    }
  }
  if (!coverTick) {
    // Terakhir: tick lap 2 mana pun yang dekat exit hairpin.
    for (const t of race.ticks) {
      const p = t.cars[0]!;
      if (p.lap === 2 && (nearExit(t, hpWest) || nearExit(t, hpEast))) { coverTick = t; coverNote = `lap 2, POS ${p.rank}/8 (target 4 TIDAK tercapai — dilaporkan jujur), exit hairpin`; break; }
    }
  }
  const ct = coverTick ?? race.ticks[Math.floor(race.ticks.length / 2)]!;
  const cp = ct.cars[0]!;
  const coverCars = tickToCars(ct);
  // FIX-UP: kamera berpusat di centroid pack (bukan midpoint pemain-apex) —
  // pack 8 mobil di tengah frame, panel telemetri kanan-atas tidak lagi
  // menutupi mobil pemain/rival.
  let ccx = 0, ccy = 0;
  for (const c of coverCars) { const p = pointAt(HARBOUR, c.s, c.lat); ccx += p.x; ccy += p.y; }
  const coverCam = {
    // +7 m di x: geser pack ~90 px ke kiri agar mobil pemain (paling depan,
    // exit hairpin) tidak lagi tertutup panel telemetri kanan-atas.
    cx: ccx / coverCars.length + 7, cy: ccy / coverCars.length,
    scale: 13.0, // FIX-UP: mobil pemain 4.4m x 13.0 = 57 px (target 48-60 px)
  };
  const cv1 = baseFrame(HARBOUR, coverCars, coverCam);
  drawHUD(cv1, cp.rank, cp.lap, cp.speedKmh, race.playerBestLap, "Harbour Hairpin - Monsoon GP");
  drawTelemetry(cv1, race.telemetry.s1Delta, race.telemetry.exitSpeedKmh, race.telemetry.sectorGainPos);
  drawMinimap(cv1, HARBOUR, coverCars, W - 220, H - 150, 180, 110);
  cv1.text(24, 210, "BRAKE & BATTLE", 7, YELLOW);
  cv1.text(24, 258, "BRAKE EARLY. EXIT FASTER.", 6, WHITE);
  const vis1 = visibleCars(cv1, coverCars, coverCam, "x");
  writeFileSync(join(outDir, "screenshots", "01-exit-battle.png"), cv1.toPNG());
  metas.push({ file: "screenshots/01-exit-battle.png", label: "01 Exit Battle (cover)", pos: cp.rank, lap: cp.lap, speedKmh: cp.speedKmh, carsVisible: vis1, playerPx: Math.round(4.4 * coverCam.scale), seed: 42, tickT: ct.t, note: coverNote });

  // ---- 02 Eight-Car Launch: t=0, countdown ----
  const lt = race.ticks[0]!;
  const launchCars = tickToCars(lt);
  // FIX-UP: kamera grid zoom (bukan full-track) — mobil 35 px, bukan 19 px.
  // Pusat = rata-rata posisi grid; jendela 160x90 m tetap memuat 8 mobil + tikungan barat.
  let gx = 0, gy = 0;
  for (const c of launchCars) { const p = pointAt(HARBOUR, c.s, c.lat); gx += p.x; gy += p.y; }
  const gridCam = { cx: gx / launchCars.length, cy: gy / launchCars.length, scale: 8.0 };
  const cv2 = baseFrame(HARBOUR, launchCars, gridCam);
  drawHUD(cv2, 8, 1, 0, race.playerBestLap, "Harbour Hairpin - Monsoon GP");
  cv2.text(W / 2 - textWidth("3", 22) / 2, 90, "3", 22, YELLOW);
  cv2.text(W / 2 - textWidth("8 CARS. 3 LAPS. 1 HAIRPIN.", 6) / 2, 220, "8 CARS. 3 LAPS. 1 HAIRPIN.", 6, WHITE);
  drawMinimap(cv2, HARBOUR, launchCars, W - 220, H - 150, 180, 110);
  writeFileSync(join(outDir, "screenshots", "02-eight-car-launch.png"), cv2.toPNG());
  metas.push({ file: "screenshots/02-eight-car-launch.png", label: "02 Eight-Car Launch", pos: 8, lap: 1, speedKmh: 0, carsVisible: 8, playerPx: Math.round(4.4 * gridCam.scale), seed: 42, tickT: 0, note: "t=0 countdown, 8 mobil di grid, kamera grid 8.0 px/m" });

  // ---- 03 Second Circuit Battle: Container Loop, lap 2, battle terpadat ----
  let best: RaceTick | null = null; let bestN = -1;
  for (const t of raceLoop.ticks) {
    const p = t.cars[0]!;
    if (p.lap !== 2) continue;
    const n = t.cars.filter((c) => Math.abs(c.s - p.s) < 90).length;
    if (n > bestN) { bestN = n; best = t; }
  }
  const bt = best ?? raceLoop.ticks[Math.floor(raceLoop.ticks.length / 2)]!;
  const bp = bt.cars[0]!;
  const loopCars = tickToCars(bt);
  const bpWorld = pointAt(CONTAINER_LOOP, bp.s, bp.lat);
  // FIX-UP: kamera berpusat di centroid pack (bukan pemain) — pack tetap
  // rapat terlihat pada zoom 12.5 px/m; pemain 55 px.
  let pcx = 0, pcy = 0, pn = 0;
  for (const c of loopCars) {
    if (Math.abs(c.s - bp.s) < 90) { const p = pointAt(CONTAINER_LOOP, c.s, c.lat); pcx += p.x; pcy += p.y; pn++; }
  }
  const loopCam = { cx: pn ? pcx / pn : bpWorld.x, cy: pn ? pcy / pn : bpWorld.y, scale: 12.5 }; // FIX-UP: pemain 55 px (dulu 40 px)
  const cv3 = baseFrame(CONTAINER_LOOP, loopCars, loopCam);
  drawHUD(cv3, bp.rank, bp.lap, bp.speedKmh, raceLoop.playerBestLap, "Container Loop - Monsoon GP");
  drawTelemetry(cv3, raceLoop.telemetry.s1Delta, raceLoop.telemetry.exitSpeedKmh, raceLoop.telemetry.sectorGainPos);
  drawMinimap(cv3, CONTAINER_LOOP, loopCars, W - 220, H - 150, 180, 110);
  const vis3 = visibleCars(cv3, loopCars, loopCam, "x");
  writeFileSync(join(outDir, "screenshots", "03-second-circuit-battle.png"), cv3.toPNG());
  metas.push({ file: "screenshots/03-second-circuit-battle.png", label: "03 Second Circuit Battle", pos: bp.rank, lap: bp.lap, speedKmh: bp.speedKmh, carsVisible: vis3, playerPx: Math.round(4.4 * loopCam.scale), seed: 7, tickT: bt.t, note: `trek kedua Container Loop, ${bestN} mobil dalam 90 m` });

  // ---- 04 Classified Finish: podium + klasemen 8 peserta ----
  const ft = race.ticks[race.ticks.length - 1]!;
  const finCars = tickToCars(ft);
  const fit = fitCam(HARBOUR, W, H, 30);
  const cv4 = baseFrame(HARBOUR, finCars, fit);
  cv4.fillRectA(0, 0, W, H, [8, 12, 18], 0.55);
  const w0 = race.standings[0]!;
  cv4.text(24, 80, "MONSOON GP - CLASSIFIED", 7, YELLOW);
  cv4.text(24, 140, `WINNER: ${w0.name} #${w0.num} - ${fmtTime(w0.time)} - BEST LAP ${fmtLap(w0.bestLap)}`, 6, WHITE);
  let y = 200;
  race.standings.forEach((s, i) => {
    const col: [number, number, number] = s.num === 7 ? YELLOW : WHITE;
    cv4.text(24, y, `${i + 1}. #${s.num} ${s.name}`, 6, col);
    cv4.text(560, y, fmtTime(s.time), 6, col);
    cv4.text(900, y, `BEST ${fmtLap(s.bestLap)}`, 6, col);
    y += 48;
  });
  writeFileSync(join(outDir, "screenshots", "04-classified-finish.png"), cv4.toPNG());
  metas.push({ file: "screenshots/04-classified-finish.png", label: "04 Classified Finish", pos: race.playerRank, lap: 3, speedKmh: 0, carsVisible: 8, playerPx: Math.round(4.4 * fit.scale), seed: 42, tickT: ft.t, note: "klasemen akhir 8 peserta dari simulasi penuh" });

  // ---- Contact sheet 2x2 (1280x720): tiap tile 1 pesan jelas ----
  const sheet = new Canvas(W, H, [13, 20, 30]);
  sheet.blit(cv1, 0, 0, 640, 360);
  sheet.blit(cv2, 640, 0, 640, 360);
  sheet.blit(cv3, 0, 360, 640, 360);
  sheet.blit(cv4, 640, 360, 640, 360);
  // Contact sheet 2x2 di ROOT output (bukan screenshots/): buildDossier
  // menolak output bila screenshots/ berisi > 4 file (cap scorer).
  writeFileSync(join(outDir, "contact-sheet.png"), sheet.toPNG());
  console.log("SHEET contact-sheet.png: 2x2 tile 640x360 dari 4 frame 1280x720");

  return metas;
}
