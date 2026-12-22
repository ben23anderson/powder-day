'use strict';
// Mountain operations: avalanche control after storms, weekly season pass sales,
// and singles lines that fill empty chair seats.

// ---------------------------------------------------------------- avalanche control
// After a night of new snow, steep ungroomed terrain stays roped off until a patrol hut
// whose circle reaches it has done its control work. Each hut clears one trail at a time.
const AVY_TIME = 5400;                       // game seconds for a basic hut to clear a trail
const AVY_SPEED = [1, 1.5, 2.2];             // by patrol level
function avyTerrain(t) { return !t.cat && t.surface !== 'g' && (t.level >= 2 || (t.an && t.an.max_pitch >= 30)); }
function morningAvalanche() {
  for (const t of G.trails) { t.avy = 0; t.avyP = 0; t.avyFirst = false; }
  if (G.meta.sandbox || wxMeta().powder < 0.3) return 0;
  let n = 0;
  for (const t of G.trails) if (avyTerrain(t)) { t.avy = 1; t.avyP = 0; n++; }
  return n;
}
function avyHut(t) {   // the patrol hut best placed to work on this trail
  let best = null, bd = Infinity;
  for (const p of G.patrols) {
    const R = PATROL.radius[p.level - 1], S = t.S;
    let inside = false;
    for (let i = 0; i < S.n; i += 4) if (Math.hypot(S.xs[i] - p.x, S.ys[i] - p.y) <= R) { inside = true; break; }
    if (!inside) continue;
    const d = Math.hypot(S.xs[0] - p.x, S.ys[0] - p.y) / AVY_SPEED[p.level - 1];
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}
const booms = [];
function stepAvalanche(dt) {
  if (!G.trails.some((t) => t.avy)) return;
  if (G.clock < OPEN - 1800) return;
  const busy = new Set();
  // each hut works on its first-priority trail, then the nearest one it can reach
  const todo = G.trails.filter((t) => t.avy).sort((a, b) => (b.avyFirst ? 1 : 0) - (a.avyFirst ? 1 : 0) || (b.avyP || 0) - (a.avyP || 0));
  let opened = false;
  for (const t of todo) {
    const p = avyHut(t);
    if (!p || busy.has(p)) { t.avyHut = p ? 'waiting' : 'none'; continue; }
    busy.add(p); t.avyHut = 'working';
    t.avyP = (t.avyP || 0) + dt * AVY_SPEED[p.level - 1] / AVY_TIME;
    if (t.avyP >= 1) {
      t.avy = 0; t.avyP = 1; opened = true;
      booms.push({ x: t.S.xs[0], y: t.S.ys[0], t0: performance.now() });
      let said = 0;
      for (const s of G.skiers) if (s.kind === 'powder' && !s.dead) { moodHit(s, 0.15); if (said++ < 4) thought(s, 'rope', t.name); }
      G.stat.ropes = (G.stat.ropes || 0) + 1;
      if (typeof toast === 'function') toast('<b>Rope drop on ' + esc(t.name) + '!</b> Patrol finished avalanche control and the powderhounds are off.', 'gold', 4500);
    }
  }
  if (opened) applyClosures();
}
function drawAvalanche(c, px, map) {
  if (map) return;
  const now = performance.now();
  c.save();
  for (const t of G.trails) {
    if (!t.avy) continue;
    const S = t.S, i = Math.min(S.n - 1, 2), x = S.xs[i], y = S.ys[i], nx = S.nx[i], ny = S.ny[i], hw = t.w / 2 + 6 * px;
    c.strokeStyle = '#D93A2B'; c.lineWidth = 2.5 * px; c.setLineDash([4 * px, 3 * px]);
    c.beginPath(); c.moveTo(x - nx * hw, y - ny * hw); c.lineTo(x + nx * hw, y + ny * hw); c.stroke(); c.setLineDash([]);
    // powderhounds waiting at the rope
    const n = G.clock >= OPEN ? Math.round(3 + 7 * wxMeta().powder) : 0;
    c.fillStyle = '#111';
    for (let k = 0; k < n; k++) { const a = k * 2.4 + t.id, r = 8 + (k % 3) * 5; c.beginPath(); c.arc(S.xs[0] + Math.cos(a) * r - S.nx[0] * 4, S.ys[0] + Math.sin(a) * r * 0.6 - 10, Math.max(2.5, 1.5 * px), 0, 6.2832); c.fill(); }
    if (cam.z > 0.4) {
      const txt = t.avyHut === 'none' ? 'Closed: no patrol in reach' : 'Avalanche control ' + Math.round((t.avyP || 0) * 100) + '%';
      const fs = 10.5 * px; c.font = '600 ' + fs + 'px Inter, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      const j = Math.floor(S.n * 0.3), lx = S.xs[j] + S.nx[j] * (t.w / 2 + 8 * px), ly = S.ys[j] + S.ny[j] * (t.w / 2 + 8 * px);   // down the run, so shared starts don't stack labels
      c.textAlign = S.nx[j] >= 0 ? 'left' : 'right';
      const tw = c.measureText(txt).width, bx = c.textAlign === 'left' ? lx : lx - tw - 12 * px;
      c.fillStyle = 'rgba(217,58,43,.92)'; c.fillRect(bx, ly - 8 * px, tw + 12 * px, 16 * px);
      c.fillStyle = '#fff'; c.fillText(txt, c.textAlign === 'left' ? lx + 6 * px : lx - 6 * px, ly + 0.5 * px);
    }
  }
  for (let i = booms.length - 1; i >= 0; i--) {
    const b = booms[i], f = (now - b.t0) / 900;
    if (f >= 1) { booms.splice(i, 1); continue; }
    c.globalAlpha = 1 - f; c.strokeStyle = '#E3A21A'; c.lineWidth = 3 * px;
    c.beginPath(); c.arc(b.x, b.y, 10 + f * 60, 0, 6.2832); c.stroke();
    c.fillStyle = 'rgba(255,255,255,.8)'; c.beginPath(); c.arc(b.x, b.y, 6 + f * 30, 0, 6.2832); c.fill();
  }
  c.restore();
}

// ---------------------------------------------------------------- season passes
// Once a week you can sell passes: points now, and pass holders who ride free all week,
// still buy food and drinks, and pile in on powder days.
const PASS_DAYS = 7, PASS_SHARE = 0.08;
const PASS_DEALS = [{ k: 'small', per: 60, price: 6, name: 'A few' }, { k: 'big', per: 150, price: 5, name: 'Lots' }];
function passActive() { const p = G.meta.pass; return p && G.meta.day <= p.until ? p : null; }
function passCanSell() { return !G.meta.sandbox && !passActive() && G.meta.best_day > 0; }
function passOffer(deal) { const n = Math.round(deal.per * Math.max(1, bestStars()) / 10) * 10; return { n, pts: n * deal.price }; }
function sellPasses(k) {
  const deal = PASS_DEALS.find((d) => d.k === k); if (!deal || !passCanSell()) return;
  const o = passOffer(deal);
  G.meta.pass = { n: o.n, until: G.meta.day + PASS_DAYS - 1, sold: G.meta.day };
  G.meta.earned += o.pts;
  G.dirty = true;
  toast('<b>' + fmt(o.n) + ' season passes sold.</b> +' + fmt(o.pts) + ' points now. Pass holders ride free through day ' + G.meta.pass.until + ' and come out in force on powder days.', 'gold', 6000);
}
function passCrowd() {   // extra skiers on the mountain at once from pass holders
  const p = passActive(); if (!p) return 0;
  return p.n * PASS_SHARE * today().mult * (1 + 1.2 * wxMeta().powder);
}
function passHTML() {
  if (G.meta.sandbox) return '';
  const p = passActive();
  let h = '<section class="tip"><div class="row"><b>Season passes</b>' + (p ? '<span class="sub">through day ' + p.until + '</span>' : '') + '</div>';
  if (p) h += '<div class="sub">' + fmt(p.n) + ' pass holders ride free and spend on food and drinks. About ' + fmt(passCrowd()) + ' of them are adding to today’s crowd.</div>';
  else if (!passCanSell()) h += '<div class="sub">Open the resort for a day, then sell passes for the week ahead.</div>';
  else {
    h += '<div class="sub">Sell passes for the next ' + PASS_DAYS + ' days: points now, but pass holders don’t pay per ride and crowd in on powder days.</div><div class="chips" style="margin-top:6px">';
    for (const d of PASS_DEALS) { const o = passOffer(d); h += '<button class="chip" data-pass="' + d.k + '">' + fmt(o.n) + ' passes <span class="cost">+' + fmt(o.pts) + '</span></button>'; }
    h += '</div>';
  }
  return h + '</section>';
}

// ---------------------------------------------------------------- singles lines
// Groups leave seats empty on bigger chairs. A singles line fills them with solo skiers.
function canSingles(l) { return l.type !== 'tram' && !LIFT_TYPES[l.type].surface; }
function seatFill(l) {
  if (!canSingles(l)) return 1;
  if (l.singles) return 0.97;
  const s = l.spec.seats;
  return s <= 2 ? 0.93 : s <= 4 ? 0.84 : s <= 6 ? 0.78 : 0.74;
}
function boardCount(l, queued) {
  const seats = l.spec.seats, f = seatFill(l);
  if (f >= 1 || queued < seats) return Math.min(seats, queued);
  const want = seats * f, k = Math.floor(want) + (Math.random() < want % 1 ? 1 : 0);
  return Math.min(seats, queued, Math.max(1, k));
}
const SINGLES_RUN = 3;   // an extra lift attendant, per day
function avyNote() {
  const n = G.trails.filter((t) => t.avy).length;
  return n ? '<div class="sub"><b style="color:#B02A1D">' + n + ' steep run' + (n === 1 ? ' is' : 's are') + ' closed for avalanche control.</b> Patrol huts clear them one at a time.</div>' : '';
}

// ---------------------------------------------------------------- lift breakdowns
// Now and then a lift stops for a mechanical fault, more often as it ages. The line breaks up and riders
// sit on the chairs until it's fixed. If that takes too long, patrol lowers them by rope (an evacuation).
// A backup motor (auxiliary drive) brings riders in slowly instead; an overhaul makes an old lift like new.
const BREAK_RATE = 0.006;                    // stops per running hour for a brand-new lift
const EVAC_AFTER = 20 * 60;                  // game seconds stuck before patrol starts lowering riders
function liftAge(l) { return Math.max(0, G.meta.day - (l.built || G.meta.day)); }
function breakChance(l) { return BREAK_RATE * (1 + liftAge(l) / 12) * (LIFT_TYPES[l.type].surface ? 0.5 : 1); }   // per running hour
function backupCost(l) { return Math.max(60, Math.round(liftCost(l.type, l.fast) * 0.2 / 10) * 10); }
function overhaulCost(l) { return Math.max(50, Math.round(liftCost(l.type, l.fast) * 0.25 / 10) * 10); }
function canBackup(l) { return !LIFT_TYPES[l.type].surface; }
function dayStopOdds(l) { return 1 - Math.exp(-breakChance(l) * 7.5); }
function liftRiders(l) { let n = 0; for (const s of G.skiers) if (s.lift === l && s.st === RIDE) n++; return n; }
function patrolNearLift(l) { return G.patrols.some((p) => segDist(p.x, p.y, l.a.x, l.a.y, l.b.x, l.b.y) <= PATROL.radius[p.level - 1]); }
function stepBreakdowns(dt) {
  if (G.meta.sandbox) return;
  const running = G.clock >= OPEN && G.clock < closeTime();
  for (const l of G.lifts) {
    const B = l.broken;
    if (!B) {
      if (running && !l.closed && l.open && (l.queue.length || l.rides) && Math.random() < breakChance(l) * dt / 3600) breakLift(l);
      continue;
    }
    if (G.clock >= B.fix) { fixLift(l); continue; }
    if (!l.backup && G.clock - B.t0 >= EVAC_AFTER) {           // patrol lowers riders one chair at a time
      B.acc = (B.acc || 0) + dt / (patrolNearLift(l) ? 25 : 70);
      while (B.acc >= 1) {
        B.acc -= 1;
        const s = G.skiers.find((k) => k.lift === l && k.st === RIDE);
        if (!s) { B.acc = 0; break; }
        evacuate(s, l); B.n = (B.n || 0) + 1;
      }
    }
  }
}
function breakLift(l) {
  const age = liftAge(l);
  l.broken = { t0: G.clock, fix: G.clock + (20 + Math.random() * 40) * 60 * (l.backup ? 0.6 : 1) * (1 + age / 40), n: 0, acc: 0 };
  G.stat.stops = (G.stat.stops || 0) + 1;
  applyClosures();
  const riders = liftRiders(l);
  if (typeof toast === 'function') toast('<b>' + esc(l.name) + ' has stopped.</b> A mechanical fault' + (age > 15 ? ' on an aging lift' : '') + '. ' +
    (riders ? riders + ' rider' + (riders === 1 ? ' is' : 's are') + ' stuck on the line. ' : '') +
    (l.backup ? 'Its backup motor is bringing riders in slowly.' : canBackup(l) ? 'If it isn’t fixed in 20 minutes, patrol lowers riders by rope.' : '') +
    ' <button class="toast-btn" data-act="show-lift" data-id="' + l.id + '">Show</button>', 'warn', 7000);
}
function fixLift(l) {
  const n = l.broken ? l.broken.n : 0;
  l.broken = null;
  applyClosures();
  if (typeof toast === 'function') toast('<b>' + esc(l.name) + ' is running again.</b>' + (n ? ' Patrol lowered ' + n + ' rider' + (n === 1 ? '' : 's') + ' by rope.' : ''), '', 4000);
}
function evacuate(s, l) {
  const down = l.m && Math.hypot(l.m.x - s.x, l.m.y - s.y) < Math.hypot(l.a.x - s.x, l.a.y - s.y) ? l.m : l.a;   // lowered to the snow, then down to the nearest station
  s.st = WALK; s.lift = null; s.leg = null; s.pend = null; s.to = down;
  moodHit(s, -0.3); thought(s, 'evac', l.name);
  G.stat.evac = (G.stat.evac || 0) + 1;
}
// Riders on a stopped lift: frozen in place, or crawling in on the backup motor.
function rideRate(l) { return !l.broken ? 1 : l.backup ? 0.3 : 0; }
function stuckRider(s, l, dt) {
  s.stuck = (s.stuck || 0) + dt;
  moodHit(s, -dt / 3600 * 0.5);
  if (!s.stuckSaid && s.stuck > 240) { s.stuckSaid = true; thought(s, 'stopped', l.name); }
}
function drawBreakdowns(c, px, map) {
  if (map) return;
  const now = performance.now();
  for (const l of G.lifts) {
    if (!l.broken) continue;
    c.save();
    c.strokeStyle = 'rgba(217,58,43,' + (0.55 + 0.35 * Math.sin(now / 250)).toFixed(2) + ')'; c.lineWidth = Math.max(6, 4 * px); c.setLineDash([8 * px, 6 * px]);
    c.beginPath(); liftLine(c, l); c.stroke(); c.setLineDash([]);
    const p = liftPos(l, l.len * 0.5), r = Math.max(9, 8 * px);
    c.fillStyle = '#D93A2B'; c.beginPath(); c.arc(p.x, p.y, r, 0, 6.2832); c.fill();
    c.strokeStyle = '#fff'; c.lineWidth = Math.max(2, 1.6 * px); c.beginPath(); c.moveTo(p.x - r * 0.45, p.y - r * 0.45); c.lineTo(p.x + r * 0.45, p.y + r * 0.45); c.moveTo(p.x + r * 0.45, p.y - r * 0.45); c.lineTo(p.x - r * 0.45, p.y + r * 0.45); c.stroke();
    c.restore();
  }
}
function reliabilityHTML(o) {
  if (G.meta.sandbox) return '';
  const age = liftAge(o), odds = Math.round(dayStopOdds(o) * 100);
  let h = '<div><div class="cap" style="margin-bottom:6px">RELIABILITY</div>';
  if (o.broken) h += '<div class="tip" style="border-left:3px solid #D93A2B"><b style="color:#B02A1D">Stopped.</b> Repairs should be done by ' + clockFmt(o.broken.fix) + '. ' + liftRiders(o) + ' on the line' + (o.broken.n ? ', ' + o.broken.n + ' lowered by rope so far' : '') + '.</div>';
  h += '<div class="sub">' + (age ? age + ' day' + (age === 1 ? '' : 's') + ' old' : 'Brand new') + ' · about a <b>' + odds + '%</b> chance of stopping on a given day. Older lifts stop more, and repairs take longer.</div>';
  const chips = [];
  if (canBackup(o)) chips.push(o.backup ? '<span class="pill ok">Backup motor ✓</span>' : '<button class="chip" data-act="backup">Backup motor' + priceTag(backupCost(o)) + '</button>');
  if (age >= 3) chips.push('<button class="chip" data-act="overhaul">Overhaul' + priceTag(overhaulCost(o)) + '</button>');
  if (chips.length) h += '<div class="chips" style="margin-top:6px">' + chips.join('') + '</div>';
  h += '<div class="sub" style="margin-top:6px">' + (canBackup(o) ? (o.backup ? 'If it stops, the backup motor brings riders in slowly: no rope evacuations, and repairs go faster.' : 'A backup motor brings riders in when it stops, so nobody waits for a rope evacuation.') + ' ' : '') + 'An overhaul makes it like new.</div>';
  return h + '</div>';
}
