'use strict';
// Tools, pointer input, the side panel, the resorts menu and the main loop.

let toastTimer = 0;
function toast(html, kind, ms) {
  const el = $('toast');
  el.className = 'toast show ' + (kind || '');
  el.innerHTML = html;                       // callers pass fixed text; names are escaped with esc()
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = 'toast ' + (kind || ''); }, ms || 3200);
}
function toastMenu(text) { $('menuNote').textContent = text; if (!UI.menu) toast(esc(text)); }

// ---------------------------------------------------------------- tool options
function chip(attr, val, label, on, lockKey) {
  const locked = lockKey && !has(lockKey);
  return '<button class="chip' + (on ? ' on' : '') + '" data-' + attr + '="' + val + '" aria-pressed="' + (on ? 'true' : 'false') + '"' + (locked ? ' disabled title="Unlocks with a milestone"' : '') + '>' + label + (locked ? ' 🔒' : '') + '</button>';
}
function sym(lv) { return '<span style="color:' + LEVELS[lv].color + '">' + LEVELS[lv].sym + '</span>'; }
function renderOpts() {
  const el = $('opts'), t = UI.tool;
  let h = '';
  if (UI.map) { el.innerHTML = ''; return; }
  if (t === 'lift') {
    const T = LIFT_TYPES[UI.liftType], sp = liftSpec(UI.liftType, UI.liftFast, 600);
    h += '<div class="orow"><span class="olabel">TYPE</span>' + Object.keys(LIFT_TYPES).map((k) => chip('lift', k, LIFT_TYPES[k].name + priceTag(liftCost(k, UI.liftFast)), UI.liftType === k, LIFT_TYPES[k].unlock)).join('') + '</div>';
    if (T.chair) h += '<div class="orow"><span class="olabel">SPEED</span>' + chip('fast', '0', 'Fixed-grip', !UI.liftFast) + chip('fast', '1', 'High-speed' + (G.meta.sandbox ? '' : ' <span class="cost">+50%</span>'), UI.liftFast, 'fast') + '</div>';
    if (!G.meta.sandbox) { const c = liftCost(UI.liftType, UI.liftFast); h += '<div class="orow ostat"><span>Costs <b>' + fmt(c) + ' points</b> · you have <b id="optsPts">' + fmt(points()) + '</b> · runs ' + Math.round(LIFT_RUN[UI.liftType] * (UI.liftFast && LIFT_TYPES[UI.liftType].chair ? 1.25 : 1)) + ' a day · ' + (needsPermit(UI.liftType) ? 'needs 1 permit (you have <b>' + Math.max(0, permits()) + '</b>)' : 'no permit needed') + '</span></div>'; }
    UI.afford = affordSig();
    h += '<div class="orow ostat"><span><b>' + (UI.liftType === 'tram' ? '100 per cabin' : UI.liftType === 'gondola' ? '8 per cabin' : UI.liftType === 'carpet' ? 'Moving carpet' : UI.liftType === 'rope' ? 'Grab the rope' : T.seats + ' per chair') + '</b></span><span><b>' + (UI.liftType === 'tram' ? 'About ' : '') + fmt(sp.pph) + '</b> riders / hr</span><span>' + (UI.liftType === 'tram' ? 'Fast, but long gaps between cabins' : UI.liftType === 'carpet' ? 'Short beginner slopes only' : UI.liftType === 'rope' ? 'Short laps. Park riders love it' : sp.speed > 1 ? 'Quick ride' : 'Slow ride') + '</span></div>';
  } else if (t === 'trail') {
    h += '<div class="orow"><span class="olabel">LEVEL</span>' + chip('level', 'auto', 'Auto', UI.level == null) + [0, 1, 2, 3].map((l) => chip('level', l, sym(l) + ' ' + LEVELS[l].short, UI.level === l)).join('') + chip('level', 'cat', '⋯ Catwalk', UI.level === 'cat') + '</div>';
    if (UI.level === 'cat') h += '<div class="orow ostat"><span>A flat path between trails, for everyone. It can’t end higher than it starts. Scared skiers use catwalks to bail out of runs that are too hard.</span></div>';
    h += '<div class="orow"><span class="olabel">WIDTH</span>' + Object.keys(WIDTHS).map((k) => chip('width', k, WIDTHS[k].name, UI.width === k, WIDTHS[k].unlock)).join('') + '<span class="ostat">' + { s: 'Fills up fast', m: 'Carries 2× a narrow trail', l: 'Carries 3.5× a narrow trail' }[UI.width] + '</span></div>';
    if (UI.level !== 'cat') h += '<div class="orow"><span class="olabel">SURFACE</span>' + Object.keys(SURF).map((k) => chip('surface', k, SURF[k].name, UI.surface === k, SURF[k].unlock)).join('') + '<span class="ostat">' + { g: 'Fastest skiing', u: 'Slower. Experts love it', t: 'Trees stay. Experts only fun' }[UI.surface] + '</span></div>';
    if (!G.meta.sandbox && UI.level === 'cat') h += '<div class="orow ostat"><span><b>' + fmt(Math.ceil(TRAIL_COST[UI.width] / 2)) + ' points</b> per 1,000 ft to cut, plus about ' + Math.ceil(GROOM_COST[UI.width] / 2) + ' per 1,000 ft each night to groom · you have <b id="optsPts">' + fmt(points()) + '</b></span></div>';
    else if (!G.meta.sandbox) h += '<div class="orow ostat"><span><b>' + fmt(TRAIL_COST[UI.width]) + ' points</b> per 1,000 ft to cut' + (UI.surface === 'g' ? ', plus <b>' + GROOM_COST[UI.width] + '</b> per 1,000 ft each night to groom' : ' · no grooming cost') + ' · you have <b id="optsPts">' + fmt(points()) + '</b></span></div>';
  } else if (t === 'trees') {
    h += '<div class="orow"><span class="olabel">DENSITY</span>' + chip('density', 1, 'Sparse', UI.density === 1) + chip('density', 2, 'Medium', UI.density === 2) + chip('density', 3, 'Dense', UI.density === 3) + '</div>';
    h += '<div class="orow"><span class="olabel">BRUSH</span>' + chip('brush', 25, 'Small', UI.brush === 25) + chip('brush', 50, 'Medium', UI.brush === 50) + chip('brush', 100, 'Large', UI.brush === 100) + '</div>';
  } else if (t === 'facility') {
    if (!UI.bType) UI.bType = 'hut';
    h += '<div class="orow"><span class="olabel">BUILD</span>' + Object.keys(BLD).map((k) => chip('btype', k, BLD[k].name + priceTag(BLD[k].cost), UI.bType === k)).join('') + chip('btype', 'path', 'Footpath' + (G.meta.sandbox ? '' : ' <span class="cost">' + PAVE_COST + '/spot</span>'), UI.bType === 'path') + '</div>';
    if (UI.bType === 'path') h += '<div class="orow ostat"><span>Drag to pave where guests walk. Footprints show the busy routes. Walking on a path is faster, and a trampled base hurts your reputation. Erase removes paths.' + (G.meta.sandbox ? '' : ' Each spot costs ' + PAVE_COST + ' points · you have <b id="optsPts">' + fmt(points()) + '</b>.') + '</span></div>';
    else h += '<div class="orow ostat"><span>' + BLD[UI.bType].note + (UI.bType === 'parking' ? '' : BLD[UI.bType].seats ? ' Seats ' + BLD[UI.bType].seats + '.' : ' You have ' + catCount() + ' snowcat' + (catCount() === 1 ? '' : 's') + '.') + (G.meta.sandbox ? '' : ' You have <b id="optsPts">' + fmt(points()) + '</b> points.') + '</span></div>';
  } else if (t === 'patrol') {
    const c = PATROL.cost[0];
    h += '<div class="orow ostat"><span><b>' + PATROL.names[0] + '</b> covers a ' + fmt(PATROL.radius[0] * 2 * FT) + ' ft circle' + (G.meta.sandbox ? '' : ' · costs <b>' + fmt(c) + ' points</b> · you have <b id="optsPts">' + fmt(points()) + '</b>') + '</span></div>';
    h += '<div class="orow ostat"><span>Patrol reaches fallen skiers fast inside its circle. Select a hut to upgrade it to a bigger circle.</span></div>';
  } else if (t === 'erase') {
    h += '<div class="orow"><span class="olabel">BRUSH</span>' + chip('brush', 25, 'Small', UI.brush === 25) + chip('brush', 50, 'Medium', UI.brush === 50) + chip('brush', 100, 'Large', UI.brush === 100) + '</div>';
  }
  let row = 0;
  h = h.replace(/<span class="olabel">([A-Z]+)<\/span>/g, (m, name) => '<span class="olabel">' + name + ' <kbd class="key" title="Press ' + 'QWE'[row] + ' to cycle">' + 'QWE'[row++] + '</kbd></span>');
  // Phones: fold the options into one summary line that opens on tap, so they don't cover the map.
  const fold = isNarrow() && h && !UI.optsOpen;
  if (h && isNarrow()) h = '<button class="osum" data-act="opts-toggle" aria-expanded="' + !fold + '">' + optsSummary() + '<span aria-hidden="true">' + (fold ? '▾' : '▴') + '</span></button>' + h;
  el.innerHTML = h;
  el.classList.toggle('folded', fold);
}
function affordSig() { return Object.keys(LIFT_TYPES).map((k) => canAfford(liftCost(k, UI.liftFast)) ? 1 : 0).join(''); }
function priceTag(cost) { return G.meta.sandbox ? '' : ' <span class="cost' + (canAfford(cost) ? '' : ' short') + '">' + fmt(cost) + '</span>'; }
function updatePoints() {
  const el = $('points'); if (!el || !G.meta) return;
  const p = points();
  el.textContent = p === Infinity ? '∞ points' : fmt(p) + ' points';
  el.classList.toggle('neg', p < 0);
}
function noPermit() {
  toast('<b>You need an expansion permit.</b> Every new lift except carpets and rope tows needs one. Grant what skiers ask for in the Demand tab, or finish a guest request, to earn more.', 'warn', 6000);
}
// Tapping the points pill opens a breakdown: today's income and tonight's bill, line by line.
function ptsPopHTML() {
  if (G.meta.sandbox) return '<div class="pp-head"><b>Sandbox</b></div><div class="sub">Everything is free in sandbox mode, so there are no running costs.</div>';
  const inc = G.stat.inc || {}, B = billPreview(), p = points();
  const lifts = B.lifts.reduce((a, x) => a + x.cost, 0), groom = B.trails.reduce((a, x) => a + x.cost, 0);
  const tag = (st) => st === 'ok' ? '' : st === 'off' ? ' <span class="pp-tag">parked</span>' : st === 'nocat' ? ' <span class="pp-tag bad">no snowcat</span>' : ' <span class="pp-tag bad">can’t afford</span>';
  let h = '<div class="pp-head"><b>' + fmt(p) + ' points</b><span>' + Math.max(0, permits()) + ' permit' + (permits() === 1 ? '' : 's') + '</span></div>';
  h += '<div class="pp-sec"><div class="cap">EARNED TODAY · ' + fmt(incomeToday()) + '</div>';
  const names = { rides: 'Lift rides', food: 'Food', apres: 'Après', school: 'Lessons', rental: 'Rentals', hotel: 'Hotel rooms' };
  const rows = Object.keys(names).filter((k) => inc[k] >= 1);
  h += rows.length ? rows.map((k) => '<div class="pp-row"><span>' + names[k] + '</span><b>+' + fmt(inc[k]) + '</b></div>').join('') : '<div class="sub">Nothing yet today.</div>';
  h += '<div class="sub">Skier mood: ' + moodWord(G.cap.mood || 1) + ', so each ride pays ' + (RIDE_PTS * (G.cap.mood || 1)).toFixed(2) + '.</div></div>';
  h += '<div class="pp-sec"><div class="cap">TONIGHT’S BILL · ' + fmt(lifts + groom) + '</div>';
  h += '<div class="pp-row pp-sub"><span>Lifts, per day</span><b>' + fmt(lifts) + '</b></div>';
  h += B.lifts.length ? B.lifts.map((x) => '<button class="pp-row pp-item" data-pp="lift:' + x.l.id + '"><span>' + esc(x.l.name) + tag(x.status) + '</span><b>' + (x.status === 'off' ? '0' : fmt(x.cost)) + '</b></button>').join('') : '<div class="sub">No lifts yet.</div>';
  h += '<div class="pp-row pp-sub"><span>Grooming, per night</span><b>' + fmt(groom) + '</b></div>';
  h += B.trails.length ? B.trails.map((x) => '<button class="pp-row pp-item" data-pp="trail:' + x.t.id + '"><span>' + esc(x.t.name) + tag(x.status) + '</span><b>' + fmt(x.cost) + '</b></button>').join('') : '<div class="sub">No groomed trails.</div>';
  const need = groomNeed(), reach = catCount() * CAT_REACH;
  h += '<div class="sub">' + catCount() + ' snowcat' + (catCount() === 1 ? '' : 's') + ' can groom ' + (reach * FT / 5280).toFixed(1) + ' mi a night; your groomed trails add up to ' + (need * FT / 5280).toFixed(1) + ' mi.</div>';
  if (lifts + groom > p) h += '<div class="sub" style="color:#B02A1D"><b>The bill is more than you have.</b> Whatever can’t be paid won’t run tomorrow.</div>';
  h += '</div>';
  const ld = G.meta.last_day;
  if (ld && ld.day === G.meta.day - 1) { let e = 0; for (const k in ld.inc) e += ld.inc[k]; h += '<div class="pp-sec"><div class="cap">YESTERDAY</div><div class="pp-row"><span>Earned</span><b>+' + fmt(e) + '</b></div><div class="pp-row"><span>Running costs</span><b>−' + fmt(ld.lifts + ld.groom) + '</b></div></div>'; }
  return h + '<div class="sub">Tap a lift or trail to select it.</div>';
}
function ptsPopOpen() { return !$('ptsPop').hidden; }
function togglePtsPop(on) {
  const pop = $('ptsPop'), pill = $('points');
  on = on == null ? pop.hidden : on;
  pop.hidden = !on; pill.setAttribute('aria-expanded', on ? 'true' : 'false');
  if (!on) return;
  pop.innerHTML = ptsPopHTML();
  const r = pill.getBoundingClientRect(), w = Math.min(340, window.innerWidth - 16);
  pop.style.width = w + 'px';
  pop.style.top = (r.bottom + 8) + 'px';
  pop.style.left = clamp(r.left + r.width / 2 - w / 2, 8, window.innerWidth - w - 8) + 'px';
}
// The money section at the top of the Mountain tab.
function econHTML() {
  if (G.meta.sandbox) return '';
  const inc = G.stat.inc || {}, lifts = liftsRunTotal(), groom = groomTotal(), bill = lifts + groom, p = points();
  const reach = catCount() * CAT_REACH, need = groomNeed();
  let h = '<section class="tip econ"><div class="row"><b>' + fmt(p) + ' points</b><span><b>' + Math.max(0, permits()) + '</b> permit' + (permits() === 1 ? '' : 's') + ' for new lifts</span></div>';
  const parts = ['rides', 'food', 'apres', 'school', 'rental', 'hotel'].filter((k) => inc[k] >= 1).map((k) => fmt(inc[k]) + ' ' + { rides: 'lift rides', food: 'food', apres: 'après', school: 'lessons', rental: 'rentals', hotel: 'hotel rooms' }[k]);
  h += '<div>Earned today: <b>' + fmt(incomeToday()) + '</b>' + (parts.length ? ' <span class="sub">(' + parts.join(' · ') + ')</span>' : '') + '</div>';
  h += '<div>Tonight’s bill: <b>' + fmt(bill) + '</b> <span class="sub">(lifts ' + fmt(lifts) + ' · grooming ' + fmt(groom) + ')</span>' + (bill > p ? ' <b style="color:#B02A1D">More than you have now. Whatever can’t be paid won’t run tomorrow.</b>' : '') + '</div>';
  if (need > reach) h += '<div><b style="color:#B02A1D">Your ' + catCount() + ' snowcat' + (catCount() === 1 ? '' : 's') + ' can’t reach every groomed trail.</b> Build a snowcat garage, or leave some trails ungroomed.</div>';
  const ld = G.meta.last_day;
  if (ld && ld.day === G.meta.day - 1) { let e = 0; for (const k in ld.inc) e += ld.inc[k]; h += '<div class="sub">Yesterday: earned ' + fmt(e) + ', spent ' + fmt(ld.lifts + ld.groom) + ' running the mountain.</div>'; }
  h += '<div class="sub">Happy skiers pay more for each ride. Long lines, hunger, falls and rough snow make them grumpy.</div></section>';
  return h;
}
function notEnough(cost) {
  toast('<b>Not enough points.</b> That costs ' + fmt(cost) + ' and you have ' + fmt(points()) + '. Skiers pay for every lift ride, more when they’re happy, and restaurants, après bars and lessons earn too.', 'warn', 5000);
}
function optsSummary() {
  const t = UI.tool;
  if (t === 'lift') return esc(liftSpec(UI.liftType, UI.liftFast, 600).label) + (G.meta.sandbox ? '' : ' · ' + fmt(liftCost(UI.liftType, UI.liftFast)) + ' pts');
  if (t === 'trail') return (UI.level == null ? 'Auto' : UI.level === 'cat' ? 'Catwalk' : LEVELS[UI.level].sym + ' ' + LEVELS[UI.level].short) + ' · ' + WIDTHS[UI.width].name + ' · ' + SURF[UI.surface].name;
  if (t === 'trees') return ['', 'Sparse', 'Medium', 'Dense'][UI.density] + ' trees · ' + { 25: 'small', 50: 'medium', 100: 'large' }[UI.brush] + ' brush';
  if (t === 'facility') return UI.bType === 'path' ? 'Footpath · ' + PAVE_COST + ' pts a spot' : BLD[UI.bType || 'hut'].name + (G.meta.sandbox ? '' : ' · ' + BLD[UI.bType || 'hut'].cost + ' pts');
  if (t === 'patrol') return PATROL.names[0] + (G.meta.sandbox ? '' : ' · ' + PATROL.cost[0] + ' pts');
  return { 25: 'Small', 50: 'Medium', 100: 'Large' }[UI.brush] + ' brush';
}
// Q, W and E cycle the first, second and third option rows of the current tool, skipping locked choices.
function cycleOpt(row) {
  if (UI.map || row < 0) return false;
  const t = UI.tool;
  const step = (list, cur, ok) => { const i = list.indexOf(cur); for (let k = 1; k <= list.length; k++) { const v = list[(i + k) % list.length]; if (!ok || ok(v)) return v; } return cur; };
  if (t === 'lift') {
    if (row === 0) { UI.liftType = step(Object.keys(LIFT_TYPES), UI.liftType, (k) => has(LIFT_TYPES[k].unlock)); if (!LIFT_TYPES[UI.liftType].chair) UI.liftFast = false; }
    else if (row === 1 && LIFT_TYPES[UI.liftType].chair && has('fast')) UI.liftFast = !UI.liftFast;
    else return false;
  } else if (t === 'trail') {
    if (row === 0) UI.level = step([null, 0, 1, 2, 3, 'cat'], UI.level);
    else if (row === 1) UI.width = step(Object.keys(WIDTHS), UI.width, (k) => has(WIDTHS[k].unlock));
    else UI.surface = step(Object.keys(SURF), UI.surface, (k) => has(SURF[k].unlock));
  } else if (t === 'trees' && row < 2) { if (row === 0) UI.density = step([1, 2, 3], UI.density); else UI.brush = step([25, 50, 100], UI.brush); }
  else if (t === 'erase' && row === 0) UI.brush = step([25, 50, 100], UI.brush);
  else return false;
  renderOpts(); renderHint(); updatePreview();
  return true;
}
// Tool tips can be hidden. Default: hidden on phones and touch screens, shown elsewhere. The choice is remembered.
function tipsOn() {
  if (UI.tips == null) {
    const saved = lsGet(KEY + '.tips');
    UI.tips = saved ? saved === 'on' : !(window.matchMedia && window.matchMedia('(max-width: 920px), (pointer: coarse)').matches);
  }
  return UI.tips;
}
function setTips(on) { UI.tips = on; lsSet(KEY + '.tips', on ? 'on' : 'off'); renderHint(); if (UI.tab === 'milestones' && !UI.sel) renderSide(); }
function renderHint() {
  const el = $('hint'), t = UI.tool;
  let h = '';
  if (UI.map) h = '<b>Trail map</b><span>Drag to pan, scroll to zoom. Skiers are hidden in this view.</span>';
  else if (t === 'select') h = UI.sel && UI.sel.kind === 'trail' ? '<b>Select</b><span>Drag the dots to move this trail’s start, end or bends. Alt-click (Option-click) a bend to remove it.</span>'
    : UI.sel && UI.sel.kind === 'lift' ? '<b>Select</b><span>Drag a station dot to move it. Ends inside another lift’s circle or a lodge area stay connected.</span>'
    : UI.sel && UI.sel.kind === 'building' ? '<b>Select</b><span>Drag the building to move it. It connects to the nearest lift station, lodge or trail.</span>'
    : UI.sel && UI.sel.kind === 'patrol' ? '<b>Select</b><span>Drag the hut to move it. Upgrade it in the panel for a bigger circle.</span>'
    : UI.sel && UI.sel.kind === 'lodge' ? '<b>Select</b><span>Drag the lodge’s dot to move it. Trail ends in its area come along.</span>'
    : '<b>Select</b><span>Click a lift, trail or lodge to see or change it. Drag to pan, scroll to zoom.</span>';
  else if (t === 'lift') h = '<b>Lift · ' + esc(liftSpec(UI.liftType, UI.liftFast, 600).label) + '</b><span>' + (UI.liftA ? 'Now click the top station, somewhere higher.' : 'Click the bottom station, then the top. Stations inside a lift or lodge circle connect to it.') + '</span>' + (UI.liftA ? '<button data-act="cancel">Cancel</button>' : '');
  else if (t === 'trail') h = '<b>Trail</b><span>' + (UI.draw ? 'Click downhill to add bends. End in a lift or lodge circle, or on a trail. Alt-click a point to remove it.' : 'Click inside a lift’s top circle to start the run.') + '</span>' + (UI.draw ? '<button data-act="finish">Finish here</button><button data-act="cancel">Cancel</button>' : '');
  else if (t === 'trees') h = '<b>Trees</b><span>Drag to plant. Right-drag or two fingers to pan.</span>';
  else if (t === 'lodge') h = '<b>Lodge</b><span>' + (has('lodge') ? 'Click to add another base lodge where skiers arrive.' : 'Extra lodges unlock with the Smooth operator milestone.') + '</span>';
  else if (t === 'erase') h = '<b>Erase</b><span>Click a lift, trail, lodge or patrol hut to remove it. Drag to clear trees.</span>';
  else if (t === 'facility') h = UI.bType === 'path' ? '<b>Footpath</b><span>Drag to pave. Brown footprints show where guests walk most.</span>' : UI.bType === 'parking' ? '<b>Parking lot</b><span>Click to build within ' + miles(LOT_MAX) + ' mi of a lodge. Past ' + fmt(LOT_WALK * FT) + ' ft, add a shuttle bus or skiers walk a long way.</span>' : '<b>Facilities</b><span>Click near a lift station, lodge or trail to build. The dashed line shows what it connects to.</span>';
  else if (t === 'patrol') h = '<b>Ski patrol</b><span>Click to build a patrol hut. Falls inside its circle get help fast.</span>';
  const on = tipsOn();
  if (!on) h = h.replace(/<span>[\s\S]*?<\/span>/, '');          // keep the tool name and any Finish / Cancel buttons
  h += on ? '<button class="tipbtn" data-act="tips-off" aria-label="Hide tool tips" title="Hide tool tips">×</button>'
    : '<button class="tipbtn" data-act="tips-on" aria-label="Show tool tips" title="Show tool tips">?</button>';
  el.innerHTML = h;
  el.classList.toggle('compact', !on);
  updateUndoButtons();
}
function setTool(t) {
  UI.tool = t; UI.draw = null; UI.drawRedo = []; UI.liftA = null; UI.preview = null; UI.edit = null; UI.hoverHandle = null;
  for (const b of $('rail').children) b.classList.toggle('on', b.dataset.tool === t);
  renderOpts(); renderHint();
}
function refreshUI() { renderOpts(); renderHint(); renderSide(); updatePoints(); }

// ---------------------------------------------------------------- side panel
function timeText() {
  const h = Math.floor(G.clock / 3600), m = Math.floor(G.clock % 3600 / 60);
  return 'Day ' + G.meta.day + ' · ' + ((h + 11) % 12 + 1) + ':' + String(m).padStart(2, '0') + (h < 12 ? ' AM' : ' PM');
}
// The clock at the bottom of the tool rail: time, day, weather and how far through the ski day we are.
function clockHTML() {
  const h = Math.floor(G.clock / 3600), m = Math.floor(G.clock % 3600 / 60);
  const t = ((h + 11) % 12 + 1) + ':' + String(m).padStart(2, '0'), ap = h < 12 ? 'AM' : 'PM';
  const close = closeTime(), f = clamp((G.clock - OPEN) / (close - OPEN), 0, 1);
  const phase = G.clock < OPEN ? 'Opening' : G.clock < LAST_IN ? 'Open' : G.clock < CLOSE ? 'Closing' : G.clock < close ? 'Night' : 'Closed';
  return '<span class="rc-wx">' + wxIcon(wxMeta().today, 16) + '<small>' + tempNow() + '°</small></span><span class="rc-time">' + t + '<small>' + ap + '</small></span><span class="rc-day">Day ' + G.meta.day + '</span>' +
    '<span class="rc-bar" aria-hidden="true"><i style="width:' + Math.round(f * 100) + '%"></i></span><span class="rc-phase">' + (wxState.hold ? 'Wind hold' : phase) + '</span>';
}
function clockFmt(s) { const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return ((h + 11) % 12 + 1) + ':' + String(m).padStart(2, '0') + (h < 12 ? ' AM' : ' PM'); }
function clockSchedule() {
  toast('<b>Day ' + G.meta.day + ', ' + clockFmt(G.clock) + '.</b> Lifts open at ' + clockFmt(OPEN) + ', skiers stop arriving at ' + clockFmt(LAST_IN) + ' and the lifts close at ' + clockFmt(CLOSE) + '.' + (nightOn() ? ' Lit trails stay open until ' + clockFmt(NIGHT_CLOSE) + '.' : ' Light a trail to ski until ' + clockFmt(NIGHT_CLOSE) + '.'), '', 6000);
}
function waitOf(l) { return l.queue.length / (l.spec.pph / 3600) / 60; }
function heatOf(t) { let m = 0; for (let b = 0; b < t.heat.length; b++) if (t.heat[b] > m) m = t.heat[b]; return m; }
function tipText() {
  const c = G.cap;
  if (!G.lifts.length) return 'Start with a lift. Pick the Lift tool, click next to the lodge, then click higher up the hill.';
  if (!G.trails.length) return 'Now give skiers a way down. Pick the Trail tool, click the lift’s top station and work back down to the lodge.';
  if (!c.total) return 'Nobody can ski yet. Each lift needs a trail from its top that leads back to a lodge, and a bottom station close to a lodge or trail.';
  const closed = G.trails.find((t) => !t.open) || G.lifts.find((l) => !l.open);
  if (closed) return esc(closed.name) + ' is greyed out because skiers can’t reach it or can’t get home from it. Connect it to the rest of the mountain.';
  const busy = G.lifts.slice().sort((a, b) => waitOf(b) - waitOf(a))[0];
  if (busy && waitOf(busy) > 5) return esc(busy.name) + ' is backing up. Select it to upgrade it, or add a second lift nearby to share the load.';
  const hot = G.trails.slice().sort((a, b) => heatOf(b) - heatOf(a))[0];
  if (hot && heatOf(hot) > 2.2) return esc(hot.name) + ' is packed and skiers are slowing down. Select it to widen it, or add another run from the same lift.';
  if (c.levels < 3) return 'More variety draws more skiers. Add a ' + ['green', 'blue', 'black'].filter((_, l) => !G.trails.some((t) => t.open && !t.cat && rlv(t) === l))[0] + ' run.';
  if (c.lift < c.terrain) return 'Your trails have room to spare. More lift capacity would bring more skiers up the hill.';
  return 'Your lifts could carry more skiers than the trails comfortably hold. Add or widen some runs.';
}
function mountainHTML() {
  const S = G.skiers, c = G.cap, n = S.length;
  const lv = [0, 0, 0]; for (const s of S) lv[s.lv]++;
  const pct = (k) => n ? Math.round(lv[k] / n * 100) : 0;
  const w = wxMeta(), evT = eventToday() ? G.meta.event : null, evN = eventTomorrow();
  let h = scnPanelHTML() + starPanelHTML() + repHTML();
  const sl = snowLine(), fs = foodSeats(), stopped = G.lifts.filter((l) => l.broken);
  h += '<section class="wx"><div class="row"><span class="wxnow">' + wxIcon(w.today, 20) + ' <b>' + today().name + '</b><span>· ' + tempNow() + '°F</span>' + (w.powder > 0.15 ? ' · <span class="pow">powder ' + Math.round(w.powder * 100) + '%</span>' : '') + '</span><span class="sub">Tomorrow: ' + wxIcon(w.tomorrow, 14) + ' ' + WX[w.tomorrow].name + ', ' + w.hiT + '°</span></div>' +
    '<div class="sub">' + (wxState.hold ? '<b style="color:#B02A1D">Wind hold</b> on exposed lifts. ' : '') + (w.powder > 0.3 ? 'Fresh snow is drawing a crowd. ' : '') + (WX[w.tomorrow].overnight ? 'Snow tonight means powder in the morning.' : today().wind ? 'Gusts may stop exposed chairs and trams.' : w.hi >= 34 ? 'Warm today: sunny slopes go soft this afternoon and freeze hard tonight.' : '') + '</div>' +
    (sl ? '<div class="sub">Snow: ' + sl + ' <button class="linkbtn" data-act="snow-lens">Snow view</button></div>' : '') +
    (stopped.length ? '<div class="sub"><b style="color:#B02A1D">' + stopped.map((l) => esc(l.name)).join(', ') + (stopped.length === 1 ? ' has' : ' have') + ' stopped.</b> Select ' + (stopped.length === 1 ? 'it' : 'one') + ' for details.</div>' : '') +
    (lunchNow() && fs.seats ? '<div class="sub">Lunch rush: <b>' + fs.used + '</b> of ' + fs.seats + ' seats taken' + (G.stat.noseat ? ' · <b style="color:#B02A1D">' + G.stat.noseat + ' couldn’t find a seat</b>' : '') + '</div>' : '') +
    parkingHTML() +
    (evT ? '<div class="sub"><b>Today:</b> ' + EVENT[evT.kind].name + (evT.kind === 'race' && raceTrail() ? ' on ' + esc(raceTrail().name) : '') + '</div>' : '') +
    (evN ? '<div class="sub"><b>Tomorrow:</b> ' + EVENT[evN.kind].name + '. <button class="linkbtn" data-act="cancel-event">Cancel</button></div>' : '<div class="sub">Plan an event: select a blue or black trail to host a race, or a lodge for a festival.</div>') + avyNote() + '</section>';
  h += '<div class="chips"><button class="chip" data-act="follow">Follow a skier <span class="cost">F</span></button>' + (G.meta.report ? '<button class="chip" data-act="report">Day ' + G.meta.report.day + ' report</button>' : '') + '</div>';
  h += econHTML() + landHTML() + passHTML() + '<section><div class="cap">ON THE MOUNTAIN · ' + timeText().toUpperCase() + '</div><div style="display:flex;align-items:baseline;gap:8px;margin-top:4px"><span class="big">' + fmt(n) + '</span><span class="sub">skiers now · ' + fmt(G.stat.visitors) + ' today</span></div>';
  h += '<div class="split"><span style="width:' + pct(0) + '%;background:#2E8B57"></span><span style="width:' + pct(1) + '%;background:#1F6FD1"></span><span style="width:' + pct(2) + '%;background:#111"></span></div>';
  h += '<div class="row sub" style="margin-top:6px"><span>● ' + pct(0) + '% easy</span><span>■ ' + pct(1) + '% mid</span><span>◆ ' + pct(2) + '% expert</span></div></section>';
  if (c.parts && c.total > 0) {
    const bar = (name, v, note) => '<div><div class="row"><b>' + name + '</b><span class="sub">' + note + '</span></div><div class="bar"><div style="width:' + Math.round(v * 100) + '%;background:' + (v < 0.45 ? '#E07A1F' : '#1F6FD1') + '"></div></div></div>';
    h += '<section class="list"><div class="cap">WHAT DRAWS THE CROWD</div>' + (G.meta.sandbox ? '' : bar('Skier mood', clamp((c.mood || 1) / 1.5, 0, 1), moodWord(c.mood || 1) + ' · rides pay ' + (RIDE_PTS * (c.mood || 1)).toFixed(2) + ' each')) + bar('Variety', c.parts.variety, c.trails + ' open trails') + bar('Vertical', c.parts.vertical, fmt(c.vert_ft) + ' ft lift-served') + bar('Short lines', c.parts.lines, 'avg ' + Math.round(G.ema.wait / 60) + ' min') + bar('Elbow room', c.parts.room, c.parts.room > 0.7 ? 'trails feel open' : 'trails feel busy') + bar('Food & warmth', c.parts.comfort, (G.stat.fed || 0) + ' fed · ' + (G.stat.hungry || 0) + ' went hungry') + bar('Safety', c.parts.safety, Math.round((c.safety == null ? 1 : c.safety) * 100) + '% patrol coverage · ' + (G.stat.falls || 0) + ' falls today') + '<div class="sub">Room for about ' + fmt(c.target) + ' skiers at once.</div><button class="plain" data-go-tab="demand">See what skiers want</button></section>';
  }
  if (G.lifts.length) {
    h += '<section class="list"><div class="cap">LIFT LINES</div>';
    for (const l of G.lifts.slice().sort((a, b) => b.queue.length - a.queue.length).slice(0, 8)) {
      const w = waitOf(l);
      h += '<button class="linkrow" data-sel="lift:' + l.id + '"><div class="row"><span class="nm" style="font-weight:600">' + esc(l.name) + '</span><span>' + l.queue.length + ' · ' + (w < 0.5 ? 'no wait' : Math.round(w) + ' min') + '</span></div><div class="sub">' + esc(l.spec.label) + ' · ' + fmt(l.spec.pph) + ' / hr' + (l.open ? '' : ' · not connected') + '</div><div class="bar"><div style="width:' + Math.min(100, w * 10) + '%;background:' + (w > 5 ? '#E07A1F' : '#2E8B57') + '"></div></div></button>';
    }
    h += '</section>';
  }
  if (G.trails.length) {
    h += '<section class="list"><div class="cap">TRAILS</div>';
    for (const t of G.trails.map((t) => [t, heatOf(t)]).sort((a, b) => b[1] - a[1]).slice(0, 8)) {
      const k = t[1] >= 2.2 ? 'packed' : t[1] >= 1.3 ? 'busy' : '';
      h += '<button class="linkrow" data-sel="trail:' + t[0].id + '"><div class="row"><span>' + sym(t[0].level) + ' <span class="nm">' + esc(t[0].name) + '</span> <span class="sub">· ' + WIDTHS[t[0].width].name.toLowerCase() + '</span></span><span class="pill ' + k + '">' + (k ? k[0].toUpperCase() + k.slice(1) : t[0].open ? 'Quiet' : 'Closed') + '</span></div></button>';
    }
    h += '</section>';
  }
  return h + '<section class="tip">' + tipText() + '</section>';
}
function milestonesHTML() {
  const m = G.meta;
  let h = milestonesListHTML();
  h += '<section class="list"><div class="cap">SETTINGS</div><label class="check"><input type="checkbox" id="setSandbox"' + (m.sandbox ? ' checked' : '') + '>Sandbox: unlock everything, and lifts are free</label>';
  h += '<label class="check"><input type="checkbox" id="setTips"' + (tipsOn() ? ' checked' : '') + '>Show tool tips</label>';
  if (has('jackets')) h += '<label class="check"><input type="checkbox" id="setJackets"' + (m.jackets ? ' checked' : '') + '>Colored jackets by skier level</label>';
  return h + '<div class="sub">Starts unlocked: carpets, rope tows, double chairs, narrow and medium trails, trees and the base lodge.</div></section>';
}
function profileSVG(t) {
  const S = t.S, n = S.n, hi = S.hs[0], lo = Math.min(S.hs[n - 1], hi - 0.001), vert = G.world.vert;
  const X = (i) => 10 + i / (n - 1) * 300, Y = (i) => 12 + (hi - S.hs[i]) / (hi - lo) * 100;
  let area = 'M10 118', segs = '';
  for (let i = 0; i < n; i++) area += ' L' + X(i).toFixed(1) + ' ' + clamp(Y(i), 4, 116).toFixed(1);
  for (let i = 4; i < n; i += 4) {
    const p = Math.atan2((S.hs[i - 4] - S.hs[i]) * vert, 4 * STEP * FT) * 180 / Math.PI, col = LEVELS[p < 12 ? 0 : p < 21 ? 1 : 2].color;
    segs += '<line x1="' + X(i - 4).toFixed(1) + '" y1="' + clamp(Y(i - 4), 4, 116).toFixed(1) + '" x2="' + X(i).toFixed(1) + '" y2="' + clamp(Y(i), 4, 116).toFixed(1) + '" stroke="' + col + '"/>';
  }
  return '<svg class="profile" viewBox="0 0 320 136" role="img" aria-label="Elevation profile colored by steepness"><path d="' + area + ' L310 118Z" fill="#E3EAF1"/><g stroke-width="4" stroke-linecap="round">' + segs + '</g><text x="10" y="131" font-size="10" fill="#5B6B78">Top ' + fmt(feetOfH(S.hs[0])) + ' ft</text><text x="310" y="131" font-size="10" fill="#5B6B78" text-anchor="end">Bottom ' + fmt(feetOfH(S.hs[n - 1])) + ' ft</text></svg>';
}
function inspectorHTML() {
  const s = UI.sel, o = s.obj;
  let h = '<div class="row"><span class="cap">SELECTED ' + s.kind.toUpperCase() + '</span><button class="plain" data-act="unselect" style="height:32px">' + (UI.area ? '← Back to the area' : 'Close') + '</button></div>';
  if (s.kind === 'trail') {
    h += '<div class="field"><input type="text" id="insName" maxlength="28" aria-label="Trail name" value="' + esc(o.name) + '"></div>';
    h += '<div class="sub">' + (o.len * FT / 5280).toFixed(1) + ' mi · ' + fmt(o.an.drop) + ' ft drop · steepest pitch ' + Math.round(o.an.max_pitch) + '°' + (o.open ? '' : ' · <b style="color:#B02A1D">not connected</b>') + '</div>';
    h += '<div><div class="cap" style="margin-bottom:6px">PROFILE · COLORED BY STEEPNESS</div>' + profileSVG(o) + '</div>';
    h += '<div class="tip"><b>Suggested: ' + LEVELS[o.an.suggest].sym + ' ' + LEVELS[o.an.suggest].name + '</b><br>Rated by its steepest stretch, like a real resort.</div>';
    h += snowInspectHTML(o);
    if (o.cat) h += '<div class="tip"><b>⋯ Catwalk.</b> A flat path anyone can take between trails. Scared skiers use it to bail out of runs that are too hard. It doesn’t count as a run.</div>';
    else h += '<div><div class="cap" style="margin-bottom:6px">RATING</div><div class="chips">' + chip('tlevel', 'auto', 'Auto', o.auto) + [0, 1, 2, 3].map((l) => chip('tlevel', l, sym(l) + ' ' + LEVELS[l].short, !o.auto && o.level === l)).join('') + '</div></div>';
    const dTag = (d) => G.meta.sandbox || !d ? '' : d > 0 ? priceTag(d).replace('">', '">+') : ' <span class="cost back">−' + fmt(-d) + '</span>';
    const tnow = trailCost(o), gnow = groomCost(o);
    h += '<div><div class="cap" style="margin-bottom:6px">WIDTH · HOW MANY SKIERS IT CARRIES</div><div class="chips">' + Object.keys(WIDTHS).map((k) => chip('twidth', k, WIDTHS[k].name + (o.width === k ? '' : dTag(trailCostFor(o.len, k) - tnow)), o.width === k, WIDTHS[k].unlock)).join('') + '</div></div>';
    if (!o.cat) h += '<div><div class="cap" style="margin-bottom:6px">SURFACE</div><div class="chips">' + Object.keys(SURF).map((k) => chip('tsurf', k, SURF[k].name, o.surface === k, SURF[k].unlock)).join('') + '</div>' +
      (G.meta.sandbox ? '' : '<div class="sub" style="margin-top:6px">' + (gnow ? 'Grooming costs <b>' + gnow + ' points a night</b>. Make it ungroomed to stop paying, but beginners will avoid it.' : 'Ungroomed: no nightly cost. Groomed would cost ' + Math.ceil(o.len / 100) * GROOM_COST[o.width] + ' a night.') + (o.rough ? ' <b style="color:#B02A1D">Skipped last night: skiing rough today.</b>' : '') + '</div>') + '</div>';
    if (!o.cat) {
      const F = feats(o), pnow = parkCost(o);
      h += '<div><div class="cap" style="margin-bottom:6px">TERRAIN PARK · DRAWS PARK RIDERS</div><div class="chips">' + chip('pkon', '0', 'Off' + (o.pk && pnow && !G.meta.sandbox ? ' <span class="cost back">−' + fmt(pnow) + '</span>' : ''), !o.pk) + chip('pkon', '1', 'Terrain park', !!o.pk) + '</div>';
      if (o.pk) h += '<div class="sub" style="margin-top:6px"><b>' + RANK_NAMES[parkRank(o)] + ' park</b> · ' + F.length + ' feature' + (F.length === 1 ? '' : 's') + (F.length ? ': ' + [...new Set(F.map((f) => FEAT[f.k].name.toLowerCase()))].join(', ') : '') + '. ' + (F.length ? 'Draws about ' + Math.round(parkDraw(o) * (o.ropeServed ? 150 : 100)) + '% more skiers' + (o.ropeServed ? ', boosted by its rope tow' : '; a rope tow up to its start draws half again as many') + '.' : 'Add features to draw park riders.') + '</div><button class="plain gold-btn" data-act="park-edit" style="margin-top:6px">Edit park features</button>';
      else h += '<div class="sub" style="margin-top:6px">Turn it into a terrain park, then drag jumps, rails, boxes and a halfpipe onto it. Park riders are an extra crowd.</div>';
      h += '</div>';
    }
    const lc = Math.ceil(o.len / 100) * LIGHT_COST;
    h += '<div><div class="cap" style="margin-bottom:6px">NIGHT SKIING</div><div class="chips">' + chip('lit', 0, 'Dark' + (o.lit && !G.meta.sandbox ? ' <span class="cost back">−' + fmt(lc) + '</span>' : ''), !o.lit) + chip('lit', 1, 'Lights' + (o.lit ? '' : priceTag(lc).replace('">', '">+')), !!o.lit) + '</div>' +
      '<div class="sub" style="margin-top:6px">' + (o.lit ? 'Open until 9 PM, with the lifts that serve it. Night skiers arrive after 4 PM.' : 'Light it to keep it open after dark and bring in a night crowd.') + '</div></div>';
    const ev = eventTomorrow(), sc = scnActive();
    if (sc && sc.k === 'race' && !sc.over && !o.cat) h += sc.course === o.id ? '<div class="tip"><b>World Cup course.</b> ' + cupChecks(o).map((x) => (x.ok ? '✓ ' : '✕ ') + x.t).join(' · ') + '</div>' : '<button class="plain" data-act="cup-course">Make this the World Cup course</button>';
    if (o.level >= 1 && !o.cat) h += ev && ev.kind === 'race' && ev.trail === o.id ? '<div class="tip"><b>Race day tomorrow here.</b> Only racers can ski it. <button class="plain" data-act="cancel-event" style="height:32px;margin-top:6px">Cancel the race</button></div>'
      : '<button class="plain" data-act="race"' + (ev || eventToday() ? ' disabled' : '') + '>Host a race here tomorrow' + priceTag(EVENT.race.cost) + '</button>';
    if (o.avy) h += '<div class="tip"><b>Closed for avalanche control.</b> ' + (o.avyHut === 'none' ? 'No patrol hut reaches it, so it stays closed today. Build or upgrade a patrol hut nearby.' : Math.round((o.avyP || 0) * 100) + '% cleared. ' + (o.avyFirst ? 'Patrol is working on it first.' : '<button class="plain" data-act="avy-first" style="height:32px;margin-top:6px">Clear this one first</button>')) + '</div>';
    else if (avyTerrain(o)) h += '<div class="sub">Steep and ungroomed: after a night of new snow it stays closed until patrol does avalanche control.</div>';
    h += '<div class="sub">Patrol coverage: ' + Math.round((o.cov || 0) * 100) + '%' + ((o.cov || 0) < 0.5 ? ' · falls here wait a long time for help' : '') + '</div>';
    h += '<div class="sub" id="insLive"></div><button class="danger" data-act="delete">Remove trail</button>';
  } else if (s.kind === 'lift') {
    h += '<div class="field"><input type="text" id="insName" maxlength="28" aria-label="Lift name" value="' + esc(o.name) + '"></div>';
    h += '<div class="sub">' + esc(o.spec.label) + ' · ' + fmt(o.spec.pph) + ' riders / hr · ' + fmt((o.b.h - o.a.h) * G.world.vert) + ' ft vertical · ' + Math.max(1, Math.round(o.spec.ride / 60)) + ' min ride' + (o.open ? '' : ' · <b style="color:#B02A1D">' + (o.broken ? 'stopped' : o.hold ? 'wind hold' : o.off ? 'parked' : o.unpaid ? 'unpaid' : o.closed ? 'closed tonight' : 'not connected') + '</b>') + '</div>';
    const now = liftCost(o.type, o.fast), diffTag = (c) => { const d = c - now; return G.meta.sandbox || !d ? '' : d > 0 ? priceTag(d).replace('">', '">+') : ' <span class="cost back">−' + fmt(-d) + '</span>'; };
    h += '<div><div class="cap" style="margin-bottom:6px">UPGRADE OR CHANGE' + (G.meta.sandbox ? '' : ' · COST DIFFERENCE IN POINTS') + '</div><div class="chips">' + Object.keys(LIFT_TYPES).map((k) => chip('ltype', k, LIFT_TYPES[k].name + (o.type === k ? '' : diffTag(liftCost(k, o.fast))), o.type === k, LIFT_TYPES[k].unlock)).join('') + '</div></div>';
    if (LIFT_TYPES[o.type].chair) h += '<div class="chips">' + chip('lfast', '0', 'Fixed-grip' + (o.fast ? diffTag(liftCost(o.type, false)) : ''), !o.fast) + chip('lfast', '1', 'High-speed' + (o.fast ? '' : diffTag(liftCost(o.type, true))), o.fast, 'fast') + '</div>';
    if (!G.meta.sandbox) {
      h += '<div class="sub">Worth ' + fmt(now) + ' points. Removing it gives them all back.</div>';
      h += '<div class="tip"><b>Costs ' + liftRunCost(o) + ' points a day to run.</b> ' + (o.off ? 'It’s parked: no running cost, and no skiers ride it.' : o.unpaid ? '<b style="color:#B02A1D">Closed today: there weren’t enough points to run it.</b>' : 'Park it on quiet days to save points.') +
        '<div class="chips" style="margin-top:8px">' + chip('loff', '0', 'Running', !o.off) + chip('loff', '1', 'Parked', !!o.off) + '</div></div>';
    }
    if (o.type === 'gondola') {
      h += '<div><div class="cap" style="margin-bottom:6px">MID-STATION</div>' + (o.m
        ? '<div class="sub">Skiers can get on and off here, and the cable can turn here, up to 135°. Drag its handle to move it. Trails can start or end in its circle.</div><button class="plain" data-act="mid-remove" style="height:34px;margin-top:6px">Remove mid-station' + (G.meta.sandbox ? '' : ' <span class="cost back">−' + fmt(MID_COST) + '</span>') + '</button>'
        : '<div class="sub">Add a stop along the way. It can also be a pivot: the cable turns there, so a gondola can bend round a ridge or into another valley.</div><button class="plain" data-act="mid-add" style="height:34px;margin-top:6px">' + (UI.midPick === o ? 'Tap the map to place it…' : 'Add a mid-station' + priceTag(MID_COST)) + '</button>') +
        '<div class="sub" style="margin-top:6px">Cabins go both ways, so a gondola’s stations can sit at any height: up a peak, across to another base, or over a ridge. Skiers ride it up or across, and ride it down (download) when the terrain is too hard.</div></div>';
    }
    h += reliabilityHTML(o);
    if (canSingles(o)) h += '<div><div class="cap" style="margin-bottom:6px">SINGLES LINE</div><div class="chips">' + chip('singles', '0', 'Off', !o.singles) + chip('singles', '1', 'On' + (o.singles || G.meta.sandbox ? '' : ' <span class="cost">+' + SINGLES_RUN + '/day</span>'), !!o.singles) + '</div>' +
      '<div class="sub" style="margin-top:6px">' + (o.singles ? 'Solo skiers fill empty seats: chairs leave about 97% full.' : 'Groups leave seats empty: chairs leave about ' + Math.round(seatFill(o) * 100) + '% full. A singles line fills them.') + '</div></div>';
    if (!UI.area) h += '<button class="plain" data-act="design-top">Design the top area' + (o.m ? '' : '') + '</button>';
    h += '<div class="sub" id="insLive"></div><button class="danger" data-act="delete">Remove lift</button>';
  } else if (s.kind === 'building' && o.type === 'parking') {
    const B = BLD.parking, f = lotFill('B' + o.id);
    h += '<div style="font-size:17px;font-weight:700">' + B.name + '</div><div class="sub">' + B.note + '</div>';
    h += '<div class="sub">' + fmt(f) + ' of ' + fmt(B.seats) + ' spaces taken · ' + (o.node ? fmt(o.dist * FT) + ' ft from ' + (G.lodges.length > 1 ? 'the nearest lodge' : 'the lodge') : '<b style="color:#B02A1D">too far from a lodge</b>') + '</div>';
    if (o.node) h += '<div><div class="cap" style="margin-bottom:6px">SHUTTLE BUS</div><div class="chips">' + chip('shuttle', '0', 'Walk', !o.shuttle) + chip('shuttle', '1', 'Shuttle' + (G.meta.sandbox ? '' : ' <span class="cost">+' + SHUTTLE_RUN + '/day</span>'), !!o.shuttle) + '</div>' +
      '<div class="sub" style="margin-top:6px">' + (o.shuttle ? (o.unpaid ? '<b style="color:#B02A1D">Not running today: there weren’t enough points.</b>' : 'A bus brings skiers to the lodge, so nobody walks.') : lotFar(o) ? '<b>That’s a long walk.</b> Skiers who park here arrive grumpy. A shuttle fixes it.' : 'Close enough to walk.') + '</div></div>';
    h += '<div class="tip">Drag it on the map to move it. Worth ' + fmt(B.cost) + ' points; removing it gives them back. All your parking: ' + fmt(parkingCap()) + ' spaces.</div>';
    h += '<button class="danger" data-act="delete">Remove parking lot</button>';
  } else if (s.kind === 'building') {
    const B = BLD[o.type];
    h += '<div style="font-size:17px;font-weight:700">' + B.name + '</div><div class="sub">' + B.note + '</div>';
    h += '<div class="sub">' + (B.seats ? o.inside + ' of ' + seats(o) + ' seats in use · ' + o.served + ' visits today' + (SPEND[o.type] && !G.meta.sandbox ? ' · earns ' + SPEND[o.type] + ' a visit' : '') : 'Your fleet: ' + catCount() + ' snowcats, enough to groom about ' + fmt(catCount() * CAT_REACH * FT / 5280) + ' miles of trail a night') + (o.node ? '' : ' · <b style="color:#B02A1D">too far from the mountain</b>') + '</div>';
    h += '<div class="tip">Drag it on the map to move it. Worth ' + fmt(B.cost) + ' points; removing it gives them back.</div>';
    h += '<button class="danger" data-act="delete">Remove ' + B.name.toLowerCase() + '</button>';
  } else if (s.kind === 'patrol') {
    const now = patrolCost(o), tag = (k) => { const d = PATROL.cost[k] - now; return G.meta.sandbox || !d ? '' : d > 0 ? priceTag(d).replace('">', '">+') : ' <span class="cost back">−' + fmt(-d) + '</span>'; };
    const n = G.trails.filter((t) => Math.hypot(t.S.xs[t.S.n >> 1] - o.x, t.S.ys[t.S.n >> 1] - o.y) <= patrolRadius(o)).length;
    h += '<div style="font-size:17px;font-weight:700">' + PATROL.names[o.level - 1] + '</div><div class="sub">Covers a ' + fmt(patrolRadius(o) * 2 * FT) + ' ft circle · ' + n + ' trails nearby · ' + o.handled + ' skiers helped today</div>';
    h += '<div><div class="cap" style="margin-bottom:6px">UPGRADE · BIGGER CIRCLE</div><div class="chips">' + [0, 1, 2].map((k) => chip('plevel', k + 1, PATROL.short[k] + (o.level === k + 1 ? '' : tag(k)), o.level === k + 1)).join('') + '</div></div>';
    h += '<div class="tip">Drag the hut on the map to move it. Falls inside its circle get help in a minute or two; falls outside any circle wait about 15 minutes.</div>';
    h += '<button class="danger" data-act="delete">Remove patrol hut</button>';
  } else {
    h += '<div style="font-size:17px;font-weight:700">Base lodge</div><div class="sub">Skiers arrive here in the morning and head home from here. Anything that starts or ends in its circle is connected to it.</div>';
    if (!UI.area) h += '<button class="plain gold-btn" data-act="design-base">Design this area</button><div class="sub">A close-up of the base: building slots round a plaza that faces the big lift, walkways, and big handles for precise moves.</div>';
    h += '<div class="tip">Drag the gold dot on the map to move it. Trail ends in its area come along.</div>';
    const ev = eventTomorrow();
    h += ev && ev.kind === 'festival' && ev.lodge === o.id ? '<div class="tip"><b>Festival tomorrow here.</b> 20% more skiers, and après bars fill up. <button class="plain" data-act="cancel-event" style="height:32px;margin-top:6px">Cancel the festival</button></div>'
      : '<button class="plain" data-act="festival"' + (ev || eventToday() ? ' disabled' : '') + '>Hold a festival here tomorrow' + priceTag(EVENT.festival.cost) + '</button>';
    h += G.lodges.length > 1 ? '<button class="danger" data-act="delete">Remove lodge</button>' : '<div class="sub">This is your only lodge, so it has to stay.</div>';
  }
  return h;
}
function liveText() {
  const el = $('insLive'), s = UI.sel;
  if (!el || !s) return;
  if (s.kind === 'trail') { let n = 0; for (const k of G.skiers) if (k.tr === s.obj && k.st === SKI) n++; el.textContent = n + ' skiing it now · ' + fmt(s.obj.laps) + ' runs today'; }
  else if (s.kind === 'lift') el.textContent = s.obj.queue.length + ' in line · ' + Math.round(waitOf(s.obj)) + ' min wait · ' + fmt(s.obj.rides) + ' riders today';
}
function renderSide() {
  if (!G.meta) return;
  for (const b of document.querySelectorAll('.tabs button')) b.classList.toggle('on', b.dataset.tab === UI.tab && !UI.sel && !UI.area);
  const p = $('panel');
  updateFab();
  if (UI.area) renderArea();
  if (UI.parkEd) renderParkBar();
  if (UI.sel) { p.innerHTML = inspectorHTML(); liveText(); }
  else if (UI.parkEd) p.innerHTML = parkHTML();
  else if (UI.area) p.innerHTML = areaHTML();
  else p.innerHTML = UI.tab === 'mountain' ? mountainHTML() : UI.tab === 'demand' ? requestsHTML() + demandHTML() : milestonesHTML();
}
// fromMap: picked by tapping the map. On phones that keeps the sheet closed so the handles stay in view.
function select(kind, obj, fromMap) {
  UI.sel = obj ? { kind, obj } : null; UI.hoverHandle = null;
  renderSide(); renderHint(); updateFab();
  if (obj && !(fromMap && isNarrow())) setSide(true);
}
function selName() {
  const s = UI.sel; if (!s) return '';
  return s.kind === 'lodge' ? 'lodge' : s.kind === 'patrol' ? PATROL.names[s.obj.level - 1].toLowerCase() : s.obj.name;
}
function updateFab() {
  const b = $('sideFab'); if (!b) return;
  const name = selName();
  b.lastChild.textContent = name ? 'Edit ' + (name.length > 18 ? name.slice(0, 17) + '…' : name) : 'Status';
}
// Side panel: open by default on wide screens, closed on phones, where it is a bottom sheet.
function isNarrow() { return !!(window.matchMedia && window.matchMedia('(max-width: 920px)').matches); }
function sideOpen() { return !document.body.classList.contains('side-closed'); }
function setSide(open) {
  $('side').classList.toggle('open', open);
  document.body.classList.toggle('side-closed', !open);
  $('sideBtn').setAttribute('aria-expanded', open ? 'true' : 'false');
}

// ---------------------------------------------------------------- building actions
function snapAt(x, y, skip) {
  const w = G.world;
  return findSnap(clamp(x, 20, w.W - 20), clamp(y, 20, w.H - 20), clamp(14 / cam.z, 12, 45), skip);
}
// The station or lodge a snap belongs to: the node itself, or the circle it falls in.
function hostOf(sn) { return sn.node ? (sn.node.pad ? sn.node : padHostAt(sn.x, sn.y)) : sn.pad || null; }
function updatePreview() {
  const h = UI.hover; UI.preview = null;
  if (!h) return;
  if (UI.tool === 'lift' && UI.liftA) {
    const bad = liftProblem(UI.liftA.x, UI.liftA.y, h.x, h.y, UI.liftType), len = Math.hypot(h.x - UI.liftA.x, h.y - UI.liftA.y);
    const rise = (hAt(h.x, h.y) - hAt(UI.liftA.x, UI.liftA.y)) * G.world.vert;
    const cost = liftCost(UI.liftType, UI.liftFast), broke = !canAfford(cost);
    UI.preview = { bad: !!bad || broke, text: bad && rise < 30 ? 'Must go uphill (gondolas can go any way)' : broke ? 'Needs ' + fmt(cost) + ' points' : (UI.liftType === 'gondola' && rise < 30 ? (rise > -30 ? 'Level' : fmt(-rise) + ' ft down') : fmt(rise) + ' ft up') + ' · ' + fmt(liftSpec(UI.liftType, UI.liftFast, len).pph) + ' / hr' + (G.meta.sandbox ? '' : ' · ' + fmt(cost) + ' pts') };
  } else if (UI.tool === 'trail' && UI.draw) {
    const pts = UI.touch ? UI.draw.pts : UI.draw.pts.concat([[h.x, h.y]]);   // a finger has no hover point
    if (pts.length < 2) return;
    const S = sampleTrail(pts), an = drawAn(S);
    const tc = drawCost(S.len), broke = !canAfford(tc), stop = drawBlock(an, false);
    UI.preview = { S, an, bad: !!stop || broke, text: stop ? stop : broke ? 'Needs ' + fmt(tc) + ' points' : an.cat ? '⋯ Catwalk · ' + (an.drop >= 0 ? fmt(an.drop) + ' ft down' : 'ends ' + fmt(-an.drop) + ' ft higher') + (G.meta.sandbox ? '' : ' · ' + fmt(tc) + ' pts') : LEVELS[an.level].sym + ' ' + fmt(Math.max(0, an.drop)) + ' ft drop · ' + Math.round(an.max_pitch) + '°' + (G.meta.sandbox ? '' : ' · ' + fmt(tc) + ' pts') };
  } else if (!UI.touch && (UI.tool === 'trail' || UI.tool === 'lift' || UI.tool === 'lodge')) UI.preview = { text: fmt(feetAt(h.x, h.y)) + ' ft' };   // elevation under the mouse
}
// The trail being drawn: a run at the chosen level, or a catwalk.
function drawAn(S) { return analyzeAny(S, UI.level === 'cat', UI.level === 'cat' ? null : UI.level); }
function drawCost(len) { return Math.ceil(trailCostFor(len, UI.width) * (UI.level === 'cat' ? 0.5 : 1)); }
function drawBlock(an, final) {   // short text if this drawing can't be built, else ''
  if (an.cat) return an.bumps ? 'Too much uphill for a catwalk' : final && an.endsHigh ? 'A catwalk can’t end higher than it starts' : '';
  return an.climbs ? (an.level === 0 ? 'Greens can’t climb' : 'Too much uphill') : '';
}
function climbMessage(lv) {
  return lv === 0 ? '<b>Green trails can’t climb.</b> Keep it heading downhill, or rate it blue or black to allow a short rise.' : '<b>That’s too much uphill.</b> Skiers can coast up a short rise after a good drop, but not this far. Add a lift, or end the trail before the climb.';
}
function finishTrail(endSnap) {
  const d = UI.draw;
  if (!d || d.pts.length < 2) { toast('Add at least one more point downhill before finishing.', 'warn'); return; }
  const an = drawAn(sampleTrail(d.pts));
  if (an.cat && drawBlock(an, true)) { toast('<b>' + drawBlock(an, true) + '.</b> Catwalks are flat paths: little bumps are fine, but the end can’t be higher than the start.', 'warn', 5000); return; }
  if (!an.cat && an.climbs) { toast(climbMessage(an.level), 'warn', 5000); return; }
  if (!an.ok) { toast(an.cat ? '<b>That catwalk is too short.</b>' : '<b>Trails have to end lower than they start.</b>', 'warn'); return; }
  const last = d.pts[d.pts.length - 1];
  const tc = drawCost(sampleTrail(d.pts).len);
  if (!canAfford(tc)) { notEnough(tc); return; }
  checkpoint('build a trail');
  const t = createTrail(d.pts, d.snapA, endSnap || snapAt(last[0], last[1]), { level: UI.level === 'cat' ? 0 : UI.level, cat: UI.level === 'cat', width: UI.width, surface: UI.surface });
  HIST.undo[HIST.undo.length - 1].label = 'build ' + t.name;
  UI.draw = null; UI.drawRedo = []; UI.preview = null;
  renderHint(); renderSide();
  toast('<b>' + esc(t.name) + '</b> is open: ' + (t.cat ? 'a catwalk' : LEVELS[t.level].sym + ' ' + LEVELS[t.level].name.toLowerCase()) + ', ' + WIDTHS[t.width].name.toLowerCase() + '.' + (G.meta.sandbox ? '' : ' Cost ' + fmt(trailCost(t)) + ' points' + (groomCost(t) ? ', ' + groomCost(t) + ' a night to groom.' : '.')) + (t.open ? '' : ' It isn’t connected to a lodge yet.'));
  updatePoints();
}
function clickAt(x, y, ev) {
  if (UI.pickStart) { UI.startSpot = { x, y }; renderStartPick(); return; }
  if (UI.midPick) { placeMid(UI.midPick, x, y); return; }
  const t = UI.tool, sn = snapAt(x, y);
  if (t === 'select') {
    if (UI.parkEd && parkClick(x, y)) return;
    if (UI.area && areaClick(x, y)) return;
    const sk = cam.z >= 0.9 && !UI.area ? skierAt(x, y, (UI.touch ? 7 : 4) / cam.z) : null;   // only a tap right on a dot; trails win otherwise
    if (sk) { follow(sk); return; }
    const hit = pickAt(x, y, (UI.touch ? 16 : 10) / cam.z);
    if (UI.follow) follow(null);
    select(hit && hit.kind, hit && hit.obj, true);
    if (hit && UI.lens) { const why = lensWhy(hit.kind, hit.obj); if (why) toast(why, '', 5000); }
    if (!hit && isNarrow() && !UI.area) setSide(false);   // tapping open map on a phone puts the panel away
    return;
  }
  if (t === 'lift') {
    const cost = liftCost(UI.liftType, UI.liftFast);
    if (!canAfford(cost)) { notEnough(cost); UI.liftA = null; renderHint(); return; }
    if (needsPermit(UI.liftType) && permits() <= 0) { noPermit(); UI.liftA = null; renderHint(); return; }
    if (!inZone(sn.x, sn.y)) { toast(zoneMessage(), 'warn', 5000); return; }
    if (!UI.liftA) { UI.liftA = sn; renderHint(); return; }
    const bad = liftProblem(UI.liftA.x, UI.liftA.y, sn.x, sn.y, UI.liftType);
    if (bad) { toast('<b>' + bad + '</b>', 'warn'); return; }
    checkpoint('build a lift');
    const l = createLift(UI.liftA, sn, UI.liftType, UI.liftFast);
    HIST.undo[HIST.undo.length - 1].label = 'build ' + l.name;
    UI.liftA = null; UI.preview = null; renderHint(); renderSide();
    toast('<b>' + esc(l.name) + '</b> is running: ' + fmt(l.spec.pph) + ' riders an hour.' + (l.a.reach ? '' : ' Its bottom station is too far from a lodge or trail for skiers to reach.'));
    return;
  }
  if (t === 'trail') {
    if (UI.draw && ev && ev.altKey) { removeDrawPoint(toScreenX(x), toScreenY(y)); return; }
    if (!inZone(sn.x, sn.y)) { toast(zoneMessage(), 'warn', 5000); return; }
    if (!UI.draw) { UI.draw = { pts: [[sn.x, sn.y]], snapA: sn }; UI.drawRedo = []; renderHint(); return; }
    const d = UI.draw, last = d.pts[d.pts.length - 1];
    if (Math.hypot(sn.x - last[0], sn.y - last[1]) < 10 / cam.z + 4) { finishTrail(null); return; }
    const an = drawAn(sampleTrail(d.pts.concat([[sn.x, sn.y]])));
    if (drawBlock(an, false)) { toast(an.cat ? '<b>Too much uphill for a catwalk.</b> Keep it close to level.' : climbMessage(an.level), 'warn', 5000); return; }
    d.pts.push([sn.x, sn.y]); UI.drawRedo = [];
    const host = hostOf(sn), startHost = hostOf(d.snapA);
    if (sn.trail || (host && host !== startHost) || (!host && sn.node && sn.node !== d.snapA.node)) finishTrail(sn);
    else { renderHint(); updateUndoButtons(); }
    return;
  }
  if (t === 'facility') {
    if (UI.bType === 'path') return;                  // footpaths are painted (see brushAt)
    const type = UI.bType || 'hut', cost = BLD[type].cost;
    if (!inZone(x, y)) { toast(zoneMessage(), 'warn', 5000); return; }
    if (type === 'parking' && !G.lodges.some((L) => Math.hypot(L.node.x - x, L.node.y - y) <= LOT_MAX)) { toast('<b>Too far from a lodge.</b> Parking lots need to be within ' + miles(LOT_MAX) + ' mi of a lodge.', 'warn'); return; }
    if (type !== 'parking' && !nearestNodeTo(x, y, LINK_R)) { toast('<b>Too far from the mountain.</b> Build it near a lift station, lodge or trail so skiers can reach it.', 'warn'); return; }
    if (!canAfford(cost)) { notEnough(cost); return; }
    checkpoint('build a ' + BLD[type].name.toLowerCase());
    addBuilding(type, clamp(x, 20, G.world.W - 20), clamp(y, 20, G.world.H - 20));
    rebuildGraph(); renderSide(); updatePoints();
    const nb = G.buildings[G.buildings.length - 1];
    toast('<b>' + BLD[type].name + ' built.</b> ' + (type === 'parking' && nb.node ? 'It holds ' + BLD.parking.seats + ' skiers’ cars, ' + fmt(nb.dist * FT) + ' ft from the lodge.' + (lotFar(nb) ? ' That’s a long walk: select it to add a shuttle bus.' : '') : BLD[type].note));
    return;
  }
  if (t === 'patrol') {
    const cost = PATROL.cost[0];
    if (!inZone(x, y)) { toast(zoneMessage(), 'warn', 5000); return; }
    if (!canAfford(cost)) { notEnough(cost); return; }
    checkpoint('build a patrol hut');
    addPatrol(clamp(x, 20, G.world.W - 20), clamp(y, 20, G.world.H - 20), 1);
    rebuildGraph(); renderSide(); updatePoints();
    const n = G.trails.filter((tr) => tr.cov > 0.5).length;
    toast('<b>Patrol hut built.</b> It covers ' + n + ' trail' + (n === 1 ? '' : 's') + '. Select it to upgrade it for a bigger circle.');
    return;
  }
  if (t === 'lodge') {
    if (!has('lodge')) { toast('Extra lodges unlock with the <b>Smooth operator</b> milestone.', 'warn'); return; }
    if (!inZone(sn.x, sn.y)) { toast(zoneMessage(), 'warn', 5000); return; }
    checkpoint('build a lodge'); createLodge(sn); renderSide(); toast('<b>New lodge built.</b> Skiers will start arriving here too.');
  }
}
function eraseObj(hit) {
  if (hit.kind === 'lodge' && G.lodges.length < 2) { toast('Your last lodge has to stay.', 'warn'); return; }
  if (hit.kind === 'building') {
    checkpoint('remove the ' + BLD[hit.obj.type].name.toLowerCase()); removeBuilding(hit.obj); rebuildGraph();
    toast(BLD[hit.obj.type].name + ' removed' + (G.meta.sandbox ? '.' : ', ' + fmt(BLD[hit.obj.type].cost) + ' points back.'));
    if (UI.sel && UI.sel.obj === hit.obj) UI.sel = null;
    renderSide(); updatePoints(); return;
  }
  if (hit.kind === 'patrol') {
    checkpoint('remove a patrol hut'); removePatrol(hit.obj); rebuildGraph();
    toast('Patrol hut removed' + (G.meta.sandbox ? '.' : ', ' + fmt(patrolCost(hit.obj)) + ' points back.'));
    if (UI.sel && UI.sel.obj === hit.obj) UI.sel = null;
    renderSide(); updatePoints(); return;
  }
  checkpoint('remove ' + (hit.kind === 'lodge' ? 'a lodge' : hit.obj.name));
  if (hit.kind === 'lodge') { if (!removeLodge(hit.obj)) { toast('Your last lodge has to stay.', 'warn'); return; } toast('Lodge removed.'); }
  else if (hit.kind === 'lift') { removeLift(hit.obj); toast('<b>' + esc(hit.obj.name) + '</b> removed' + (G.meta.sandbox ? '.' : ', ' + fmt(liftCost(hit.obj.type, hit.obj.fast)) + ' points back.')); updatePoints(); }
  else { const back = parkCost(hit.obj); removeTrail(hit.obj); toast('<b>' + esc(hit.obj.name) + '</b> removed' + (back && !G.meta.sandbox ? ', ' + fmt(back) + ' park points back.' : '.')); updatePoints(); }
  if (UI.sel && UI.sel.obj === hit.obj) UI.sel = null;
  renderSide();
}
function pathPaint() { return UI.tool === 'facility' && UI.bType === 'path'; }
function brushAt(x, y) {
  if (pathPaint()) {
    const k = paveAt(x, y, PAVE_R, true);
    if (k < 0 && !UI.paveWarned) { UI.paveWarned = true; notEnough(PAVE_COST); }
    if (k > 0) updatePoints();
    return;
  }
  if (UI.tool === 'erase' && G.paved && paveAt(x, y, UI.brush, false) > 0) updatePoints();
  const box = paintForest(x, y, UI.brush, UI.tool === 'trees' ? UI.density : 0);
  if (!box) return;
  if (UI.tool === 'trees') for (const t of G.trails) if (t.surface !== 't') { const S = t.S; for (let i = 0; i < S.n; i += 2) if (Math.abs(S.xs[i] - x) < UI.brush + 20 && Math.abs(S.ys[i] - y) < UI.brush + 20) paintForest(S.xs[i], S.ys[i], t.w / 2 + 6, 0); }
  bakeTrees(box);
}

// ---------------------------------------------------------------- pointer + keys
const ptrs = new Map();
let drag = null, pinch = null, spaceDown = false, spaceUsed = false, lastSpeed = 1;
function togglePause() { setSpeed(G.speed ? 0 : (lastSpeed || 1)); }
function zoomAt(sx, sy, f) {
  const wx = toWorldX(sx), wy = toWorldY(sy);
  cam.z = clamp(cam.z * f, fitZoom() * 0.85, 3);
  cam.x = wx - (sx - vw / 2) / cam.z; cam.y = wy - (sy - vh / 2) / cam.z;
  clampCam();
}
function fitView() { cam.z = fitZoom() * 0.96; cam.x = G.world.W / 2; cam.y = G.world.H / 2; clampCam(); }
function bindInput() {
  const pos = (e) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('pointerdown', (e) => {
    if (!G.meta) return;
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
    UI.touch = e.pointerType === 'touch';
    const p = pos(e); ptrs.set(e.pointerId, p);
    if (ptrs.size === 2) {
      const a = [...ptrs.values()];
      pinch = { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), z: cam.z, mx: (a[0].x + a[1].x) / 2, my: (a[0].y + a[1].y) / 2, cx: cam.x, cy: cam.y };
      drag = null; return;
    }
    const wx = toWorldX(p.x), wy = toWorldY(p.y);
    if (spaceDown) spaceUsed = true;
    if (UI.tool === 'select' && e.button === 0 && !spaceDown && !UI.map) {
      const slot = UI.area && slotAt(UI.area, wx, wy);
      const h = slot && !slot.s.b ? null : handleAt(p.x, p.y, e.pointerType === 'touch');   // an empty slot wins over a nearby handle
      if (h) {
        if (e.altKey) { removeBend(h); drag = null; return; }
        startEdit(h); drag = { edit: true, x0: p.x, y0: p.y, moved: false }; cv.style.cursor = 'grabbing'; return;
      }
    }
    drag = { x0: p.x, y0: p.y, cx: cam.x, cy: cam.y, moved: false, paint: false, hit: null, button: e.button };
    if (UI.tool === 'trail' && UI.draw && e.button === 0 && !e.altKey && !spaceDown) {
      const i = drawPointAt(p.x, p.y, e.pointerType === 'touch');
      if (i >= 0) { drag.drawPt = i; drag.orig = UI.draw.pts[i].slice(); }   // drag it to move; a plain tap still works as before
    }
    if ((UI.tool === 'trees' || UI.tool === 'erase' || pathPaint()) && e.button === 0 && !spaceDown && !UI.map) {
      if (UI.tool === 'erase') drag.hit = pickAt(wx, wy, 10 / cam.z);
      if (!drag.hit) { drag.paint = true; UI.paveWarned = false; checkpoint(pathPaint() ? 'pave a footpath' : UI.tool === 'trees' ? 'plant trees' : 'clear trees'); brushAt(wx, wy); }
    }
  });
  cv.addEventListener('pointermove', (e) => {
    if (!G.meta) return;
    const p = pos(e);
    if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, p);
    if (pinch && ptrs.size === 2) {
      const a = [...ptrs.values()], d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), mx = (a[0].x + a[1].x) / 2, my = (a[0].y + a[1].y) / 2;
      const wx = (pinch.mx - vw / 2) / pinch.z + pinch.cx, wy = (pinch.my - vh / 2) / pinch.z + pinch.cy;
      cam.z = clamp(pinch.z * d / (pinch.d || 1), fitZoom() * 0.85, 3);
      cam.x = wx - (mx - vw / 2) / cam.z; cam.y = wy - (my - vh / 2) / cam.z; clampCam();
      return;
    }
    const wx = toWorldX(p.x), wy = toWorldY(p.y);
    UI.alt = e.altKey;
    if (drag && drag.edit) {
      if (!drag.moved && Math.hypot(p.x - drag.x0, p.y - drag.y0) > 3) drag.moved = true;
      if (drag.moved) moveEdit(wx, wy);
      return;
    }
    if (drag) {
      const dx = p.x - drag.x0, dy = p.y - drag.y0;
      if (!drag.moved && Math.hypot(dx, dy) > (e.pointerType === 'touch' ? 12 : 5)) drag.moved = true;   // shaky taps still count as taps
      if (drag.drawPt != null && UI.draw) {
        if (drag.moved) {
          const i = drag.drawPt, last = UI.draw.pts.length - 1, sn = i === 0 || i === last ? snapAt(wx, wy) : { x: wx, y: wy };
          UI.draw.pts[i] = [sn.x, sn.y];
          if (i === 0) UI.draw.snapA = sn;
          UI.draw.endSnap = i === last ? sn : UI.draw.endSnap;
          UI.hover = sn; updatePreview();
        }
        return;
      }
      if (drag.paint) brushAt(wx, wy);
      else if (drag.moved) { cam.x = drag.cx - dx / cam.z; cam.y = drag.cy - dy / cam.z; clampCam(); cv.style.cursor = 'grabbing'; }
    }
    if (e.pointerType !== 'touch' && !(drag && drag.moved && !drag.paint)) {
      UI.hover = (UI.tool === 'trees' || UI.tool === 'erase' || UI.tool === 'select' || UI.tool === 'facility') ? { x: wx, y: wy } : snapAt(wx, wy);
      UI.hoverHandle = drag ? null : handleAt(p.x, p.y, false);
      UI.drawHot = drawPointAt(p.x, p.y);
      if (!drag) cv.style.cursor = UI.hoverHandle ? (UI.alt && !UI.hoverHandle.end ? 'pointer' : 'grab') : (UI.alt && UI.drawHot >= 0 ? 'pointer' : '');
      updatePreview();
    }
  });
  const up = (e) => {
    const p = ptrs.get(e.pointerId); ptrs.delete(e.pointerId);
    if (pinch) { if (ptrs.size < 2) pinch = null; drag = null; return; }
    cv.style.cursor = '';
    const d = drag; drag = null;
    if (d && d.edit) { if (e.type === 'pointercancel' || !d.moved) UI.edit = null; else commitEdit(); return; }
    if (d && d.drawPt != null && d.moved && UI.draw) {      // finished dragging a point of the trail being drawn
      const an = drawAn(sampleTrail(UI.draw.pts));
      if (drawBlock(an, false)) { UI.draw.pts[d.drawPt] = d.orig; toast(an.cat ? 'Too much uphill for a catwalk.' : climbMessage(an.level), 'warn', 5000); }
      updatePreview(); return;
    }
    if (d && d.paint) {                          // a stroke that changed nothing leaves no undo step
      const top = HIST.undo[HIST.undo.length - 1], f = G.world.forest;
      if (top) {
        let same = true;
        for (let k = 0; k < f.length; k++) if (f[k] !== top.forest[k]) { same = false; break; }
        if (same && top.paved) for (let k = 0; k < G.paved.length; k++) if (G.paved[k] !== top.paved[k]) { same = false; break; }
        if (same) dropCheckpoint();
      }
      return;
    }
    if (!d || !p || !G.meta || e.type === 'pointercancel') return;
    if (d.moved || d.button !== 0) return;
    const wx = toWorldX(p.x), wy = toWorldY(p.y);
    if (UI.map) return;
    if (UI.tool === 'erase') { if (d.hit) eraseObj(d.hit); return; }
    if (e.pointerType === 'touch') { UI.hover = snapAt(wx, wy); }
    clickAt(wx, wy, e);
    updatePreview();
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('pointerleave', (e) => { if (!drag && e.pointerType !== 'touch') { UI.hover = null; UI.preview = null; } });
  cv.addEventListener('wheel', (e) => { e.preventDefault(); if (!G.meta) return; const p = pos(e); zoomAt(p.x, p.y, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016))); }, { passive: false });

  $('railClock').addEventListener('click', clockSchedule);
  $('startPick').addEventListener('click', (e) => {
    const b = e.target.closest('[data-sp]'); if (!b) return;
    if (b.dataset.sp === 'reset') { UI.startSpot = null; renderStartPick(); }
    else finishStartPick(!!UI.startSpot);
  });
  $('points').addEventListener('click', (e) => { e.stopPropagation(); togglePtsPop(); $('points').blur(); });
  $('ptsPop').addEventListener('click', (e) => {
    const it = e.target.closest('[data-pp]'); if (!it) return;
    const [kind, id] = it.dataset.pp.split(':'), obj = (kind === 'lift' ? G.lifts : G.trails).find((o) => o.id === +id);
    togglePtsPop(false);
    if (obj) { setTool('select'); select(kind, obj); const x = kind === 'lift' ? (obj.a.x + obj.b.x) / 2 : obj.S.xs[obj.S.n >> 1], y = kind === 'lift' ? (obj.a.y + obj.b.y) / 2 : obj.S.ys[obj.S.n >> 1]; cam.x = x; cam.y = y; clampCam(); }
  });
  $('lensBar').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.lensCycle != null) cycleLens(); else setLens(b.dataset.lens || null);
  });
  $('followCard').addEventListener('click', (e) => { if (e.target.closest('[data-act="unfollow"]')) follow(null); });
  $('toast').addEventListener('click', (e) => {
    if (e.target.closest('[data-act="report"]')) { openReport(); $('toast').className = 'toast'; }
    const sl = e.target.closest('[data-act="show-lift"]');
    if (sl) { const l = G.lifts.find((x) => x.id === +sl.dataset.id); $('toast').className = 'toast'; if (l) { setTool('select'); select('lift', l); cam.x = (l.a.x + l.b.x) / 2; cam.y = (l.a.y + l.b.y) / 2; clampCam(); } }
    if (e.target.closest('[data-act="buy-land"]')) { $('toast').className = 'toast'; buyLand(); }
  });
  $('report').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (e.target === $('report') || (b && b.dataset.act === 'close-report')) { closeReport(); return; }
    if (!b) return;
    if (b.dataset.act === 'scn-new') { closeReport(); newMode = 'shoe'; openMenu(); return; }
    if (b.dataset.repLens) { closeReport(); setLens(b.dataset.repLens); return; }
    if (b.dataset.repGo) {
      const [kind, id] = b.dataset.repGo.split(':'), obj = (kind === 'lift' ? G.lifts : G.trails).find((o) => o.id === +id);
      closeReport();
      if (obj) { setTool('select'); select(kind, obj); cam.x = kind === 'lift' ? (obj.a.x + obj.b.x) / 2 : obj.S.xs[obj.S.n >> 1]; cam.y = kind === 'lift' ? (obj.a.y + obj.b.y) / 2 : obj.S.ys[obj.S.n >> 1]; clampCam(); }
    }
  });
  document.addEventListener('pointerdown', (e) => { if (ptsPopOpen() && !e.target.closest('#ptsPop') && !e.target.closest('#points')) togglePtsPop(false); });
  window.addEventListener('resize', () => { if (ptsPopOpen()) togglePtsPop(true); });
  window.addEventListener('keydown', (e) => {
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || UI.menu || !G.meta) return;
    const k = e.key;
    if (k === 'Alt') { UI.alt = true; return; }
    if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'Z')) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if ((e.ctrlKey || e.metaKey) && (k === 'y' || k === 'Y')) { e.preventDefault(); redo(); return; }
    if (k === 'Escape' && ptsPopOpen()) { togglePtsPop(false); return; }
    if (k === 'Escape' && !$('report').hidden) { closeReport(); return; }
    if (k === 'Escape' && UI.follow) { follow(null); return; }
    if (k === 'Escape' && UI.midPick) { UI.midPick = null; renderSide(); return; }
    if (k === 'Escape' && UI.parkEd && !UI.edit) { if (UI.parkEd.carry) { UI.parkEd.carry = null; renderSide(); } else leavePark(); return; }
    if (k === 'Escape' && UI.area && !UI.edit && !UI.draw && !UI.liftA) { if (UI.area.pick != null) { UI.area.pick = null; renderSide(); } else if (UI.sel) select(null, null); else leaveArea(); return; }
    if ((k === 'v' || k === 'V') && !e.metaKey && !e.ctrlKey) { cycleLens(); return; }
    if ((k === 'f' || k === 'F') && !e.metaKey && !e.ctrlKey) { if (UI.follow) follow(null); else followRandom(); return; }
    if (k === 'Escape') { if (UI.edit) { UI.edit = null; drag = null; } else if (UI.draw || UI.liftA) { UI.draw = null; UI.drawRedo = []; UI.liftA = null; UI.preview = null; renderHint(); } else if (UI.sel) select(null, null); else if (isNarrow() && sideOpen()) setSide(false); else if (UI.map) toggleMap(); }
    else if (k === 'Enter' && UI.draw) finishTrail(null);
    else if (k === 'Backspace' && UI.draw) { undo(); e.preventDefault(); }
    else if (k === ' ') { if (!e.repeat) { spaceDown = true; spaceUsed = false; } e.preventDefault(); }
    else if (k === '+' || k === '=') zoomAt(vw / 2, vh / 2, 1.25);
    else if (k === '-') zoomAt(vw / 2, vh / 2, 0.8);
    else if (/^[1-8]$/.test(k)) setTool(['select', 'lift', 'trail', 'trees', 'lodge', 'erase', 'patrol', 'facility'][+k - 1]);
    else if (/^[qwe]$/i.test(k) && !e.metaKey && !e.ctrlKey && !e.altKey) { if (cycleOpt('qwe'.indexOf(k.toLowerCase()))) e.preventDefault(); }
    else if (k === 'p' || k === 'P') togglePause();
    else if (k.startsWith('Arrow')) { const s = 120 / cam.z; cam.x += k === 'ArrowLeft' ? -s : k === 'ArrowRight' ? s : 0; cam.y += k === 'ArrowUp' ? -s : k === 'ArrowDown' ? s : 0; clampCam(); e.preventDefault(); }
  });
  window.addEventListener('keyup', (e) => {
    if (e.key === 'Alt') { UI.alt = false; return; }
    if (e.key !== ' ' || !spaceDown) return;
    spaceDown = false;
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || UI.menu || !G.meta) return;
    e.preventDefault();
    if (!spaceUsed) togglePause();
  });
}

// ---------------------------------------------------------------- top bar, panels, map view
function setSpeed(v) { if (v > 0) lastSpeed = v; G.speed = v; for (const b of $('speeds').children) b.classList.toggle('on', +b.dataset.speed === v); }
function toggleMap() {
  if (UI.area) leaveArea();
  if (UI.parkEd) leavePark();
  UI.map = !UI.map;
  $('stage').classList.toggle('mapmode', UI.map);
  $('stage').classList.toggle('goldframe', UI.map && has('gold'));
  $('mapBtnText').textContent = UI.map ? 'Back to building' : 'Trail map view';
  $('cartouche').hidden = !UI.map; $('legend').hidden = !UI.map;
  document.querySelector('.zoom').hidden = false; $('mini').hidden = UI.map; $('rail').style.visibility = UI.map ? 'hidden' : '';
  UI.draw = null; UI.liftA = null; UI.preview = null; UI.sel = null; renderSide();
  if (UI.map) {
    $('cartName').textContent = G.meta.name;
    const dot = (c, shape) => '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">' + (shape === 0 ? '<circle cx="7" cy="7" r="6.5" fill="' + c + '"/>' : shape === 1 ? '<rect x=".5" y=".5" width="13" height="13" fill="' + c + '"/>' : '<path d="M7 0L14 7L7 14L0 7Z" fill="' + c + '"/>') + '</svg>';
    let h = '<h2>Legend</h2>' + LEVELS.map((L, i) => '<div class="lg">' + dot(L.color, i) + L.name + '</div>').join('') + '<div class="lg">' + dot('#B23A2E', 0) + 'Lift</div><hr>';
    h += G.lifts.map((l, i) => '<div>' + (i + 1) + ' ' + esc(l.name) + '</div>').join('') || '<div>No lifts yet</div>';
    h += '<hr><div><b>' + G.lifts.length + ' lifts · ' + G.trails.length + ' trails</b></div><div>' + fmt(G.cap.vert_ft || 0) + ' ft lift-served vertical</div>';
    $('legend').innerHTML = h;
  }
  renderOpts(); renderHint();
}
function bindChrome() {
  $('rail').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && b.dataset.tool) setTool(b.dataset.tool); });
  $('undoBtn').addEventListener('click', undo);
  $('redoBtn').addEventListener('click', redo);
  window.addEventListener('blur', () => { UI.alt = false; });
  $('speeds').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setSpeed(+b.dataset.speed); });
  $('mapBtn').addEventListener('click', toggleMap);
  $('menuBtn').addEventListener('click', () => openMenu());
  $('sideBtn').addEventListener('click', () => setSide(!sideOpen()));
  $('sideClose').addEventListener('click', () => setSide(false));
  $('sideFab').addEventListener('click', () => setSide(true));
  window.addEventListener('resize', () => renderOpts());
  setSide(!isNarrow());
  $('zIn').addEventListener('click', () => zoomAt(vw / 2, vh / 2, 1.3));
  $('zOut').addEventListener('click', () => zoomAt(vw / 2, vh / 2, 1 / 1.3));
  $('zFit').addEventListener('click', fitView);
  $('resortName').addEventListener('input', (e) => { G.meta.name = e.target.value.slice(0, 28) || 'Resort'; G.dirty = true; });
  document.querySelector('.tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { if (UI.area) leaveArea(); if (UI.parkEd) leavePark(); UI.tab = b.dataset.tab; UI.sel = null; renderSide(); } });
  $('areaBar').addEventListener('click', (e) => { const b = e.target.closest('[data-area],[data-pdone]'); if (!b) return; if (b.dataset.pdone) leavePark(); else if (b.dataset.area === 'done') leaveArea(); });
  // Drag a park feature from the panel onto the trail.
  $('panel').addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-feat]'); if (!b || !UI.parkEd || e.button > 0) return; e.preventDefault(); UI.carryStart = { prev: UI.parkEd.carry }; startCarry(b.dataset.feat, e); });
  $('mini').addEventListener('pointerdown', (e) => {
    const r = e.target.getBoundingClientRect(), w = G.world, s = Math.max(r.width / w.W, r.height / w.H);
    cam.x = (e.clientX - r.left - (r.width - w.W * s) / 2) / s; cam.y = (e.clientY - r.top - (r.height - w.H * s) / 2) / s; clampCam();
  });
  $('hint').addEventListener('click', (e) => {
    const a = e.target.dataset.act;
    if (a === 'cancel') { UI.draw = null; UI.liftA = null; UI.preview = null; renderHint(); }
    if (a === 'finish') finishTrail(null);
    if (a === 'tips-on') setTips(true);
    if (a === 'tips-off') setTips(false);
  });
  $('opts').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const d = b.dataset;
    if (d.act === 'opts-toggle') { UI.optsOpen = !UI.optsOpen; renderOpts(); return; }
    if (d.btype) UI.bType = d.btype;
    if (d.lift) { UI.liftType = d.lift; if (!LIFT_TYPES[d.lift].chair) UI.liftFast = false; }
    if (d.fast) UI.liftFast = d.fast === '1';
    if (d.level) UI.level = d.level === 'auto' ? null : d.level === 'cat' ? 'cat' : +d.level;
    if (d.width) UI.width = d.width;
    if (d.surface) UI.surface = d.surface;
    if (d.density) UI.density = +d.density;
    if (d.brush) UI.brush = +d.brush;
    renderOpts(); renderHint(); updatePreview();
  });
  const panel = $('panel');
  panel.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const d = b.dataset, s = UI.sel;
    if (d.sel) {
      const [kind, id] = d.sel.split(':'), obj = (kind === 'lift' ? G.lifts : G.trails).find((o) => o.id === +id);
      if (obj) { select(kind, obj); cam.x = kind === 'lift' ? (obj.a.x + obj.b.x) / 2 : obj.S.xs[obj.S.n >> 1]; cam.y = kind === 'lift' ? (obj.a.y + obj.b.y) / 2 : obj.S.ys[obj.S.n >> 1]; if (isNarrow()) cam.y += $('side').offsetHeight / 2 / cam.z; clampCam(); }
      return;
    }
    if (d.goTab) { UI.tab = d.goTab; UI.sel = null; renderSide(); return; }
    if (d.pdone) { leavePark(); return; }
    if (d.feat && UI.parkEd) { const prev = UI.carryStart ? UI.carryStart.prev : UI.parkEd.carry; UI.carryStart = null; UI.parkEd.carry = prev === d.feat ? null : d.feat; renderSide(); renderParkBar(); if (UI.parkEd.carry && isNarrow()) setSide(false); return; }   // tap mode: then tap the trail
    if (d.unfeat != null && UI.parkEd) { const f = feats(UI.parkEd.t)[+d.unfeat]; if (f) removeFeat(UI.parkEd.t, f); return; }
    if (d.parkEv && UI.parkEd) { const t = UI.parkEd.t; if (scheduleEvent(d.parkEv, t.id)) { toast('<b>' + EVENT[d.parkEv].name + ' tomorrow</b> on ' + esc(t.name) + '. Expect a big park crowd.', 'gold'); renderSide(); updatePoints(); } return; }
    if (d.act === 'cancel-event' && UI.parkEd) { cancelEvent(); renderSide(); updatePoints(); return; }
    if (d.area === 'done') { leaveArea(); return; }
    if (d.area === 'tidy') { tidyArea(); return; }
    if (d.area === 'unpick') { UI.area.pick = null; renderSide(); return; }
    if (d.abuild) { buildInSlot(d.abuild); return; }
    if (d.selB) { const bb = G.buildings.find((x) => x.id === +d.selB); if (bb) select('building', bb); return; }
    if (d.act === 'follow') { followRandom(); return; }
    if (d.act === 'buy-land') { buyLand(); return; }
    if (d.act === 'move-start') { beginStartPick(); return; }
    if (d.act === 'report') { openReport(); return; }
    if (d.act === 'scn-result') { openScnResult(); return; }
    if (d.act === 'snow-lens') { setLens('snow'); return; }
    if (d.pass) { sellPasses(d.pass); renderSide(); updatePoints(); return; }
    if (d.act === 'cancel-event') { cancelEvent(); toast('Event cancelled, points returned.'); renderSide(); updatePoints(); return; }
    if (d.act === 'unselect') { select(null, null); return; }
    if (!s) return;
    const o = s.obj;
    if (d.act === 'design-base') { enterArea('base', o.node); return; }
    if (d.act === 'design-top') { enterArea('peak', o.b); return; }
    if (d.act === 'delete') { eraseObj(s); return; }
    if (d.act === 'race' || d.act === 'festival') {
      if (scheduleEvent(d.act, o.id)) { toast('<b>' + EVENT[d.act].name + ' tomorrow.</b> ' + (d.act === 'race' ? 'Racers will come to ' + esc(o.name) + '.' : 'Expect a bigger crowd and busy après bars.'), 'gold'); renderSide(); updatePoints(); }
      return;
    }
    if (d.act === 'mid-add') {
      if (!canAfford(MID_COST)) { notEnough(MID_COST); return; }
      UI.midPick = o; renderSide();
      toast('Tap where the mid-station should go for <b>' + esc(o.name) + '</b>. It can sit at any height, and the cable can turn there, up to 135°.', '', 6000);
      return;
    }
    if (d.act === 'mid-remove') {
      checkpoint('remove the mid-station from ' + o.name);
      o.m = null; geomLift(o); pruneNodes(); rebuildGraph(); remapRiders(o); renderSide(); updatePoints(); return;
    }
    if (d.act === 'backup') {
      const c = backupCost(o); if (!canAfford(c)) { notEnough(c); return; }
      checkpoint('add a backup motor to ' + o.name); o.backup = true; renderSide(); updatePoints();
      toast('<b>' + esc(o.name) + '</b> has a backup motor.' + (G.meta.sandbox ? '' : ' −' + fmt(c) + ' points.')); return;
    }
    if (d.act === 'overhaul') {
      const c = overhaulCost(o); if (!canAfford(c)) { notEnough(c); return; }
      if (!G.meta.sandbox) G.meta.earned -= c;
      o.built = G.meta.day; G.dirty = true; renderSide(); updatePoints();
      toast('<b>' + esc(o.name) + '</b> is overhauled and runs like new.' + (G.meta.sandbox ? '' : ' −' + fmt(c) + ' points.')); return;
    }
    if (d.shuttle != null) { const on = d.shuttle === '1'; if (!!o.shuttle === on) return; checkpoint((on ? 'add' : 'remove') + ' a shuttle bus'); o.shuttle = on; o.unpaid = false; renderSide(); updatePoints(); return; }
    if (d.act === 'cup-course') { const sc = scnActive(); if (sc) { sc.course = o.id; G.dirty = true; toast('<b>' + esc(o.name) + '</b> is the World Cup course.'); renderSide(); } return; }
    if (d.act === 'avy-first') { for (const t of G.trails) t.avyFirst = t === o; toast('Patrol will clear <b>' + esc(o.name) + '</b> first.'); renderSide(); return; }
    if (d.singles != null) { const on = d.singles === '1'; if (!!o.singles === on) return; checkpoint((on ? 'add a singles line to ' : 'remove the singles line from ') + o.name); G.wishBefore = null; o.singles = on; renderSide(); updatePoints(); return; }
    if (d.loff != null) {
      const off = d.loff === '1'; if (!!o.off === off) return;
      checkpoint((off ? 'park ' : 'reopen ') + o.name); G.wishBefore = null;   // parking isn't building
      o.off = off; applyClosures(); renderSide(); updatePoints(); return;
    }
    if (d.lit != null) {
      const on = d.lit === '1'; if (!!o.lit === on) return;
      const lc = Math.ceil(o.len / 100) * LIGHT_COST;
      if (on && !canAfford(lc)) { notEnough(lc); return; }
      checkpoint((on ? 'light ' : 'turn off lights on ') + o.name);
      o.lit = on; applyClosures(); renderSide(); updatePoints(); return;
    }
    if (d.pkon != null) {
      const on = d.pkon === '1';
      if (!!o.pk === on) { if (on) enterPark(o); return; }
      checkpoint((on ? 'make ' : 'remove the park on ') + o.name + (on ? ' a terrain park' : ''));
      o.pk = on; if (!on) o.feats = [];
      syncPark(o); o.risk = trailRisk(o); rebuildGraph(); updatePoints();
      if (on) enterPark(o); else renderSide();
      return;
    }
    if (d.act === 'park-edit') { enterPark(o); return; }
    if (d.plevel) {
      const cur = patrolCost(o), next = PATROL.cost[+d.plevel - 1];
      if (next === cur) return;
      if (next > cur && !canAfford(next - cur)) { notEnough(next - cur); return; }
      checkpoint('change a patrol hut');
      o.level = +d.plevel;
      rebuildGraph(); renderSide(); updatePoints(); return;
    }
    if (d.tlevel || d.twidth || d.tsurf || d.ltype || d.lfast) {
      if (d.tlevel) { const an = analyzeTrail(o.S, d.tlevel === 'auto' ? null : +d.tlevel); if (an.climbs) { toast(climbMessage(an.level), 'warn', 5000); return; } }
      if (d.ltype && LIFT_TYPES[d.ltype].surface && liftProblem(o.a.x, o.a.y, o.b.x, o.b.y, d.ltype)) { toast('This lift is too long to be a ' + LIFT_TYPES[d.ltype].name.toLowerCase() + '.', 'warn'); return; }
      if (d.ltype && d.ltype !== 'gondola' && liftProblem(o.a.x, o.a.y, o.b.x, o.b.y, d.ltype)) { toast('Only a gondola can run level or downhill. Its top has to be higher than its bottom first.', 'warn'); return; }
      if (d.twidth) { const diff = trailCostFor(o.len, d.twidth) - trailCost(o); if (diff > 0 && !canAfford(diff)) { notEnough(diff); return; } }
      if (d.ltype && !needsPermit(o.type) && needsPermit(d.ltype) && permits() <= 0) { noPermit(); return; }
      if (d.ltype || d.lfast) {
        const nt = d.ltype || o.type, nf = d.lfast ? d.lfast === '1' : (LIFT_TYPES[nt].chair && o.fast);
        const diff = liftCost(nt, nf) - liftCost(o.type, o.fast);
        if (diff > 0 && !canAfford(diff)) { notEnough(diff); return; }
      }
      checkpoint('change ' + o.name);
    }
    if (d.tlevel) {
      const want = d.tlevel === 'auto' ? null : +d.tlevel, an = analyzeTrail(o.S, want);
      o.auto = want == null; o.level = an.level; o.an = an;
    }
    if (d.twidth) { o.width = d.twidth; o.w = WIDTHS[o.width].w; o.lanes = WIDTHS[o.width].lanes; if (o.surface !== 't') clearTreesAlong(o); updatePoints(); }
    if (d.tsurf) { o.surface = d.tsurf; if (o.surface !== 't') clearTreesAlong(o); }
    if (d.ltype) {
      o.type = d.ltype; if (!LIFT_TYPES[o.type].chair) o.fast = false; o.built = G.meta.day; if (!canBackup(o)) o.backup = false; geomLift(o); clearTreesUnderLift(o);   // a new lift
    }
    if (d.lfast) { o.fast = d.lfast === '1'; geomLift(o); }
    rebuildGraph(); renderSide();
  });
  panel.addEventListener('input', (e) => {
    if (e.target.id === 'insName' && UI.sel) { UI.sel.obj.name = e.target.value.slice(0, 28) || 'Unnamed'; G.dirty = true; }
    if (e.target.id === 'setSandbox') {
      G.meta.sandbox = e.target.checked;
      if (!G.meta.sandbox) G.meta.earned = Math.max(G.meta.earned, pointsSpent());   // leaving sandbox never puts you in debt
      G.dirty = true; refreshUI(); updatePoints();
    }
    if (e.target.id === 'setTips') setTips(e.target.checked);
    if (e.target.id === 'setJackets') { G.meta.jackets = e.target.checked; G.dirty = true; }
  });
}

// ---------------------------------------------------------------- resorts menu
let newShape = 'm', newGen = { trees: 0.5, extreme: 0.5 }, newMode = 'free';
function openMenu() {
  if (G.meta) saveNow();
  UI.menu = true; $('menu').hidden = false; $('menuClose').hidden = !G.meta; $('menuNote').textContent = '';
  renderMenu();
}
function closeMenu() { UI.menu = false; $('menu').hidden = true; }
function renderMenu() {
  const idx = readIndex();
  let h = '';
  for (const e of idx) {
    const cur = G.meta && G.meta.id === e.id, ago = Math.round((Date.now() - e.saved) / 60000);
    h += '<div class="slot' + (cur ? ' cur' : '') + '">' + (e.thumb && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(e.thumb) ? '<img alt="" src="' + e.thumb + '">' : '<img alt="">') +
      '<div class="body"><div class="nm">' + esc(e.name) + '</div>' + (e.scn ? '<div class="sub scn-tag">' + esc(e.scn) + '</div>' : '') + '<div class="sub">' + (e.peaks | 0) + ' peaks · ' + (e.lifts | 0) + ' lifts · ' + (e.trails | 0) + ' trails</div><div class="sub">Best day ' + fmt(e.best_day | 0) + ' skiers · ' + (e.sandbox ? 'sandbox' : (e.done | 0) + ' of ' + MILESTONES.length + ' milestones' + (e.gold ? ' · ' + (e.gold | 0) + ' gold' : '')) + '</div><div class="sub">Saved ' + (ago < 2 ? 'just now' : ago < 90 ? ago + ' min ago' : ago < 2880 ? Math.round(ago / 60) + ' hours ago' : Math.round(ago / 1440) + ' days ago') + '</div></div>' +
      '<div class="acts"><button class="go" data-open="' + esc(e.id) + '">' + (cur ? 'Continue' : 'Open') + '</button><button data-export="' + esc(e.id) + '">Export</button><button data-dup="' + esc(e.id) + '">Copy</button><button data-del="' + esc(e.id) + '">Delete</button></div></div>';
  }
  const modes = [['free', 'Free play', 'Build at your own pace. No end.']].concat(Object.keys(SCN).map((k) => [k, SCN[k].name, SCN[k].blurb]));
  const daily = newMode === 'daily';
  h += '<div class="newslot"><h2>New resort</h2><div class="cap">MODE</div><div class="modes">' + modes.map(([k, n, b]) => '<button class="mode' + (newMode === k ? ' on' : '') + '" data-mode="' + k + '" aria-pressed="' + (newMode === k) + '"><b>' + n + '</b><span>' + b + '</span>' + (k === 'daily' && dailyBest(todayKey()) ? '<span>Your best today: ' + fmt(dailyBest(todayKey())) + '</span>' : '') + '</button>').join('') + '</div>' +
    (daily ? '<div class="sub" style="color:#B9C7D4">Today’s mountain is the same for everyone, so size and sliders are fixed.</div>' : '<div class="cap">MOUNTAIN SIZE</div><div class="sub" style="color:#B9C7D4;margin-top:-6px">Peaks, ridges and bowls are random every time.</div><div class="sizes">' + Object.keys(SHAPES).filter((k) => !SHAPES[k].legacy).map((k) => '<button class="shape' + (newShape === k ? ' on' : '') + '" data-shape="' + k + '" aria-pressed="' + (newShape === k) + '"><b>' + SHAPES[k].name + '</b><span>' + SHAPES[k].note + '</span></button>').join('') + '</div>' +
    genSlider('trees', 'TREES', 'Open', 'Dense forest') + genSlider('extreme', 'EXTREME TERRAIN', 'No extreme peaks', 'Two very steep peaks')) +
    (daily ? '' : '<label>NAME<input id="newName" maxlength="28" value="' + esc(RESORT_NAMES[Math.random() * RESORT_NAMES.length | 0]) + '"></label>') + '<button class="btn gold" data-new="1" style="justify-content:center">' + (newMode === 'free' ? 'Generate mountain' : daily ? 'Play today’s mountain' : 'Start the scenario') + '</button>' +
    '<label>OR PASTE A RESORT CODE<input id="pasteBox" placeholder="Paste here, then press Enter"></label></div>';
  $('slots').innerHTML = h;
}
// A slider in the New resort pane; 0..100 on screen, 0..1 in the resort.
function genSlider(k, label, lo, hi) {
  return '<label class="genrange"><span class="cap">' + label + '</span><input type="range" min="0" max="100" step="5" value="' + Math.round(newGen[k] * 100) + '" data-gen="' + k + '" aria-label="' + label.toLowerCase() + '"><span class="ends"><span>' + lo + '</span><span>' + hi + '</span></span></label>';
}
function bindMenu() {
  $('menuClose').addEventListener('click', closeMenu);
  $('slots').addEventListener('input', (e) => { const k = e.target.dataset && e.target.dataset.gen; if (k) newGen[k] = clamp(+e.target.value / 100, 0, 1); });
  $('slots').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.mode) { newMode = d.mode; renderMenu(); return; }
    if (d.shape) { newShape = d.shape; for (const x of document.querySelectorAll('.newslot .shape')) { x.classList.toggle('on', x.dataset.shape === newShape); x.setAttribute('aria-pressed', x.dataset.shape === newShape); } }
    else if (d.new) startGame(newResortData(newShape, $('newName') ? $('newName').value.trim().slice(0, 28) : '', newGen, newMode === 'free' ? null : newMode), true);
    else if (d.open) { if (G.meta && G.meta.id === d.open) closeMenu(); else { const s = readSlot(d.open); if (s) startGame(s, false); else toastMenu('That resort could not be read.'); } }
    else if (d.export) exportSlot(d.export);
    else if (d.dup) { duplicateSlot(d.dup); renderMenu(); }
    else if (d.del) {
      if (b.dataset.sure) { deleteSlot(d.del); if (G.meta && G.meta.id === d.del) { G.meta = null; $('menuClose').hidden = true; } renderMenu(); }
      else { b.dataset.sure = '1'; b.textContent = 'Really delete?'; b.style.borderColor = '#D93A2B'; b.style.color = '#B02A1D'; }
    }
  });
  $('slots').addEventListener('keydown', (e) => { if (e.target.id === 'pasteBox' && e.key === 'Enter' && e.target.value.trim()) { if (importText(e.target.value.trim())) enterGame(false); } });
  $('importFile').addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = () => { if (importText(String(r.result))) enterGame(false); e.target.value = ''; };
    r.readAsText(f);
  });
}
function startGame(data, fresh) {
  try { loadGame(data); } catch (err) { toastMenu('That resort could not be loaded.'); return; }
  enterGame(fresh);
  saveNow();
}
function enterGame(fresh) {
  closeMenu();
  UI.sel = null; UI.area = null; UI.parkEd = null; UI.draw = null; UI.drawRedo = []; UI.liftA = null; UI.hover = null; UI.preview = null; UI.edit = null; UI.follow = null; renderFollow(); closeReport(); renderLensBar(); renderArea();
  clearHistory();
  if (UI.map) toggleMap();
  $('resortName').value = G.meta.name;
  fitView();
  if (fresh) { cam.z = clamp(fitZoom() * 1.5, 0.25, 0.7); cam.x = G.world.base.x; cam.y = G.world.base.y - vh / cam.z * 0.3; clampCam(); }
  setTool(G.lifts.length ? 'select' : 'lift');
  setSpeed(G.speed || 1);
  refreshUI();
  UI.pickStart = false; UI.startSpot = null;
  if (fresh && canPickStart()) beginStartPick(); else renderStartPick();
  const sc = scnActive();
  if (fresh && sc) setTimeout(() => toast('<b>' + SCN[sc.k].name + '.</b> ' + SCN[sc.k].blurb + ' Your goals are at the top of the Mountain tab.', 'gold', 9000), 300);
}
function openScnResult() {
  const el = $('report'), h = scnResultHTML(); if (!el || !h) return;
  el.innerHTML = '<div class="rp-card">' + h + '</div>';
  el.hidden = false;
}
// Choosing where a new resort starts: tap to try a spot, then confirm.
function beginStartPick() {
  UI.pickStart = true; UI.startSpot = null;
  setTool('select'); select(null, null);
  if (isNarrow()) setSide(false);
  renderStartPick();
}
function renderStartPick() {
  const el = $('startPick');
  if (!UI.pickStart) { el.hidden = true; return; }
  const p = UI.startSpot, bad = p ? startProblem(p.x, p.y) : '';
  el.hidden = false;
  el.innerHTML = '<div><b>Where should ' + esc(G.meta.name) + ' start?</b> ' + (p ? (bad ? '<span style="color:#FFB4AA">' + bad + '</span>' : 'Your lodge goes here, with your first land around it.') : 'Tap the map to choose a spot for the base lodge. The first ring of land surrounds it.') + '</div>' +
    '<div class="sp-acts">' + (p ? '<button class="btn gold" data-sp="go"' + (bad ? ' disabled' : '') + '>Start here</button><button class="btn" data-sp="reset">Suggested spot</button>' : '<button class="btn gold" data-sp="go">Use the suggested spot</button>') + '</div>';
}
// Put a gondola's mid-station where the player tapped (on or near its line).
// After a gondola's stations change, put each rider on the same ride on the new cable (or let them off).
function remapRiders(l) {
  for (const sk of G.skiers) {
    if (sk.lift !== l || !sk.leg) continue;
    const old = sk.leg, nl = l.legs.find((lg) => lg.from === old.from && lg.to === old.to);
    if (nl) { const f = clamp(sk.t / old.ride, 0, 1); sk.leg = nl; sk.t = f * nl.ride; }
    else if (sk.st === QUEUE) sk.leg = l.legs.find((lg) => lg.bottom && !lg.down && lg.to === l.b) || null;
    else if (sk.st === RIDE) { sk.st = WALK; sk.leg = null; sk.lift = null; sk.to = old.to.gone ? l.b : old.to; sk.x = sk.to.x; sk.y = sk.to.y; sk.pend = null; }
  }
}
function placeMid(l, x, y) {
  UI.midPick = null;
  if (l.gone || l.type !== 'gondola') { renderSide(); return; }
  const bad = midProblem(l, x, y) || (inZone(x, y) ? '' : 'That land isn’t yours yet.');
  if (bad) { toast(bad, 'warn', 5000); renderSide(); return; }
  if (!canAfford(MID_COST)) { notEnough(MID_COST); renderSide(); return; }
  checkpoint('add a mid-station to ' + l.name);
  l.m = materialize(snapAt(x, y));
  geomLift(l); clearTreesUnderLift(l); rebuildGraph(); remapRiders(l);
  toast('<b>' + esc(l.name) + '</b> now stops at a mid-station. Build trails from its circle.' + (G.meta.sandbox ? '' : ' −' + fmt(MID_COST) + ' points.'), 'gold', 5000);
  renderSide(); updatePoints();
}
function finishStartPick(useSpot) {
  if (useSpot && UI.startSpot && !placeStart(UI.startSpot.x, UI.startSpot.y)) return;
  UI.pickStart = false; UI.startSpot = null;
  renderStartPick();
  const c = landCenter();
  cam.x = c.x; cam.y = c.y - vh / cam.z * 0.25; clampCam();
  setTool('lift');
  refreshUI();
  toast('<b>Welcome to ' + esc(G.meta.name) + '.</b> Build a lift up from the lodge, then a trail back down, and the skiers will come.', '', 7000);
}

// ---------------------------------------------------------------- main loop
let lastT = 0, uiAcc = 0, miniAcc = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000 || 0); lastT = now;
  if (G.meta && !UI.menu) {
    if (G.speed > 0) {
      const steps = G.speed >= 4 ? 2 : 1;
      for (let i = 0; i < steps; i++) simStep(dt * TS * G.speed / steps);
    }
    stepFollow();
    drawFrame();
    uiAcc += dt; miniAcc += dt;
    if (uiAcc > 0.7) {
      uiAcc = 0;
      $('clock').textContent = today().name + ' · ' + timeText() + (wxState.hold ? ' · wind hold' : '');
      $('railClock').innerHTML = clockHTML();
      $('hdrStars').innerHTML = starsHTML(G.cap.stars || 0.5, 14, true) + (goldCount() ? '<span class="hdr-gold" title="Gold milestones">★' + goldCount() + '</span>' : '');
      if (ptsPopOpen()) { const sc = $('ptsPop').scrollTop; $('ptsPop').innerHTML = ptsPopHTML(); $('ptsPop').scrollTop = sc; }
      updatePoints();
      if (UI.tool === 'lift' && !G.meta.sandbox && !UI.map) {
        if (affordSig() !== UI.afford) renderOpts();
        else if ($('optsPts')) $('optsPts').textContent = fmt(points());
      }
      if (UI.follow) renderFollow();
      if (UI.sel) { if ((UI.sel.obj.gone)) select(null, null); else liveText(); }
      else if (UI.tab === 'mountain' || !document.activeElement || document.activeElement.tagName !== 'INPUT') renderSide();
    }
    if (miniAcc > 0.4 && !UI.map) { miniAcc = 0; drawOverview($('mini').getContext('2d'), 200, 120, true); }
  }
  requestAnimationFrame(frame);
}

function boot() {
  initCanvas(); bindInput(); bindChrome(); bindMenu();
  setInterval(() => { if (G.meta && G.dirty && !UI.menu) saveNow(); }, 6000);
  window.addEventListener('pagehide', () => { if (G.meta) saveNow(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && G.meta) saveNow(); });
  const idx = readIndex(), last = lsGet(KEY + '.last');
  const slot = idx.length ? readSlot((idx.find((e) => e.id === last) || idx[0]).id) : null;
  if (slot) { try { loadGame(slot); enterGame(false); openMenu(); } catch (e) { openMenu(); } }
  else startGame(newResortData('m', ''), true);
  requestAnimationFrame(frame);
}
boot();
