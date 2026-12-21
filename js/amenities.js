'use strict';
// Facilities, guest types, events and the resort's star rating.
// Facilities link to the nearest lift station, lodge or trail junction. Skiers get hungry and look for
// food nearby; at the end of the day many stop at an après bar; beginners can take a lesson at a ski school.

const BLD = {
  hut: { name: 'Warming hut', cost: 150, seats: 24, kind: 'food', roof: '#8A5A3C', body: '#B07A52', note: 'A quick hot chocolate. Small, cheap, put it up the mountain.' },
  restaurant: { name: 'Restaurant', cost: 450, seats: 70, kind: 'food', roof: '#C0612B', body: '#E39B5C', note: 'Lunch for a crowd. Put it where lifts meet.' },
  market: { name: 'Market', cost: 350, seats: 30, kind: 'food', roof: '#B23A2E', body: '#E8C07A', note: 'Grab-and-go food and snacks. Quick visits, so its seats turn over fast. Earns 0.9 a visit.' },
  picnic: { name: 'Picnic tables', cost: 80, seats: 40, kind: 'food', roof: '#6E4B2E', body: '#A9C47F', note: 'Free seats for skiers who brought a packed lunch. Cheap, and they ease the lunch rush, but they earn nothing.' },
  hotel: { name: 'Hotel', cost: 1200, seats: 120, kind: 'hotel', roof: '#4E3A6E', body: '#C9B8DE', note: 'Guests stay the night: they need no parking, and each one pays 3 points a night. Build it in a base area.' },
  apres: { name: 'Après bar', cost: 500, seats: 70, kind: 'apres', roof: '#6B3FA0', body: '#9C77C9', note: 'Skiers stop in at the end of the day, and every visit earns points. Build it near a lodge.' },
  school: { name: 'Ski school', cost: 400, seats: 30, kind: 'school', roof: '#1F6FD1', body: '#7FAEE8', note: 'Beginners take a lesson and many come out ready for blue runs. First-timers learn twice as fast. Families love it, and lessons earn 2 points each. Build it near a lodge.' },
  rental: { name: 'Rental shop', cost: 300, seats: 25, kind: 'rental', roof: '#2E8B57', body: '#8CC9A4', note: 'First-timers rent skis here in minutes, and each rental earns 1.5 points. Without one they queue in the lodge. Build it near a lodge.' },
  parking: { name: 'Parking lot', cost: 200, seats: 500, kind: 'parking', roof: '#7E8995', body: '#9AA3AD', note: 'Holds cars for 500 skiers. Lots fill from the closest to a lodge outward; when every lot is full, skiers are turned away. Far lots need a shuttle bus.' },
  garage: { name: 'Snowcat garage', cost: 350, seats: 0, kind: 'garage', roof: '#4A5563', body: '#8E99A6', note: 'Holds two more snowcats, so more trails get groomed each night.' }
};
const INSIDE = 5;                         // skier state: in a building
const LINK_R = 170;                       // how far a building can be from the network
const GUEST = {
  regular: { name: 'Regulars' },
  park: { name: 'Park riders' },
  family: { name: 'Families' },
  powder: { name: 'Powderhounds' },
  racer: { name: 'Racers' }
};
const EVENT = {
  race: { name: 'Race day', cost: 300, share: 0.25 },
  festival: { name: 'Festival', cost: 250, mult: 1.2 },
  bigair: { name: 'Big Air contest', cost: 300, mult: 1.25, needs: 'jumpL', park: 2.5 },
  pipecomp: { name: 'Halfpipe contest', cost: 300, mult: 1.2, needs: 'pipe', park: 2.2 }
};
const RACER_NAMES = ['M. Shiffrin-ish', 'Lindsey V.', 'Bode M.', 'Hermann the Herminator', 'Picabo S.', 'A. Tomba', 'Franz K.', 'Mikaela Jr.'];

// ---------------------------------------------------------------- buildings
function addBuilding(type, x, y, id) {
  const b = { id: id || G.nextId++, type, x, y, inside: 0, served: 0, node: null };
  G.buildings.push(b);
  const box = paintForest(x, y, 26, 0);
  if (box && typeof bakeTrees === 'function') bakeTrees(box);
  return b;
}
function removeBuilding(b) {
  G.buildings.splice(G.buildings.indexOf(b), 1);
  b.gone = true;
  for (const s of G.skiers) if (s.bld === b) s.dead = true;
}
function nearestNodeTo(x, y, r) {
  let best = null, bd = r;
  for (const n of G.nodes) { const d = Math.hypot(n.x - x, n.y - y); if (d < bd) { bd = d; best = n; } }
  return best;
}
// Called from rebuildGraph: which nodes can reach which facilities.
function linkBuildings() {
  for (const n of G.nodes) { n.food = []; n.apres = []; n.school = []; n.rental = []; }
  for (const b of G.buildings) {
    if (b.type === 'parking') { linkLot(b); continue; }
    b.node = nearestNodeTo(b.x, b.y, LINK_R);
    if (!b.node) continue;
    const list = BLD[b.type].kind;
    for (const n of [b.node, ...b.node.hub]) if (n[list] && !n[list].includes(b)) n[list].push(b);
  }
}
function seats(b) { return BLD[b.type].seats * (b.type === 'apres' && eventToday('festival') ? 2 : 1); }
function freeIn(list) { for (const b of list) if (b.inside < seats(b)) return b; return null; }
function goInside(s, b, minutes) {
  s.st = WALK; s.to = { x: b.x + (Math.random() - 0.5) * 20, y: b.y + 10 + Math.random() * 8, isB: b, gone: false }; s.pend = null;
  s.bld = b; s.stay = minutes * 60;
  b.inside++;                                     // seat held from the moment they head over
}
function enterBuilding(s) {
  const b = s.bld;
  if (!b || b.gone) { s.dead = true; return; }
  s.st = INSIDE; s.t = s.stay;
  b.served++;
  if (SPEND[b.type]) earn(SPEND[b.type], BLD[b.type].kind);
  if (b.type === 'apres') { G.stat.apres = (G.stat.apres || 0) + 1; moodHit(s, 0.1); thought(s, 'apres'); }
  if (BLD[b.type].kind === 'food') { s.need = 0; G.stat.fed = (G.stat.fed || 0) + 1; moodHit(s, 0.12); if (Math.random() < 0.5) thought(s, 'food'); }
}
function leaveBuilding(s) {
  if (s.lodgeRent) { s.lodgeRent = false; s.st = WALK; s.to = s.node; s.pend = null; if (!s.node || s.node.gone) s.dead = true; else lessonStart(s, s.node); return; }   // rented skis in the lodge
  const b = s.bld;
  if (b) b.inside = Math.max(0, b.inside - 1);
  s.bld = null;
  if (!b || b.gone || b.type === 'apres' || !b.node || b.node.gone) { s.dead = true; return; }   // après is the last stop of the day
  if (b.type === 'school') moodHit(s, 0.15);
  if (b.type === 'school' && s.first) { s.lessoned = true; s.learn = (s.learn || 0) + 0.35; thought(s, 'lesson'); }
  else if (b.type === 'school' && Math.random() < 0.6 && s.lv === 0) { s.lv = 1; G.stat.grads = (G.stat.grads || 0) + 1; thought(s, 'grad'); }
  else if (b.type === 'school') thought(s, 'lesson');
  s.st = WALK; s.to = b.node; s.pend = null;
  if (b.type === 'rental') lessonStart(s, b.node);
}
// Called from decide() before a skier picks a run. Returns true if they went for food or a drink instead.
function needsBreak(s, n) {
  if (s.need >= 1 && n.food && n.food.length) {
    const b = freeIn(n.food);
    if (b) { goInside(s, b, b.type === 'market' ? 8 + Math.random() * 8 : 15 + Math.random() * 15); return true; }
    if (!s.noSeat) { s.noSeat = true; G.stat.noseat = (G.stat.noseat || 0) + 1; moodHit(s, -0.06); thought(s, 'noseat'); }   // every seat taken: try somewhere else
  }
  if (s.need >= 1.4 && !s.unmet) {
    s.unmet = true; G.stat.hungry = (G.stat.hungry || 0) + 1; moodHit(s, -0.25); thought(s, 'hungry');
    s.energy = Math.min(s.energy, 1);             // cold and hungry: one more run, then home
  }
  return false;
}
function apresStop(s, n) {
  if (s.apresDone || G.clock < 13.5 * 3600 || !n.apres || !n.apres.length) return false;
  s.apresDone = true;
  if (Math.random() > (eventToday('festival') ? 0.85 : 0.55)) return false;
  const b = freeIn(n.apres);
  if (!b) return false;
  goInside(s, b, 30 + Math.random() * 40);
  return true;
}
function lessonStart(s, n) {
  if (s.lv !== 0 || !n.school || !n.school.length || Math.random() > (s.first ? 0.9 : s.kind === 'family' ? 0.75 : 0.45)) return false;
  if (!s.first && G.clock >= 11 * 3600) return false;
  const b = freeIn(n.school);
  if (!b) return false;
  goInside(s, b, 60 + Math.random() * 40);
  return true;
}

// ---------------------------------------------------------------- events
function eventToday(kind) { const e = G.meta.event; return !!(e && e.day === G.meta.day && (!kind || e.kind === kind)); }
function eventTomorrow() { const e = G.meta.event; return e && e.day === G.meta.day + 1 ? e : null; }
function raceTrail() { const e = G.meta.event; return e && e.kind === 'race' && e.day === G.meta.day ? G.trails.find((t) => t.id === e.trail) || null : null; }
function scheduleEvent(kind, targetId) {
  const E = EVENT[kind];
  if (eventToday() || eventTomorrow()) { toast('One event at a time. Cancel tomorrow’s event first.', 'warn'); return false; }
  const sc = scnActive();
  if (sc && sc.k === 'race' && !sc.over && G.meta.day + 1 === sc.end) { toast('The World Cup is tomorrow, so the event calendar is full.', 'warn'); return false; }
  if (!canAfford(E.cost)) { notEnough(E.cost); return false; }
  if (!G.meta.sandbox) G.meta.earned -= E.cost;
  G.meta.event = { kind, day: G.meta.day + 1, trail: kind === 'race' || E.needs ? targetId : null, lodge: kind === 'festival' ? targetId : null, cost: G.meta.sandbox ? 0 : E.cost };
  G.dirty = true;
  return true;
}
function cancelEvent() {
  const e = eventTomorrow(); if (!e) return;
  G.meta.earned += e.cost || 0; G.meta.event = null; G.dirty = true;
}
// End-of-day wrap for an event; returns a sentence for the recap.
function finishEvent() {
  const e = G.meta.event;
  if (!e || e.day !== G.meta.day) { if (e && e.day < G.meta.day) G.meta.event = null; return ''; }
  G.meta.event = null;
  if (e.kind === 'race') {
    const n = G.stat.racers || 0, bonus = 200 + n * 3;
    G.meta.earned += bonus;
    return n ? (e.cup ? ' The World Cup: ' : ' Race day: ') + n + ' racers, won by ' + RACER_NAMES[Math.random() * RACER_NAMES.length | 0] + ' (+' + bonus + ' points).' : ' The race had no racers: nobody could reach the course.';
  }
  if (EVENT[e.kind].needs) {
    const t = G.trails.find((x) => x.id === e.trail), riders = Math.round((G.stat.visitors || 0) * (G.cap.extras ? G.cap.extras.park || 0 : 0) / (1 + (G.cap.extras ? G.cap.extras.park || 0 : 0)));
    const bonus = 180 + riders * 2;
    G.meta.earned += bonus;
    return ' The ' + EVENT[e.kind].name.toLowerCase() + (t ? ' on ' + t.name : '') + ' drew about ' + riders + ' park riders, won by ' + RACER_NAMES[Math.random() * RACER_NAMES.length | 0] + ' (+' + bonus + ' points).';
  }
  const bonus = 150 + (G.stat.apres || 0);
  G.meta.earned += bonus;
  return ' The festival brought a crowd (+' + bonus + ' points).';
}

// ---------------------------------------------------------------- guest mix and star rating
// Extra groups on top of the usual beginners / intermediates / experts, as shares of the usual crowd.
function guestShares() {
  const c = G.cap, served = c.served || 0;
  const has = (k) => G.buildings.some((b) => b.node && BLD[b.type].kind === k);
  const food = (G.stat.fed || 0) + (G.stat.hungry || 0), fedRatio = food ? (G.stat.fed || 0) / food : 1;
  c.foodRatio = fedRatio;
  let offPiste = 0, T = 0;
  for (const t of G.trails) if (t.open) { const k = t.len * t.lanes; T += k; if (t.surface !== 'g' && t.level >= 2) offPiste += k; }
  const powder = wxMeta().powder;
  return {
    park: served ? (c.parkShare || 0) * (eventToday('bigair') ? EVENT.bigair.park : eventToday('pipecomp') ? EVENT.pipecomp.park : 1) : 0,
    family: served && c.lvServed && c.lvServed[0] ? (has('school') ? 0.05 : 0) + (has('food') && fedRatio > 0.7 ? 0.04 : 0) + ((c.lvFit && c.lvFit[0] >= 0.8) ? 0.03 : 0) : 0,
    powder: served && c.lvServed && c.lvServed[2] ? 0.25 * powder * Math.min(1, T ? offPiste / T / 0.15 : 0) : 0,
    racer: served && raceTrail() && raceTrail().open ? (G.meta.event.cup ? 0.6 : EVENT.race.share) : 0
  };
}
function starsHTML(v, size, dark) {
  const off = dark ? 'rgba(255,255,255,.22)' : '#C7D0D8';
  let h = '';
  for (let i = 1; i <= 5; i++) h += v >= i ? '<span style="color:#E0A82E">★</span>' : v >= i - 0.5 ? '<span class="half' + (dark ? ' dk' : '') + '">★</span>' : '<span style="color:' + off + '">★</span>';
  return '<span class="stars" style="font-size:' + (size || 16) + 'px" aria-label="' + v + ' out of 5 stars">' + h + '</span>';
}

// ---------------------------------------------------------------- drawing
function drawBuildings(c, px, map, sel) {
  for (const b of G.buildings) {
    if (b.type === 'parking') { if (!b.node && !map) { c.fillStyle = '#D93A2B'; c.beginPath(); c.arc(b.x + 32, b.y - 20, 4, 0, 6.2832); c.fill(); } continue; }   // drawn with drawLots
    const s = b.type === 'hut' || b.type === 'picnic' ? 9 : b.type === 'hotel' ? 18 : 13;
    if (b === sel) { c.strokeStyle = '#F2C14E'; c.lineWidth = 4 * px; c.strokeRect(b.x - s - 4, b.y - s - 6, s * 2 + 8, s * 2 + 6); }
    drawBuildingAt(c, b.type, b.x, b.y);
    if (!b.node && !map) { c.fillStyle = '#D93A2B'; c.beginPath(); c.arc(b.x + s, b.y - s, 4, 0, 6.2832); c.fill(); }
  }
}
function drawBuildingAt(c, type, x, y) {
  if (type === 'parking') { drawLotAt(c, x, y, 0, false); return; }
  if (type === 'picnic') {                        // a few tables on a snowy deck
    c.fillStyle = '#E9E1D0'; c.fillRect(x - 12, y - 9, 24, 18);
    c.fillStyle = '#7A5230'; for (const [dx, dy] of [[-6, -4], [6, -4], [0, 5]]) { c.fillRect(x + dx - 4, y + dy - 1.5, 8, 3); c.fillRect(x + dx - 4, y + dy - 4, 8, 1.2); c.fillRect(x + dx - 4, y + dy + 2.8, 8, 1.2); }
    return;
  }
  if (type === 'hotel') {
    const B = BLD.hotel;
    c.fillStyle = B.body; c.fillRect(x - 16, y - 18, 32, 28);
    c.fillStyle = B.roof; c.fillRect(x - 18, y - 22, 36, 5);
    c.fillStyle = '#F7EFD9'; for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) c.fillRect(x - 12 + k * 7, y - 14 + r * 7, 3.5, 3.5);
    return;
  }
  {
    const B = BLD[type], s = type === 'hut' ? 9 : 13, b = { type };
    c.fillStyle = B.body; c.fillRect(x - s, y - s * 0.3, s * 2, s * 1.1);
    c.fillStyle = B.roof; c.beginPath(); c.moveTo(x - s - 3, y - s * 0.25); c.lineTo(x, y - s - 2); c.lineTo(x + s + 3, y - s * 0.25); c.closePath(); c.fill();
    if (b.type === 'school') { c.strokeStyle = '#13263A'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x + s - 2, y - s * 0.3); c.lineTo(x + s - 2, y - s - 8); c.stroke(); c.fillStyle = '#D93A2B'; c.fillRect(x + s - 2, y - s - 8, 6, 4); }
    if (b.type === 'apres') { c.fillStyle = '#F2C14E'; c.beginPath(); c.arc(x, y + s * 0.25, 2.6, 0, 6.2832); c.fill(); }
  }
}
function drawRaceGates(c, px) {
  const t = raceTrail(); if (!t) return;
  const S = t.S;
  for (let i = 6, k = 0; i < S.n - 4; i += 6, k++) {
    const side = k % 2 ? 1 : -1, x = S.xs[i] + S.nx[i] * side * t.w * 0.35, y = S.ys[i] + S.ny[i] * side * t.w * 0.35;
    c.fillStyle = k % 2 ? '#D93A2B' : '#1F6FD1'; c.fillRect(x - 2, y - 5, 4, 6);
  }
}
function markRace() { const rt = raceTrail(); for (const t of G.trails) t.race = t === rt; }
