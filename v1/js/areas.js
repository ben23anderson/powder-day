'use strict';
// Areas: a close-up view for laying out a base area (round a lodge) or a peak area (round a lift's top station).
// The story of a base area: skiers arrive from everywhere and in every way (by car, staying the night, with a
// packed lunch, needing rentals), and it's where they all come together. Its weenie is the big lift: building
// slots wrap the plaza in a horseshoe that opens toward the main lift, so everything points up the mountain.
// In the close-up, everything else dims; empty slots show where to build, and every lift station, trail end
// and building in the area gets a big handle for precise moves.

const AREA_R = { base: 270, peak: 170 };
const SLOT = 13;                       // half-size of a building slot
function areaR(A) { return AREA_R[A.kind]; }
function inArea(A, x, y, pad) { return Math.hypot(x - A.node.x, y - A.node.y) <= areaR(A) + (pad || 0); }
function areaTitle(A) {
  if (A.kind === 'base') return G.lodges.length > 1 ? 'Base area ' + (G.lodges.findIndex((L) => L.node === A.node) + 1) : 'Base area';
  const l = G.lifts.find((x) => x.b === A.node || x.m === A.node);
  return l ? (l.m === A.node ? 'Mid-station of ' : 'Top of ') + l.name : 'Peak area';
}
// The weenie: the biggest lift leaving the area.
function mainLift(A) {
  let best = null;
  for (const l of G.lifts) {
    if (!(l.a === A.node || inArea(A, l.a.x, l.a.y)) || LIFT_TYPES[l.type].surface) continue;
    if (!best || l.spec.pph > best.spec.pph) best = l;
  }
  if (!best && A.kind === 'base') for (const l of G.lifts) if (inArea(A, l.a.x, l.a.y) && (!best || l.spec.pph > best.spec.pph)) best = l;
  return best;
}
function baseAreas() { return G.lodges.map((L) => ({ kind: 'base', node: L.node })); }

// ---------------------------------------------------------------- slots
// Building slots: two rings round the centre, leaving a wedge open toward the main lift.
// Parking slots: an outer ring on the far side. Slots that would sit on a lift, trail or pad are left out.
function slotFree(x, y, A, half) {
  const w = G.world;
  if (x < 30 || y < 30 || x > w.W - 30 || y > w.H - 30) return false;
  for (const n of G.nodes) if (n.pad && Math.hypot(n.x - x, n.y - y) < n.pad + half * 0.7) return false;
  for (const l of G.lifts) {
    if (segDist(x, y, l.a.x, l.a.y, (l.m || l.b).x, (l.m || l.b).y) < half + 12) return false;
    if (l.m && segDist(x, y, l.m.x, l.m.y, l.b.x, l.b.y) < half + 12) return false;
  }
  for (const t of G.trails) {
    const S = t.S, lim = t.w / 2 + half + 6;
    if (Math.abs(x - S.xs[S.n >> 1]) > t.len + 200 && Math.abs(y - S.ys[S.n >> 1]) > t.len + 200) continue;
    for (let i = 0; i < S.n; i += 2) if (Math.abs(S.xs[i] - x) < lim && Math.abs(S.ys[i] - y) < lim && Math.hypot(S.xs[i] - x, S.ys[i] - y) < lim) return false;
  }
  return true;
}
function areaSlots(A) {
  const c = A.node, ml = mainLift(A);
  let face = -Math.PI / 2;                                   // no lift yet: open uphill
  if (ml && Math.hypot(ml.a.x - c.x, ml.a.y - c.y) > 4) face = Math.atan2(ml.a.y - c.y, ml.a.x - c.x);
  else if (ml) face = Math.atan2(ml.uy, ml.ux);
  const out = [], open = A.kind === 'base' ? 0.62 : 0.5;    // half-width of the open wedge, radians
  const rings = A.kind === 'base' ? [[PAD.lodge + 48, 9], [PAD.lodge + 112, 13]] : [[(c.pad || PAD.lift) + 40, 7]];
  for (const [r, n] of rings) {
    for (let k = 0; k < n; k++) {
      const a = face + open + (2 * Math.PI - 2 * open) * (k + 0.5) / n;
      const x = c.x + Math.cos(a) * r, y = c.y + Math.sin(a) * r;
      if (slotFree(x, y, A, SLOT)) out.push({ x, y, park: false });
    }
  }
  if (A.kind === 'base') for (let k = -1; k <= 1; k++) {     // parking, out the back, away from the lift
    const a = face + Math.PI + k * 0.55, r = areaR(A) - 10, x = c.x + Math.cos(a) * r, y = c.y + Math.sin(a) * r;
    if (slotFree(x, y, A, 30)) out.push({ x, y, park: true });
  }
  for (const s of out) s.b = G.buildings.find((b) => Math.hypot(b.x - s.x, b.y - s.y) < 14) || null;
  return out;
}
function nearestFreeSlot(A, x, y, park, skip) {
  let best = null, bd = 44;
  for (const s of areaSlots(A)) { if (s.park !== park || (s.b && s.b !== skip)) continue; const d = Math.hypot(s.x - x, s.y - y); if (d < bd) { bd = d; best = s; } }
  return best;
}

// ---------------------------------------------------------------- entering and leaving
function enterArea(kind, node) {
  if (!node || node.gone) return;
  UI.area = { kind, node, cam: { x: cam.x, y: cam.y, z: cam.z }, pick: null };
  setTool('select'); UI.sel = null; follow(null); setLens(null);
  cam.x = node.x; cam.y = node.y;
  cam.z = clamp(Math.min(vw, vh) / (AREA_R[kind] * 2.5), fitZoom(), 2.4);
  if (isNarrow()) { cam.y += AREA_R[kind] * 0.35; setSide(false); }
  clampCam();
  renderArea(); renderSide(); renderHint();
}
function leaveArea() {
  const A = UI.area; if (!A) return;
  UI.area = null; UI.sel = null; UI.edit = null;
  cam.x = A.cam.x; cam.y = A.cam.y; cam.z = A.cam.z; clampCam();
  renderArea(); renderSide(); renderHint();
}
function renderArea() {
  const el = $('areaBar'); if (!el) return;
  const A = UI.area;
  if (!A || A.node.gone) { el.hidden = true; if (A && A.node.gone) UI.area = null; return; }
  const free = areaSlots(A).filter((s) => !s.b).length;
  el.hidden = false;
  el.innerHTML = '<div class="ab-row"><div><b>' + esc(areaTitle(A)) + '</b><span>' + (A.pick != null ? 'Pick a building for this slot in the panel.' : 'Tap an empty slot to build · drag any handle to move it · ' + free + ' slot' + (free === 1 ? '' : 's') + ' free') + '</span></div><button class="btn gold" data-area="done">Done</button></div>';
}

// ---------------------------------------------------------------- tapping in the close-up
function slotAt(A, x, y) {
  for (const [i, s] of areaSlots(A).entries()) if (Math.abs(s.x - x) < (s.park ? 34 : SLOT + 6) && Math.abs(s.y - y) < (s.park ? 22 : SLOT + 6)) return { i, s };
  return null;
}
// Returns true if the tap was used by the close-up.
function areaClick(x, y) {
  const A = UI.area; if (!A) return false;
  const hit = slotAt(A, x, y);
  if (hit && !hit.s.b) { A.pick = hit.i; UI.sel = null; renderSide(); renderArea(); setSide(true); return true; }
  if (A.pick != null) { A.pick = null; renderArea(); }
  return false;
}
function buildInSlot(type) {
  const A = UI.area; if (!A || A.pick == null) return;
  const s = areaSlots(A)[A.pick];
  if (!s || s.b) { A.pick = null; renderSide(); return; }
  if ((type === 'parking') !== s.park) return;
  const cost = BLD[type].cost;
  if (!inZone(s.x, s.y)) { toast(zoneMessage(), 'warn', 5000); return; }
  if (!canAfford(cost)) { notEnough(cost); return; }
  checkpoint('build a ' + BLD[type].name.toLowerCase());
  addBuilding(type, s.x, s.y);
  rebuildGraph();
  A.pick = null;
  renderSide(); renderArea(); updatePoints();
  toast('<b>' + BLD[type].name + ' built.</b>' + (G.meta.sandbox ? '' : ' −' + fmt(cost) + ' points.'));
}
// Move loose buildings in the area into free slots.
function tidyArea() {
  const A = UI.area; if (!A) return;
  const loose = G.buildings.filter((b) => inArea(A, b.x, b.y, 20) && !areaSlots(A).some((s) => s.b === b));
  if (!loose.length) { toast('Everything here is already in a slot.'); return; }
  checkpoint('tidy ' + areaTitle(A));
  let moved = 0;
  for (const b of loose) {
    const free = areaSlots(A).filter((s) => !s.b && s.park === (b.type === 'parking')).sort((p, q) => Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(q.x - b.x, q.y - b.y))[0];
    if (!free) continue;
    b.x = free.x; b.y = free.y; moved++;
  }
  if (!moved) { dropCheckpoint(); toast('No free slots left for the loose buildings.', 'warn'); return; }
  rebuildGraph(); renderSide(); renderArea();
  toast('Moved ' + moved + ' building' + (moved === 1 ? '' : 's') + ' into slots.');
}

// ---------------------------------------------------------------- handles in the close-up
function areaHandles() {
  const A = UI.area, out = [];
  for (const l of G.lifts) {
    if (inArea(A, l.a.x, l.a.y)) out.push({ x: l.a.x, y: l.a.y, i: 0, end: true, kind: 'lift', obj: l });
    if (inArea(A, l.b.x, l.b.y)) out.push({ x: l.b.x, y: l.b.y, i: 1, end: true, kind: 'lift', obj: l });
    if (l.m && inArea(A, l.m.x, l.m.y)) out.push({ x: l.m.x, y: l.m.y, i: 2, end: true, kind: 'lift', obj: l });
  }
  for (const t of G.trails) t.pts.forEach((p, i) => { if (inArea(A, p[0], p[1])) out.push({ x: p[0], y: p[1], i, end: i === 0 || i === t.pts.length - 1, kind: 'trail', obj: t }); });
  for (const b of G.buildings) if (inArea(A, b.x, b.y, 30)) out.push({ x: b.x, y: b.y, i: 0, end: true, kind: 'building', obj: b });
  for (const p of G.patrols) if (inArea(A, p.x, p.y)) out.push({ x: p.x, y: p.y, i: 0, end: true, kind: 'patrol', obj: p });
  const L = G.lodges.find((x) => x.node === A.node);
  if (L) out.push({ x: L.node.x, y: L.node.y, i: 0, end: true, kind: 'lodge', obj: L });
  return out;
}
// While dragging a building in the close-up, it snaps into the nearest free slot.
function areaSnapBuilding(e) {
  const A = UI.area; if (!A || e.kind !== 'building') return;
  const s = nearestFreeSlot(A, e.x, e.y, e.obj.type === 'parking', e.obj);
  if (s) { e.x = s.x; e.y = s.y; }
}
// Numbers shown while dragging a lift station.
function liftDragText(e) {
  const o = e.obj;
  if (e.i === 2) {
    const turn = Math.round(midTurn(o, e.x, e.y) * 180 / Math.PI), len = Math.hypot(e.x - o.a.x, e.y - o.a.y) + Math.hypot(o.b.x - e.x, o.b.y - e.y);
    const dh = (hAt(e.x, e.y) - o.a.h) * G.world.vert;
    return (turn < 3 ? 'Straight' : 'Turns ' + turn + '°') + ' · ' + (Math.abs(dh) < 30 ? 'level with the bottom' : fmt(Math.abs(dh)) + ' ft ' + (dh > 0 ? 'above' : 'below') + ' the bottom') + ' · ' + Math.max(1, Math.round(liftSpec(o.type, o.fast, len).ride / 60)) + ' min ride';
  }
  const A = e.i === 0 ? e : o.a, B = e.i === 0 ? o.b : e;
  const rise = (hAt(B.x, B.y) - hAt(A.x, A.y)) * G.world.vert, len = Math.hypot(B.x - A.x, B.y - A.y);
  return (o.type === 'gondola' && rise < 30 ? (rise > -30 ? 'Level' : fmt(-rise) + ' ft down') : fmt(rise) + ' ft up') + ' · ' + fmt(len * FT) + ' ft long · ' + Math.max(1, Math.round(liftSpec(o.type, o.fast, len).ride / 60)) + ' min ride';
}

// ---------------------------------------------------------------- drawing
function drawArea(c, px) {
  const A = UI.area; if (!A) return;
  const w = G.world, n = A.node, r = areaR(A);
  c.save();
  c.beginPath(); c.rect(0, 0, w.W, w.H); c.arc(n.x, n.y, r, 0, 6.2832, true);
  c.fillStyle = 'rgba(19,38,58,.42)'; c.fill();
  c.beginPath(); c.arc(n.x, n.y, r, 0, 6.2832);
  c.strokeStyle = '#E0A82E'; c.lineWidth = 2.5 * px; c.setLineDash([10 * px, 6 * px]); c.stroke(); c.setLineDash([]);
  const slots = areaSlots(A);
  slots.forEach((s, i) => {
    if (s.b) return;
    const hw = s.park ? 32 : SLOT, hh = s.park ? 20 : SLOT, on = A.pick === i;
    c.fillStyle = on ? 'rgba(242,193,78,.35)' : 'rgba(255,255,255,.55)'; c.fillRect(s.x - hw, s.y - hh, hw * 2, hh * 2);
    c.strokeStyle = on ? '#E0A82E' : '#8796A5'; c.lineWidth = (on ? 2.4 : 1.4) * px; c.setLineDash(on ? [] : [4 * px, 3 * px]);
    c.strokeRect(s.x - hw, s.y - hh, hw * 2, hh * 2); c.setLineDash([]);
    c.strokeStyle = on ? '#B07A10' : '#8796A5'; c.lineWidth = 1.6 * px;
    const k = Math.min(hw, hh) * 0.45; c.beginPath(); c.moveTo(s.x - k, s.y); c.lineTo(s.x + k, s.y); c.moveTo(s.x, s.y - k); c.lineTo(s.x, s.y + k); c.stroke();
    if (s.park && cam.z > 0.6) { c.fillStyle = '#5B6B78'; c.font = '600 ' + (9 * px) + 'px Inter, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('P', s.x, s.y + hh - 7 * px); }
  });
  c.restore();
}
// The main lift's flag: the thing every base area points toward.
function drawWeenies(c, px, map) {
  if (map) return;
  const areas = UI.area ? [UI.area] : baseAreas();
  for (const A of areas) {
    const l = mainLift(A); if (!l) continue;
    const x = l.a.x + 8, y = l.a.y - 4, s = Math.max(1, px * 0.9);
    c.strokeStyle = '#13263A'; c.lineWidth = 1.6 * s; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 22 * s); c.stroke();
    c.fillStyle = '#E0A82E'; c.beginPath(); c.moveTo(x, y - 22 * s); c.lineTo(x + 13 * s, y - 18 * s); c.lineTo(x, y - 14 * s); c.closePath(); c.fill();
  }
}

// ---------------------------------------------------------------- the panel
const AREA_TYPES = ['restaurant', 'market', 'picnic', 'hut', 'rental', 'school', 'apres', 'hotel', 'garage'];
function areaHTML() {
  const A = UI.area, slots = areaSlots(A), ml = mainLift(A);
  let h = '<div class="row"><span class="cap">' + (A.kind === 'base' ? 'BASE AREA' : 'PEAK AREA') + '</span><button class="plain" data-area="done" style="height:32px">Done</button></div>';
  h += '<div style="font-size:17px;font-weight:700">' + esc(areaTitle(A)) + '</div>';
  h += '<div class="sub">' + (A.kind === 'base' ? 'Where every skier arrives and comes together: from the car, the hotel or the rental line, all heading for the big lift.' : 'Where skiers step off and choose their way down. Keep it clear, with somewhere warm to stop.') + '</div>';
  if (A.pick != null && slots[A.pick] && !slots[A.pick].b) {
    const s = slots[A.pick], types = s.park ? ['parking'] : AREA_TYPES.filter((k) => A.kind === 'base' || BLD[k].kind === 'food' || k === 'garage');
    h += '<section class="tip"><div class="row"><b>Build in this ' + (s.park ? 'parking spot' : 'slot') + '</b><button class="linkbtn" data-area="unpick">Cancel</button></div><div class="chips">' + types.map((k) => chip('abuild', k, BLD[k].name + priceTag(BLD[k].cost), false)).join('') + '</div><div class="sub" id="areaNote">Tap one to build it here.</div></section>';
  }
  if (ml) {
    const w = waitOf(ml);
    h += '<section class="list"><div class="cap">THE MAIN LIFT · WHAT THE PLAZA FACES</div><button class="linkrow" data-sel="lift:' + ml.id + '"><div class="row"><span class="nm" style="font-weight:600">⚑ ' + esc(ml.name) + '</span><span>' + (w < 0.5 ? 'no wait' : Math.round(w) + ' min wait') + '</span></div><div class="sub">' + esc(ml.spec.label) + ' · ' + fmt(ml.spec.pph) + ' / hr</div></button></section>';
  } else if (A.kind === 'base') h += '<section class="tip">No lift leaves this area yet. The plaza opens uphill until one does: build the big lift from here and everything turns to face it.</section>';
  else h += '<section class="tip">Slots ring the station and stay clear of the trails heading down. Build a lift onward from here and the slots turn to face it.</section>';
  const here = G.buildings.filter((b) => inArea(A, b.x, b.y, 30));
  const loose = here.filter((b) => !slots.some((s) => s.b === b)).length, free = slots.filter((s) => !s.b).length;
  h += '<section class="list"><div class="cap">HERE · ' + here.length + ' BUILDING' + (here.length === 1 ? '' : 'S') + ' · ' + free + ' FREE SLOT' + (free === 1 ? '' : 'S') + '</div>';
  if (here.length) h += '<div class="chips">' + here.map((b) => '<button class="chip" data-sel-b="' + b.id + '">' + BLD[b.type].name + '</button>').join('') + '</div>';
  if (loose) h += '<button class="plain" data-area="tidy" style="height:34px">Tidy up: move ' + loose + ' loose building' + (loose === 1 ? '' : 's') + ' into slots</button>';
  h += '</section>';
  h += '<section class="list"><div class="cap">' + (A.kind === 'base' ? 'EVERY KIND OF SKIER' : 'WHAT SKIERS NEED UP HERE') + '</div>' + areaNeeds(A, here).map((x) => '<div class="goal' + (x.ok ? ' ok' : '') + '"><i>' + (x.ok ? '✓' : '') + '</i><div><div>' + x.t + '</div><div class="sub">' + x.sub + '</div></div></div>').join('') + '</section>';
  h += '<div class="sub">Walkways draw themselves between the lodge, buildings, lifts and nearby parking. Drag any handle to move a lift station, trail end or building; buildings snap into slots.</div>';
  return h;
}
function areaNeeds(A, here) {
  const has = (k) => here.some((b) => b.type === k), kind = (k) => here.some((b) => BLD[b.type].kind === k);
  const seats = here.reduce((a, b) => a + (BLD[b.type].kind === 'food' ? BLD[b.type].seats : 0), 0);
  if (A.kind === 'peak') return [
    { ok: kind('food'), t: 'Somewhere warm', sub: 'A warming hut or restaurant up top for a break.' },
    { ok: G.patrols.some((p) => Math.hypot(p.x - A.node.x, p.y - A.node.y) <= PATROL.radius[p.level - 1]), t: 'Patrol nearby', sub: 'Steep terrain up here needs patrol in reach.' }];
  const lots = G.buildings.filter((b) => b.type === 'parking' && b.node === A.node);
  return [
    { ok: lots.length > 0 || G.lodges.length === 1, t: 'Drivers', sub: fmt(LODGE_LOT + lots.length * BLD.parking.seats) + ' parking spaces here' + (lots.some((b) => lotFar(b) && !b.shuttle) ? ', with a long walk from a far lot' : '') + '.' },
    { ok: has('hotel'), t: 'Overnight guests', sub: 'A hotel: guests need no parking and pay each night.' },
    { ok: has('rental'), t: 'First-timers', sub: 'A rental shop, and a ski school' + (has('school') ? ' ✓' : '') + '.' },
    { ok: has('picnic'), t: 'Packed lunches', sub: 'Picnic tables: free seats that ease the lunch rush.' },
    { ok: has('restaurant') || has('market'), t: 'Foodies', sub: 'A restaurant or market · ' + seats + ' seats here now.' },
    { ok: has('apres'), t: 'The après crowd', sub: 'An après bar for the end of the day.' }];
}
