'use strict';
// The Demand tab: who is coming, who is staying home, and what would bring more skiers.
// Every "+N skiers" is worked out from the same formula the simulation uses (sim.js calcDemand),
// so the numbers are estimates of extra skiers on the mountain at once.

const LEVEL_PEOPLE = ['Beginners', 'Intermediates', 'Experts'];

function wishes() {
  const c = G.cap, out = [];
  if (!c.parts) return out;
  const served = c.served || 0, base = c.total, pull = c.pull || 0.45;
  const add = (gain, title, detail, sel) => { if (gain >= 3) out.push({ gain: Math.round(gain), title, detail, sel }); };
  const per = (delta) => base * (served + (c.parkShare || 0)) * 0.7 * delta / 5;   // extra skiers from raising quality by `delta`

  // Levels nobody can ski yet
  [0, 1, 2].forEach((lv) => {
    if (c.lvServed[lv]) return;
    const gain = Math.max(base, 60) * pull * LEVEL_MIX[lv];
    if (lv === 0) add(gain, 'Beginners are staying home', 'They need a green run they can reach from a lodge, with a lift up to its start and a way back down.');
    else if (lv === 1) add(gain, 'Intermediates are staying home', 'They need a green or blue run they can reach from a lodge and ski back down.');
    else add(gain, 'Experts are staying home', 'Nothing can be skied from a lodge yet. Connect a lift and a trail to a lodge.');
  });

  // Capacity: the smaller of trail space and lift capacity sets the crowd size
  if (c.lift < c.terrain) {
    const busy = G.lifts.filter((l) => l.open).sort((a, b) => waitOf(b) - waitOf(a))[0];
    add((c.terrain - c.lift) * pull * served, 'More lift capacity', 'Your trails could hold about ' + fmt(c.terrain) + ' skiers, but lifts only bring up enough for ' + fmt(c.lift) + '. Add a lift, or upgrade one' + (busy ? ' like ' + esc(busy.name) : '') + ' to a bigger or faster type.', busy ? 'lift:' + busy.id : null);
  } else if (c.terrain < c.lift) {
    add((c.lift - c.terrain) * pull * served, 'More trail space', 'Your lifts could bring up about ' + fmt(c.lift) + ' skiers, but trails only comfortably hold ' + fmt(c.terrain) + '. Add runs, or widen the ones you have.');
  }

  // Terrain mix: each group likes a share of runs at its level
  [2, 1, 0].forEach((lv) => {
    if (!c.lvServed[lv]) return;
    const missing = !c.lvT[lv];
    const delta = 0.4 * LEVEL_MIX[lv] * (1 - c.lvFit[lv]) + (missing ? 0.35 / 3 : 0);
    const share = Math.round(c.lvShare[lv] * 100), want = Math.round(WANT_SHARE[lv] * 100);
    const col = ['green', 'blue', 'black'][lv];
    add(per(delta), missing ? 'Add a ' + col + ' run' : 'More ' + col + ' terrain',
      (missing ? 'You have no ' + col + ' runs yet. ' : 'Only ' + share + '% of your terrain is ' + col + '. ') + LEVEL_PEOPLE[lv] + ' like at least ' + want + '%.');
  });

  // More runs to choose from
  if (c.trails < 12) add(per(0.25 * (1 - c.trails / 12)), 'More runs to choose from', c.trails + ' open ' + (c.trails === 1 ? 'run' : 'runs') + ' now. Skiers like having a dozen or more.');

  // Vertical
  if (c.parts.vertical < 0.95) {
    const p = G.world.peaks.reduce((a, b) => b.h > a.h ? b : a);
    add(per(1 - c.parts.vertical), 'Go higher', 'Lifts reach ' + fmt(c.vert_ft) + ' ft above the base. Running a lift toward ' + esc(p.name) + ' (' + fmt(feetOfH(p.h)) + ' ft) gives skiers longer runs.');
  }

  // Ski patrol
  if (c.parts.safety < 0.97) {
    let worst = null, wr = 0;
    for (const t of G.trails) if (t.open) { const r = t.risk * t.len * (1 - (t.cov || 0)); if (r > wr) { wr = r; worst = t; } }
    add(per(1 - c.parts.safety), G.patrols.length ? 'Wider patrol coverage' : 'Build a ski patrol hut',
      Math.round((c.safety || 0) * 100) + '% of your riskier terrain is inside patrol range.' + (worst ? ' ' + esc(worst.name) + ' needs it most.' : '') + (G.patrols.length ? ' Add a hut there or upgrade one for a bigger circle.' : ' Skiers who fall out of range wait a long time.'),
      worst ? 'trail:' + worst.id : null);
  }

  // Terrain park
  if (served && (c.parkShare || 0) < PARK.max - 0.001) {
    const best = G.trails.filter((t) => t.open && t.level >= 1 && !t.cat).sort((a, b) => parkScore(b) - parkScore(a) || b.len - a.len)[0];
    const has = G.trails.some((t) => t.park);
    const big = hasFeat('jumpL'), pipe = hasFeat('pipe');
    const step = !has ? 0.08 : best && best.park < 3 ? 0.05 : 0.03;
    add(base * pull * Math.min(step, PARK.max - (c.parkShare || 0)), has ? 'Bigger terrain park' : 'Add a terrain park',
      (has ? (!big ? 'Big-air riders want a big jump: it’s what pulls the crowd. ' : !pipe ? 'Pipe riders only come for a halfpipe. ' : 'More kinds of features rank a park up. ') : 'Park riders are a whole extra group who come for jumps, rails and the pipe. ') + (best ? 'Select ' + esc(best.name) + ' and ' + (best.park ? 'edit its features.' : 'make it a terrain park.') : 'Build a blue or black run, then make it a terrain park.'),
      best ? 'trail:' + best.id : null);
  }

  // Rope tow for the park
  const parks = G.trails.filter((t) => t.open && t.park);
  if (parks.length && !parks.some((t) => t.ropeServed)) {
    const p = parks.sort((a, b) => b.park - a.park)[0];
    add(base * pull * parkDraw(p) * 0.5, 'A rope tow for the park', 'Park riders love quick laps. Run a rope tow from the bottom of ' + esc(p.name) + ' up to its start.', 'trail:' + p.id);
  }

  const ex = c.extras || {}, has = (k) => G.buildings.some((b) => b.node && BLD[b.type].kind === k), lodgeNear = G.lodges[0];
  // Food and warmth
  if ((G.stat.hungry || 0) > 0 || !has('food')) {
    add(per(1 - c.parts.comfort) + (!has('food') && c.lvServed[0] ? base * pull * 0.04 : 0), has('food') ? 'More food up the mountain' : 'Somewhere to eat',
      (G.stat.hungry ? G.stat.hungry + ' skiers went hungry today and cut their day short. ' : 'Skiers get hungry and cold every couple of hours. ') + 'Build a warming hut or restaurant near where lifts meet.');
  }
  if (!has('apres')) add(base * pull * 0.9 * 0.1 / 6 * served + 6, 'An après bar', 'Skiers love a drink at the end of the day, and each visit earns you a point. Build one near a lodge.');
  if (!has('school') && c.lvServed[0]) add(base * pull * 0.05, 'A ski school', 'Families come for lessons, beginners who take one come back ready for blue runs, and first-timers learn faster. Build it near a lodge.');
  // First-timers
  if (c.lvServed[0] && !has('rental')) add(base * pull * 0.03 + 5 + (G.stat.rentLodge || 0) * 0.3, 'A rental shop', (G.stat.rentLodge ? G.stat.rentLodge + ' first-timers waited in the lodge to rent skis today. ' : 'First-timers need to rent skis. ') + 'A rental shop near a lodge gets them out in minutes, and every rental earns points.');
  if (c.lvServed[0] && !c.carpetOK) {
    const L = G.lodges[0];
    add(base * pull * 0.03 + 4, 'A beginner carpet', 'First-timers learn on a carpet to an easy green near the base. Without one they ride the chairs, learn half as fast and get nervous.' + (L ? ' Run a carpet up from the lodge.' : ''));
  }
  // Parking
  if ((G.stat.turned || 0) > 0) add(G.stat.turned / 1.3, 'More parking', fmt(G.stat.turned) + ' skiers were turned away today because every space was taken. Build a parking lot near a lodge.');
  else if (!G.meta.sandbox && c.target > parkingCap() * 0.9) add(Math.max(3, c.target - parkingCap()), 'More parking', 'Your lots are nearly full: ' + fmt(parkingCap()) + ' spaces for about ' + fmt(c.target) + ' skiers. Build a parking lot near a lodge before they start turning skiers away.');
  // Lunch seats
  if ((G.stat.noseat || 0) > 5 && has('food')) add(G.stat.noseat * 0.6, 'More seats at lunch', G.stat.noseat + ' skiers couldn’t find a seat during the lunch rush. Add a restaurant or another hut where lifts meet.');
  // Stopped lifts
  const old = G.lifts.filter((l) => !l.backup && canBackup(l) && liftAge(l) >= 10 && l.open).sort((a, b) => liftAge(b) - liftAge(a))[0];
  if (old && !G.meta.sandbox) add(per(0.04) + 3, 'A reliable lift', esc(old.name) + ' is ' + liftAge(old) + ' days old and stops more often. Overhaul it, or add a backup motor so nobody gets stuck.', 'lift:' + old.id);
  // Night skiing
  if (!G.trails.some((t) => t.lit)) {
    const best = G.trails.filter((t) => t.open).sort((a, b) => a.level - b.level || b.len - a.len)[0];
    if (best) add(base * served * 0.25, 'Night skiing', 'Light a run and it stays open until 9 PM, bringing in a night crowd. ' + esc(best.name) + ' is a good first one.', 'trail:' + best.id);
  }
  // Powder days want off-piste terrain
  if (c.lvServed[2] && (ex.powder || 0) < 0.05) add(base * pull * 0.25 * Math.max(0.3, wxMeta().powder) * 0.5, 'Ungroomed black terrain', 'Powderhounds come on snowy mornings for ungroomed blacks and glades. Leave a black run ungroomed.');
  // Race day
  if (!eventToday() && !eventTomorrow()) {
    const rt = G.trails.filter((t) => t.open && t.level >= 1 && !t.cat).sort((a, b) => b.len - a.len)[0];
    if (rt) add(base * pull * EVENT.race.share, 'Host a race day', 'Racers come for a day and you earn bonus points. Select ' + esc(rt.name) + ' and host a race tomorrow.', 'trail:' + rt.id);
  }

  // Lines and crowding
  if (c.parts.lines < 0.95) {
    const l = G.lifts.slice().sort((a, b) => waitOf(b) - waitOf(a))[0];
    if (l) add(per(1 - c.parts.lines), 'Shorter lift lines', esc(l.name) + ' has a ' + Math.round(waitOf(l)) + ' min wait. Upgrade it, or add a second lift nearby.', 'lift:' + l.id);
  }
  if (c.parts.room < 0.95) {
    const t = G.trails.slice().sort((a, b) => heatOf(b) - heatOf(a))[0];
    if (t) add(per(1 - c.parts.room), 'More elbow room', esc(t.name) + ' is ' + (heatOf(t) >= 2.2 ? 'packed' : 'busy') + '. Widen it, or add another run from the same lift.', 'trail:' + t.id);
  }
  return out.sort((a, b) => b.gain - a.gain).slice(0, 6);
}

function demandHTML() {
  const c = G.cap;
  if ((!c.parts || !c.total) && G.lifts.some((l) => l.broken)) return '<section><div class="cap">WHAT SKIERS WANT</div><div style="font-size:15px;font-weight:700;margin-top:6px">A stopped lift has shut the mountain</div><div class="sub" style="margin-top:4px">Nobody can ski until repairs are done. A second lift, or a backup motor, keeps one fault from closing everything.</div></section>';
  if (!c.parts || !c.total) {
    return '<section><div class="cap">WHAT SKIERS WANT</div><div style="font-size:15px;font-weight:700;margin-top:6px">Nobody can ski here yet</div><div class="sub" style="margin-top:4px">Skiers come for lifts that lead to runs that bring them back to a lodge. Build a lift up from the lodge, then a trail back down.</div></section>';
  }
  const W = wishes(), more = W.reduce((a, w) => a + w.gain, 0);
  let h = '<section><div class="cap">SKIERS THIS RESORT DRAWS</div><div style="display:flex;align-items:baseline;gap:8px;margin-top:4px"><span class="big">' + fmt(c.target) + '</span><span class="sub">on the mountain at once</span></div>';
  if (more) h += '<div class="sub">Up to about <b style="color:#15232F">' + fmt(c.target + more) + '</b> if you grant every wish below.</div>';
  if (!G.meta.sandbox && c.repMult && Math.abs(c.repMult - 1) > 0.02) h += '<div class="sub">Reputation (' + Math.round(reputation()) + ', ' + repWord(reputation()).toLowerCase() + ') is ' + (c.repMult < 1 ? 'keeping <b style="color:#B02A1D">' + Math.round((1 - c.repMult) * 100) + '%</b> of skiers away.' : 'bringing <b style="color:#1E7A49">' + Math.round((c.repMult - 1) * 100) + '%</b> more skiers.') + '</div>';
  h += '</section>';

  h += '<section class="list"><div class="cap">WHO’S COMING</div>';
  [0, 1, 2].forEach((lv) => {
    const ok = c.lvServed[lv], share = Math.round(c.lvShare[lv] * 100), want = WANT_SHARE[lv] * 100;
    h += '<div><div class="row"><span>' + sym(lv) + ' <b>' + LEVEL_PEOPLE[lv] + '</b> <span class="sub">· ' + Math.round(LEVEL_MIX[lv] * 100) + '% of skiers</span></span><span class="pill ' + (ok ? 'ok' : 'packed') + '">' + (ok ? 'Coming' : 'Staying home') + '</span></div>' +
      '<div class="bar mark"><div style="width:' + Math.min(100, share) + '%;background:' + LEVELS[lv].color + '"></div><i style="left:' + want + '%"></i></div>' +
      '<div class="sub">' + share + '% of your terrain is ' + ['green', 'blue', 'black'][lv] + ' · they like ' + want + '%+</div></div>';
  });
  const ps = c.parkShare || 0;
  h += '<div><div class="row"><span><span style="color:#F28C28">▲</span> <b>Park riders</b> <span class="sub">· extra visitors</span></span><span class="pill ' + (ps ? 'ok' : '') + '">' + (ps ? '+' + Math.round(ps * 100) + '%' : 'Want a park') + '</span></div>' +
    '<div class="bar"><div style="width:' + Math.round(ps / PARK.max * 100) + '%;background:#F28C28"></div></div>' +
    '<div class="sub">' + (ps ? 'Your parks add ' + Math.round(ps * 100) + '% more skiers · up to ' + Math.round(PARK.max * 100) + '% with bigger parks' : 'Add a terrain park to a blue or black run to bring them in') + '</div></div>';
  const ex = c.extras || {};
  const row = (icon, name, val, okText, wantText, note) => '<div><div class="row"><span>' + icon + ' <b>' + name + '</b> <span class="sub">· extra visitors</span></span><span class="pill ' + (val ? 'ok' : '') + '">' + (val ? '+' + Math.round(val * 100) + '%' : wantText) + '</span></div><div class="sub">' + (val ? okText : note) + '</div></div>';
  if (c.lvServed[0]) {
    const ck = firstChecklist();
    h += '<div><div class="row"><span><span style="color:#2E8B57">●</span> <b>First-timers</b> <span class="sub">· ' + Math.round(firstShare() * 100) + '% of beginners</span></span><span class="pill' + (ck.every((x) => x.ok) ? ' ok' : '') + '">' + (G.stat.firstGrads ? G.stat.firstGrads + ' graduated today' : ck.filter((x) => x.ok).length + ' of 3 ready') + '</span></div>' +
      '<div class="sub">' + ck.map((x) => (x.ok ? '✓ ' : '✕ ') + x.t + (x.ok ? '' : ' (' + x.why + ')')).join(' · ') + '</div></div>';
  }
  h += row('<span style="color:#2E8B57">♥</span>', 'Families', ex.family, 'Here for lessons, easy runs and a warm lunch', 'Want more', 'Come for a ski school, food and plenty of green runs');
  h += row('<span style="color:#1F6FD1">❄</span>', 'Powderhounds', ex.powder, 'Chasing today’s fresh snow on ungroomed blacks', 'Waiting', 'Come on powder days for ungroomed black runs and glades');
  h += row('<span style="color:#D93A2B">⚑</span>', 'Racers', ex.racer, 'Here for today’s race', 'No race', 'Come when you host a race day on a blue or black run');
  h += '</section>';

  const m = Math.max(c.terrain, c.lift, 1), lim = c.lift < c.terrain ? 'lift' : 'terrain';
  h += '<section class="list"><div class="cap">WHAT LIMITS THE CROWD</div>' +
    '<div><div class="row"><b>Trail space</b><span class="sub">holds about ' + fmt(c.terrain) + '</span></div><div class="bar"><div style="width:' + (c.terrain / m * 100) + '%;background:' + (lim === 'terrain' ? '#E07A1F' : '#1F6FD1') + '"></div></div></div>' +
    '<div><div class="row"><b>Lift capacity</b><span class="sub">brings up about ' + fmt(c.lift) + '</span></div><div class="bar"><div style="width:' + (c.lift / m * 100) + '%;background:' + (lim === 'lift' ? '#E07A1F' : '#1F6FD1') + '"></div></div></div>' +
    (G.meta.sandbox ? '' : '<div><div class="row"><b>Parking</b><span class="sub">' + fmt(parkingCap()) + ' spaces</span></div><div class="bar"><div style="width:' + Math.min(100, parkingCap() / m * 100) + '%;background:' + (parkingCap() < Math.min(c.terrain * 1.5, c.lift) ? '#E07A1F' : '#1F6FD1') + '"></div></div></div>') +
    '<div class="sub">The smaller one sets how many skiers fit. Then variety, vertical, short lines, elbow room, safety, food, weather and your star rating decide how many actually come.</div></section>';

  h += '<section class="list"><div class="cap">WISH LIST</div>';
  if (!W.length) h += '<div class="tip">Your skiers are happy. To draw more, build out to new peaks and keep lifts and trails growing together.</div>';
  for (const w of W) {
    const body = '<div class="row"><span style="font-weight:700">' + w.title + '</span><span class="pill gain">+' + fmt(w.gain) + '</span></div><div class="sub" style="margin-top:2px">' + w.detail + '</div>';
    h += w.sel ? '<button class="linkrow wish" data-sel="' + w.sel + '">' + body + '</button>' : '<div class="wish">' + body + '</div>';
  }
  h += '<div class="sub">Each number is a rough estimate of extra skiers on the mountain at once.</div></section>';
  return h;
}
