// In-race HUD (DOM, so it stays crisp when the contact sheet shrinks):
// POS x/8, LAP x/3, SPEED km/h, BEST LAP, race time, sector times, track
// outline, toasts. Big type, contrast >= 4.5:1, never covering the road.
export function buildHud(root) {
  const hud = document.createElement('div');
  hud.id = 'hud';
  hud.innerHTML = `
    <div class="hud-top">
      <div class="hud-cell pos"><span class="hud-label">POS</span><span id="hud-pos" class="hud-big">8/8</span></div>
      <div class="hud-cell"><span class="hud-label">LAP</span><span id="hud-lap" class="hud-big">1/3</span></div>
      <div class="hud-cell"><span class="hud-label">SPEED</span><span id="hud-speed" class="hud-big">0</span><span class="hud-unit">km/h</span></div>
      <div class="hud-cell"><span class="hud-label">BEST LAP</span><span id="hud-best" class="hud-big">--:--.---</span></div>
      <div class="hud-cell"><span class="hud-label">TIME</span><span id="hud-time" class="hud-big">0:00.0</span></div>
    </div>
    <div class="hud-map"><canvas id="hud-track" width="180" height="120"></canvas><span class="hud-map-label">HARBOUR HAIRPIN</span></div>
    <div class="hud-sectors" id="hud-sectors"></div>
    <div class="hud-toast" id="hud-toast"></div>
    <div class="hud-count" id="hud-count"></div>
    <div class="hud-hint">Arrows / WASD drive &nbsp;·&nbsp; Space handbrake &nbsp;·&nbsp; M mute &nbsp;·&nbsp; R restart</div>
  `;
  root.appendChild(hud);
  return hud;
}

export function fmtTime(t) {
  if (!t || t <= 0) return '--:--.---';
  const t3 = Math.round(t * 1000) / 1000;
  const m = Math.floor(t3 / 60);
  const s = t3 - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

export function fmtRaceTime(t) {
  const t1 = Math.round(t * 10) / 10;
  const m = Math.floor(t1 / 60);
  const s = t1 - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

let toastTimer = 0;
export function showToast(text, ms = 2200) {
  const el = document.getElementById('hud-toast');
  if (!el) return;
  el.textContent = text;
  el.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.remove('show'), ms);
}

export function hideToast() {
  const el = document.getElementById('hud-toast');
  if (el) el.classList.remove('show');
  window.clearTimeout(toastTimer);
}

export function showCount(text) {
  const el = document.getElementById('hud-count');
  if (!el) return;
  el.textContent = text;
  el.classList.toggle('show', text !== '');
}

export function updateHud(state) {
  const set = (id, v) => {
    const el = document.getElementById(id);
    if (el && el.textContent !== v) el.textContent = v;
  };
  set('hud-pos', `${state.pos}/8`);
  set('hud-lap', `${Math.min(state.lap, state.laps)}/${state.laps}`);
  set('hud-speed', String(Math.round(state.speedKmh)));
  set('hud-best', fmtTime(state.bestLap));
  set('hud-time', fmtRaceTime(state.raceTime));
  const sec = document.getElementById('hud-sectors');
  if (sec && state.sectors) {
    const html = state.sectors.map((s, i) => `<div>S${i + 1} <b>${s ? s.toFixed(2) : '--'}</b></div>`).join('');
    if (sec.innerHTML !== html) sec.innerHTML = html;
  }
}

// Draw the track outline (small, top-right): shape recognition at a glance.
export function drawTrackOutline(track, playerD) {
  const cv = document.getElementById('hud-track');
  if (!cv) return;
  const ctx = cv.getContext('2d');
  const W = cv.width;
  const H = cv.height;
  ctx.clearRect(0, 0, W, H);
  const pad = 12;
  const sx = (W - pad * 2) / track.worldW;
  const sy = (H - pad * 2) / track.worldH;
  const s = Math.min(sx, sy);
  const ox = (W - track.worldW * s) / 2;
  const oy = (H - track.worldH * s) / 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  track.samples.forEach((p, i) => {
    const x = ox + p.x * s;
    const y = oy + p.y * s;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.stroke();
  // Start line tick.
  const s0 = track.samples[0];
  ctx.strokeStyle = '#ffb020';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(ox + s0.x * s - 6, oy + s0.y * s);
  ctx.lineTo(ox + s0.x * s + 6, oy + s0.y * s);
  ctx.stroke();
  // Player dot.
  if (playerD !== undefined) {
    const norm = ((playerD % track.length) + track.length) % track.length;
    const p = track.samples[Math.floor((norm / track.length) * track.samples.length) % track.samples.length];
    ctx.fillStyle = '#ffb020';
    ctx.beginPath();
    ctx.arc(ox + p.x * s, oy + p.y * s, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}
