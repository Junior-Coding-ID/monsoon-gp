// Screen overlays: menu (car + track select), countdown gantry, results
// podium. DOM overlays so type stays sharp in screenshots.
export function buildScreens(root, tracks, cars, onStart) {
  const wrap = document.createElement('div');
  wrap.id = 'screens';
  wrap.innerHTML = `
    <div class="screen menu" id="screen-menu">
      <div class="menu-card">
        <h1>MONSOON GP</h1>
        <p class="menu-sub">Harbour racing in the rain — 8 cars, 3 laps, one hairpin that bites.</p>
        <h2>CHOOSE YOUR CAR</h2>
        <div class="car-row" id="car-row"></div>
        <h2>CHOOSE YOUR TRACK</h2>
        <div class="track-row" id="track-row"></div>
        <button class="start-btn" id="start-btn">START RACE →</button>
        <p class="menu-foot">Arrow keys / WASD to drive · Space handbrake · R restart · M mute</p>
      </div>
    </div>
    <div class="screen results hidden" id="screen-results">
      <div class="menu-card">
        <h1 id="results-title">RACE COMPLETE</h1>
        <div class="podium" id="podium"></div>
        <div class="results-table" id="results-table"></div>
        <button class="start-btn" id="again-btn">RACE AGAIN →</button>
      </div>
    </div>
  `;
  root.appendChild(wrap);

  const carRow = wrap.querySelector('#car-row');
  cars.forEach((c, i) => {
    const b = document.createElement('button');
    b.className = `car-card${i === 0 ? ' selected' : ''}`;
    b.dataset.car = c.id;
    b.innerHTML = `<span class="car-swatch" style="background:${c.color}"></span><b>${c.name}</b><span>${c.desc}</span>`;
    b.addEventListener('click', () => {
      carRow.querySelectorAll('.car-card').forEach((el) => el.classList.remove('selected'));
      b.classList.add('selected');
    });
    carRow.appendChild(b);
  });

  const trackRow = wrap.querySelector('#track-row');
  tracks.forEach((t, i) => {
    const b = document.createElement('button');
    b.className = `track-card${i === 0 ? ' selected' : ''}`;
    b.dataset.track = t.id;
    b.innerHTML = `<b>${t.name}</b><span>${t.desc}</span>`;
    b.addEventListener('click', () => {
      trackRow.querySelectorAll('.track-card').forEach((el) => el.classList.remove('selected'));
      b.classList.add('selected');
    });
    trackRow.appendChild(b);
  });

  const selected = () => ({
    carId: carRow.querySelector('.car-card.selected')?.dataset.car || cars[0].id,
    trackId: trackRow.querySelector('.track-card.selected')?.dataset.track || tracks[0].id,
  });

  wrap.querySelector('#start-btn').addEventListener('click', () => onStart(selected()));
  wrap.querySelector('#again-btn').addEventListener('click', () => onStart(selected()));

  return {
    showMenu() {
      wrap.querySelector('#screen-menu').classList.remove('hidden');
      wrap.querySelector('#screen-results').classList.add('hidden');
    },
    hideMenu() {
      wrap.querySelector('#screen-menu').classList.add('hidden');
    },
    showResults(title, rows) {
      wrap.querySelector('#screen-menu').classList.add('hidden');
      const res = wrap.querySelector('#screen-results');
      res.classList.remove('hidden');
      wrap.querySelector('#results-title').textContent = title;
      const podium = wrap.querySelector('#podium');
      podium.innerHTML = rows.slice(0, 3).map((r, i) =>
        `<div class="podium-spot p${i + 1}"><span class="podium-pos">${i + 1}</span><span class="podium-name" style="border-color:${r.color}">${r.name}</span><span>${r.time}</span></div>`).join('');
      const table = wrap.querySelector('#results-table');
      table.innerHTML = rows.map((r) =>
        `<div class="results-row"><span>${r.pos}</span><span class="dot" style="background:${r.color}"></span><span>${r.name}</span><span>${r.time}</span><span>${r.best}</span></div>`).join('');
    },
    hideResults() {
      wrap.querySelector('#screen-results').classList.add('hidden');
    },
    selected,
  };
}
