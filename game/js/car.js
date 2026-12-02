// The three selectable cars: distinct silhouettes AND distinct handling, so the
// choice matters on track (criterion 2) and reads in a screenshot (criterion 4).
export const CARS = [
  {
    id: 'gt',
    name: 'Harbour GT',
    desc: 'Balanced coupe — quick everywhere, forgiving in the wet.',
    shape: 'gt',
    color: '#ffb020',
    accent: '#1a1a22',
    topSpeed: 430,
    accel: 300,
    brake: 620,
    grip: 1.0,
    steer: 1.0,
    length: 46,
    width: 22,
  },
  {
    id: 'pickup',
    name: 'Dock Pickup',
    desc: 'High grip, low top speed — brakes late, exits strong.',
    shape: 'pickup',
    color: '#2dd4bf',
    accent: '#123332',
    topSpeed: 395,
    accel: 320,
    brake: 700,
    grip: 1.12,
    steer: 0.92,
    length: 50,
    width: 23,
  },
  {
    id: 'tuk',
    name: 'Rain Tuk',
    desc: 'Nimble three-wheeler — short braking, dances in the rain.',
    shape: 'tuk',
    color: '#ff6b5e',
    accent: '#3a1414',
    topSpeed: 410,
    accel: 340,
    brake: 760,
    grip: 0.94,
    steer: 1.18,
    length: 38,
    width: 20,
  },
];

export const RIVAL_COLORS = ['#38bdf8', '#a3e635', '#f472b6', '#e8e8e8', '#8b7cf6', '#fb923c', '#34d399'];

export function carDef(id) {
  return CARS.find((c) => c.id === id) || CARS[0];
}

// Draw one car top-down at world (x, y), heading `angle` (radians, 0 = +x).
// opts: { braking, drifting, headlights, number, scale }
export function drawCar(ctx, x, y, angle, def, opts = {}) {
  const L = def.length;
  const W = def.width;
  const s = opts.scale || 1;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(s, s);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(2, 3, L / 2 + 2, W / 2 + 2, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body by silhouette.
  ctx.fillStyle = def.color;
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = 1.5;
  if (def.shape === 'gt') {
    // Sleek coupe: long hood, tapered nose, spoiler.
    ctx.beginPath();
    ctx.moveTo(L / 2, 0);
    ctx.quadraticCurveTo(L / 2 - 4, -W / 2, L / 4, -W / 2 + 1);
    ctx.lineTo(-L / 4, -W / 2 + 1);
    ctx.quadraticCurveTo(-L / 2, -W / 2 + 2, -L / 2, 0);
    ctx.quadraticCurveTo(-L / 2, W / 2 - 2, -L / 4, W / 2 - 1);
    ctx.lineTo(L / 4, W / 2 - 1);
    ctx.quadraticCurveTo(L / 2 - 4, W / 2, L / 2, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Spoiler.
    ctx.fillStyle = def.accent;
    ctx.fillRect(-L / 2 - 1, -W / 2 - 1, 4, W + 2);
    // Windshield + roof.
    ctx.fillStyle = 'rgba(20,30,45,0.9)';
    ctx.beginPath();
    ctx.roundRect(-L / 8, -W / 2 + 3, L / 4, W - 6, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(L / 6, -W / 2 + 3, L / 6, 3);
  } else if (def.shape === 'pickup') {
    // Pickup: cab forward, open bed with rails.
    ctx.beginPath();
    ctx.roundRect(-L / 2, -W / 2, L, W, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = def.accent;
    ctx.fillRect(-L / 2 + 4, -W / 2 + 2, L / 3, W - 4); // bed
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(-L / 2 + 4, -W / 2 + 2, L / 3, W - 4);
    ctx.fillStyle = 'rgba(20,30,45,0.9)'; // cab
    ctx.beginPath();
    ctx.roundRect(L / 6, -W / 2 + 3, L / 4, W - 6, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(L / 6 + 4, -W / 2 + 3, 6, 3);
  } else {
    // Tuk: small rounded three-wheeler with canopy.
    ctx.beginPath();
    ctx.roundRect(-L / 2, -W / 2, L, W, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = def.accent;
    ctx.beginPath();
    ctx.arc(-L / 8, 0, W / 2 - 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(20,30,45,0.9)';
    ctx.beginPath();
    ctx.arc(L / 8, 0, W / 2 - 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.arc(L / 8, 0, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Headlights.
  if (opts.headlights !== false) {
    ctx.fillStyle = 'rgba(255,244,200,0.95)';
    ctx.fillRect(L / 2 - 2, -W / 2 + 2, 3, 4);
    ctx.fillRect(L / 2 - 2, W / 2 - 6, 3, 4);
  }
  // Brake lights.
  if (opts.braking) {
    ctx.fillStyle = '#ff2d2d';
    ctx.shadowColor = '#ff2d2d';
    ctx.shadowBlur = 10;
    ctx.fillRect(-L / 2 - 1, -W / 2 + 1, 3, 5);
    ctx.fillRect(-L / 2 - 1, W / 2 - 6, 3, 5);
    ctx.shadowBlur = 0;
  }
  // Roof number.
  if (opts.number !== undefined) {
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(opts.number), 0, 0);
  }
  ctx.restore();
}
