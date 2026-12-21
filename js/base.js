'use strict';
// The base area: parking and footpaths.
// Skiers arrive by car. Every lodge has some roadside parking; parking lots add more. Arrivals park at the
// lodge first, then in lots from the closest outward, and walk in. Far lots need a shuttle bus, or skiers face
// a long walk. When every space is taken, skiers are turned away.
// Wherever guests walk, they trample footprints into the snow. Pave the busy ones into footpaths: walking there is
// faster and the base stays tidy.

const LODGE_LOT = 400;            // roadside spaces at each lodge
const LOT_MAX = 1000;             // farthest a lot can be from a lodge
const LOT_WALK = 350;             // past this, a lot needs a shuttle or skiers walk a long way
const SHUTTLE_RUN = 12;           // points a day to run a shuttle bus
const PCELL = 16;                 // footpath grid cell, world units
const PAVE_COST = 2, PAVE_R = 18;

// ---------------------------------------------------------------- parking
function lots() { return G.buildings.filter((b) => b.type === 'parking'); }
function linkLot(b) {
  let best = null, bd = LOT_MAX;
  for (const L of G.lodges) { const d = Math.hypot(L.node.x - b.x, L.node.y - b.y); if (d < bd) { bd = d; best = L; } }
  b.node = best ? best.node : null; b.lodge = best; b.dist = best ? bd : 0;
}
function lotFar(b) { return b.dist > LOT_WALK; }
function shuttleOn(b) { return !!b.shuttle && !b.unpaid; }
function parkingCap() { return G.lodges.length * LODGE_LOT + lots().filter((b) => b.node).length * BLD.parking.seats + hotelBeds(); }
// Hotel guests are on the mountain without a car, so hotel beds count as spaces.
function hotelBeds() { let n = 0; for (const b of G.buildings) if (b.type === 'hotel' && b.node) n += BLD.hotel.seats; return n; }
// Each night, hotel guests pay for their rooms.
function hotelNight() {
  const beds = hotelBeds(); if (!beds || G.meta.sandbox) return 0;
  const guests = Math.min(beds, Math.round((G.stat.visitors || 0) * 0.15));
  if (guests) earn(guests * 3, 'hotel');
  return guests;
}
function lotFill(key) { return (G.lotFill && G.lotFill[key]) | 0; }
// Where an arriving skier parks: at a lodge first, then the closest lot with room. null when it's all full.
function pickLot() {
  G.lotFill = G.lotFill || {};
  const opts = G.lodges.map((L) => ({ key: 'L' + L.id, cap: LODGE_LOT, d: 0, L }));
  for (const b of lots()) if (b.node) opts.push({ key: 'B' + b.id, cap: BLD.parking.seats, d: b.dist, b, L: b.lodge });
  opts.sort((a, b) => a.d - b.d);
  for (const o of opts) if (lotFill(o.key) < o.cap) return o;
  return null;
}
// Put an arriving skier at their car. Returns false if there's nowhere to park.
function parkArrival(s) {
  const o = pickLot();
  if (!o) return false;
  s.lot = o.key; G.lotFill[o.key] = lotFill(o.key) + 1;
  if (o.b && !shuttleOn(o.b)) {
    s.x = o.b.x + (Math.random() - 0.5) * 50; s.y = o.b.y + (Math.random() - 0.5) * 24;
    if (lotFar(o.b)) { moodHit(s, -0.08); if (Math.random() < 0.5) thought(s, 'longwalk'); }
  }
  return true;
}
function leaveLot(s) { if (s.lot && G.lotFill && G.lotFill[s.lot] > 0) G.lotFill[s.lot]--; s.lot = null; }
function shuttleTotal() { let n = 0; for (const b of lots()) if (b.shuttle) n += SHUTTLE_RUN; return n; }
function parkingHTML() {
  if (G.meta.sandbox) return '';
  const cap = parkingCap(), used = G.skiers.length, t = G.stat.turned || 0;
  return '<div class="sub">Parking: <b>' + fmt(Math.min(used, cap)) + '</b> of ' + fmt(cap) + ' spaces' + (t ? ' · <b style="color:#B02A1D">' + fmt(t) + ' turned away</b>' : '') + (used >= cap * 0.9 ? ' · build a parking lot near a lodge' : '') + '</div>';
}

// ---------------------------------------------------------------- drawing lots and shuttles
const CAR_C = ['#D93A2B', '#1F6FD1', '#F2F4F7', '#2B2B2B', '#2E8B57', '#E3A21A', '#8E99A6'];
function drawLotAt(c, x, y, f, sel) {
  const W = 64, H = 40;
  if (sel) { c.strokeStyle = '#F2C14E'; c.lineWidth = 4; c.strokeRect(x - W / 2 - 4, y - H / 2 - 4, W + 8, H + 8); }
  c.fillStyle = '#8E98A3'; c.fillRect(x - W / 2, y - H / 2, W, H);
  c.strokeStyle = '#D3DAE1'; c.lineWidth = 1; c.strokeRect(x - W / 2, y - H / 2, W, H);
  c.strokeStyle = 'rgba(255,255,255,.7)'; c.beginPath();
  for (let i = 1; i < 8; i++) { const lx = x - W / 2 + i * 8; c.moveTo(lx, y - H / 2 + 2); c.lineTo(lx, y - H / 2 + 12); c.moveTo(lx, y + H / 2 - 2); c.lineTo(lx, y + H / 2 - 12); }
  c.stroke();
  const n = Math.round(clamp(f, 0, 1) * 16);
  for (let k = 0; k < n; k++) {
    const row = k < 8 ? 0 : 1, col = k % 8;
    c.fillStyle = CAR_C[(k * 5 + 3) % CAR_C.length];
    c.fillRect(x - W / 2 + col * 8 + 1.6, row ? y + H / 2 - 11 : y - H / 2 + 3, 4.8, 8);
  }
}
function drawLots(c, px, map, sel) {
  for (const b of lots()) {
    if (!b.node) continue;
    const far = lotFar(b), bus = shuttleOn(b);
    c.save();
    c.strokeStyle = far && !bus ? 'rgba(124,106,85,.7)' : 'rgba(120,130,140,.75)'; c.lineWidth = Math.max(far && !bus ? 2 : 5, 1.5 * px);
    c.setLineDash(far && !bus ? [3 * px, 5 * px] : []);
    c.beginPath(); c.moveTo(b.x, b.y); c.lineTo(b.node.x, b.node.y); c.stroke(); c.setLineDash([]);
    c.restore();
  }
  for (const b of lots()) drawLotAt(c, b.x, b.y, lotFill('B' + b.id) / BLD.parking.seats, b === sel);
  if (map) return;
  for (const b of lots()) {
    if (!b.node || !shuttleOn(b) || G.clock < OPEN - 1800 || G.clock > endTime()) continue;
    const f = (1 - Math.cos(G.simTime / 70 + b.id)) / 2, x = lerp(b.x, b.node.x, f), y = lerp(b.y, b.node.y, f);
    const ang = Math.atan2(b.node.y - b.y, b.node.x - b.x);
    c.save(); c.translate(x, y); c.rotate(ang);
    c.fillStyle = '#F2C14E'; c.fillRect(-9, -4, 18, 8); c.fillStyle = '#13263A'; c.fillRect(-6, -2.6, 3, 2); c.fillRect(-1.5, -2.6, 3, 2); c.fillRect(3, -2.6, 3, 2);
    c.restore();
  }
}

// ---------------------------------------------------------------- footprints and footpaths
function initPaths(paved, wear) {
  const w = G.world;
  G.pgw = Math.ceil(w.W / PCELL); G.pgh = Math.ceil(w.H / PCELL);
  const n = G.pgw * G.pgh;
  G.paved = paved && paved.length === n ? paved : new Uint8Array(n);
  G.wear = new Float32Array(n);
  if (wear && wear.length === n) for (let i = 0; i < n; i++) G.wear[i] = wear[i] / 80;
  countPaved();
}
function countPaved() { let k = 0; for (let i = 0; i < G.paved.length; i++) if (G.paved[i]) k++; G.pavedN = k; }
function pcell(x, y) { const i = (x / PCELL) | 0, j = (y / PCELL) | 0; return i < 0 || j < 0 || i >= G.pgw || j >= G.pgh ? -1 : j * G.pgw + i; }
// Called for every walking skier each step: wear the snow, and walk faster on a path.
function walkStep(s, dt) {
  const ci = pcell(s.x, s.y);
  if (ci < 0) return 1;
  if (G.paved[ci] || (G.walkway && G.walkway[ci])) return 1.7;
  G.wear[ci] = Math.min(3, G.wear[ci] + dt * 0.004);
  return 1;
}
function nightWear(snowed) { const k = snowed ? 0.4 : 0.7; for (let i = 0; i < G.wear.length; i++) G.wear[i] *= k; }
function wornCells() { let n = 0; for (let i = 0; i < G.wear.length; i++) if (G.wear[i] > 1 && !G.paved[i] && !(G.walkway && G.walkway[i])) n++; return n; }
// Walkways draw themselves: from each lodge to the buildings, lift stations and near lots of its base area,
// and from each lift top to the buildings beside it. They're free, and walking on them is fast.
function buildWalkways() {
  if (!G.paved) return;
  const W = G.walkway && G.walkway.length === G.paved.length ? G.walkway : new Uint8Array(G.paved.length);
  W.fill(0); G.walkway = W;
  let n = 0;
  const line = (a, b, skipA, skipB) => {
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    for (let s = skipA || 0; s <= d - (skipB || 0); s += 5) {
      const ci = pcell(a.x + (b.x - a.x) * s / d, a.y + (b.y - a.y) * s / d);
      if (ci >= 0 && !W[ci]) { W[ci] = 1; n++; }
    }
  };
  for (const L of G.lodges) {
    const c = L.node, A = { kind: 'base', node: c };
    for (const b of G.buildings) {
      if (b.type === 'parking' ? b.node !== c || lotFar(b) : !inArea(A, b.x, b.y, 30)) continue;
      line(c, b, PAD.lodge * 0.5, b.type === 'parking' ? 22 : 8);
    }
    for (const l of G.lifts) if (l.a !== c && inArea(A, l.a.x, l.a.y)) line(c, l.a, PAD.lodge * 0.5, 4);
  }
  for (const l of G.lifts) {
    const A = { kind: 'peak', node: l.b };
    for (const b of G.buildings) if (b.type !== 'parking' && b.node && (b.node === l.b || l.b.hub.includes(b.node)) && inArea(A, b.x, b.y)) line(l.b, b, (l.b.pad || 0) * 0.6, 8);
  }
  G.walkN = n;
}
// Pave (or, with on false, unpave) the cells inside a circle. Returns how many changed.
function paveAt(x, y, r, on) {
  let k = 0;
  const i0 = Math.max(0, ((x - r) / PCELL) | 0), i1 = Math.min(G.pgw - 1, ((x + r) / PCELL) | 0);
  const j0 = Math.max(0, ((y - r) / PCELL) | 0), j1 = Math.min(G.pgh - 1, ((y + r) / PCELL) | 0);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const cx = (i + 0.5) * PCELL, cy = (j + 0.5) * PCELL;
    if (Math.hypot(cx - x, cy - y) > r + PCELL * 0.35) continue;
    const ci = j * G.pgw + i;
    if (on) {
      if (G.paved[ci]) continue;
      if (!inZone(cx, cy)) continue;
      if (!canAfford(PAVE_COST)) return k ? k : -1;
      G.paved[ci] = 1; G.pavedN++; G.wear[ci] = 0; k++;
    } else if (G.paved[ci]) { G.paved[ci] = 0; G.pavedN--; k++; }
  }
  if (on && k > 0) { const box = paintForest(x, y, r + 4, 0); if (box) bakeTrees(box); }
  return k;
}
function drawPaths(c, px, map) {
  if (!G.paved || cam.z < 0.22) return;
  const v = G.view || { x0: 0, y0: 0, x1: G.world.W, y1: G.world.H };
  const i0 = Math.max(0, (v.x0 / PCELL | 0) - 1), i1 = Math.min(G.pgw - 1, (v.x1 / PCELL | 0) + 1);
  const j0 = Math.max(0, (v.y0 / PCELL | 0) - 1), j1 = Math.min(G.pgh - 1, (v.y1 / PCELL | 0) + 1);
  const W = G.walkway;
  if (G.pavedN || G.walkN) {
    c.fillStyle = map ? '#E6DCC8' : '#DCCFB4';
    c.beginPath();
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const ci = j * G.pgw + i; if (G.paved[ci] || (W && W[ci])) c.rect(i * PCELL - 1.5, j * PCELL - 1.5, PCELL + 3, PCELL + 3); }
    c.fill();
  }
  if (map || cam.z < 0.35) return;
  for (let band = 0; band < 3; band++) {
    c.fillStyle = 'rgba(124,106,85,' + [0.22, 0.36, 0.5][band] + ')';
    c.beginPath();
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const ci = j * G.pgw + i, wv = G.wear[ci];
      if (wv < 0.3 || G.paved[ci] || (W && W[ci]) || (wv < 0.8 ? 0 : wv < 1.6 ? 1 : 2) !== band) continue;
      const x = i * PCELL, y = j * PCELL, h = hash2(i, j, 5);
      for (let k = 0; k < 3; k++) { const fx = x + 3 + ((h * (k + 3) * 97) % 1) * 10, fy = y + 3 + ((h * (k + 7) * 61) % 1) * 10; c.rect(fx, fy, 1.8, 2.6); c.rect(fx + 2.6, fy + 1.4, 1.8, 2.6); }
    }
    c.fill();
  }
}
// Save files keep the paved grid and the footprints as run-length bytes.
function packU8(u8) { return packForest(u8); }
function unpackU8(str, len) {
  const s = atob(str), u8 = new Uint8Array(len);
  let p = 0;
  for (let i = 0; i + 1 < s.length && p < len; i += 2) { const n = s.charCodeAt(i), v = s.charCodeAt(i + 1); for (let k = 0; k < n && p < len; k++) u8[p++] = v; }
  return u8;
}
function wearBytes() {   // in steps of 0.2, so they pack small
  const u = new Uint8Array(G.wear.length);
  for (let i = 0; i < u.length; i++) u[i] = Math.min(240, Math.round(G.wear[i] * 5) * 16);
  return u;
}
