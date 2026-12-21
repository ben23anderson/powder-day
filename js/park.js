'use strict';
// Terrain park features. Mark a trail as a terrain park, then open its close-up and drag features onto it:
// starter rollers and banked turns, boxes and rails, jumps in three sizes, and a halfpipe.
// The story: big-air jumps and the pipe are the weenie. They pull the crowd and can host contests.
// Three kinds of park riders come, each liking different features:
//   park rats (newer riders): rollers, boxes, small jumps; big jumps scare them
//   big-air riders: medium and big jumps
//   pipe riders: a halfpipe, and little else
// A park's rank comes from variety and size; its risk comes from what's on it.

const FEAT = {
  roller: { name: 'Rollers', grp: 'Starter', len: 50, cost: 30, size: 0.5, risk: 0.05, like: { rat: 1.0, air: 0.05, pipe: 0.05 } },
  bank: { name: 'Banked turn', grp: 'Starter', len: 60, cost: 40, size: 0.5, risk: 0.05, like: { rat: 0.9, air: 0.1, pipe: 0.05 } },
  box: { name: 'Box', grp: 'Jib', len: 40, cost: 40, size: 1, risk: 0.15, like: { rat: 1.0, air: 0.2, pipe: 0.05 } },
  rail: { name: 'Rail', grp: 'Jib', len: 50, cost: 70, size: 1.5, risk: 0.3, like: { rat: 0.4, air: 0.4, pipe: 0.1 } },
  kink: { name: 'Kinked rail', grp: 'Jib', len: 60, cost: 110, size: 2, risk: 0.45, like: { rat: 0.05, air: 0.6, pipe: 0.1 } },
  jumpS: { name: 'Small jump', grp: 'Jumps', len: 60, cost: 60, size: 1, risk: 0.2, like: { rat: 0.9, air: 0.4, pipe: 0.1 } },
  jumpM: { name: 'Medium jump', grp: 'Jumps', len: 90, cost: 140, size: 2, risk: 0.45, like: { rat: 0.15, air: 1.1, pipe: 0.15 } },
  jumpL: { name: 'Big air jump', grp: 'Jumps', len: 130, cost: 260, size: 3.5, risk: 0.9, like: { rat: -0.4, air: 1.7, pipe: 0.15 } },
  pipe: { name: 'Halfpipe', grp: 'Pipe', len: 300, cost: 700, size: 4, risk: 0.6, like: { rat: 0.1, air: 0.3, pipe: 3.0 } }
};
const FEAT_ORDER = ['roller', 'bank', 'box', 'rail', 'kink', 'jumpS', 'jumpM', 'jumpL', 'pipe'];
const PTYPES = { rat: { name: 'Park rats', lv: 1, note: 'Newer riders: rollers, boxes, small jumps. Big jumps scare them.' }, air: { name: 'Big-air riders', lv: 2, note: 'Medium and big jumps, the bigger the better.' }, pipe: { name: 'Pipe riders', lv: 2, note: 'Come for a halfpipe and little else.' } };
const RANK_NAMES = ['None', 'Starter', 'Freestyle', 'Pro'];
const FEAT_GAP = 12;                  // room to land between features, world units

function feats(t) { return t.feats || (t.feats = []); }
// Variety counts double: a park of all boxes is dull.
function parkScore(t) { const F = feats(t); if (!F.length) return 0; const kinds = new Set(F.map((f) => f.k)).size; let s = 0; for (const f of F) s += FEAT[f.k].size; return s + kinds * 1.5; }
function parkRank(t) { const s = parkScore(t); return !t.pk || !feats(t).length ? 0 : s < 9 ? 1 : s < 20 ? 2 : 3; }
function syncPark(t) { t.park = parkRank(t); }
function parkCost(t) { let c = 0; for (const f of feats(t)) c += FEAT[f.k].cost; return c; }
function featRisk(t) { let r = 0; for (const f of feats(t)) r += FEAT[f.k].risk; return Math.min(2.5, r * 0.35); }
// How much one kind of rider likes this park. Repeats of the same feature count for less.
function appeal(t, pt) {
  const seen = {}; let a = 0;
  for (const f of feats(t)) { const n = seen[f.k] = (seen[f.k] || 0) + 1; a += FEAT[f.k].like[pt] * Math.pow(0.6, n - 1); }
  return a;
}
function parkDraw(t) { return t.park ? Math.min(0.2, 0.012 * parkScore(t)) : 0; }
function hasFeat(k) { return G.trails.some((t) => t.open && t.park && feats(t).some((f) => f.k === k)); }
// The mix of park riders the open parks attract.
function parkMix() {
  const m = { rat: 0, air: 0, pipe: 0 };
  for (const t of G.trails) if (t.open && t.park) for (const k in m) m[k] += Math.max(0, appeal(t, k));
  return m;
}
function pickPType() {
  const m = G.cap.parkMix || parkMix(), tot = m.rat + m.air + m.pipe;
  if (!tot) return 'air';
  let r = Math.random() * tot;
  for (const k of ['rat', 'air', 'pipe']) { r -= m[k]; if (r < 0) return k; }
  return 'air';
}
// How a park rider of type pt weighs this trail when choosing a run.
function parkWeight(s, t) {
  if (!t.park) return 0.5;
  const a = appeal(t, s.ptype || 'air');
  return a <= 0.2 ? 0.4 : 1 + 2 * a;
}
// End of a park lap: a thought about the best (or scariest) thing on it.
function parkThought(s, t) {
  const F = feats(t), pt = s.ptype || 'air';
  if (pt === 'rat' && F.some((f) => f.k === 'jumpL') && Math.random() < 0.3) { moodHit(s, -0.03); return 'bigjump'; }
  if (pt === 'air' && F.some((f) => f.k === 'jumpL') && Math.random() < 0.4) { moodHit(s, 0.04); return 'bigair'; }
  if (pt === 'pipe' && F.some((f) => f.k === 'pipe') && Math.random() < 0.4) { moodHit(s, 0.05); return 'pipe'; }
  return Math.random() < 0.3 ? 'park' : null;
}

// ---------------------------------------------------------------- placing features
// Can feature k sit centred at distance d along the trail? (skip = a feature being moved)
function featFits(t, k, d, skip) {
  const L = FEAT[k].len / 2;
  if (d - L < 30 || d + L > t.len - 30) return false;
  for (const f of feats(t)) { if (f === skip) continue; if (Math.abs(f.d - d) < L + FEAT[f.k].len / 2 + FEAT_GAP) return false; }
  return true;
}
// Nearest distance along trail t to a point, or null if the point is well off the trail.
function trailDistAt(t, x, y, slack) {
  const S = t.S; let bi = -1, bd = (t.w / 2 + (slack == null ? 50 : slack)) ** 2;
  for (let i = 0; i < S.n; i++) { const dx = S.xs[i] - x, dy = S.ys[i] - y, d = dx * dx + dy * dy; if (d < bd) { bd = d; bi = i; } }
  return bi < 0 ? null : bi * STEP;
}
// Keep features that still fit after the trail is reshaped.
function fitFeats(t) {
  if (!t.feats) return;
  const keep = [];
  for (const f of t.feats.sort((a, b) => a.d - b.d)) { if (FEAT[f.k] && f.d + FEAT[f.k].len / 2 <= t.len - 30 && f.d - FEAT[f.k].len / 2 >= 30 && !keep.some((g) => Math.abs(g.d - f.d) < (FEAT[g.k].len + FEAT[f.k].len) / 2 + FEAT_GAP * 0.5)) keep.push(f); }
  t.feats = keep;
  syncPark(t);
}
// Parks from before features existed get a matching set, spread down the trail.
const LEGACY_PARK = [[], ['roller', 'box', 'jumpS'], ['roller', 'box', 'rail', 'jumpS', 'jumpM'], ['box', 'rail', 'kink', 'jumpS', 'jumpM', 'jumpL']];
function legacyFeats(t, level) {
  t.pk = true; t.feats = [];
  const list = LEGACY_PARK[level] || [];
  let d = 40;
  for (const k of list) { const c = d + FEAT[k].len / 2; if (c + FEAT[k].len / 2 > t.len - 30) break; t.feats.push({ k, d: c }); d = c + FEAT[k].len / 2 + 30; }
  syncPark(t);
}

// ---------------------------------------------------------------- the park close-up
function enterPark(t) {
  if (!t || t.gone) return;
  if (UI.area) leaveArea();
  UI.parkEd = { t, cam: { x: cam.x, y: cam.y, z: cam.z }, carry: null, ghost: null };
  setTool('select'); UI.sel = null; follow(null); setLens(null);
  setSide(true);
  renderParkBar(); renderSide(); renderHint();
  const p = $('panel'); if (p) p.scrollTop = 0;
  frameTrail(t);
}
// Fit the trail into the part of the map you can see: below the top bar, beside or above the panel.
function frameTrail(t) {
  const S = t.S; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let i = 0; i < S.n; i++) { x0 = Math.min(x0, S.xs[i]); y0 = Math.min(y0, S.ys[i]); x1 = Math.max(x1, S.xs[i]); y1 = Math.max(y1, S.ys[i]); }
  const r = cv.getBoundingClientRect(), side = $('side').getBoundingClientRect(), bar = $('areaBar').getBoundingClientRect();
  let left = 0, right = r.width, top = Math.max(0, bar.bottom - r.top) + 10, bottom = r.height;
  if (isNarrow()) bottom = Math.min(bottom, side.top - r.top - 10);
  else right = Math.min(right, side.left - r.left - 10);
  const W = Math.max(80, right - left - 40), H = Math.max(80, bottom - top - 40);
  cam.z = clamp(Math.min(W / Math.max(120, x1 - x0 + 60), H / Math.max(120, y1 - y0 + 60)), fitZoom() * 0.5, 2.6);
  // centre the trail in that window: the camera's centre is the canvas centre
  cam.x = (x0 + x1) / 2 - ((left + right) / 2 - r.width / 2) / cam.z;
  cam.y = (y0 + y1) / 2 - ((top + bottom) / 2 - r.height / 2) / cam.z;
  clampCam();
}
function leavePark() {
  const P = UI.parkEd; if (!P) return;
  UI.parkEd = null; UI.edit = null;
  cam.x = P.cam.x; cam.y = P.cam.y; cam.z = P.cam.z; clampCam();
  renderParkBar(); renderSide(); renderHint();
}
function renderParkBar() {
  const el = $('areaBar'); if (!el) return;
  const P = UI.parkEd;
  if (!P) { if (!UI.area) el.hidden = true; return; }
  if (P.t.gone) { UI.parkEd = null; el.hidden = true; return; }
  el.hidden = false;
  el.innerHTML = '<div class="ab-row"><div><b>' + esc(P.t.name) + ' · ' + (parkRank(P.t) ? RANK_NAMES[parkRank(P.t)] + ' park' : 'terrain park') + '</b><span>' + (P.carry ? 'Drop the ' + FEAT[P.carry].name.toLowerCase() + ' on the trail' : 'Drag features from the panel onto the trail · drag one to move it') + '</span></div><button class="btn gold" data-pdone="1">Done</button></div>';
}
// Put a feature down where the pointer is. Returns true if it was placed.
function dropFeat(k, x, y) {
  const P = UI.parkEd, t = P && P.t; if (!t) return false;
  const d = trailDistAt(t, x, y);
  if (d == null) { toast('Drop it on the trail.', 'warn'); return false; }
  const c = clamp(d, FEAT[k].len / 2 + 30, t.len - FEAT[k].len / 2 - 30);
  if (!featFits(t, k, c)) { toast('No room there: features need space to land between them. Try another spot, or a smaller feature.', 'warn', 4500); return false; }
  if (!canAfford(FEAT[k].cost)) { notEnough(FEAT[k].cost); return false; }
  checkpoint('add a ' + FEAT[k].name.toLowerCase() + ' to ' + t.name);
  feats(t).push({ k, d: c }); t.feats.sort((a, b) => a.d - b.d);
  syncPark(t); rebuildGraph(); renderSide(); renderParkBar(); updatePoints();
  return true;
}
function removeFeat(t, f) {
  checkpoint('remove a ' + FEAT[f.k].name.toLowerCase());
  t.feats = feats(t).filter((g) => g !== f);
  syncPark(t); rebuildGraph(); renderSide(); renderParkBar(); updatePoints();
}
// Handles for dragging features along the trail.
function parkHandles() {
  const t = UI.parkEd.t, out = [];
  feats(t).forEach((f, i) => { const p = trailPoint(t, f.d); out.push({ x: p.x, y: p.y, i, end: true, kind: 'feat', obj: t, feat: f }); });
  return out;
}
function trailPoint(t, d) {
  const S = t.S, i = clamp(Math.round(d / STEP), 0, S.n - 1);
  return { x: S.xs[i], y: S.ys[i], tx: S.ny[i], ty: -S.nx[i] };
}
function moveFeatEdit(e, wx, wy) {
  const t = e.obj, f = e.feat, d = trailDistAt(t, wx, wy, 120);
  if (d == null) { e.msg = 'Keep it on the trail'; return; }
  const c = clamp(d, FEAT[f.k].len / 2 + 30, t.len - FEAT[f.k].len / 2 - 30), p = trailPoint(t, c);
  e.d = c; e.x = p.x; e.y = p.y;
  e.msg = featFits(t, f.k, c, f) ? '' : 'Too close to another feature';
}
function commitFeatEdit(e) {
  if (e.msg) { toast(e.msg + '. It stays where it was.', 'warn'); return; }
  checkpoint('move a ' + FEAT[e.feat.k].name.toLowerCase());
  const t = e.obj, f = feats(t).find((g) => Math.abs(g.d - e.feat.d) < 0.5 && g.k === e.feat.k) || e.feat;
  f.d = e.d; t.feats.sort((a, b) => a.d - b.d);
  rebuildGraph(); renderSide();
}

// Drag from the panel: follow the pointer anywhere on the page, drop on the map.
function startCarry(k, ev) {
  const P = UI.parkEd; if (!P) return;
  P.carry = k; P.ghost = null; renderParkBar();
  const move = (e) => {
    const r = cv.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top;
    P.ghost = sx >= 0 && sy >= 0 && sx <= r.width && sy <= r.height ? { x: toWorldX(sx), y: toWorldY(sy) } : null;
  };
  const up = (e) => {
    window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
    move(e);
    const g = P.ghost; P.ghost = null;
    if (g && UI.parkEd === P) { if (dropFeat(k, g.x, g.y)) P.carry = null; }
    else if (!g) { /* let go over the panel: keep it picked, so a tap on the trail places it */ }
    renderParkBar();
  };
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  if (ev) move(ev);
}
// A tap on the map while a feature is picked places it there.
function parkClick(x, y) {
  const P = UI.parkEd; if (!P) return false;
  if (P.carry) { if (dropFeat(P.carry, x, y)) P.carry = null; renderParkBar(); return true; }
  return true;   // the close-up keeps taps to itself
}

function parkHTML() {
  const P = UI.parkEd, t = P.t, F = feats(t), rank = parkRank(t);
  let h = '<div class="row"><span class="cap">TERRAIN PARK</span><button class="plain" data-pdone="1" style="height:32px">Done</button></div>';
  h += '<div style="font-size:17px;font-weight:700">' + esc(t.name) + '</div>';
  h += '<div class="sub">Drag a feature onto the trail, or tap one and then tap the trail. Big-air jumps and the halfpipe pull the crowd.</div>';
  for (const grp of ['Starter', 'Jib', 'Jumps', 'Pipe']) {
    h += '<div class="feat-grp"><span class="cap">' + grp.toUpperCase() + '</span><div class="chips feat-pal">' + FEAT_ORDER.filter((k) => FEAT[k].grp === grp).map((k) => '<button class="chip' + (P.carry === k ? ' on' : '') + '" data-feat="' + k + '"><i class="fi fi-' + k + '"></i>' + FEAT[k].name + priceTag(FEAT[k].cost) + '</button>').join('') + '</div></div>';
  }
  h += '<section class="list"><div class="row"><b>' + (rank ? RANK_NAMES[rank] + ' park' : 'No features yet') + '</b><span class="sub">score ' + Math.round(parkScore(t)) + ' · ' + new Set(F.map((f) => f.k)).size + ' kinds · risk ×' + (1 + featRisk(t)).toFixed(1) + '</span></div>' +
    '<div class="bar"><div style="width:' + Math.min(100, parkScore(t) / 30 * 100) + '%;background:#F28C28"></div></div>' +
    '<div class="sub">' + (rank < 3 ? 'Rank up with more kinds of features and bigger ones (Freestyle at 9, Pro at 20).' : 'A Pro park. Riders travel for this.') + ' Draws about ' + Math.round(parkDraw(t) * (t.ropeServed ? 150 : 100)) + '% more skiers' + (t.ropeServed ? ', boosted by its rope tow' : '') + '.</div></section>';
  h += '<section class="list"><div class="cap">WHO IT DRAWS</div>' + ['rat', 'air', 'pipe'].map((k) => { const a = Math.max(0, appeal(t, k)); return '<div><div class="row"><span>' + PTYPES[k].name + '</span><span class="sub">' + (a < 0.3 ? 'not much' : a < 1.5 ? 'some' : a < 3 ? 'a lot' : 'loves it') + '</span></div><div class="bar"><div style="width:' + Math.min(100, a / 4 * 100) + '%;background:' + (k === 'rat' ? '#2E9E5B' : k === 'air' ? '#F28C28' : '#1F6FD1') + '"></div></div><div class="sub">' + PTYPES[k].note + '</div></div>'; }).join('') + '</section>';
  if (F.length) h += '<section class="list"><div class="cap">ON THE TRAIL, TOP TO BOTTOM</div>' + F.map((f, i) => '<div class="row"><span><i class="fi fi-' + f.k + '"></i>' + FEAT[f.k].name + '</span><button class="linkbtn" data-unfeat="' + i + '">Remove</button></div>').join('') + '</section>';
  h += parkEventsHTML(t);
  return h;
}
function parkEventsHTML(t) {
  const ev = eventTomorrow(), out = [];
  for (const k of ['bigair', 'pipecomp']) {
    const E = EVENT[k], ok = feats(t).some((f) => f.k === E.needs);
    if (ev && ev.kind === k && ev.trail === t.id) out.push('<div class="tip"><b>' + E.name + ' tomorrow here.</b> <button class="linkbtn" data-act="cancel-event">Cancel</button></div>');
    else out.push('<button class="plain" data-park-ev="' + k + '"' + (!ok || ev || eventToday() ? ' disabled' : '') + '>' + (ok ? 'Host a ' + E.name.toLowerCase() + ' tomorrow' : E.name + ': needs a ' + FEAT[E.needs].name.toLowerCase()) + priceTag(E.cost) + '</button>');
  }
  return '<section class="list"><div class="cap">CONTESTS · PULL A BIG CROWD</div>' + out.join('') + '</section>';
}

// ---------------------------------------------------------------- drawing features
function drawFeatAt(c, t, k, d, px, ghost, bad) {
  const F = FEAT[k], p = trailPoint(t, d), ang = Math.atan2(p.ty, p.tx), L = F.len, W = Math.max(t.w * 0.55, 6);
  c.save(); c.translate(p.x, p.y); c.rotate(ang);
  if (ghost) c.globalAlpha = 0.7;
  const edge = bad ? '#D93A2B' : '#F28C28';
  c.lineCap = 'round'; c.lineJoin = 'round';
  if (k === 'pipe') {
    const pw = Math.max(t.w * 0.85, 10);
    c.fillStyle = '#DCEAF5'; c.fillRect(-L / 2, -pw / 2, L, pw);
    c.strokeStyle = '#8FAFC8'; c.lineWidth = Math.max(3, pw * 0.18);
    c.beginPath(); c.moveTo(-L / 2, -pw / 2); c.lineTo(L / 2, -pw / 2); c.moveTo(-L / 2, pw / 2); c.lineTo(L / 2, pw / 2); c.stroke();
    c.strokeStyle = edge; c.lineWidth = 1.5 * px; c.strokeRect(-L / 2, -pw / 2, L, pw);
  } else if (k.startsWith('jump')) {
    const s = { jumpS: 0.7, jumpM: 1, jumpL: 1.35 }[k], tw = W * s * 0.8;
    c.fillStyle = '#FBF8F1'; c.strokeStyle = edge; c.lineWidth = Math.max(1.4, 1.2 * px);
    c.beginPath(); c.moveTo(-L / 2, -tw / 2); c.lineTo(-L / 2 + L * 0.28, -tw / 2.6); c.lineTo(-L / 2 + L * 0.28, tw / 2.6); c.lineTo(-L / 2, tw / 2); c.closePath(); c.fill(); c.stroke();   // take-off
    c.beginPath(); c.moveTo(-L / 2 + L * 0.5, -tw / 2.4); c.lineTo(L / 2, -tw / 2); c.lineTo(L / 2, tw / 2); c.lineTo(-L / 2 + L * 0.5, tw / 2.4); c.closePath(); c.fill(); c.stroke();   // landing
    c.fillStyle = edge; c.fillRect(-L / 2 + L * 0.27, -tw / 2.6, 2.2, tw / 1.3);
  } else if (k === 'box') {
    c.fillStyle = '#6E7C8A'; c.fillRect(-L / 2, -3, L, 6); c.strokeStyle = edge; c.lineWidth = 1.2; c.strokeRect(-L / 2, -3, L, 6);
  } else if (k === 'rail' || k === 'kink') {
    c.strokeStyle = '#FFFFFF'; c.lineWidth = 5; c.beginPath();
    if (k === 'rail') { c.moveTo(-L / 2, 0); c.lineTo(L / 2, 0); } else { c.moveTo(-L / 2, -4); c.lineTo(-L / 8, -4); c.lineTo(L / 8, 4); c.lineTo(L / 2, 4); }
    c.stroke(); c.strokeStyle = bad ? '#D93A2B' : '#2B3A48'; c.lineWidth = 2.4; c.stroke();
  } else if (k === 'roller') {
    c.strokeStyle = '#FFFFFF'; c.lineWidth = Math.max(3, W * 0.35);
    for (let i = 0; i < 3; i++) { const x = -L / 2 + L * (i + 0.5) / 3; c.beginPath(); c.moveTo(x, -W / 2); c.lineTo(x, W / 2); c.stroke(); }
    c.strokeStyle = edge; c.lineWidth = 1.2;
    for (let i = 0; i < 3; i++) { const x = -L / 2 + L * (i + 0.5) / 3; c.beginPath(); c.moveTo(x - 2, -W / 2); c.lineTo(x - 2, W / 2); c.stroke(); }
  } else if (k === 'bank') {
    c.strokeStyle = '#FFFFFF'; c.lineWidth = Math.max(4, W * 0.4);
    c.beginPath(); c.arc(0, W * 0.9, L / 2, Math.PI * 1.15, Math.PI * 1.85); c.stroke();
    c.strokeStyle = edge; c.lineWidth = 1.4; c.stroke();
  }
  c.restore();
}
function drawParks(c, px, map) {
  if (cam.z < 0.25 && !map) return;
  for (const t of G.trails) {
    if (!t.park && !(UI.parkEd && UI.parkEd.t === t)) continue;
    for (const f of feats(t)) { if (UI.edit && UI.edit.feat === f && UI.edit.moved) continue; drawFeatAt(c, t, f.k, f.d, px); }
  }
  const e = UI.edit;
  if (e && e.kind === 'feat' && e.moved && e.d != null) drawFeatAt(c, e.obj, e.feat.k, e.d, px, true, !!e.msg);
}
// The close-up: dim everything, then bring the park trail back on top.
function drawParkEd(c, px) {
  const P = UI.parkEd; if (!P) return;
  const t = P.t, w = G.world;
  c.save();
  c.fillStyle = 'rgba(19,38,58,.4)'; c.fillRect(0, 0, w.W, w.H);
  c.lineCap = 'round'; c.lineJoin = 'round';
  c.strokeStyle = '#E0A82E'; c.lineWidth = t.w + 10 * px; c.stroke(t.path);
  c.strokeStyle = LEVELS[t.level].color; c.lineWidth = Math.max(t.w, 2.4 * px); c.stroke(t.path);
  for (const f of feats(t)) { if (UI.edit && UI.edit.feat === f && UI.edit.moved) continue; drawFeatAt(c, t, f.k, f.d, px); }
  const e = UI.edit;
  if (e && e.kind === 'feat' && e.moved && e.d != null) drawFeatAt(c, t, e.feat.k, e.d, px, true, !!e.msg);
  if (P.carry && P.ghost) {
    const d = trailDistAt(t, P.ghost.x, P.ghost.y);
    if (d != null) { const cd = clamp(d, FEAT[P.carry].len / 2 + 30, t.len - FEAT[P.carry].len / 2 - 30); drawFeatAt(c, t, P.carry, cd, px, true, !featFits(t, P.carry, cd)); }
    else { c.globalAlpha = 0.6; c.fillStyle = '#D93A2B'; c.beginPath(); c.arc(P.ghost.x, P.ghost.y, 6 * px, 0, 6.2832); c.fill(); c.globalAlpha = 1; }
  }
  c.restore();
}
