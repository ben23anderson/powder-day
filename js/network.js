'use strict';
// The network: nodes joined by trails (downhill), lifts (uphill) and short walks.
// rebuildGraph() works out, for each skier level, how to get home from every node.

function addNode(x, y) {
  const n = { id: G.nextId++, x, y, h: hAt(x, y), pad: 0, segs: [], lifts: [], walk: [], hub: [], lodge: null, home: [Infinity, Infinity, Infinity], next: [null, null, null], useful: [false, false, false], pref: [0, 0, 0], reach: false, gone: false };
  G.nodes.push(n);
  return n;
}

// Smooth curve through the clicked points, resampled every STEP units.
function sampleTrail(pts) {
  const P = [pts[0], ...pts, pts[pts.length - 1]], dense = [];
  for (let i = 1; i < P.length - 2; i++) {
    const p0 = P[i - 1], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2];
    const n = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 4));
    for (let k = 0; k < n; k++) {
      const u = k / n, u2 = u * u, u3 = u2 * u;
      dense.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * u + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * u2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * u3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * u + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * u2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * u3)
      ]);
    }
  }
  const end = pts[pts.length - 1];
  dense.push(end);
  const X = [dense[0][0]], Y = [dense[0][1]];
  let px = dense[0][0], py = dense[0][1], need = STEP;
  for (let i = 1; i < dense.length; i++) {
    const qx = dense[i][0], qy = dense[i][1];
    let seg = Math.hypot(qx - px, qy - py);
    while (seg >= need && seg > 0) {
      const t = need / seg;
      px += (qx - px) * t; py += (qy - py) * t;
      X.push(px); Y.push(py);
      seg -= need; need = STEP;
    }
    need -= seg; px = qx; py = qy;
  }
  const L = X.length - 1;
  if (L > 0 && Math.hypot(end[0] - X[L], end[1] - Y[L]) < STEP * 0.5) { X[L] = end[0]; Y[L] = end[1]; } else { X.push(end[0]); Y.push(end[1]); }
  const n = X.length, S = { n, xs: new Float32Array(X), ys: new Float32Array(Y), hs: new Float32Array(n), nx: new Float32Array(n), ny: new Float32Array(n), len: (n - 1) * STEP };
  for (let i = 0; i < n; i++) {
    S.hs[i] = hAt(X[i], Y[i]);
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    const tx = X[b] - X[a], ty = Y[b] - Y[a], m = Math.hypot(tx, ty) || 1;
    S.nx[i] = -ty / m; S.ny[i] = tx / m;
  }
  return S;
}

// Steepness, suggested rating and the uphill rule.
// Greens can't climb. Blues and blacks may coast up a short rise if they have dropped enough first.
const RISE_LIMIT = [8, 28, 45, 45];   // feet of continuous climb allowed per level
function analyzeTrail(S, level) {
  const n = S.n, vert = G.world.vert, bad = new Uint8Array(n);
  let maxP = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 4), b = Math.min(n - 1, i + 4);
    if (b - a < 2) continue;
    const p = Math.atan2((S.hs[a] - S.hs[b]) * vert, (b - a) * STEP * FT) * 180 / Math.PI;
    if (p > maxP) maxP = p;
  }
  const suggest = maxP < 12 ? 0 : maxP < 21 ? 1 : maxP < 33 ? 2 : 3;
  const check = (lv) => {
    bad.fill(0);
    let ok = true, mom = 0, climb = 0;
    for (let i = 1; i < n; i++) {
      const dh = (S.hs[i] - S.hs[i - 1]) * vert;
      if (dh > 0) {
        climb += dh; mom -= dh * 2.2;
        if (climb > RISE_LIMIT[lv] || mom < -8) { bad[i] = 1; ok = false; }
      } else {
        if (dh < -0.5) climb = 0;
        mom = Math.min(140, Math.max(mom, 0) - dh);
      }
    }
    return ok;
  };
  let lv = level == null ? suggest : level, ok = check(lv);
  if (level == null) while (!ok && lv < 3) { lv++; ok = check(lv); }
  const drop = (S.hs[0] - S.hs[n - 1]) * vert;
  return { ok: ok && drop > 5 && S.len >= 40, climbs: !ok, bad, max_pitch: maxP, drop, suggest, level: lv };
}

// A catwalk is a flat path between trails: little bumps are fine, but it can't end higher than it starts.
function analyzeCat(S) {
  const n = S.n, vert = G.world.vert, bad = new Uint8Array(n);
  let climb = 0, ok = true, maxP = 0;
  for (let i = 1; i < n; i++) {
    const dh = (S.hs[i] - S.hs[i - 1]) * vert;
    if (dh > 0) { climb += dh; if (climb > 20) { bad[i] = 1; ok = false; } } else if (dh < -0.5) climb = 0;
  }
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 4), b = Math.min(n - 1, i + 4);
    if (b - a >= 2) maxP = Math.max(maxP, Math.atan2((S.hs[a] - S.hs[b]) * vert, (b - a) * STEP * FT) * 180 / Math.PI);
  }
  const drop = (S.hs[0] - S.hs[n - 1]) * vert;
  const endsHigh = drop < -3;
  return { ok: ok && !endsHigh && S.len >= 40, climbs: !ok || endsHigh, bumps: !ok, endsHigh, bad, max_pitch: maxP, drop, suggest: 0, level: 0, cat: true };
}
function analyzeAny(S, cat, level) { return cat ? analyzeCat(S) : analyzeTrail(S, level); }
function trailPath(S) {
  if (typeof Path2D === 'undefined') return null;
  const p = new Path2D();
  p.moveTo(S.xs[0], S.ys[0]);
  for (let i = 1; i < S.n; i++) p.lineTo(S.xs[i], S.ys[i]);
  return p;
}
function geomTrail(t) {
  t.S = sampleTrail(t.pts);
  t.len = t.S.len;
  t.an = analyzeAny(t.S, t.cat, t.auto ? null : t.level);
  if (t.cat) { t.level = 0; t.auto = false; t.surface = 'g'; t.park = 0; t.pk = false; t.feats = []; }
  else if (t.auto) t.level = t.an.level;
  const nb = Math.ceil(t.S.n / BIN);
  t.cnt = new Uint16Array(nb); t.prev = new Uint16Array(nb); t.heat = new Float32Array(nb);
  t.path = trailPath(t.S);
  t.w = WIDTHS[t.width].w; t.lanes = WIDTHS[t.width].lanes;
  refreshStops(t);
  if (typeof snowGeom === 'function') snowGeom(t);
  if (typeof fitFeats === 'function') fitFeats(t);
}
function refreshStops(t) {
  t.mids = t.mids.filter((m) => !m.node.gone && m.d > 1 && m.d < t.len - 1).sort((a, b) => a.d - b.d);
  t.stops = [{ d: 0, node: t.a }, ...t.mids, { d: t.len, node: t.b }];
}
// A lift runs a → b, or a → m → b when a gondola has a mid-station (the cable may bend there).
function geomLift(l) {
  if (l.m && (l.m.gone || l.type !== 'gondola')) l.m = null;
  const p = l.m || l.b;
  l.len1 = Math.hypot(p.x - l.a.x, p.y - l.a.y) || 1;
  l.len = l.len1 + (l.m ? Math.hypot(l.b.x - l.m.x, l.b.y - l.m.y) : 0);
  l.ux = (p.x - l.a.x) / l.len1; l.uy = (p.y - l.a.y) / l.len1;     // direction leaving the bottom station
  l.spec = liftSpec(l.type, l.fast, l.len);
}
function liftPos(l, d, out) {   // point d units along the cable
  out = out || {};
  if (!l.m || d <= l.len1) { const p = l.m || l.b, f = clamp(d / l.len1, 0, 1); out.x = l.a.x + (p.x - l.a.x) * f; out.y = l.a.y + (p.y - l.a.y) * f; }
  else { const f = clamp((d - l.len1) / (l.len - l.len1), 0, 1); out.x = l.m.x + (l.b.x - l.m.x) * f; out.y = l.m.y + (l.b.y - l.m.y) * f; }
  return out;
}
function liftLine(c, l) { c.moveTo(l.a.x, l.a.y); if (l.m) c.lineTo(l.m.x, l.m.y); c.lineTo(l.b.x, l.b.y); }
// The cable is a loop: draw or place things to one side of the line (o > 0 is the up side, o < 0 the down side).
function liftSegs(l) { return l.m ? [[l.a, l.m, 0, l.len1], [l.m, l.b, l.len1, l.len]] : [[l.a, l.b, 0, l.len]]; }
function liftPosOff(l, d, o, out) {
  out = out || {};
  for (const [P, Q, d0, d1] of liftSegs(l)) {
    if (d > d1 && Q !== l.b) continue;
    const L = Math.max(1e-6, d1 - d0), ux = (Q.x - P.x) / L, uy = (Q.y - P.y) / L, f = clamp(d - d0, 0, L);
    out.x = P.x + ux * f - uy * o; out.y = P.y + uy * f + ux * o;
    return out;
  }
  return out;
}
function liftLineOff(c, l, o) {
  for (const [P, Q, d0, d1] of liftSegs(l)) {
    const L = Math.max(1e-6, d1 - d0), nx = -(Q.y - P.y) / L * o, ny = (Q.x - P.x) / L * o;
    c.moveTo(P.x + nx, P.y + ny); c.lineTo(Q.x + nx, Q.y + ny);
  }
}
function segDist(x, y, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1, t = clamp(((x - ax) * dx + (y - ay) * dy) / L2, 0, 1);
  return Math.hypot(ax + dx * t - x, ay + dy * t - y);
}
// A gondola's mid-station is also an angle station: the cable can turn there, up to MID_TURN.
// Gondola stations can sit at any height: cabins carry skiers up, across or down.
const MID_TURN = 2.36;   // radians, about 135°
function midTurn(l, x, y) {
  const a1 = Math.atan2(y - l.a.y, x - l.a.x), a2 = Math.atan2(l.b.y - y, l.b.x - x);
  let turn = Math.abs(a1 - a2); if (turn > Math.PI) turn = 2 * Math.PI - turn;
  return turn;
}
// Why a mid-station can't go here, or null if it can.
function midProblem(l, x, y) {
  if (l.type !== 'gondola') return 'Only gondolas can have a mid-station.';
  if (Math.hypot(x - l.a.x, y - l.a.y) < 120 || Math.hypot(x - l.b.x, y - l.b.y) < 120) return 'Too close to a station. Put it further along the line.';
  if (midTurn(l, x, y) > MID_TURN) return 'The cable can turn up to 135° at a mid-station. That would double it back.';
  return null;
}
// A gondola's lower end counts as its bottom, so "bottom" and "top" stay meaningful wherever its stations sit.
function orientLift(l) {
  if (l.type !== 'gondola' || l.a.h <= l.b.h) return false;
  const t = l.a; l.a = l.b; l.b = t;
  geomLift(l);
  return true;
}
// The rides a lift offers. Up from each station to every station above it; gondolas also carry
// skiers back down ("downloading") when they don't want to ski what's at the top.
function liftLegs(l) {
  const sp = l.spec.speed, st = [{ n: l.a, d: 0 }];
  if (l.m) st.push({ n: l.m, d: l.len1 });
  st.push({ n: l.b, d: l.len });
  const legs = [], gon = l.type === 'gondola', flat = 30 / G.world.vert;
  for (let i = 0; i < st.length; i++) for (let j = 0; j < st.length; j++) {
    if (i === j) continue;
    if (j < i && !gon) continue;
    const down = gon ? st[j].n.h < st[i].n.h - flat : false;   // gondolas: riding to a lower station is downloading; up or across is a ride
    legs.push({ lift: l, from: st[i].n, to: st[j].n, d0: st[i].d, d1: st[j].d, ride: Math.abs(st[j].d - st[i].d) / sp, down, bottom: i === 0 });
  }
  return legs;
}

// --- snapping and picking -------------------------------------------------
// Snap order: right on a node, then anywhere inside a station's circle, then onto a trail.
// skip = { trail, nodes } leaves out the trail being edited and its own junctions.
function findSnap(x, y, r, skip) {
  let best = null, bd = 1e9;
  for (const n of G.nodes) {
    if (skip && skip.nodes && skip.nodes.has(n)) continue;
    const d = Math.hypot(n.x - x, n.y - y), rr = n.pad ? Math.min(r * 0.5, 9) : r;
    if (d < rr && d < bd) { bd = d; best = n; }
  }
  if (best) return { x: best.x, y: best.y, node: best };
  const host = padHostAt(x, y, skip);
  if (host) return { x, y, pad: host };
  const hit = nearestTrail(x, y, r, skip && skip.trail);
  if (hit && hit.i > 1 && hit.i < hit.trail.S.n - 2) return { x: hit.trail.S.xs[hit.i], y: hit.trail.S.ys[hit.i], trail: hit.trail, d: hit.i * STEP };
  return { x, y };
}
function nearestTrail(x, y, r, skipTrail) {
  let best = null, bd = r * r;
  for (const t of G.trails) {
    if (t === skipTrail) continue;
    const S = t.S;
    for (let i = 0; i < S.n; i++) {
      const dx = S.xs[i] - x, dy = S.ys[i] - y, d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = { trail: t, i }; }
    }
  }
  return best;
}
// The lift station or lodge whose flat circle holds this point, if any (nearest wins).
function padHostAt(x, y, skip) {
  let best = null, bd = 1e9;
  for (const n of G.nodes) {
    if (!n.pad || (skip && skip.nodes && skip.nodes.has(n))) continue;
    const d = Math.hypot(n.x - x, n.y - y);
    if (d <= n.pad && d < bd) { bd = d; best = n; }
  }
  return best;
}
function nearestLift(x, y, r) {
  let best = null, bd = r;
  for (const l of G.lifts) {
    const p = l.m || l.b;
    let d = segDist(x, y, l.a.x, l.a.y, p.x, p.y);
    if (l.m) d = Math.min(d, segDist(x, y, l.m.x, l.m.y, l.b.x, l.b.y));
    if (d < bd) { bd = d; best = l; }
  }
  return best;
}
function pickAt(x, y, r) {
  for (const b of G.buildings) if (b.type === 'parking' ? Math.abs(b.x - x) < r + 32 && Math.abs(b.y - y) < r + 20 : Math.hypot(b.x - x, b.y - y) < r + 13) return { kind: 'building', obj: b };
  for (const p of G.patrols) if (Math.hypot(p.x - x, p.y - y) < r + 10) return { kind: 'patrol', obj: p };
  for (const L of G.lodges) if (Math.hypot(L.node.x - x, L.node.y - y) < r + 14) return { kind: 'lodge', obj: L };
  const l = nearestLift(x, y, r);
  if (l) return { kind: 'lift', obj: l };
  const t = nearestTrail(x, y, r + 6);
  if (t) return { kind: 'trail', obj: t.trail };
  return null;
}
// Turn a snap into a real node (creating a junction on a trail when needed).
function materialize(sn) {
  if (sn.node && !sn.node.gone) return sn.node;
  const n = addNode(sn.x, sn.y);
  if (sn.trail && G.trails.includes(sn.trail)) { sn.trail.mids.push({ d: sn.d, node: n }); refreshStops(sn.trail); }
  return n;
}

// --- building --------------------------------------------------------------
function usedName(name) { return G.trails.some((t) => t.name === name) || G.lifts.some((l) => l.name === name); }
function newTrailName() {
  for (let k = 0; k < 40; k++) {
    const n = TRAIL_NAMES_A[Math.random() * TRAIL_NAMES_A.length | 0] + ' ' + TRAIL_NAMES_B[Math.random() * TRAIL_NAMES_B.length | 0];
    if (!usedName(n)) return n;
  }
  return 'Trail ' + (G.trails.length + 1);
}
function newLiftName(type, fast) {
  const suf = type === 'carpet' ? 'Carpet' : type === 'rope' ? 'Rope Tow' : type === 'gondola' ? 'Gondola' : type === 'tram' ? 'Tram' : fast ? 'Express' : 'Chair';
  for (let k = 0; k < 40; k++) {
    const n = LIFT_NAMES[Math.random() * LIFT_NAMES.length | 0] + ' ' + suf;
    if (!usedName(n)) return n;
  }
  return 'Lift ' + (G.lifts.length + 1);
}
function createTrail(pts, snapA, snapB, opt) {
  const a = materialize(snapA), b = materialize(snapB);
  pts = pts.map((p) => [p[0], p[1]]);
  pts[0] = [a.x, a.y]; pts[pts.length - 1] = [b.x, b.y];
  const t = { id: G.nextId++, name: opt.name || newTrailName(), pts, level: opt.level == null ? 0 : opt.level, auto: opt.level == null && !opt.cat, cat: !!opt.cat, width: opt.width, surface: opt.cat ? 'g' : opt.surface, a, b, mids: [], laps: 0, gone: false };
  geomTrail(t);
  G.trails.push(t);
  if (t.surface !== 't') clearTreesAlong(t);
  rebuildGraph();
  return t;
}
function clearTreesAlong(t) {
  const S = t.S, r = t.w / 2 + 6;
  let box = null;
  for (let i = 0; i < S.n; i++) box = unionBox(box, paintForest(S.xs[i], S.ys[i], r, 0));
  if (box && typeof bakeTrees === 'function') bakeTrees(box);
}
function unionBox(a, b) {
  if (!b) return a; if (!a) return b;
  return { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) };
}
// Why a lift can't go here, or null if it can.
function liftProblem(ax, ay, bx, by, type) {
  const len = Math.hypot(bx - ax, by - ay), rise = (hAt(bx, by) - hAt(ax, ay)) * G.world.vert;
  if (len < 40) return 'That lift is too short.';
  if (type === 'gondola') return null;        // cabins go up, across or down
  if (LIFT_TYPES[type].surface) {
    if (len > LIFT_TYPES[type].max) return type === 'rope' ? 'Rope tows are for short park laps. Pick a chair for this distance.' : 'Carpets are for short beginner slopes. Pick a chair for this distance.';
    if (rise < 3) return 'Lifts must climb. Put the top station higher than the bottom.';
  } else if (rise < 30) return 'Lifts must climb. Put the top station higher than the bottom.';
  return null;
}
function createLift(snapA, snapB, type, fast, name) {
  const a = materialize(snapA), b = materialize(snapB);
  const l = { id: G.nextId++, name: name || newLiftName(type, fast), type, fast: !!fast && !!LIFT_TYPES[type].chair, a, b, built: G.meta ? G.meta.day : 1, backup: false, queue: [], acc: 0, rides: 0, gone: false };
  geomLift(l);
  orientLift(l);
  G.lifts.push(l);
  clearTreesUnderLift(l);
  rebuildGraph();
  return l;
}
function clearTreesUnderLift(l) {
  let box = null;
  const p = {};
  for (let d = 0; d <= l.len; d += 8) { liftPos(l, d, p); box = unionBox(box, paintForest(p.x, p.y, 9, 0)); }
  const r = padOf(l.type);
  box = unionBox(box, paintForest(l.a.x, l.a.y, r, 0));
  box = unionBox(box, paintForest(l.b.x, l.b.y, r, 0));
  if (l.m) box = unionBox(box, paintForest(l.m.x, l.m.y, r, 0));
  if (box && typeof bakeTrees === 'function') bakeTrees(box);
}
function createLodge(sn) {
  const node = materialize(sn);
  if (node.lodge) return node.lodge;
  const L = { id: G.nextId++, node };
  G.lodges.push(L);
  const box = paintForest(node.x, node.y, 60, 0);
  if (box && typeof bakeTrees === 'function') bakeTrees(box);
  rebuildGraph();
  return L;
}

// --- removing --------------------------------------------------------------
function removeTrail(t) {
  t.gone = true;
  G.trails.splice(G.trails.indexOf(t), 1);
  for (const s of G.skiers) if (s.tr === t && s.st === 3) s.dead = true;
  pruneNodes(); rebuildGraph();
}
function removeLift(l) {
  l.gone = true;
  G.lifts.splice(G.lifts.indexOf(l), 1);
  for (const s of G.skiers) if (s.lift === l && (s.st === 1 || s.st === 2)) s.dead = true;
  pruneNodes(); rebuildGraph();
}
function removeLodge(L) {
  if (G.lodges.length < 2) return false;
  G.lodges.splice(G.lodges.indexOf(L), 1);
  pruneNodes(); rebuildGraph();
  return true;
}
function pruneNodes() {
  const used = new Set();
  for (const t of G.trails) { used.add(t.a); used.add(t.b); }
  for (const l of G.lifts) { used.add(l.a); used.add(l.b); if (l.m) used.add(l.m); }
  for (const L of G.lodges) used.add(L.node);
  for (const n of G.nodes) if (!used.has(n)) n.gone = true;
  G.nodes = G.nodes.filter((n) => !n.gone);
  for (const t of G.trails) refreshStops(t);
}

// --- routing ---------------------------------------------------------------
const PREF = [1, 0.4, 0.12];   // how much a skier likes a run at, one below, two below their level
function rebuildGraph() {
  const N = G.nodes, vert = G.world.vert;
  for (const n of N) { n.segs = []; n.legs = []; n.walk = []; n.hub = []; n.lodge = null; n.h = hAt(n.x, n.y); n.reach = false; n.pad = 0; }
  for (const L of G.lodges) { L.node.lodge = L; L.node.pad = PAD.lodge; }
  for (const l of G.lifts) { geomLift(l); const r = padOf(l.type); l.a.pad = Math.max(l.a.pad, r); l.b.pad = Math.max(l.b.pad, r); if (l.m) l.m.pad = Math.max(l.m.pad, r); }
  for (const t of G.trails) {
    if (t.closed) continue;                         // closed for the night
    const st = t.stops;
    for (let i = 0; i < st.length - 1; i++) st[i].node.segs.push({ trail: t, d0: st[i].d, d1: st[i + 1].d, to: st[i + 1].node, from: st[i].node });
  }
  for (const l of G.lifts) { l.legs = liftLegs(l); if (!l.closed) for (const lg of l.legs) lg.from.legs.push(lg); }
  for (let i = 0; i < N.length; i++) for (let j = i + 1; j < N.length; j++) {
    const a = N[i], b = N[j], d = Math.hypot(a.x - b.x, a.y - b.y);
    const inPad = (a.pad && d <= a.pad + 2) || (b.pad && d <= b.pad + 2) || (a.pad && b.pad && d < a.pad + b.pad);   // circles are flat: no climb limit
    if (inPad || (d < 75 && Math.abs(a.h - b.h) * vert < 70)) { a.walk.push({ to: b, dist: d }); b.walk.push({ to: a, dist: d }); }
  }
  for (const n of N) {            // hub = everything within two short walks
    const set = new Set();
    for (const w of n.walk) { set.add(w.to); for (const w2 of w.to.walk) if (w2.to !== n) set.add(w2.to); }
    n.hub = [...set];
  }
  if (typeof linkBuildings === 'function') linkBuildings();
  for (let lv = 0; lv < 3; lv++) {
    for (const n of N) { n.home[lv] = n.lodge ? 0 : Infinity; n.next[lv] = null; n.useful[lv] = false; n.pref[lv] = 0; }
    let ch = true, guard = 0;
    while (ch && guard++ < 400) {
      ch = false;
      for (const n of N) {
        if (n.lodge) continue;
        for (const sg of n.segs) if (rlv(sg.trail) <= lv) {
          const c = (sg.d1 - sg.d0) / 3 + sg.to.home[lv];
          if (c < n.home[lv] - 1e-6) { n.home[lv] = c; n.next[lv] = { t: 'seg', seg: sg, from: n }; ch = true; }
        }
        for (const lg of n.legs) {   // downloading only when there's no better way
          const c = lg.ride + (lg.down ? 400 : lg.bottom ? 150 : 40) + lg.to.home[lv];
          if (c < n.home[lv] - 1e-6) { n.home[lv] = c; n.next[lv] = { t: 'lift', leg: lg, from: n }; ch = true; }
        }
        for (const w of n.walk) {
          const c = w.dist / 0.9 + 5 + w.to.home[lv];
          if (c < n.home[lv] - 1e-6) { n.home[lv] = c; n.next[lv] = { t: 'walk', to: w.to }; ch = true; }
        }
      }
    }
    // useful = there is something worth doing from here at this level
    for (const n of N) for (const sg of n.segs) if (!sg.trail.cat && rlv(sg.trail) <= lv && isFinite(sg.to.home[lv])) {
      n.useful[lv] = true; n.pref[lv] = Math.max(n.pref[lv], PREF[lv - rlv(sg.trail)]);
    }
    ch = true; guard = 0;
    while (ch && guard++ < 50) {
      ch = false;
      for (const n of N) {
        let p = n.pref[lv];
        for (const lg of n.legs) if (!lg.down && lg.to.useful[lv]) p = Math.max(p, lg.to.pref[lv] * 0.9);
        for (const sg of n.segs) if (sg.trail.cat && sg.to.useful[lv] && isFinite(sg.to.home[lv])) p = Math.max(p, sg.to.pref[lv] * 0.95);   // a catwalk leads somewhere
        for (const h of n.hub) if (h.useful[lv]) p = Math.max(p, h.pref[lv] * 0.9);
        if (p > n.pref[lv] + 1e-4) { n.pref[lv] = p; n.useful[lv] = true; ch = true; }
      }
    }
  }
  // what an expert could reach from a lodge decides what counts toward the resort's size
  const q = G.lodges.map((L) => L.node);
  for (const n of q) n.reach = true;
  while (q.length) {
    const n = q.pop();
    const go = (m) => { if (!m.reach) { m.reach = true; q.push(m); } };
    for (const sg of n.segs) go(sg.to);
    for (const lg of n.legs) go(lg.to);
    for (const w of n.walk) go(w.to);
  }
  const c = G.cap, lodgeH = G.lodges.length ? Math.min(...G.lodges.map((L) => L.node.h)) : 0;
  c.terrain = 0; c.lift = 0; c.vert_ft = 0; c.trails = 0;
  const lv = new Set();
  c.lvT = [0, 0, 0];
  for (const t of G.trails) {
    t.open = !t.closed && t.stops.some((s, i) => i < t.stops.length - 1 && s.node.reach && isFinite(t.stops[i + 1].node.home[2]));
    if (t.open && !t.cat) { const k = t.len * t.lanes / 28; c.terrain += k; c.lvT[rlv(t)] += k; c.trails++; lv.add(rlv(t)); }
  }
  for (const l of G.lifts) {
    l.open = !l.closed && l.a.reach && (l.b.useful[2] || !!(l.m && l.m.useful[2]));
    if (l.open) { c.lift += l.spec.pph / 4; c.vert_ft = Math.max(c.vert_ft, (l.b.h - lodgeH) * vert); }
  }
  c.levels = lv.size;
  c.total = Math.min(c.terrain * 1.5, c.lift);   // lifts can bring up more skiers than the trails comfortably hold: that's when it gets crowded
  G.dirty = true;
  if (typeof buildWalkways === 'function') buildWalkways();
  if (typeof updateCoverage === 'function') updateCoverage();
  if (typeof calcDemand === 'function') calcDemand();
}
