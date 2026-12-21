'use strict';
// First-timers and the lunch rush.
// First-timers are beginners who have never skied. They rent skis (fast at a rental shop, slowly in the lodge),
// often take a lesson, then lap the carpet and easy greens until they graduate and can ride the chairs.
// Everyone gets hungry around noon, so lodges and huts fill up at once; skiers who can't find a seat get grumpy.

const FIRST_SHARE = 0.3;                 // share of beginners who are skiing for the first time
function firstShare() { return G.meta.scn && G.meta.scn.k === 'family' ? 0.6 : FIRST_SHARE; }
function carpetOK() { return G.lifts.some((l) => l.type === 'carpet' && l.open && !l.closed && l.b.useful[0]); }
function hasKind(kind) { return G.buildings.some((b) => b.node && BLD[b.type].kind === kind); }

// A new first-timer: off to rent skis.
function rentStart(s, n) {
  const b = n.rental && n.rental.length ? freeIn(n.rental) : null;
  if (b) { goInside(s, b, 10 + Math.random() * 10); return; }
  s.st = INSIDE; s.bld = null; s.lodgeRent = true; s.t = (30 + Math.random() * 25) * 60;   // the slow line in the lodge
  G.stat.rentLodge = (G.stat.rentLodge || 0) + 1;
  moodHit(s, -0.06);
  if (Math.random() < 0.5) thought(s, 'rentline');
}
// Which lifts a first-timer will ride: only carpets while there's one that leads to easy terrain.
function firstSkips(s, l, cOK) { return s.first && cOK && l.type !== 'carpet'; }
// A first-timer finished an easy run: closer to graduating.
function firstRun(s, t) {
  if (!s.first || t.cat || t.level > 0) return;
  s.learn = (s.learn || 0) + (G.cap.carpetOK ? 0.08 : 0.04) * (s.lessoned ? 1.5 : 1);
  if (s.learn < 1) return;
  s.first = false;
  G.stat.firstGrads = (G.stat.firstGrads || 0) + 1;
  G.meta.grads_total = (G.meta.grads_total | 0) + 1;
  if (G.meta.scn && !G.meta.scn.over) G.meta.scn.grads = (G.meta.scn.grads | 0) + 1;
  moodHit(s, 0.15);
  thought(s, 'firstgrad');
}
function firstChecklist() {
  return [
    { ok: hasKind('rental'), t: 'Rental shop', why: 'or they wait up to an hour in the lodge' },
    { ok: hasKind('school'), t: 'Ski school', why: 'they learn half again as fast' },
    { ok: !!G.cap.carpetOK, t: 'A carpet to easy terrain', why: 'or they learn half as fast on the chairs' }
  ];
}

// ---------------------------------------------------------------- lunch rush
// Hunger builds faster from late morning, peaking around 12:30.
function lunchBoost() { const x = (G.clock - 12.4 * 3600) / 3600; return 1 + 1.4 * Math.exp(-x * x / 1.6); }
function lunchNow() { return G.clock >= 11 * 3600 && G.clock < 14.5 * 3600; }
function foodSeats() {
  let seats = 0, used = 0;
  for (const b of G.buildings) if (b.node && BLD[b.type].kind === 'food') { seats += BLD[b.type].seats; used += Math.min(b.inside, BLD[b.type].seats); }
  return { seats, used };
}
// A ring round each restaurant and hut showing how full it is.
function drawSeatRings(c, px, map) {
  if (map || cam.z < 0.3) return;
  c.save();
  for (const b of G.buildings) {
    if (!b.node || BLD[b.type].kind !== 'food') continue;
    const f = clamp(b.inside / seats(b), 0, 1);
    if (f <= 0 && !lunchNow()) continue;
    const r = (b.type === 'hut' ? 17 : 22) + 4 * px, col = f >= 0.95 ? '#D93A2B' : f >= 0.7 ? '#E3A21A' : '#2E9E5B';
    c.lineWidth = Math.max(3, 2.4 * px);
    c.strokeStyle = 'rgba(255,255,255,.85)'; c.beginPath(); c.arc(b.x, b.y, r, 0, 6.2832); c.stroke();
    if (f > 0) { c.strokeStyle = col; c.beginPath(); c.arc(b.x, b.y, r, -Math.PI / 2, -Math.PI / 2 + f * 6.2832); c.stroke(); }
    if (f >= 0.95 && cam.z > 0.45) {
      const fs = 10.5 * px; c.font = '700 ' + fs + 'px Inter, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      const tw = c.measureText('Full').width, y = b.y - r - 9 * px;
      c.fillStyle = col; c.fillRect(b.x - tw / 2 - 5 * px, y - 7 * px, tw + 10 * px, 14 * px);
      c.fillStyle = '#fff'; c.fillText('Full', b.x, y + 0.5 * px);
    }
  }
  c.restore();
}
