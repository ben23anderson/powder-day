'use strict';
// Weather, powder days, wind holds and night skiing.
// Each day has weather, with a forecast for tomorrow. Snow and storms leave powder that skiers track out.
// Windy days and storms bring wind holds that stop exposed chairs and trams for a while.
// Trails with lights stay open after dusk, and the lifts that serve them keep running until 9 PM.

// t: the day's high temperature range, °F. Above freezing, sunny slopes soften in the afternoon (snow.js).
const WX = {
  sunny: { name: 'Sunny', mult: 1.1, w: 0.27, t: [16, 37] },
  cloudy: { name: 'Cloudy', mult: 1.0, w: 0.26, t: [20, 32] },
  snow: { name: 'Snowing', mult: 0.95, w: 0.21, fall: 0.06, overnight: 0.45, t: [18, 29] },
  storm: { name: 'Storm', mult: 0.75, w: 0.09, fall: 0.12, overnight: 0.9, wind: true, t: [10, 24] },
  windy: { name: 'Windy', mult: 0.9, w: 0.09, wind: true, t: [8, 26] },
  thaw: { name: 'Warm spell', mult: 1.05, w: 0.08, t: [39, 50] }
};
const DUSK = 16 * 3600, NIGHT_LAST_IN = 19.5 * 3600, NIGHT_HOME = 20.6 * 3600, NIGHT_CLOSE = 21 * 3600, NIGHT_END = 22 * 3600;
const LIGHT_COST = 15;                     // points per 100 units (1,000 ft) of lit trail
const wxState = { hold: false, until: 0, next: 0, night: false };

function rollWeather() {
  let r = Math.random(), k = 'sunny';
  for (const key of Object.keys(WX)) { r -= WX[key].w; if (r <= 0) { k = key; break; } }
  return k;
}
function rollTemp(k) { const r = WX[k].t; return Math.round(r[0] + Math.random() * (r[1] - r[0])); }
function wxMeta() {
  const m = G.meta;
  if (!m.wx || !WX[m.wx.today]) m.wx = { today: 'sunny', tomorrow: rollWeather(), powder: 0 };
  if (!WX[m.wx.tomorrow]) m.wx.tomorrow = 'cloudy';
  m.wx.powder = clamp(+m.wx.powder || 0, 0, 1);
  if (!isFinite(m.wx.hi)) m.wx.hi = rollTemp(m.wx.today);
  if (!isFinite(m.wx.hiT)) m.wx.hiT = rollTemp(m.wx.tomorrow);
  return m.wx;
}
// Temperature now: coldest at dawn, warmest about 2 PM.
function tempNow() { const f = clamp(1 - Math.abs(G.clock - 14 * 3600) / (6.5 * 3600), 0, 1); return Math.round(wxMeta().hi - 12 * (1 - f)); }
function today() { return WX[wxMeta().today]; }
// Called at the start of each new day.
function newWeatherDay() {
  const w = wxMeta(), prevHi = w.hi;
  w.today = w.tomorrow; w.hi = w.hiT; w.tomorrow = rollWeather(); w.hiT = rollTemp(w.tomorrow);
  w.powder = clamp(w.powder * 0.35 + (WX[w.today].overnight || 0), 0, 1);   // a snowy day starts with the snow that fell overnight
  snowMorning(prevHi);
  wxState.hold = false; wxState.until = 0; wxState.next = OPEN + (0.5 + Math.random()) * 3600;
  for (const l of G.lifts) l.hold = false;
}
function stepWeather(dt) {
  const w = wxMeta(), t = WX[w.today];
  // powder: fresh snow adds, skiers track it out
  let skiing = 0; for (const s of G.skiers) if (s.st === SKI) skiing++;
  w.powder = clamp(w.powder * Math.exp(-dt / 3600 * skiing / 1500) + (t.fall || 0) * dt / 3600, 0, 1);
  // wind holds on windy days
  if (t.wind && G.clock < NIGHT_CLOSE) {
    if (!wxState.hold && G.clock >= wxState.next) {
      wxState.hold = true; wxState.until = G.clock + (20 + Math.random() * 40) * 60;
      applyClosures();
      const n = G.lifts.filter((l) => l.hold).length;
      if (n && typeof toast === 'function') toast('<b>Wind hold.</b> ' + n + ' exposed lift' + (n === 1 ? ' is' : 's are') + ' stopped until the gusts ease. Gondolas, carpets and rope tows keep running.', 'warn', 5000);
    } else if (wxState.hold && G.clock >= wxState.until) {
      wxState.hold = false; wxState.next = G.clock + (30 + Math.random() * 60) * 60;
      applyClosures();
    }
  }
  // dusk: unlit trails and the lifts that only serve them close
  const night = G.clock >= DUSK;
  if (night !== wxState.night) { wxState.night = night; applyClosures(); }
}
function exposed(l) { return l.type !== 'gondola' && !LIFT_TYPES[l.type].surface && l.b.h > 0.3; }
function nightOn() { return G.trails.some((t) => t.lit); }
function closeTime() { return nightOn() ? NIGHT_CLOSE : CLOSE; }
function endTime() { return nightOn() ? NIGHT_END : END; }
function liftServesLit(l) { return G.trails.some((t) => t.lit && (t.a === l.b || Math.hypot(t.a.x - l.b.x, t.a.y - l.b.y) <= (l.b.pad || 0) + 2)); }
function applyClosures() {
  const night = G.clock >= DUSK;
  for (const t of G.trails) t.closed = (night && !t.lit) || !!t.avy;   // avy: waiting for avalanche control (ops.js)
  for (const l of G.lifts) {
    l.hold = wxState.hold && exposed(l);
    l.closed = l.hold || !!l.off || !!l.unpaid || !!l.broken || (night && !liftServesLit(l));
  }
  rebuildGraph();
}
function lightCost(t) { return t.lit ? Math.ceil(t.len / 100) * LIGHT_COST : 0; }

// ---------------------------------------------------------------- drawing
function darkness() { return clamp((G.clock - DUSK) / 5400, 0, 1) * 0.55; }
function drawNight(c, px) {
  const w = G.world, k = wxMeta().today;
  if (k === 'storm' || k === 'cloudy' || k === 'snow') { c.fillStyle = k === 'storm' ? 'rgba(90,100,120,.14)' : 'rgba(110,120,135,.07)'; c.fillRect(0, 0, w.W, w.H); }
  const lens = UI.lens, a = darkness() * (lens ? 0.3 : 1);   // a map view stays readable at night
  if (a <= 0) return;
  c.fillStyle = 'rgba(8,16,34,' + a.toFixed(3) + ')';
  c.fillRect(0, 0, w.W, w.H);
  c.lineCap = 'round'; c.lineJoin = 'round';
  if (lens) {                                        // redraw trails and lifts in the view's colours, on top of the dark
    for (const t of G.trails) { const col = lensTrailColor(t); if (!col) continue; c.strokeStyle = col; c.lineWidth = Math.max(t.w, 2.4 * px); c.stroke(t.path); }
    for (const l of G.lifts) { const col = lensLiftColor(l); if (!col) continue; c.strokeStyle = col; c.lineWidth = Math.max(2, 1.4 * px); c.beginPath(); liftLine(c, l); c.stroke(); }
    if (lens === 'traffic') drawWaitRings(c, px, false);
    return;
  }
  for (const t of G.trails) {
    if (!t.lit) continue;
    c.strokeStyle = 'rgba(255,214,120,' + (0.35 * a / 0.55).toFixed(3) + ')'; c.lineWidth = t.w + 22; c.stroke(t.path);
    c.strokeStyle = LEVELS[t.level].color; c.lineWidth = Math.max(t.w, 2.4 * px); c.stroke(t.path);
  }
  for (const l of G.lifts) {
    if (l.closed) continue;
    c.strokeStyle = '#FFD27A'; c.lineWidth = Math.max(2, 1.4 * px);
    c.beginPath(); liftLine(c, l); c.stroke();
  }
}
function drawLamps(c, px) {                       // small lamps along lit trails, so you can see them by day
  c.fillStyle = '#E0A82E';
  for (const t of G.trails) {
    if (!t.lit) continue;
    const S = t.S, r = Math.max(1.6, 1.1 * px);
    c.beginPath();
    for (let i = 4; i < S.n; i += 8) { const x = S.xs[i] + S.nx[i] * (t.w / 2 + 3), y = S.ys[i] + S.ny[i] * (t.w / 2 + 3); c.moveTo(x + r, y); c.arc(x, y, r, 0, 6.2832); }
    c.fill();
  }
}
const flakes = [];
function drawSnowfall(c, vw, vh) {               // screen space
  const t = today();
  if (!t.fall || UI.map) return;
  const n = t === WX.storm ? 260 : 120, now = performance.now() / 1000;
  while (flakes.length < 260) flakes.push({ x: Math.random(), y: Math.random(), s: 0.6 + Math.random() * 1.4, v: 0.04 + Math.random() * 0.05 });
  c.fillStyle = 'rgba(255,255,255,.85)';
  c.beginPath();
  for (let i = 0; i < n; i++) {
    const f = flakes[i];
    const x = ((f.x + now * (t === WX.storm ? 0.05 : 0.012) * f.s) % 1) * vw, y = ((f.y + now * f.v * f.s) % 1) * vh;
    c.moveTo(x + f.s * 1.3, y); c.arc(x, y, f.s * 1.3, 0, 6.2832);
  }
  c.fill();
}
function wxIcon(k, size) {
  const s = size || 16, a = 'width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
  if (k === 'sunny') return '<svg ' + a + '><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5"/></svg>';
  if (k === 'cloudy') return '<svg ' + a + '><path d="M7 18h10a4 4 0 0 0 0-8 6 6 0 0 0-11.5 1.5A3.5 3.5 0 0 0 7 18z"/></svg>';
  if (k === 'thaw') return '<svg ' + a + '><path d="M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0z"/><path d="M12 9v7"/></svg>';
  if (k === 'windy') return '<svg ' + a + '><path d="M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8"/></svg>';
  return '<svg ' + a + '><path d="M12 2v20M4 6l16 12M20 6L4 18"/>' + (k === 'storm' ? '<path d="M2 12h20"/>' : '') + '</svg>';
}
