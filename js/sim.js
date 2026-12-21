'use strict';
// Skiers, lift lines, the day clock, crowd demand and milestones.

const OPEN = 8.5 * 3600, LAST_IN = 14.5 * 3600, HEAD_HOME = 15.6 * 3600, CLOSE = 16 * 3600, END = 17 * 3600;
const WALK = 0, QUEUE = 1, RIDE = 2, SKI = 3;
const BASE_SPEED = [2.3, 3.3, 4.4];       // world units per game second, by level
const LEVEL_MIX = [0.40, 0.45, 0.15];
const MAX_SKIERS = 4500;
let spawnAcc = 0, demandAcc = 0;
const optBuf = [];
// How often a skier tries a run one level above them (green → blue, blue → black, black → double black).
const ATTEMPT = [0.06, 0.08, 0.35];
const COMFORT = [12, 20, 32];      // steepest pitch (degrees) each level is happy on

function newDayStats() {
  G.stat = { visitors: 0, max_wait: 0, laps: 0, peak: 0, falls: 0, unaided: 0, fed: 0, hungry: 0, apres: 0, grads: 0, racers: 0, firstGrads: 0, turned: 0, noseat: 0, stops: 0, evac: 0 };
  for (const p of G.patrols || []) p.handled = 0;
  if (G.cap) G.cap.peak = 0;
  for (const t of G.trails) t.laps = 0;
  for (const l of G.lifts) { l.rides = 0; l.maxWait = 0; }
  G.lotFill = {}; G.fullSaid = false;
}

function spawnSkier() {
  let tot = 0;
  const w = [0, 0, 0];
  for (let l = 0; l < 3; l++) if (G.lodges.some((L) => L.node.useful[l])) { w[l] = LEVEL_MIX[l]; tot += w[l]; }
  if (!tot) return false;
  // Extra groups (park riders, families, powderhounds, racers) come on top of the usual three.
  const ex = G.cap.extras || {}, exTot = (ex.park || 0) + (ex.family || 0) + (ex.powder || 0) + (ex.racer || 0);
  let kind = 'regular', r = Math.random() * (tot + exTot);
  if (r >= tot) { r -= tot; for (const k of ['park', 'family', 'powder', 'racer']) { r -= ex[k] || 0; if (r < 0) { kind = k; break; } } if (kind === 'regular') kind = 'park'; }
  let lv = 0, ptype = null;
  if (kind === 'family') lv = Math.random() < 0.6 ? 0 : 1;
  else if (kind === 'park') { ptype = pickPType(); lv = PTYPES[ptype].lv; }
  else if (kind !== 'regular') lv = 2;
  else { r = Math.random() * tot; for (; lv < 2; lv++) { r -= w[lv]; if (r <= 0) break; } }
  const ls = G.lodges.filter((L) => L.node.useful[lv]);
  if (!ls.length) return true;
  const n = ls[Math.random() * ls.length | 0].node, park = kind === 'park';
  const night = G.clock >= DUSK || (nightOn() && Math.random() < 0.2);
  const s = { kind, night, need: Math.random() * 0.4, park, lv, st: WALK, x: n.x + Math.random() * 24 - 12, y: n.y + 8 + Math.random() * 10, node: n, to: n, pend: null, tr: null, d: 0, lift: null, t: 0, tx: 0, ty: 0, energy: 3 + (Math.random() * 7 | 0), home: false, rode: false, mood: 1, pass: Math.random() < (G.cap.passFrac || 0), runs: 0, sp: 0.85 + Math.random() * 0.3, ph: Math.random() * 6.28, amp: Math.random(), wait: 0, dead: false };
  if (!G.meta.sandbox && !parkArrival(s)) return 'full';   // every parking space is taken
  if (kind === 'racer') G.stat.racers = (G.stat.racers || 0) + 1;
  if (ptype) s.ptype = ptype;
  if (kind === 'family') s.energy = 2 + (Math.random() * 4 | 0);
  if (lv === 0 && (kind === 'regular' || kind === 'family') && Math.random() < firstShare()) { s.first = true; s.learn = 0; s.energy += 2; }
  G.skiers.push(s);
  G.stat.visitors++;
  if (s.first) rentStart(s, n);                       // first-timers rent skis, then often take a lesson
  else if (G.clock < 11 * 3600) lessonStart(s, n);    // beginners may start the day at ski school
  return true;
}

// Add the things a skier could do from node `from` to optBuf; returns the summed weight.
function gather(s, from, mult, tot) {
  const lv = s.lv;
  for (const sg of from.segs) {
    const t = sg.trail;
    if (!isFinite(sg.to.home[lv])) continue;
    if (t.race && s.kind !== 'racer') continue;              // the race course is closed to the public
    if (t.cat) {                                             // a catwalk is worth what it leads to
      let w = 0.7 * Math.max(0.05, sg.to.pref[lv]) * mult;
      if (s.scared) w *= 8;                                  // the way out
      optBuf.push({ t: 'seg', seg: sg, from, w }); tot += w;
      continue;
    }
    const gap = t.level - lv;
    if (gap > 1 || (gap === 1 && (s.scared || s.kind === 'racer' || s.first))) continue;
    if (s.scared && t === s.tr) continue;                    // scared: look for any other way down first
    let w = (gap === 1 ? ATTEMPT[lv] * (s.aim ? 25 : 1) * (s.kind === 'powder' && surfOf(t) !== 'g' ? 3 : s.kind === 'family' ? 0.5 : 1) : PREF[lv - rlv(t)]) * mult;
    if (s.scared) w *= 2;
    if (surfOf(t) !== 'g') w *= lv === 2 ? 1.35 : lv === 1 ? 0.8 : 0.5;
    w *= t.width === 'l' ? 1.15 : t.width === 's' ? 0.85 : 1;
    w /= 1 + t.heat[Math.min(t.heat.length - 1, (sg.d0 / STEP / BIN) | 0)];
    if (s.park) w *= parkWeight(s, t) * (t.park ? 1 + t.park : 1);   // park riders lap the park whose features they like
    else if (t.park && lv === 0) w *= 0.6;
    if (s.kind === 'racer') w *= t.race ? 12 : 0.4;
    else if (s.kind === 'powder') w *= surfOf(t) !== 'g' ? 3 : 0.5;
    else if (s.kind === 'family') w *= t.level === 0 ? 1.3 : 0.8;
    if (t.level === 3 && lv === 2 && gap <= 0) w *= 0.5;    // (experts ski double blacks as attempts; see ATTEMPT)
    w *= snowPref(t, s);
    optBuf.push({ t: 'seg', seg: sg, from, w }); tot += w;
  }
  const cOK = s.first && G.cap.carpetOK;
  for (const lg of from.legs) {
    const l = lg.lift;
    if (firstSkips(s, l, cOK)) continue;                     // first-timers stick to the carpet
    if (lg.down) {                                           // download: only when scared or nothing here suits them
      const w = (s.scared ? 3 : !from.useful[lv] ? (s.aim && !s.coldFeet ? 0 : 3) : 0) * mult;   // came up to try something hard? most give it a go
      if (w) { optBuf.push({ t: 'lift', leg: lg, from, w }); tot += w; }
      continue;
    }
    const waitMin = lg.bottom ? l.queue.length / (l.spec.pph / 3600) / 60 : 0.5;
    if (!lg.to.useful[lv]) {                                 // nothing their level up there, but a harder run to try?
      if (lv < 2 && !s.scared && !s.first && s.kind !== 'racer' && lg.to.useful[lv + 1]) {
        const w = ATTEMPT[lv] * 2 * lg.to.pref[lv + 1] * mult / (1 + waitMin / 4);
        optBuf.push({ t: 'lift', leg: lg, from, w, aim: true }); tot += w;
      }
      continue;
    }
    let w = 0.9 * lg.to.pref[lv] * mult / (1 + waitMin / 4);
    if (lg.bottom && l.m && lg.to === l.m) w *= 0.6;        // most ride to the top; some get off at the mid-station
    if (s.park) w *= l.type === 'rope' ? 4 : 0.8;            // park riders love a quick rope tow lap
    optBuf.push({ t: 'lift', leg: lg, from, w }); tot += w;
  }
  return tot;
}

// Made it down a run above their level without getting scared.
function proudRun(s, t) {
  moodHit(s, 0.12);
  if (Math.random() < 0.6) thought(s, 'proud', t.name);
  if (s.lv < 2 && Math.random() < 0.08) s.lv++;              // and now that's their level
}

function decide(s, n) {
  s.node = n;
  if (n.gone) { s.dead = true; return; }
  const lv = s.lv;
  const wasHome = s.home;
  if (G.clock > (s.night ? NIGHT_HOME : HEAD_HOME) || s.energy <= 0) s.home = true;
  if (!wasHome && G.clock < HEAD_HOME - 1800 && !s.night) {          // a bad day sends skiers home early
    if (!s.home && (s.mood || 1) < 0.55) { s.home = true; leftEarly(s, s.lastBad || 'mood'); }
    else if (s.home && s.unmet) leftEarly(s, 'hungry');
  }
  if (!s.home && needsBreak(s, n)) return;
  if (s.home && apresStop(s, n)) return;
  if (!s.home) {
    optBuf.length = 0;
    let tot = gather(s, n, 1, 0);
    for (const h of n.hub) tot = gather(s, h, 0.7, tot);
    if (tot <= 0 && s.scared && s.tr) {                      // no way out: side-slip on down
      const keep = n.segs.find((sg) => sg.trail === s.tr) || n.hub.flatMap((h) => h.segs).find((sg) => sg.trail === s.tr);
      if (keep) { if (keep.from !== n) { s.st = WALK; s.to = keep.from; s.pend = { t: 'seg', seg: keep, from: keep.from }; } else exec(s, n, { t: 'seg', seg: keep, from: n }); return; }
    }
    if (tot > 0) {
      let r = Math.random() * tot, pick = optBuf[optBuf.length - 1];
      for (const o of optBuf) { r -= o.w; if (r <= 0) { pick = o; break; } }
      if (pick.from !== n) { s.st = WALK; s.to = pick.from; s.pend = pick; } else exec(s, n, pick);
      return;
    }
    s.home = true;
  }
  if (n.lodge) { s.dead = true; return; }                // made it back: day done
  const e = n.next[lv];
  if (!e) { thought(s, 'stuck'); s.dead = true; return; }   // no way home: ski patrol picks them up
  exec(s, n, e);
}

function exec(s, n, o) {
  if (o.t === 'walk') { s.st = WALK; s.to = o.to; s.pend = null; return; }
  if (o.t === 'seg') {
    const t = o.seg.trail;
    if (t.gone) { s.st = WALK; s.to = n; s.pend = null; s.home = true; return; }
    if (s.tr !== t) {
      t.laps++; G.stat.laps++; noteRoute(s, 't', t);
      if (s.scared && t.cat) thought(s, 'bail', t.name);
      s.scared = false; s.aim = false; s.tryHard = !t.cat && t.level > s.lv;
    }
    s.st = SKI; s.tr = t; s.d = o.seg.d0;
    return;
  }
  const lg = o.leg || (o.lift && o.lift.legs && o.lift.legs[0]), l = lg && lg.lift;
  if (!l || l.gone) { s.st = WALK; s.to = n; s.pend = null; s.home = true; return; }
  s.lift = l; s.leg = lg; s.wait = 0; s.tr = null; s.aim = !!o.aim;
  if (s.aim) s.coldFeet = Math.random() < 0.15;               // some take one look over the edge and ride back down
  if (lg.down) { if (!s.home) thought(s, 'download', l.name); s.scared = false; }
  if (lg.bottom && !lg.down) { s.st = QUEUE; l.queue.push(s); return; }
  s.st = RIDE; s.t = -Math.random() * 25;                    // mid-station and downloads: wait for the next cabin
  if (!lg.down) payRide([s]);
}

function simStep(dt) {
  G.clock += dt; G.simTime += dt;
  if (G.clock >= closeTime() && (G.skiers.length === 0 || G.clock >= endTime())) { endDay(); return; }
  stepWeather(dt);
  stepAvalanche(dt);
  stepSnow(dt);
  stepBreakdowns(dt);
  demandAcc += dt;
  if (demandAcc > 20) { demandAcc = 0; calcDemand(); checkMilestones(); }

  // arrivals
  const want = G.cap.target * clamp((G.clock - OPEN) / 5400, 0.12, 1), have = G.skiers.length;
  const arriving = G.clock < LAST_IN || (nightOn() && G.clock >= DUSK && G.clock < NIGHT_LAST_IN);
  if (arriving && have < want && have < MAX_SKIERS) {
    spawnAcc += dt * clamp((want - have) / 300, 0.03, 0.06 + want / 700);
    while (spawnAcc >= 1) {
      spawnAcc -= 1;
      const r = spawnSkier();
      if (r === 'full') { spawnAcc = 0; noteFull(want); break; }
      if (!r) { spawnAcc = 0; break; }
    }
  }

  for (const t of G.trails) { const tmp = t.prev; t.prev = t.cnt; t.cnt = tmp; tmp.fill(0); }

  // lifts: send a carrier every `interval` seconds, loading from the front of the line
  for (const l of G.lifts) {
    if (l.closed) {                                   // wind hold or closed for the night: the line breaks up
      for (const s of l.queue) { s.st = WALK; s.to = l.a; s.pend = null; s.lift = null; }
      l.queue.length = 0; continue;
    }
    l.acc += dt;
    const sp = l.spec;
    while (l.acc >= sp.interval) {
      l.acc -= sp.interval;
      const k = boardCount(l, l.queue.length);
      if (k) {
        const grp = l.queue.splice(0, k);
        for (const s of grp) { noteRoute(s, 'l', l); if (s.wait > 180) thought(s, 'line', Math.round(s.wait / 60) + ' min'); }
        for (const s of grp) {
          s.st = RIDE; s.t = l.acc;
          if (s.wait > G.stat.max_wait) G.stat.max_wait = s.wait;
          if (s.wait > (l.maxWait || 0)) l.maxWait = s.wait;
          if (s.wait > 150) moodHit(s, -Math.min(0.35, (s.wait - 150) / 900));   // a long line sours the day
        }
        l.rides += k;
        payRide(grp);
      }
    }
    const q = l.queue, cols = clamp(Math.ceil(Math.sqrt(q.length / 1.5)), 5, 26);
    for (let i = 0; i < q.length; i++) {
      const row = (i / cols | 0) + 1, col = (i % cols) - (cols - 1) / 2;
      q[i].tx = l.a.x - l.ux * (row * 5 + 5) - l.uy * col * 5;
      q[i].ty = l.a.y - l.uy * (row * 5 + 5) + l.ux * col * 5;
    }
  }

  const vert = G.world.vert, S = G.skiers, lunch = lunchBoost();
  let dead = 0;
  for (let k = 0; k < S.length; k++) {
    const s = S[k];
    if (s.dead) { dead++; continue; }
    s.need += dt * lunch / (s.kind === 'family' ? 6500 : 9000);    // hungry and cold every couple of hours, everyone at lunchtime
    if (s.st === SKI) {
      const t = s.tr, T = t.S, i = Math.min(T.n - 2, (s.d / STEP) | 0);
      const pitch = (T.hs[i] - T.hs[i + 1]) * vert / (STEP * FT);
      let v = t.cat ? (1.6 + 0.5 * s.lv) * s.sp * clamp(0.85 + pitch * 1.5, 0.7, 1.25) : BASE_SPEED[s.lv] * s.sp * clamp(0.6 + pitch * 2.6, 0.45, 1.7);
      const sf = surfOf(t);
      if (sf !== 'g') v *= s.lv === 2 ? SURF[sf].mult + 0.15 : SURF[sf].mult;
      v *= snowOf(t).speed[s.lv] * (s.first ? 0.75 : 1);
      if (s.tryHard && !s.scared) {                 // in over their heads: steep pitches can scare them
        const deg = Math.atan(Math.max(0, pitch)) * 57.3;
        const rate = (0.0008 + 0.00025 * Math.max(0, deg - COMFORT[s.lv])) * (s.lv === 2 ? 0.5 : 1) * (s.kind === 'powder' ? 0.4 : 1) * snowScare(t, s);
        if (Math.random() < rate * dt) { s.scared = true; moodHit(s, -0.12); thought(s, 'scared', t.name); G.stat.scared = (G.stat.scared || 0) + 1; }
      }
      if (s.scared) v *= 0.45;                      // side-slipping
      const b = (i / BIN) | 0, rho = t.prev[b] / t.lanes;
      if (rho > 2) v *= Math.max(0.2, 2 / rho);      // crowded: everyone slows down
      if (t.park) v *= 0.85;                          // stopping and dropping into features
      t.cnt[b]++;
      maybeFall(s, t, dt);
      if (s.st === DOWN) continue;
      const d2 = s.d + v * dt;
      let hit = null;
      for (const st of t.stops) if (st.d > s.d + 0.01 && st.d <= d2) { hit = st; break; }
      if (!hit && d2 >= t.len) hit = t.stops[t.stops.length - 1];
      if (hit) {
        if (hit === t.stops[t.stops.length - 1] && !t.cat) {
          runMood(s, t, rho);
          snowRun(t);
          firstRun(s, t);
          if (s.tryHard && !s.scared) proudRun(s, t);
          s.scared = false; s.tryHard = false;
        }
        s.d = hit.d; s.x = hit.node.x; s.y = hit.node.y; decide(s, hit.node);
      } else {
        s.d = d2;
        const f = d2 / STEP, j = Math.min(T.n - 2, f | 0), u = f - j;
        const lat = Math.sin(d2 * 0.07 + s.ph) * (t.w / 2 - 1.5) * (0.4 + 0.6 * s.amp);
        s.x = T.xs[j] + (T.xs[j + 1] - T.xs[j]) * u + T.nx[j] * lat;
        s.y = T.ys[j] + (T.ys[j + 1] - T.ys[j]) * u + T.ny[j] * lat;
      }
    } else if (s.st === RIDE) {
      const l = s.lift, lg = s.leg || (l.legs && l.legs[0]) || { d0: 0, d1: l.len, ride: l.spec.ride, to: l.b, down: false };
      if (l.broken) stuckRider(s, l, dt);
      s.t += dt * rideRate(l);
      const f = Math.max(0, s.t) / lg.ride;
      if (f >= 1) { s.x = lg.to.x; s.y = lg.to.y; if (!lg.down) { s.energy--; s.rode = true; } s.leg = null; decide(s, lg.to); }
      else liftPosOff(l, lg.d0 + (lg.d1 - lg.d0) * f, l.type === 'carpet' ? 0 : lg.d1 >= lg.d0 ? 2.4 : -2.4, s);   // riders sit on the side of the loop going their way
    } else if (s.st === DOWN) {
      continue;                                       // waiting for patrol (stepIncidents moves them on)
    } else if (s.st === INSIDE) {
      s.t -= dt;
      if (s.t <= 0) leaveBuilding(s);
      continue;
    } else if (s.st === QUEUE) {
      s.wait += dt;
      const a = Math.min(1, dt * 0.2);
      s.x += (s.tx - s.x) * a; s.y += (s.ty - s.y) * a;
    } else {
      const dx = s.to.x - s.x, dy = s.to.y - s.y, d = Math.hypot(dx, dy), step = 1.1 * dt * walkStep(s, dt);
      if (d <= step + 0.5) {
        if (s.to.gone) { s.dead = true; continue; }
        if (s.to.isB) { s.x = s.to.x; s.y = s.to.y; enterBuilding(s); continue; }
        if (s.pend) { const o = s.pend; s.pend = null; exec(s, s.to, o); } else decide(s, s.to);
      } else { s.x += dx / d * step; s.y += dy / d * step; }
    }
  }
  stepIncidents(dt);
  if (dead || G.incidents.some((i) => i.s.dead)) G.skiers = G.skiers.filter((s) => { if (s.dead) { noteDeparture(s); leaveLot(s); return false; } return true; });
  if (G.skiers.length > G.stat.peak) G.stat.peak = G.skiers.length;

  const a = Math.min(1, dt / 60);
  for (const t of G.trails) for (let b = 0; b < t.heat.length; b++) t.heat[b] += (t.cnt[b] / t.lanes - t.heat[b]) * a;
}

// How many skiers the resort draws: its size times how good a day out it is.
function calcDemand() {
  const c = G.cap;
  let q = 0, w = 0, hs = 0, hn = 0;
  for (const l of G.lifts) { const est = l.queue.length / (l.spec.pph / 3600); w += est * l.queue.length; q += l.queue.length; }
  for (const t of G.trails) for (let b = 0; b < t.heat.length; b++) if (t.cnt[b]) { hs += t.heat[b] * t.cnt[b]; hn += t.cnt[b]; }
  G.ema.wait += ((q ? w / q : 0) - G.ema.wait) * 0.08;
  G.ema.heat += ((hn ? hs / hn : 0) - G.ema.heat) * 0.08;
  const nS = G.skiers.length;   // the day's average crowding and wait, for reputation
  if (nS) {
    G.stat.heatSum = (G.stat.heatSum || 0) + G.ema.heat * nS; G.stat.waitSum = (G.stat.waitSum || 0) + G.ema.wait * nS; G.stat.busyN = (G.stat.busyN || 0) + nS;
    if (c.terrain > 0 && nS >= 10) { G.stat.loadSum = (G.stat.loadSum || 0) + nS / c.terrain; G.stat.loadN = (G.stat.loadN || 0) + 1; }   // skiers vs what the trails comfortably hold
  }
  // Which groups can ski from a lodge, and whether each gets its share of terrain.
  const lvT = c.lvT || [0, 0, 0], T = lvT[0] + lvT[1] + lvT[2];
  c.lvServed = [0, 1, 2].map((lv) => G.lodges.some((L) => L.node.useful[lv]));
  c.served = c.lvServed.reduce((a, ok, lv) => a + (ok ? LEVEL_MIX[lv] : 0), 0);
  c.lvShare = [0, 1, 2].map((lv) => T ? lvT[lv] / T : 0);
  c.lvFit = [0, 1, 2].map((lv) => Math.min(1, c.lvShare[lv] / WANT_SHARE[lv]));
  const balance = c.lvFit.reduce((a, f, lv) => a + f * LEVEL_MIX[lv], 0);
  // Safety: how much of the riskier terrain a patrol covers. Small resorts aren't judged harshly.
  const safety = 1 - (1 - (c.safety == null ? 1 : c.safety)) * Math.min(1, (c.riskTotal || 0) / 4000);
  c.carpetOK = carpetOK();
  const ex = c.extras = guestShares();
  const fedN = (G.stat.fed || 0) + (G.stat.hungry || 0), hasApres = G.buildings.some((b) => b.node && b.type === 'apres');
  const comfort = (1 - (1 - (c.foodRatio == null ? 1 : c.foodRatio)) * Math.min(1, fedN / 40)) * (hasApres ? 1 : 0.9);
  c.parts = {
    comfort,
    safety,
    variety: (c.levels / 3) * 0.35 + Math.min(1, c.trails / 12) * 0.25 + balance * 0.4,
    vertical: clamp(c.vert_ft / (G.world.vert * 0.9), 0, 1),
    lines: 1 - clamp((G.ema.wait / 60 - 3) / 12, 0, 1),
    room: 1 - clamp((G.ema.heat - 1.2) / 1.6, 0, 1)
  };
  c.quality = (c.parts.variety + c.parts.vertical + c.parts.lines + c.parts.room + c.parts.safety + c.parts.comfort) / 6;
  c.pull = 0.45 + 0.7 * c.quality;
  c.weatherMult = today().mult * (1 + 0.3 * wxMeta().powder);
  const extra = ex.park + ex.family + ex.powder + ex.racer;
  computeStars();
  noteStars();
  trackDayGoals();
  const sk = G.skiers.length;
  if (sk) { G.stat.moodSum = (G.stat.moodSum || 0) + avgMood() * sk; G.stat.moodN = (G.stat.moodN || 0) + sk; }
  c.mood = sk ? avgMood() : (c.mood || 1);
  c.moodDay = G.stat.moodN ? G.stat.moodSum / G.stat.moodN : (c.moodDay || 1);
  if (G.wishBefore) checkWishesAfter();
  if (!G.meta.sandbox) trackWishes();
  checkRequests(false);
  c.starMult = 0.92 + 0.03 * (c.stars || 0);
  c.eventMult = eventToday('festival') ? EVENT.festival.mult : eventToday('race') && G.meta.event.cup ? 1.8 : eventToday('bigair') ? EVENT.bigair.mult : eventToday('pipecomp') ? EVENT.pipecomp.mult : 1;
  c.parkMix = parkMix();
  c.repMult = G.meta.sandbox ? 1 : repMult();
  c.base = c.total * c.pull * c.weatherMult * c.starMult * c.eventMult * c.repMult;
  c.target = c.total > 0 ? Math.min(MAX_SKIERS, Math.round(c.base * (c.served + extra) + passCrowd())) : 0;   // groups with nothing to ski stay home; extras and pass holders add on top
  c.passFrac = c.target ? passCrowd() / c.target : 0;
}

function endDay() {
  const st = G.stat, m = G.meta;
  hotelNight();                                     // hotel rooms count toward today's income
  const rep = buildReport(incomeToday(), 0);
  rep.rep = dayReputation();
  const D = daySummary();
  G.incidents.length = 0;
  G.skiers = [];
  G.lotFill = {};
  for (const l of G.lifts) { l.queue.length = 0; l.broken = null; }   // repaired overnight
  checkMilestones();
  dayMilestones(D);
  const starTxt = dayStars();
  D.stars = G.cap.stars || 0;
  m.history = (m.history || []).concat(st.visitors).slice(-7);
  const best = st.visitors > (m.best_day || 0);
  if (best) m.best_day = st.visitors;
  const ev = finishEvent();
  checkRequests(true);
  const earned = incomeToday(), groom = nightlyBills();
  rep.costs = (m.last_day && m.last_day.day === m.day) ? m.last_day.lifts + m.last_day.groom : 0;
  m.report = rep;
  scnDay(D);
  for (const b of G.buildings) { b.inside = 0; b.served = 0; }
  if (st.visitors > 0 && typeof toast === 'function') toast('<b>Day ' + m.day + ' wrapped.</b> ' + fmt(st.visitors) + ' skiers' + (best ? ', a new record' : '') + '. Mood: ' + moodWord(G.cap.moodDay || 1).toLowerCase() + '. Earned ' + fmt(earned) + '.' + groom + ' Longest lift line: ' + Math.round(st.max_wait / 60) + ' min.' + repLine(rep.rep) + starTxt + ev + ' Tomorrow: ' + WX[wxMeta().tomorrow].name.toLowerCase() + '. <button class="toast-btn" data-act="report">See the day’s report</button>', 'gold', 9000);
  m.day++;
  G.clock = OPEN;
  newWeatherDay();
  nightWear(!!today().overnight);
  cupDay();
  newDayStats();
  morningAvalanche();
  markRace();
  applyClosures();
  refillRequests();
  G.dirty = true;
}

// Is there a lift up to this peak?
function liftNear(p) { return G.lifts.some((l) => l.open && Math.hypot(l.b.x - p.x, l.b.y - p.y) < 300 && l.b.h > p.h - 0.09); }
// Every space is taken: count the skiers who couldn't come, and say so once a day.
function noteFull(want) {
  const st = G.stat, short = Math.max(0, Math.round((want - G.skiers.length) * 1.3));
  if (short > (st.turned || 0)) st.turned = short;
  if (!G.fullSaid && short >= 20 && typeof toast === 'function') { G.fullSaid = true; toast('<b>The parking lots are full.</b> Skiers are being turned away. Build a parking lot near a lodge (Facilities).', 'warn', 6000); }
}
// Race scenario: the World Cup is on the last day.
function cupDay() {
  const s = scnActive(), m = G.meta;
  if (!s || s.k !== 'race' || s.over || m.day !== s.end) return;
  let t = cupTrail();
  if (!t) { t = G.trails.filter((x) => x.open && !x.cat && x.level >= 2).sort((a, b) => b.an.drop - a.an.drop)[0] || G.trails.filter((x) => x.open && !x.cat).sort((a, b) => b.an.drop - a.an.drop)[0] || null; if (t) s.course = t.id; }
  m.event = { kind: 'race', day: m.day, trail: t ? t.id : null, lodge: null, cost: 0, cup: true };
}
