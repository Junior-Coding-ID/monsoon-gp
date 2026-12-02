// Monsoon weather: dynamic rain, spray behind fast cars, puddle shimmer.
// Rain lowers grip — the same storm that looks fast also changes the racing.
import { range } from './random.js';

export function makeWeather(rng, intensity = 0.75) {
  const drops = [];
  for (let i = 0; i < 260; i += 1) {
    drops.push({
      x: rng() * 1280,
      y: rng() * 800,
      len: range(rng, 9, 22),
      speed: range(rng, 620, 980),
      drift: range(rng, -30, 30),
    });
  }
  return {
    intensity,
    drops,
    spray: [], // {x,y,vx,vy,life,size}
    flash: 0, // lightning flash 0..1
    _flashTimer: range(rng, 14, 26),
  };
}

// Grip factor from rain: 1 dry .. 0.82 in the heaviest rain.
export function gripFactor(weather) {
  return 1 - 0.18 * weather.intensity;
}

export function stepWeather(weather, dt, rng) {
  for (const d of weather.drops) {
    d.y += d.speed * dt;
    d.x += d.drift * dt;
    if (d.y > 810) {
      d.y = -20;
      d.x = rng() * 1280;
    }
    if (d.x < -20) d.x = 1300;
    if (d.x > 1300) d.x = -20;
  }
  for (let i = weather.spray.length - 1; i >= 0; i -= 1) {
    const p = weather.spray[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt * 1.6;
    if (p.life <= 0) weather.spray.splice(i, 1);
  }
  weather._flashTimer -= dt;
  if (weather._flashTimer <= 0) {
    weather.flash = 1;
    weather._flashTimer = range(rng, 18, 34);
  }
  if (weather.flash > 0) weather.flash = Math.max(0, weather.flash - dt * 2.4);
}

// Spray kicked up behind a fast car on wet asphalt (world coords).
export function addSpray(weather, x, y, angle, speed, rng) {
  if (speed < 120 || weather.spray.length > 220) return;
  const n = speed > 300 ? 2 : 1;
  for (let i = 0; i < n; i += 1) {
    const back = angle + Math.PI + range(rng, -0.5, 0.5);
    weather.spray.push({
      x: x + Math.cos(back) * 24 + range(rng, -6, 6),
      y: y + Math.sin(back) * 24 + range(rng, -6, 6),
      vx: Math.cos(back) * range(rng, 30, 90),
      vy: Math.sin(back) * range(rng, 30, 90),
      life: range(rng, 0.4, 0.9),
      size: range(rng, 2, 5),
    });
  }
}

// Rain streaks in screen space (drawn last, over everything, faint).
export function drawRain(ctx, weather, w, h) {
  ctx.save();
  ctx.strokeStyle = `rgba(180,210,235,${0.10 + 0.12 * weather.intensity})`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const d of weather.drops) {
    ctx.moveTo(d.x, d.y);
    ctx.lineTo(d.x + d.drift * 0.02, d.y + d.len);
  }
  ctx.stroke();
  ctx.restore();
  if (weather.flash > 0) {
    ctx.fillStyle = `rgba(220,235,255,${weather.flash * 0.10})`;
    ctx.fillRect(0, 0, w, h);
  }
}

// Spray puffs in world space (drawn after cars, before rain).
export function drawSpray(ctx, weather) {
  ctx.save();
  for (const p of weather.spray) {
    ctx.fillStyle = `rgba(200,215,230,${(p.life * 0.28).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (1.6 - p.life * 0.6), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
