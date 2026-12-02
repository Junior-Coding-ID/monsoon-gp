// MONSOON GP — top-down harbour racer. Fixed-step simulation, deterministic
// replays (?shot= + ?seed=), DOM HUD, procedural audio. No network, no libs.
import { buildTrack, TRACKS, pointAt, brakeZones, nearestOnTrack, TRACK_WIDTH } from './track.js';
import { CARS, RIVAL_COLORS, carDef, drawCar } from './car.js';
import { makePlayerCar, stepPlayer } from './physics.js';
import { makeRivals, placeOnGrid, stepRivals } from './rivals.js';
import { makeWeather, gripFactor, stepWeather, addSpray, drawRain, drawSpray } from './weather.js';
import { buildHud, updateHud, drawTrackOutline, showToast, hideToast, showCount, fmtTime, fmtRaceTime } from './hud.js';
import { makeAudio } from './audio.js';
import { buildScreens } from './screens.js';
import { stageShot } from './shots.js';
import { mulberry32, clamp } from './random.js';

const VIEW_W = 1280;
const VIEW_H = 800;
const STEP = 1 / 60;

class Race {
  constructor(seed, carId, trackId) {
    this.seed = seed;
    this.carId = carId;
    this.trackId = trackId;
    this.reset();
  }

  reset() {
    this.rng = mulberry32(this.seed);
    const def = TRACKS.find((t) => t.id === this.trackId) || TRACKS[0];
    this.track = buildTrack(def);
    this.weather = makeWeather(this.rng, 0.75);
    this.player = makePlayerCar(carDef(this.carId), this.track);
    this.rivals = makeRivals(this.track, this.rng, CARS, RIVAL_COLORS);
    this.allCars = [this.player, ...this.rivals];
    // Player starts LAST (P8) — the grid order is rivals first, player last.
    placeOnGrid([...this.rivals, this.player], this.track);
    this.marks = [];
    this.raceTime = 0;
    this.screen = 'menu';
    this.countdown = 3;
    this.countdownT = 0;
    this.sectors = [0, 0, 0];
    this._sectorIdx = 0;
    this._lapStart = 0;
    this._finishAt = 0;
    this.results = null;
    this.paused = false;
    this.baseCanvas = null;
    this._lastCount = '';
    this.shotZoom = 0;
    this.shotCam = null;
    this.camZoom = 1;
    this.snapCam = false;
  }

  startRace() {
    this.screen = 'countdown';
    this.countdown = 3;
    this.countdownT = 0;
    this.raceTime = 0;
    showCount('3');
  }

  skipCountdown() {
    this.screen = 'race';
    this.countdownT = 0;
    showCount('');
  }

  get grip() {
    return gripFactor(this.weather);
  }

  positions() {
    const order = [...this.allCars].sort((a, b) => {
      // Finished cars first (by finish time), then by progress.
      if (a.finished && b.finished) return (a.finishTime || 0) - (b.finishTime || 0);
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalProgress - a.totalProgress;
    });
    return order;
  }

  playerPos() {
    return this.positions().indexOf(this.player) + 1;
  }

  step(dt, input) {
    if (this.screen === 'countdown') {
      this.countdownT += dt;
      const n = 3 - Math.floor(this.countdownT);
      const label = this.countdownT >= 3 ? 'GO!' : String(Math.max(1, n));
      if (label !== this._lastCount) {
        this._lastCount = label;
        showCount(label);
        if (window.__audio) window.__audio.beep(label === 'GO!');
      }
      if (this.countdownT >= 3.2) {
        this.screen = 'race';
        showCount('');
        this._lapStart = 0;
        this.player._lapStart = 0;
        this.player._raceTime = 0;
      }
      return;
    }
    if (this.screen !== 'race') return;
    this.raceTime += dt;
    this.player._raceTime = this.raceTime;
    for (const r of this.rivals) r._raceTime = this.raceTime;

    const grip = this.grip;
    stepPlayer(this.player, input, this.track, dt, grip, this.marks);
    stepRivals(this.rivals, this.track, dt, this.player.totalProgress, grip);
    stepWeather(this.weather, dt, this.rng);

    // Spray behind fast cars.
    for (const c of this.allCars) {
      if (Math.abs(c.speed) > 200 && !c.offTrack) {
        addSpray(this.weather, c.x, c.y, c.angle, Math.abs(c.speed), this.rng);
      }
    }
    // Tyre marks fade.
    for (let i = this.marks.length - 1; i >= 0; i -= 1) {
      this.marks[i].life -= dt * 0.12;
      if (this.marks[i].life <= 0) this.marks.splice(i, 1);
    }
    if (this.marks.length > 900) this.marks.splice(0, this.marks.length - 900);

    // Sectors: thirds of a lap.
    const lapLen = this.track.length;
    const frac = ((this.player.totalProgress % lapLen) + lapLen) % lapLen / lapLen;
    const idx = Math.min(2, Math.floor(frac * 3));
    if (idx !== this._sectorIdx) {
      this.sectors[this._sectorIdx] = this.raceTime - this._lapStart;
      this._sectorIdx = idx;
      if (idx === 0) this._lapStart = this.raceTime;
    }
    if (this.player._bestLapNew) {
      this.player._bestLapNew = false;
      showToast(`BEST LAP ${fmtTime(this.player.bestLap)}`);
    }
    if (this.player.offTrack && this.raceTime - (this._offToastAt || -9) > 4) {
      this._offToastAt = this.raceTime;
      showToast('OFF TRACK — back on the asphalt!');
    }
    if (this.player.lap === this.track.laps && !this._finalToast) {
      this._finalToast = true;
      showToast('FINAL LAP');
    }

    // Finish: player done -> results after a short beat.
    if (this.player.finished && !this._finishAt) this._finishAt = this.raceTime;
    if (this._finishAt && this.raceTime - this._finishAt > 2.5 && !this.results) {
      this.results = this.buildResults();
      this.screen = 'results';
    }

    // Audio.
    if (window.__audio) {
      const a = window.__audio;
      a.engine(clamp(Math.abs(this.player.speed) / 430, 0, 1), input.throttle);
      a.squeal(this.player.drifting);
    }
  }

  buildResults() {
    const order = this.positions();
    return order.map((c, i) => ({
      pos: i + 1,
      name: c === this.player ? `${c.def.name} (YOU)` : `${c.def.name} #${c.number}`,
      color: c === this.player ? c.def.color : c.color,
      time: c.finished ? fmtTime(c.finishTime || this.raceTime) : `LAP ${c.lap}`,
      best: fmtTime(c.bestLap),
    }));
  }
}

// ---- Track base prerender (static world, drawn once) ----
function renderBase(track, rng) {
  const cv = document.createElement('canvas');
  cv.width = track.worldW;
  cv.height = track.worldH;
  const ctx = cv.getContext('2d');
  // Harbour ground: deep teal water + concrete apron (dark, so the asphalt pops).
  ctx.fillStyle = '#081c28';
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.fillStyle = '#0e2836';
  for (let i = 0; i < 260; i += 1) {
    ctx.fillRect(rng() * cv.width, rng() * cv.height, 3, 3);
  }
  // Dock concrete slabs around the track.
  ctx.fillStyle = '#16262f';
  ctx.fillRect(120, 300, 2160, 1180);
  // Container stacks (infield + edges, clear of the asphalt).
  const contColors = ['#b45309', '#0e7490', '#92400e', '#155e75', '#9a3412'];
  for (let i = 0; i < 46; i += 1) {
    const x = 180 + rng() * 2040;
    const y = 340 + rng() * 1080;
    const near = nearestOnTrack(track, x, y);
    if (Math.abs(near.lateral) < TRACK_WIDTH / 2 + 70) continue;
    const w = 60 + rng() * 60;
    const h = 26;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rng() * Math.PI);
    ctx.fillStyle = contColors[i % contColors.length];
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.restore();
  }
  // Warehouse blocks.
  ctx.fillStyle = '#1e3a4a';
  ctx.fillRect(150, 150, 420, 120);
  ctx.fillRect(1900, 150, 380, 110);
  ctx.fillStyle = 'rgba(255,176,32,0.16)';
  for (let x = 170; x < 540; x += 34) ctx.fillRect(x, 168, 18, 8);
  for (let x = 1920; x < 2260; x += 34) ctx.fillRect(x, 168, 18, 8);

  // Asphalt: dark shoulder first (separation from the ground), then the road.
  const path = new Path2D();
  track.samples.forEach((p, i) => {
    if (i === 0) path.moveTo(p.x, p.y);
    else path.lineTo(p.x, p.y);
  });
  path.closePath();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#0a141b';
  ctx.lineWidth = TRACK_WIDTH + 18;
  ctx.stroke(path);
  ctx.strokeStyle = '#3d4a5c';
  ctx.lineWidth = TRACK_WIDTH;
  ctx.stroke(path);
  ctx.strokeStyle = '#46566b';
  ctx.lineWidth = TRACK_WIDTH - 14;
  ctx.stroke(path);
  // Edge lines.
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 3;
  ctx.setLineDash([]);
  ctx.stroke(path);
  // Centre dashed line.
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 34]);
  ctx.beginPath();
  track.samples.forEach((p, i) => {
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);
  // Curbs: red/white blocks on high-curvature edges.
  for (let i = 0; i < track.samples.length; i += 6) {
    const s = track.samples[i];
    if (Math.abs(s.curv) < 0.0016) continue;
    const nx = -s.ty;
    const ny = s.tx;
    const side = s.curv > 0 ? 1 : -1;
    ctx.fillStyle = (Math.floor(i / 6) % 2 === 0) ? '#d33' : '#f5f5f5';
    ctx.save();
    ctx.translate(s.x + nx * side * (TRACK_WIDTH / 2 + 2), s.y + ny * side * (TRACK_WIDTH / 2 + 2));
    ctx.rotate(Math.atan2(s.ty, s.tx));
    ctx.fillRect(-9, -7, 18, 14);
    ctx.restore();
  }
  // Brake zones: amber chevrons before corners.
  for (const [z0, z1] of brakeZones(track)) {
    for (let d = z0; d < z1; d += 60) {
      const p = pointAt(track, d);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(p.ty, p.tx));
      ctx.fillStyle = 'rgba(255,176,32,0.75)';
      ctx.beginPath();
      ctx.moveTo(-12, -16);
      ctx.lineTo(0, 0);
      ctx.lineTo(-12, 16);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
  // Start/finish: checkered band at d=0.
  const s0 = track.samples[0];
  ctx.save();
  ctx.translate(s0.x, s0.y);
  ctx.rotate(Math.atan2(s0.ty, s0.tx));
  for (let r = 0; r < 2; r += 1) {
    for (let c = 0; c < 11; c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f5f5f5' : '#111';
      ctx.fillRect(-8 + r * 8, -TRACK_WIDTH / 2 + c * 10, 8, 10);
    }
  }
  ctx.restore();
  // Puddles on the asphalt (rain shine).
  ctx.fillStyle = 'rgba(140,190,225,0.10)';
  for (let i = 0; i < 40; i += 1) {
    const d = rng() * track.length;
    const p = pointAt(track, d);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 26 + rng() * 30, 10 + rng() * 10, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  return cv;
}

// ---- Boot ----
function boot() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const seed = parseInt(params.get('seed') || '1', 10) || 1;
  const canvas = document.getElementById('game');
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;
  const ctx = canvas.getContext('2d');

  const app = document.getElementById('app');
  buildHud(app);
  const audio = makeAudio();
  window.__audio = audio;
  const screens = buildScreens(app, TRACKS, CARS, (sel) => {
    startInteractive(sel.carId, sel.trackId);
  });

  let race = new Race(seed, 'gt', 'harbour');
  race.baseCanvas = renderBase(race.track, mulberry32(seed));
  const cam = { x: race.player.x, y: race.player.y };

  function startInteractive(carId, trackId) {
    race = new Race((Math.random() * 1e9) | 0, carId, trackId);
    race.baseCanvas = renderBase(race.track, mulberry32(race.seed));
    screens.hideMenu();
    screens.hideResults();
    race.startRace();
    cam.x = race.player.x;
    cam.y = race.player.y;
  }

  // Input.
  const keys = {};
  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    audio.unlock();
    if (e.code === 'KeyM') audio.setMuted(!audio.muted);
    if (e.code === 'KeyR' && race.screen !== 'menu') startInteractive(race.carId, race.trackId);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
  });
  window.addEventListener('pointerdown', () => audio.unlock());

  function readInput() {
    return {
      throttle: keys.ArrowUp || keys.KeyW ? 1 : 0,
      brake: keys.ArrowDown || keys.KeyS ? 1 : 0,
      steer: (keys.ArrowLeft || keys.KeyA ? -1 : 0) + (keys.ArrowRight || keys.KeyD ? 1 : 0),
      handbrake: !!keys.Space,
    };
  }

  function render() {
    const track = race.track;
    // Camera: follows the player at zoom 1 in play; a staged shot may fix
    // the camera and zoom out so the track shape reads in one frame.
    let cx;
    let cy;
    let zoom = race.shotZoom || race.camZoom || 1;
    if (race.shotCam) {
      cx = race.shotCam.x;
      cy = race.shotCam.y;
    } else {
      const halfW = VIEW_W / 2 / zoom;
      const halfH = VIEW_H / 2 / zoom;
      const tx = clamp(race.player.x, halfW - 60, track.worldW - halfW + 60);
      const ty = clamp(race.player.y, halfH - 60, track.worldH - halfH + 60);
      if (race.snapCam) {
        // Staged shot: one render only, so snap instead of lerping.
        cam.x = tx;
        cam.y = ty;
      } else {
        cam.x += (tx - cam.x) * 0.12;
        cam.y += (ty - cam.y) * 0.12;
      }
      cx = cam.x;
      cy = cam.y;
    }
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    ctx.save();
    ctx.translate(VIEW_W / 2, VIEW_H / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-cx, -cy);
    if (race.baseCanvas) ctx.drawImage(race.baseCanvas, 0, 0);
    // Tyre marks.
    ctx.save();
    for (const m of race.marks) {
      ctx.strokeStyle = `rgba(8,8,12,${(m.life * 0.7).toFixed(3)})`;
      ctx.lineWidth = m.w;
      ctx.beginPath();
      ctx.moveTo(m.x - Math.cos(m.a) * 12, m.y - Math.sin(m.a) * 12);
      ctx.lineTo(m.x + Math.cos(m.a) * 12, m.y + Math.sin(m.a) * 12);
      ctx.stroke();
    }
    ctx.restore();
    // Gantry lights at the start line during countdown.
    if (race.screen === 'countdown') {
      const s0 = track.samples[0];
      ctx.save();
      ctx.translate(s0.x, s0.y);
      ctx.rotate(Math.atan2(s0.ty, s0.tx));
      ctx.fillStyle = '#111';
      ctx.fillRect(-30, -TRACK_WIDTH / 2 - 26, 60, 18);
      for (let i = 0; i < 3; i += 1) {
        // Lights switch on one by one (0.9s apart), all red just before GO.
        const lit = race.countdownT > i;
        ctx.fillStyle = lit ? '#ff2d2d' : '#3a0d0d';
        ctx.shadowColor = lit ? '#ff2d2d' : 'transparent';
        ctx.shadowBlur = lit ? 12 : 0;
        ctx.beginPath();
        ctx.arc(-18 + i * 18, -TRACK_WIDTH / 2 - 17, 6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.shadowBlur = 0;
      ctx.restore();
    }
    drawSpray(ctx, race.weather);
    // Cars: rivals first, player last (on top).
    for (const r of race.rivals) {
      drawCar(ctx, r.x, r.y, r.angle, r.def, { number: r.number, braking: !!r.braking });
    }
    drawCar(ctx, race.player.x, race.player.y, race.player.angle, race.player.def, {
      number: 1, braking: race.player.braking, headlights: true,
    });
    ctx.restore();
    // Rain (screen space).
    drawRain(ctx, race.weather, VIEW_W, VIEW_H);

    // HUD.
    const speedKmh = Math.abs(race.player.speed) * 0.5;
    updateHud({
      pos: race.playerPos(),
      lap: race.player.lap,
      laps: track.laps,
      speedKmh,
      bestLap: race.player.bestLap,
      raceTime: race.raceTime,
      sectors: race.sectors,
    });
    drawTrackOutline(track, race.player.totalProgress);
    if (race.screen === 'results' && race.results && !race._resultsShown) {
      race._resultsShown = true;
      hideToast();
      screens.showResults(race.playerPos() === 1 ? 'YOU WIN — MONSOON GP' : `P${race.playerPos()} — RACE COMPLETE`, race.results);
    }
  }

  // Shot mode: stage deterministically, render one frame, stop.
  if (shot) {
    const staged = stageShot(shot, race);
    // stageShot resets the race (baseCanvas = null) — re-render the world.
    race.baseCanvas = renderBase(race.track, mulberry32(seed));
    if (shot === 'select') screens.showMenu();
    else screens.hideMenu();
    if (staged.screen === 'results' && race.results) {
      screens.showResults(race.playerPos() === 1 ? 'YOU WIN — MONSOON GP' : `P${race.playerPos()} — RACE COMPLETE`, race.results);
    }
    render();
    document.title = 'shot-ready';
    return;
  }

  // Interactive mode.
  screens.showMenu();
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!race.paused) {
      acc += dt;
      let n = 0;
      while (acc >= STEP && n < 5) {
        race.step(STEP, readInput());
        acc -= STEP;
        n += 1;
      }
    }
    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

document.addEventListener('DOMContentLoaded', boot);
