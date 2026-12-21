'use strict';
// Terrain parks and ski patrol.
// Parks are trails marked as a terrain park and dressed with features (park.js). They draw park riders, a group of visitors on top of the usual three.
// Patrol huts cover a circle. Skiers sometimes fall; a patroller from a hut that covers the spot comes quickly,
// otherwise the skier waits a long time. How much risky terrain is covered feeds the Safety part of demand.

const PARK = { max: 0.3 };            // park riders top out at 30% extra
const PATROL = {
  names: ['Patrol hut', 'Patrol station', 'Patrol headquarters'],
  short: ['Hut', 'Station', 'HQ'],
  radius: [260, 400, 560],            // world units (10 ft each)
  cost: [200, 500, 1000],             // total points for that level
  speed: 5,                           // patroller speed, units per game second
  treat: 90,                          // seconds to patch someone up once there
  unaided: 900                        // seconds a fallen skier waits with no patrol in range
};
const DOWN = 4;                       // skier state: fallen, waiting for help
const FALL_P = 6e-6;                  // falls per skier per game second on a risk-1 trail
const RISK_LV = [0.5, 1, 2, 3.2], RISK_SURF = { g: 1, u: 1.5, t: 2 };

function patrolCost(p) { return PATROL.cost[p.level - 1]; }
function trailRisk(t) { return t.cat ? 0.15 : RISK_LV[t.level] * RISK_SURF[surfOf(t)] * (1 + (t.park ? featRisk(t) : 0)); }   // big jumps and rails make falls likelier

// ---------------------------------------------------------------- patrol huts
function addPatrol(x, y, level, id) {
  const p = { id: id || G.nextId++, x, y, level: level || 1, handled: 0 };
  G.patrols.push(p);
  const box = paintForest(x, y, 22, 0);
  if (box && typeof bakeTrees === 'function') bakeTrees(box);
  return p;
}
function removePatrol(p) {
  G.patrols.splice(G.patrols.indexOf(p), 1);
  p.gone = true;
  for (const inc of G.incidents) if (inc.hut === p) { inc.hut = null; inc.total = Math.max(inc.t + 120, PATROL.unaided * 0.5); }
}
function patrolRadius(p) { return PATROL.radius[p.level - 1]; }
function patrolAt(x, y) {                       // nearest hut whose circle holds this point
  let best = null, bd = 1e9;
  for (const p of G.patrols) { const d = Math.hypot(p.x - x, p.y - y); if (d <= patrolRadius(p) && d < bd) { bd = d; best = p; } }
  return best;
}

// Coverage of each trail and of the resort, worked out whenever the network changes.
function updateCoverage() {
  let ropePark = false;
  const c = G.cap;
  let total = 0, covered = 0, park = 0;
  for (const t of G.trails) {
    const S = t.S;
    let n = 0, k = 0;
    for (let i = 0; i < S.n; i += 4) { n++; if (patrolAt(S.xs[i], S.ys[i])) k++; }
    t.cov = n ? k / n : 0;
    t.risk = trailRisk(t);
    if (!t.open) continue;
    total += t.risk * t.len; covered += t.risk * t.len * t.cov;
    const rope = t.park && ropeServes(t);
    t.ropeServed = !!rope;
    park += parkDraw(t) * (rope ? 1.5 : 1);
    if (rope) ropePark = true;
  }
  c.riskTotal = total;
  c.safety = total ? covered / total : 1;
  c.parkShare = Math.min(PARK.max + (ropePark ? 0.06 : 0), park);
}

// ---------------------------------------------------------------- falls and rescues
function maybeFall(s, t, dt) {
  if (Math.random() >= FALL_P * (t.risk || 1) * (s.scared ? 2.5 : t.level > s.lv ? 1.6 : 1) * dt) return;   // in over their heads, skiers fall more
  const hut = patrolAt(s.x, s.y);
  const travel = hut ? Math.hypot(hut.x - s.x, hut.y - s.y) / PATROL.speed : 0;
  s.st = DOWN;
  G.incidents.push({ s, x: s.x, y: s.y, hut, t: 0, arrive: travel, total: hut ? travel + PATROL.treat : PATROL.unaided });
  G.stat.falls = (G.stat.falls || 0) + 1;
  moodHit(s, hut ? -0.2 : -0.45);
  thought(s, hut ? 'fall' : 'alone', t.name);
  if (!hut) G.stat.unaided = (G.stat.unaided || 0) + 1;
}
function stepIncidents(dt) {
  const L = G.incidents;
  for (let i = L.length - 1; i >= 0; i--) {
    const inc = L[i], s = inc.s;
    inc.t += dt;
    if (s.dead || s.st !== DOWN) { L.splice(i, 1); continue; }
    const t = s.tr;
    if (t && !t.gone) { const b = Math.min(t.cnt.length - 1, (s.d / STEP / BIN) | 0); t.cnt[b] += 3; }   // a fallen skier slows the stretch
    if (inc.t >= inc.total) {
      if (inc.hut) inc.hut.handled++;
      s.st = t && !t.gone ? SKI : WALK;
      if (s.st === WALK) { s.dead = true; }
      s.energy = Math.min(s.energy, 1); s.home = s.home || Math.random() < 0.5;   // a fall ends some days early
      L.splice(i, 1);
    }
  }
}
function clearIncidents() {
  for (const inc of G.incidents) if (inc.s.st === DOWN) inc.s.st = SKI;
  G.incidents.length = 0;
}

// ---------------------------------------------------------------- drawing
function drawPatrols(c, px, showRange, sel) {
  if (showRange) for (const p of G.patrols) {
    c.beginPath(); c.arc(p.x, p.y, patrolRadius(p), 0, 6.2832);
    c.fillStyle = p === sel ? 'rgba(217,58,43,.10)' : 'rgba(217,58,43,.05)'; c.fill();
    c.strokeStyle = 'rgba(217,58,43,.55)'; c.lineWidth = (p === sel ? 2.4 : 1.4) * px; c.setLineDash([6 * px, 5 * px]); c.stroke(); c.setLineDash([]);
  }
  const s = Math.max(7, 6 * px);
  for (const p of G.patrols) {
    if (p === sel) { c.strokeStyle = '#F2C14E'; c.lineWidth = 4 * px; c.strokeRect(p.x - s - 3 * px, p.y - s - 3 * px, s * 2 + 6 * px, s * 2 + 6 * px); }
    c.fillStyle = '#C0392B'; c.fillRect(p.x - s, p.y - s, s * 2, s * 2);
    c.fillStyle = '#FFFFFF'; c.fillRect(p.x - s * 0.18, p.y - s * 0.6, s * 0.36, s * 1.2); c.fillRect(p.x - s * 0.6, p.y - s * 0.18, s * 1.2, s * 0.36);
  }
}
function drawIncidents(c, px) {
  const r = Math.max(3.4, 2 * px);
  for (const inc of G.incidents) {
    const s = inc.s;
    c.beginPath(); c.arc(s.x, s.y, r, 0, 6.2832); c.fillStyle = '#D93A2B'; c.fill();
    c.strokeStyle = '#FFFFFF'; c.lineWidth = 1.4 * px; c.stroke();
    if (inc.hut) {                                       // the patroller on the way, then beside them
      const f = inc.arrive ? Math.min(1, inc.t / inc.arrive) : 1;
      const x = lerp(inc.hut.x, s.x + 6 * px, f), y = lerp(inc.hut.y, s.y, f), q = Math.max(2.6, 1.6 * px);
      c.fillStyle = '#FFFFFF'; c.fillRect(x - q - px, y - q - px, (q + px) * 2, (q + px) * 2);
      c.fillStyle = '#C0392B'; c.fillRect(x - q, y - q, q * 2, q * 2);
    }
  }
}

// A rope tow whose top is at the start of a park trail: riders can lap the park quickly.
function ropeServes(t) { return G.lifts.some((l) => l.type === 'rope' && l.open !== false && !l.closed && (l.b === t.a || l.b.hub.includes(t.a))); }
