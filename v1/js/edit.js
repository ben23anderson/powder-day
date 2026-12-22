'use strict';
// Undo / redo for building, and dragging the start, end and bends of trails and the stations of lifts.

const HIST = { undo: [], redo: [], max: 60 };

// A copy of everything the player builds: the network and the forest.
function snapNet(label) {
  return {
    label,
    nextId: G.nextId,
    forest: G.world.forest.slice(),
    paved: G.paved ? G.paved.slice() : null,
    nodes: G.nodes.map((n) => [n.id, n.x, n.y]),
    trails: G.trails.map((t) => ({ id: t.id, name: t.name, pts: t.pts.map((p) => [p[0], p[1]]), level: t.level, auto: t.auto, cat: !!t.cat, width: t.width, surface: t.surface, park: t.park | 0, pk: !!t.pk, feats: (t.feats || []).map((f) => ({ k: f.k, d: f.d })), lit: !!t.lit, rough: !!t.rough, avy: t.avy || 0, avyP: t.avyP || 0, avyFirst: !!t.avyFirst, snow: t.snow, bumps: t.bumps, fresh: t.fresh, wear: t.wear, soft: t.soft, a: t.a.id, b: t.b.id, mids: t.mids.map((m) => [m.d, m.node.id]) })),
    patrols: G.patrols.map((p) => [p.id, p.x, p.y, p.level]),
    buildings: G.buildings.map((b) => [b.id, b.type, b.x, b.y, !!b.shuttle]),
    lifts: G.lifts.map((l) => ({ id: l.id, name: l.name, type: l.type, fast: l.fast, off: !!l.off, unpaid: !!l.unpaid, singles: !!l.singles, built: l.built, backup: !!l.backup, a: l.a.id, b: l.b.id, m: l.m ? l.m.id : null })),
    lodges: G.lodges.map((L) => [L.id, L.node.id])
  };
}
function checkpoint(label) {
  noteWishesBefore();
  HIST.undo.push(snapNet(label));
  if (HIST.undo.length > HIST.max) HIST.undo.shift();
  HIST.redo.length = 0;
  updateUndoButtons();
}
function dropCheckpoint() { HIST.undo.pop(); updateUndoButtons(); }
function clearHistory() { HIST.undo.length = 0; HIST.redo.length = 0; updateUndoButtons(); }

// Put a snapshot back, keeping skiers where they are when the thing they are on still exists.
function restoreNet(s) {
  const w = G.world, f = w.forest, fw = w.fw;
  let i0 = 1e9, i1 = -1, j0 = 1e9, j1 = -1;
  for (let k = 0; k < f.length; k++) if (f[k] !== s.forest[k]) {
    const i = k % fw, j = (k / fw) | 0;
    if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j;
  }
  w.forest = s.forest.slice();
  if (i1 >= 0) bakeTrees({ x0: i0 * FC - 8, y0: j0 * FC - 8, x1: (i1 + 1) * FC + 8, y1: (j1 + 1) * FC + 8 });
  if (s.paved && G.paved && s.paved.length === G.paved.length) { G.paved = s.paved.slice(); countPaved(); }

  const oldT = new Map(G.trails.map((t) => [t.id, t])), oldL = new Map(G.lifts.map((l) => [l.id, l]));
  for (const n of G.nodes) n.gone = true;
  for (const t of oldT.values()) t.gone = true;
  for (const l of oldL.values()) l.gone = true;
  const nodes = new Map();
  G.nodes = [];
  for (const [id, x, y] of s.nodes) { const n = addNode(x, y); n.id = id; nodes.set(id, n); }
  G.trails = [];
  for (const d of s.trails) {
    const a = nodes.get(d.a), b = nodes.get(d.b);
    if (!a || !b) continue;
    const t = { id: d.id, name: d.name, pts: d.pts.map((p) => [p[0], p[1]]), level: d.level, auto: d.auto, cat: !!d.cat, width: d.width, surface: d.surface, park: d.park | 0, pk: !!d.pk, feats: (d.feats || []).map((f) => ({ k: f.k, d: f.d })), lit: !!d.lit, rough: !!d.rough, avy: d.avy || 0, avyP: d.avyP || 0, avyFirst: !!d.avyFirst, snow: d.snow, bumps: d.bumps, fresh: d.fresh, wear: d.wear, soft: d.soft, a, b, mids: [], laps: 0, gone: false };
    for (const [dd, nid] of d.mids) { const n = nodes.get(nid); if (n) t.mids.push({ d: dd, node: n }); }
    geomTrail(t);
    const o = oldT.get(t.id);
    if (o) { t.laps = o.laps; if (o.heat.length === t.heat.length) t.heat.set(o.heat); }
    G.trails.push(t);
  }
  G.lifts = [];
  for (const d of s.lifts) {
    const a = nodes.get(d.a), b = nodes.get(d.b);
    if (!a || !b) continue;
    const l = { id: d.id, name: d.name, type: d.type, fast: d.fast, off: !!d.off, unpaid: !!d.unpaid, singles: !!d.singles, built: d.built, backup: !!d.backup, a, b, m: d.m != null ? nodes.get(d.m) || null : null, queue: [], acc: 0, rides: 0, gone: false };
    geomLift(l);
    const o = oldL.get(l.id);
    if (o) { l.acc = o.acc % l.spec.interval; l.rides = o.rides; l.maxWait = o.maxWait; l.broken = o.broken; }
    G.lifts.push(l);
  }
  G.lodges = s.lodges.map(([id, nid]) => ({ id, node: nodes.get(nid) })).filter((L) => L.node);
  const oldP = new Map(G.patrols.map((p) => [p.id, p]));
  for (const p of oldP.values()) p.gone = true;
  G.patrols = (s.patrols || []).map(([id, x, y, level]) => { const o = oldP.get(id); return { id, x, y, level, handled: o ? o.handled : 0 }; });
  clearIncidents();
  const oldB = new Map(G.buildings.map((b) => [b.id, b]));
  for (const b of oldB.values()) b.gone = true;
  G.buildings = (s.buildings || []).map(([id, type, x, y, shuttle]) => ({ id, type, x, y, shuttle: !!shuttle, inside: 0, served: oldB.get(id) ? oldB.get(id).served : 0, node: null }));
  const B = new Map(G.buildings.map((b) => [b.id, b]));
  for (const sk of G.skiers) {                       // skiers in or heading to a building follow it, or leave if it's gone
    const old = sk.bld;
    if (!old) continue;
    const nb = B.get(old.id);
    if (!nb) { sk.dead = true; continue; }
    sk.bld = nb; nb.inside++;
    if (sk.to && sk.to.isB) sk.to.isB = nb;
  }
  G.nextId = Math.max(G.nextId, s.nextId);

  const T = new Map(G.trails.map((t) => [t.id, t])), L = new Map(G.lifts.map((l) => [l.id, l]));
  for (const sk of G.skiers) {
    sk.pend = null;
    if (sk.node) sk.node = nodes.get(sk.node.id) || null;
    if (sk.to) sk.to = nodes.get(sk.to.id) || null;
    if (sk.st === SKI) {
      const t = sk.tr && T.get(sk.tr.id);
      if (!t) { sk.dead = true; continue; }
      sk.tr = t; if (sk.d > t.len - 0.5) sk.d = Math.max(0, t.len - 0.5);
    } else if (sk.st === RIDE || sk.st === QUEUE) {
      const l = sk.lift && L.get(sk.lift.id);
      if (!l) { sk.dead = true; continue; }
      sk.lift = l;
    } else if (!sk.to) { sk.dead = true; continue; }
    if (sk.tr && sk.st !== SKI) sk.tr = T.get(sk.tr.id) || null;
  }
  for (const l of G.lifts) {
    const o = oldL.get(l.id);
    l.queue = o ? o.queue.filter((sk) => !sk.dead && sk.st === QUEUE && sk.lift === l) : [];
  }
  G.skiers = G.skiers.filter((sk) => !sk.dead);
  pruneNodes();
  applyClosures();                                   // closed trails and stopped or held lifts stay closed (rebuilds the graph)
  for (const sk of G.skiers) if (sk.leg) {        // a rider's leg belongs to the old lift: find the same ride on the new one
    const old = sk.leg; sk.leg = sk.lift && sk.lift.legs ? sk.lift.legs.find((lg) => lg.from.id === old.from.id && lg.to.id === old.to.id) || null : null;
    if (!sk.leg && sk.st === RIDE) sk.dead = true;
  }
  G.skiers = G.skiers.filter((sk) => !sk.dead);
  if (UI.sel) {
    const k = UI.sel.kind, id = UI.sel.obj.id;
    const o = k === 'trail' ? T.get(id) : k === 'lift' ? L.get(id) : k === 'patrol' ? G.patrols.find((x) => x.id === id) : k === 'building' ? G.buildings.find((x) => x.id === id) : G.lodges.find((x) => x.id === id);
    UI.sel = o ? { kind: k, obj: o } : null;
  }
  if (UI.area) { const n = nodes.get(UI.area.node.id); if (n) UI.area.node = n; }   // stay in the close-up
  if (UI.parkEd) { const t = G.trails.find((x) => x.id === UI.parkEd.t.id); if (t) UI.parkEd.t = t; else UI.parkEd = null; }
  UI.edit = null;
}

function undo() {
  if (UI.edit) return;
  if (UI.draw) {                                   // while drawing a trail: take back the last bend
    if (UI.draw.pts.length > 1) UI.drawRedo.push(UI.draw.pts.pop()); else { UI.draw = null; UI.drawRedo = []; }
    updatePreview(); renderHint(); return;
  }
  if (UI.liftA) { UI.liftA = null; updatePreview(); renderHint(); return; }
  const s = HIST.undo.pop();
  if (!s) { toast('Nothing to undo.'); return; }
  HIST.redo.push(snapNet(s.label));
  restoreNet(s);
  afterHistory();
  toast('Undone: <b>' + esc(s.label) + '</b>');
}
function redo() {
  if (UI.edit) return;
  if (UI.draw) {
    if (UI.drawRedo.length) { UI.draw.pts.push(UI.drawRedo.pop()); updatePreview(); renderHint(); }
    return;
  }
  const s = HIST.redo.pop();
  if (!s) { toast('Nothing to redo.'); return; }
  HIST.undo.push(snapNet(s.label));
  restoreNet(s);
  afterHistory();
  toast('Redone: <b>' + esc(s.label) + '</b>');
}
function afterHistory() { updatePreview(); renderHint(); renderSide(); updateUndoButtons(); }
function updateUndoButtons() {
  const u = $('undoBtn'), r = $('redoBtn');
  if (!u) return;
  u.disabled = !(HIST.undo.length || UI.draw || UI.liftA);
  r.disabled = !(HIST.redo.length || (UI.draw && UI.drawRedo.length));
}

// ---------------------------------------------------------------- dragging handles
// Handles: every clicked point of the selected trail, or both stations of the selected lift.
function handles() {
  const s = UI.sel;
  if (UI.parkEd && !s && UI.tool === 'select' && !UI.map) return parkHandles();   // the park close-up: its features
  if (UI.area && !s && UI.tool === 'select' && !UI.map) return areaHandles();   // the close-up: everything in the area
  if (!s || UI.tool !== 'select' || UI.map || s.obj.gone) return [];
  if (s.kind === 'trail') { const P = s.obj.pts; return P.map((p, i) => ({ x: p[0], y: p[1], i, end: i === 0 || i === P.length - 1 })); }
  if (s.kind === 'lift') return [{ x: s.obj.a.x, y: s.obj.a.y, i: 0, end: true }, { x: s.obj.b.x, y: s.obj.b.y, i: 1, end: true }].concat(s.obj.m ? [{ x: s.obj.m.x, y: s.obj.m.y, i: 2, end: true }] : []);
  if (s.kind === 'lodge') return [{ x: s.obj.node.x, y: s.obj.node.y, i: 0, end: true }];
  if (s.kind === 'patrol' || s.kind === 'building') return [{ x: s.obj.x, y: s.obj.y, i: 0, end: true }];
  return [];
}
function handleAt(sx, sy, touch) {
  let best = null, bd = (touch ? 24 : 13) * (UI.area ? 1.3 : 1);
  for (const h of handles()) {
    const d = Math.hypot(toScreenX(h.x) - sx, toScreenY(h.y) - sy);
    if (d < bd) { bd = d; best = h; }
  }
  return best;
}
function startEdit(h) {
  const e = UI.edit = { kind: h.kind || UI.sel.kind, obj: h.obj || UI.sel.obj, i: h.i, end: h.end, x: h.x, y: h.y, moved: false, snap: null, msg: '', feat: h.feat || null };
  if (e.kind === 'lift' || e.kind === 'lodge') {
    // A station or lodge carries the trail ends sitting in its circle with it, unless they belong to another station or join a trail mid-way.
    const own = e.own = e.kind === 'lodge' ? e.obj.node : h.i === 0 ? e.obj.a : h.i === 2 ? e.obj.m : e.obj.b;
    const junction = new Set(); for (const t of G.trails) for (const m of t.mids) junction.add(m.node);
    e.members = G.nodes.filter((n) => n !== own && !n.pad && !junction.has(n) && Math.hypot(n.x - own.x, n.y - own.y) <= own.pad + 2);
    e.skip = { nodes: new Set([own, ...e.members]) };
  }
}

function moveEdit(wx, wy) {
  const e = UI.edit, o = e.obj;
  e.moved = true;
  if (e.kind === 'feat') { moveFeatEdit(e, wx, wy); return; }
  if (e.kind === 'trail') {
    const P = o.pts, n = P.length;
    let p = { x: wx, y: wy };
    if (e.end) { e.snap = snapAt(wx, wy, { trail: o, nodes: new Set(o.mids.map((m) => m.node)) }); p = e.snap; }
    e.x = p.x; e.y = p.y;
    e.pts = P.map((q) => [q[0], q[1]]); e.pts[e.i] = [p.x, p.y];
    e.S = sampleTrail(e.pts); e.an = analyzeAny(e.S, o.cat, o.auto ? null : o.level);
    const other = e.i === 0 ? o.b : o.a;
    e.msg = e.end && e.snap.node === other ? 'Can’t start and end in the same place'
      : e.an.climbs ? (o.cat ? (e.an.endsHigh ? 'A catwalk can’t end higher than it starts' : 'Too much uphill for a catwalk') : e.an.level === 0 ? 'Greens can’t climb' : 'Too much uphill')
      : !e.an.ok ? 'Must end lower than it starts' : '';
    if (!e.msg && n === 2 && e.end && e.i === n - 1 && e.snap.node === o.a) e.msg = 'Too short';
    if (!e.msg && !G.meta.sandbox) { const more = trailCostFor(e.S.len, o.width) - trailCost(o); if (more > 0 && !canAfford(more)) e.msg = 'Needs ' + fmt(more) + ' more points'; }
  } else if (e.kind === 'patrol' || e.kind === 'building') {
    const w = G.world;
    e.x = clamp(wx, 20, w.W - 20); e.y = clamp(wy, 20, w.H - 20); e.msg = '';
    areaSnapBuilding(e);
  } else if (e.kind === 'lodge') {
    const w = G.world;
    e.x = clamp(wx, 70, w.W - 70); e.y = clamp(wy, 70, w.H - 70); e.carry = true;
    e.msg = G.lodges.some((L) => L !== o && Math.hypot(L.node.x - e.x, L.node.y - e.y) < PAD.lodge * 2) ? 'Too close to another lodge' : '';
    if (!e.msg) e.msg = carryCheck(e, e.x - e.own.x, e.y - e.own.y);
  } else {
    const sn = snapAt(wx, wy, e.skip);
    e.snap = sn; e.x = sn.x; e.y = sn.y;
    e.carry = !(sn.node || sn.pad || sn.trail);       // a free move: bring along what's attached
    if (e.i === 2) {                                    // the mid-station: an angle station anywhere along the way
      e.msg = sn.node && (sn.node === o.a || sn.node === o.b) ? 'Too close to a station' : (midProblem(o, sn.x, sn.y) || '').replace(/\.$/, '');
    } else {
      const A = e.i === 0 ? sn : o.a, B = e.i === 0 ? o.b : sn, other = e.i === 0 ? o.b : o.a;
      e.msg = sn.node && sn.node === other ? 'That lift is too short.' : (liftProblem(A.x, A.y, B.x, B.y, o.type) || '');
      if (!e.msg && o.m) e.msg = midProblem({ type: o.type, a: { x: A.x, y: A.y }, b: { x: B.x, y: B.y } }, o.m.x, o.m.y) ? 'The cable would turn too sharply at the mid-station' : '';
    }
    e.carried = [];
    if (e.carry && !e.msg) e.msg = carryCheck(e, sn.x - e.own.x, sn.y - e.own.y);
  }
  if (!e.msg && !inZone(e.x, e.y)) e.msg = 'That land isn’t yours yet';   // see economy.js: land is bought in rings
}
// Work out where carried trail ends and lifts would go; returns a problem, or ''.
function carryCheck(e, dx, dy) {
  const moving = new Set([e.own, ...e.members]);
  e.carried = [];
  for (const t of G.trails) {
    if (!moving.has(t.a) && !moving.has(t.b)) continue;
    const P = t.pts.map((q) => [q[0], q[1]]);
    if (moving.has(t.a)) { P[0][0] += dx; P[0][1] += dy; }
    if (moving.has(t.b)) { const k = P.length - 1; P[k][0] += dx; P[k][1] += dy; }
    const an = analyzeAny(sampleTrail(P), t.cat, t.auto ? null : t.level);
    if (an.climbs || !an.ok) return t.name + ' would have to climb';
    e.carried.push({ t, P, S: sampleTrail(P), lv: an.level });
  }
  for (const l of G.lifts) {
    if (l === e.obj || (l.a !== e.own && l.b !== e.own && l.m !== e.own)) continue;
    if (l.m === e.own) { if (midProblem(l, l.m.x + dx, l.m.y + dy)) return l.name + '’s cable would turn too sharply'; continue; }
    const A = l.a === e.own ? { x: l.a.x + dx, y: l.a.y + dy } : l.a, B = l.b === e.own ? { x: l.b.x + dx, y: l.b.y + dy } : l.b;
    const bad = liftProblem(A.x, A.y, B.x, B.y, l.type);
    if (bad) return l.name + ': ' + bad.charAt(0).toLowerCase() + bad.slice(1);
  }
  return '';
}

// Fit a trail to new points: keep junctions that still sit on it, and carry skiers along.
function applyTrailPts(t, P) {
  const oldLen = t.len, S = sampleTrail(P);
  let lost = 0;
  for (const m of t.mids) {
    let bj = 0, bd = 1e9;
    for (let j = 0; j < S.n; j++) { const d = (S.xs[j] - m.node.x) ** 2 + (S.ys[j] - m.node.y) ** 2; if (d < bd) { bd = d; bj = j; } }
    if (bd < 16 * 16 && bj > 0 && bj < S.n - 1) m.d = bj * STEP; else { m.d = -1; lost++; }
  }
  t.pts = P;
  geomTrail(t);
  for (const sk of G.skiers) if (sk.tr === t && sk.st === SKI) sk.d = Math.min(t.len - 0.5, sk.d * t.len / oldLen);
  if (t.surface !== 't') clearTreesAlong(t);
  return lost;
}

function commitEdit() {
  const e = UI.edit;
  UI.edit = null;
  if (!e || !e.moved) return;
  if (e.kind === 'feat') { commitFeatEdit(e); return; }
  const o = e.obj, what = e.kind;
  if (e.msg) { toast('<b>' + esc(e.msg.replace(/\.$/, '')) + '.</b> The ' + what + ' stays where it was.', 'warn', 4500); return; }
  let lost = 0;
  if (e.kind === 'building') {
    checkpoint('move the ' + BLD[o.type].name.toLowerCase());
    o.x = e.x; o.y = e.y;
    const box = paintForest(o.x, o.y, 26, 0); if (box) bakeTrees(box);
    rebuildGraph(); renderSide();
    toast(o.node ? '<b>' + BLD[o.type].name + '</b> moved.' : '<b>' + BLD[o.type].name + '</b> moved, but it’s too far ' + (o.type === 'parking' ? 'from a lodge to use.' : 'from any lift, lodge or trail for skiers to reach.'), o.node ? '' : 'warn');
    return;
  }
  if (e.kind === 'patrol') {
    checkpoint('move ' + PATROL.names[o.level - 1].toLowerCase());
    o.x = e.x; o.y = e.y;
    const box = paintForest(o.x, o.y, 22, 0); if (box) bakeTrees(box);
    rebuildGraph(); renderSide();
    toast('<b>' + PATROL.names[o.level - 1] + '</b> moved. It now covers ' + Math.round(G.trails.filter((t) => t.cov > 0.5).length) + ' trails.');
    return;
  }
  if (e.kind === 'trail') {
    const n = o.pts.length;
    checkpoint((e.i === 0 ? 'move start of ' : e.i === n - 1 ? 'move end of ' : 'reshape ') + o.name);
    const P = e.pts;
    if (e.end) { const node = materialize(e.snap); if (e.i === 0) o.a = node; else o.b = node; P[e.i] = [node.x, node.y]; }
    lost = applyTrailPts(o, P);
  } else {
    checkpoint(e.kind === 'lodge' ? 'move a lodge' : 'move ' + (e.i === 0 ? 'bottom' : e.i === 2 ? 'mid-station' : 'top') + ' of ' + o.name);
    if (e.carry) {
      const dx = e.x - e.own.x, dy = e.y - e.own.y;
      for (const n of [e.own, ...e.members]) { n.x += dx; n.y += dy; }
      for (const c of e.carried) lost += applyTrailPts(c.t, c.P);
      for (const l of G.lifts) if (l.a === e.own || l.b === e.own || l.m === e.own) { geomLift(l); orientLift(l); clearTreesUnderLift(l); remapRiders(l); }
      if (e.kind === 'lodge') { const box = paintForest(e.own.x, e.own.y, 60, 0); if (box) bakeTrees(box); }
    } else {
      const node = materialize(e.snap);
      if (e.i === 0) o.a = node; else if (e.i === 2) o.m = node; else o.b = node;
      geomLift(o); orientLift(o); clearTreesUnderLift(o); remapRiders(o);
    }
  }
  pruneNodes(); rebuildGraph(); renderSide();
  const msgs = [];
  if (lost) msgs.push(lost === 1 ? 'One trail that joined it mid-way no longer does.' : lost + ' trails that joined it mid-way no longer do.');
  if (e.kind === 'lodge') {
    if (G.lifts.length && !G.lodges.some((L) => L.node.useful[0] || L.node.useful[1] || L.node.useful[2])) msgs.push('No lift or trail reaches it yet, so skiers have nothing to do from here.');
  } else if (!o.open) msgs.push('It isn’t connected to the rest of the mountain now.');
  toast('<b>' + (e.kind === 'lodge' ? 'Lodge' : esc(o.name)) + '</b> moved.' + (msgs.length ? ' ' + msgs.join(' ') : '') + ' Ctrl+Z puts it back.', msgs.length ? 'warn' : '', msgs.length ? 5000 : 3000);
}

// Alt-click (Option-click) a bend of the selected trail to remove it.
function removeBend(h) {
  const s = h.obj ? { kind: h.kind, obj: h.obj } : UI.sel;
  if (!s || s.kind !== 'trail') return;
  const o = s.obj;
  if (h.end) { toast('A trail’s start and end can’t be removed. Drag them to move them instead.', 'warn'); return; }
  const P = o.pts.filter((_, i) => i !== h.i).map((p) => [p[0], p[1]]);
  const an = analyzeAny(sampleTrail(P), o.cat, o.auto ? null : o.level);
  if (an.climbs) { toast(o.cat ? 'That would make the catwalk climb.' : climbMessage(an.level), 'warn', 5000); return; }
  checkpoint('remove a bend from ' + o.name);
  applyTrailPts(o, P);
  pruneNodes(); rebuildGraph(); renderSide();
}

// Alt-click a point while drawing a new trail to remove it.
function removeDrawPoint(sx, sy) {
  const d = UI.draw;
  let best = -1, bd = 14;
  d.pts.forEach((p, i) => { const k = Math.hypot(toScreenX(p[0]) - sx, toScreenY(p[1]) - sy); if (k < bd) { bd = k; best = i; } });
  if (best < 0) { toast('Alt-click (Option-click on a Mac) right on a point to remove it.'); return; }
  d.pts.splice(best, 1);
  UI.drawRedo = [];
  if (!d.pts.length) UI.draw = null;
  else if (best === 0) d.snapA = snapAt(d.pts[0][0], d.pts[0][1]);
  updatePreview(); renderHint();
}
function drawPointAt(sx, sy, touch) {
  if (!UI.draw) return -1;
  let best = -1, bd = touch ? 24 : 14;
  UI.draw.pts.forEach((p, i) => { const k = Math.hypot(toScreenX(p[0]) - sx, toScreenY(p[1]) - sy); if (k < bd) { bd = k; best = i; } });
  return best;
}
