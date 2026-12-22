'use strict';
// Ways to read the mountain: map views (lenses), lift-wait rings, skier thoughts,
// following one skier through their day, and the end-of-day report.

// ---------------------------------------------------------------- lenses
const LENSES = {
  traffic: { name: 'Traffic', legend: [['#9DB4CB', 'Quiet'], ['#2E9E5B', 'Steady'], ['#E3A21A', 'Busy'], ['#D93A2B', 'Packed']], tip: 'Trails and lifts colored by how much they’re used today. Tap one to see why.' },
  mood: { name: 'Mood', legend: [['#7C8CA0', 'Grumpy'], ['#111111', 'Okay'], ['#2E9E5B', 'Happy'], ['#E39B1A', 'Delighted']], tip: 'Skiers colored by how their day is going. Tap a trail to see who’s on it.' },
  coverage: { name: 'Coverage', legend: [['#F0A49B', 'Patrol'], ['#F3C77E', 'Food & warmth'], ['#F2C14E', 'Lit at night'], ['#D93A2B', 'No patrol']], tip: 'What patrol, food and lights reach. Dashed red trails have no patrol nearby.' },
  snow: { name: 'Snow', legend: SNOW_ORDER.map((k) => [SNOW[k].color, SNOW[k].name]), tip: 'Trails colored by today’s snow. Grooming makes corduroy; traffic builds moguls; thaws freeze to ice. Tap a trail for details.' }
};
const LENS_ORDER = [null, 'traffic', 'mood', 'coverage', 'snow'];
function setLens(k) {
  UI.lens = k || null;
  renderLensBar();
  if (UI.lens) toast('<b>' + LENSES[UI.lens].name + ' view.</b> ' + LENSES[UI.lens].tip, '', 3500);
}
function cycleLens() { setLens(LENS_ORDER[(LENS_ORDER.indexOf(UI.lens || null) + 1) % LENS_ORDER.length]); }
function renderLensBar() {
  const bar = $('lensBar'); if (!bar) return;
  const cur = UI.lens;
  bar.innerHTML = '<div class="lens-seg" role="group" aria-label="Map view">' + LENS_ORDER.map((k) => '<button data-lens="' + (k || '') + '" aria-pressed="' + (cur === k) + '"' + (cur === k ? ' class="on"' : '') + '>' + (k ? LENSES[k].name : 'Normal') + '</button>').join('') + '</div>' +
    '<button class="lens-pill" data-lens-cycle aria-label="Change map view">View: <b>' + (cur ? LENSES[cur].name : 'Normal') + '</b></button>' +
    (cur ? '<div class="lens-legend">' + LENSES[cur].legend.map(([c, t]) => '<span><i style="background:' + c + '"></i>' + t + '</span>').join('') + '</div>' : '');
}
const RAMP = ['#9DB4CB', '#2E9E5B', '#E3A21A', '#D93A2B'];
function rampOf(v) { return RAMP[v >= 0.95 ? 3 : v >= 0.6 ? 2 : v >= 0.22 ? 1 : 0]; }
function trafficOf(t) {
  let max = 1; for (const o of G.trails) if (o.laps > max) max = o.laps;
  const h = heatOf(t);
  return h >= 2.2 ? 1 : Math.max(h >= 1.3 ? 0.7 : 0, 0.85 * (t.laps || 0) / max);
}
function liftTrafficOf(l) {
  let max = 1; for (const o of G.lifts) if (o.rides > max) max = o.rides;
  const w = waitOf(l);
  return w >= 6 ? 1 : Math.max(w >= 2.5 ? 0.7 : 0, 0.85 * (l.rides || 0) / max);
}
function lensTrailColor(t) {
  if (UI.lens === 'traffic') return t.open ? rampOf(trafficOf(t)) : '#C6CFD8';
  if (UI.lens === 'snow') return t.open ? snowOf(t).color : '#D5DCE3';
  if (UI.lens === 'mood' || UI.lens === 'coverage') return t.open ? '#B8C4CF' : '#D5DCE3';
  return null;
}
function lensLiftColor(l) {
  if (UI.lens === 'traffic') return l.closed ? '#8B98A5' : rampOf(liftTrafficOf(l));
  if (UI.lens) return '#8B98A5';
  return null;
}
const MOOD_COLORS = ['#7C8CA0', '#111111', '#2E9E5B', '#E39B1A'];
function moodBucket(m) { return m < 0.8 ? 0 : m < 1.02 ? 1 : m < 1.2 ? 2 : 3; }
function drawCoverage(c, px) {
  if (UI.lens !== 'coverage') return;
  c.save();
  c.fillStyle = 'rgba(217,58,43,.10)'; c.strokeStyle = 'rgba(217,58,43,.45)'; c.lineWidth = 1.5 * px;
  for (const p of G.patrols) { c.beginPath(); c.arc(p.x, p.y, PATROL.radius[p.level - 1], 0, 6.2832); c.fill(); c.stroke(); }
  c.fillStyle = 'rgba(227,155,26,.14)'; c.strokeStyle = 'rgba(227,155,26,.6)';
  for (const b of G.buildings) if (BLD[b.type].kind === 'food' && b.node) { c.beginPath(); c.arc(b.x, b.y, LINK_R * (b.type === 'restaurant' ? 2.2 : 1.6), 0, 6.2832); c.fill(); c.stroke(); }
  c.lineCap = 'round';
  for (const t of G.trails) {
    if (t.lit) { c.strokeStyle = 'rgba(242,193,78,.85)'; c.lineWidth = Math.max(t.w + 8, 6 * px); c.stroke(t.path); }
  }
  for (const t of G.trails) {
    if ((t.cov || 0) >= 0.5) continue;
    c.strokeStyle = '#D93A2B'; c.lineWidth = Math.max(2, 2 * px); c.setLineDash([6 * px, 5 * px]); c.stroke(t.path); c.setLineDash([]);
  }
  c.restore();
}
// One sentence of "why" for whatever was tapped while a view is on.
function lensWhy(kind, o) {
  if (!UI.lens || !o) return '';
  if (UI.lens === 'traffic') {
    if (kind === 'trail') {
      const rank = G.trails.slice().sort((a, b) => b.laps - a.laps).indexOf(o) + 1, h = heatOf(o);
      if (!o.open) return '<b>' + esc(o.name) + '</b> isn’t connected, so nobody can ski it.';
      return '<b>' + esc(o.name) + ':</b> ' + fmt(o.laps) + ' runs today, ' + (rank === 1 ? 'the busiest trail' : '#' + rank + ' of ' + G.trails.length) + '. ' +
        (h >= 2.2 ? 'It’s packed: widen it or add another run from the same lift.' : h >= 1.3 ? 'It’s getting busy.' : o.laps < 5 ? 'Quiet. It may be hard to reach, ' + (o.level === 2 ? 'and only experts ski blacks.' : 'or a lift nearby draws skiers elsewhere.') : 'Traffic is comfortable.');
    }
    if (kind === 'lift') {
      const w = waitOf(o);
      return '<b>' + esc(o.name) + ':</b> ' + fmt(o.rides) + ' rides today, ' + (w < 1 ? 'no wait now.' : Math.round(w) + ' min wait now. ') + (w >= 6 ? 'Upgrade it, turn on a singles line, or add a lift nearby.' : '');
    }
  }
  if (UI.lens === 'mood' && kind === 'trail') {
    const on = G.skiers.filter((s) => s.tr === o && s.st === SKI);
    if (!on.length) return 'Nobody is on <b>' + esc(o.name) + '</b> right now.';
    const m = on.reduce((a, s) => a + (s.mood || 1), 0) / on.length;
    return on.length + ' skier' + (on.length === 1 ? '' : 's') + ' on <b>' + esc(o.name) + '</b>, feeling ' + moodWord(m).toLowerCase() + ' on average.';
  }
  if (UI.lens === 'snow' && kind === 'trail') {
    const sn = snowOf(o);
    return '<b>' + esc(o.name) + ': ' + sn.name.toLowerCase() + '.</b> ' + sn.note + (o.sun > 0.62 ? ' Faces the sun.' : o.sun < 0.38 ? ' Shady.' : '');
  }
  if (UI.lens === 'coverage' && kind === 'trail') {
    const food = G.buildings.some((b) => BLD[b.type].kind === 'food' && b.node && (b.node === o.a || b.node === o.b || b.node.hub.includes(o.a) || b.node.hub.includes(o.b)));
    return '<b>' + esc(o.name) + ':</b> patrol covers ' + Math.round((o.cov || 0) * 100) + '%. ' + (food ? 'Food is close by.' : 'No food at either end.') + (o.lit ? ' Lit at night.' : '');
  }
  return '';
}

// ---------------------------------------------------------------- lift-wait rings (always on)
function drawWaitRings(c, px, map) {
  if (map || cam.z < 0.3) return;
  c.save();
  for (const l of G.lifts) {
    if (l.closed || !l.open) continue;
    const w = waitOf(l), col = w >= 6 ? '#D93A2B' : w >= 2.5 ? '#E3A21A' : '#2E9E5B';
    const r = Math.max(14, 9 * px);
    c.beginPath(); c.arc(l.a.x, l.a.y, r, 0, 6.2832);
    c.strokeStyle = col; c.lineWidth = Math.max(3, 2.4 * px); c.stroke();
    if (w >= 2.5 && cam.z > 0.45) {
      const txt = Math.round(w) + ' min', fs = 11 * px;
      c.font = '700 ' + fs + 'px Inter, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      const tw = c.measureText(txt).width, y = l.a.y + r + 10 * px;
      c.fillStyle = col; c.beginPath(); c.roundRect ? c.roundRect(l.a.x - tw / 2 - 5 * px, y - 8 * px, tw + 10 * px, 16 * px, 8 * px) : c.rect(l.a.x - tw / 2 - 5 * px, y - 8 * px, tw + 10 * px, 16 * px); c.fill();
      c.fillStyle = '#fff'; c.fillText(txt, l.a.x, y + 0.5 * px);
    }
  }
  c.restore();
}

// ---------------------------------------------------------------- thoughts
const THOUGHTS = {
  powder: { sum: 'Fresh powder', icon: '❄', good: true, say: (x) => 'Fresh powder on ' + x + '!' },
  rope: { sum: 'Rope drops', icon: '❄', good: true, say: (x) => 'First tracks after the rope drop on ' + x },
  park: { sum: 'Park laps', icon: '★', good: true, say: (x) => 'Stomped a jump on ' + x },
  bigair: { sum: 'Big air', icon: '✦', good: true, say: (x) => 'Sent the big jump on ' + x + '!' },
  pipe: { sum: 'The halfpipe', icon: '◡', good: true, say: (x) => 'Pipe laps on ' + x + ' all day' },
  bigjump: { sum: 'Jumps too big', icon: '!', good: false, say: (x) => 'The big jump on ' + x + ' scared me' },
  cruise: { sum: 'Great runs', icon: '♥', good: true, say: (x) => 'Loved ' + x },
  food: { sum: 'Warm food', icon: '☕', good: true, say: () => 'Hot chocolate hit the spot' },
  apres: { sum: 'Après', icon: '♫', good: true, say: () => 'Great après to end the day' },
  lesson: { sum: 'Lessons', icon: '✎', good: true, say: () => 'The lesson really helped' },
  grad: { sum: 'Moved up to blues', icon: '↑', good: true, say: () => 'Ready for blue runs!' },
  line: { sum: 'Long lift lines', icon: '⌛', good: false, say: (x) => 'Stood in line for ' + x },
  crowd: { sum: 'Crowded trails', icon: '≋', good: false, say: (x) => x + ' was way too crowded' },
  rough: { sum: 'Icy, ungroomed snow', icon: '✕', good: false, say: (x) => x + ' was icy. Needs grooming' },
  hungry: { sum: 'Hungry and cold', icon: '☹', good: false, say: () => 'Cold and hungry, nowhere to eat' },
  fall: { sum: 'Falls', icon: '✚', good: false, say: (x) => 'Took a fall on ' + x },
  alone: { sum: 'Waited for patrol', icon: '✚', good: false, say: (x) => 'Fell on ' + x + ' and waited ages for patrol' },
  stuck: { sum: 'Got stuck', icon: '⚑', good: false, say: () => 'Got stuck. Patrol sledded me out' },
  proud: { sum: 'Conquered a harder run', icon: '★', good: true, say: (x) => 'Conquered ' + x + '!' },
  scared: { sum: 'In over their heads', icon: '!', good: false, say: (x) => 'In over my head on ' + x },
  bail: { sum: 'Bailed out on a catwalk', icon: '↪', good: true, say: (x) => 'Bailed out onto ' + x + '. Phew' },
  download: { sum: 'Rode the gondola down', icon: '↓', good: false, say: (x) => 'Too steep up top. Rode ' + x + ' back down' },
  cord: { sum: 'Fresh corduroy', icon: '≡', good: true, say: (x) => 'Perfect corduroy on ' + x },
  corn: { sum: 'Spring corn', icon: '☀', good: true, say: (x) => 'Soft spring corn on ' + x + '. Perfect' },
  ice: { sum: 'Icy snow', icon: '✕', good: false, say: (x) => x + ' was rock-hard ice' },
  moguls: { sum: 'Moguls', icon: '∿', good: false, say: (x) => 'My knees! ' + x + ' is all moguls' },
  slush: { sum: 'Slush', icon: '≈', good: false, say: (x) => x + ' was heavy slush' },
  stopped: { sum: 'Stuck on a stopped lift', icon: '❚', good: false, say: (x) => 'Stuck on ' + x + ' when it stopped' },
  evac: { sum: 'Lowered off a lift by rope', icon: '⚑', good: false, say: (x) => 'Patrol lowered me off ' + x + ' by rope' },
  noseat: { sum: 'No seat at lunch', icon: '☕', good: false, say: () => 'Every seat was taken at lunch' },
  rentline: { sum: 'Rental line in the lodge', icon: '⌛', good: false, say: () => 'Waited ages in the lodge to rent skis' },
  firstgrad: { sum: 'Graduated off the carpet', icon: '↑', good: true, say: () => 'First day skiing and I can ride the chairs now!' },
  longwalk: { sum: 'Long walk from parking', icon: '⇢', good: false, say: () => 'Such a long walk from the far parking lot' }
};
const LEAVE_REASONS = { line: 'long lift lines', crowd: 'crowded trails', rough: 'icy, ungroomed snow', hungry: 'hunger and cold', fall: 'falls', alone: 'falls with no patrol nearby', stuck: 'getting stuck', mood: 'a bad day', scared: 'runs that were too hard', download: 'terrain that was too hard', ice: 'icy snow', moguls: 'moguls', slush: 'slushy snow', stopped: 'a stopped lift', evac: 'a lift evacuation', noseat: 'no seat at lunch', rentline: 'the rental line', longwalk: 'a long walk from parking', bigjump: 'park jumps that were too big' };
function leftEarly(s, k) {
  s.leftEarly = k;
  const st = G.stat; st.left = st.left || {}; st.left[k] = (st.left[k] || 0) + 1;
}
function thought(s, k, x) {
  const T = THOUGHTS[k]; if (!T) return;
  const st = G.stat; st.th = st.th || {}; st.th[k] = (st.th[k] || 0) + 1;
  if (!T.good) s.lastBad = k;
  s.log = s.log || [];
  s.log.push({ k, x: s.x, y: s.y, t: G.clock, txt: T.say(x == null ? '' : x) });
  if (s.log.length > 10) s.log.shift();
  addBubble(s, k);
}
// a few thought bubbles near the camera, never a swarm
const bubbles = [];
function addBubble(s, k) {
  const now = performance.now();
  for (let i = bubbles.length - 1; i >= 0; i--) if (bubbles[i].until < now || bubbles[i].s.dead) bubbles.splice(i, 1);
  const v = G.view;
  const followed = UI.follow === s;
  if (!followed && (bubbles.length >= 5 || !v || s.x < v.x0 || s.x > v.x1 || s.y < v.y0 || s.y > v.y1 || cam.z < 0.45)) return;
  if (!followed && bubbles.some((b) => b.s === s)) return;
  bubbles.push({ s, k, until: now + (followed ? 4000 : 2600) });
}
function drawBubbles(c, px) {
  const now = performance.now();
  c.save(); c.textAlign = 'center'; c.textBaseline = 'middle';
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i];
    if (b.until < now || b.s.dead) { bubbles.splice(i, 1); continue; }
    const T = THOUGHTS[b.k], r = 9 * px, x = b.s.x, y = b.s.y - 16 * px;
    c.globalAlpha = Math.min(1, (b.until - now) / 400);
    c.fillStyle = '#fff'; c.strokeStyle = T.good ? '#2E9E5B' : '#D93A2B'; c.lineWidth = 1.5 * px;
    c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.moveTo(x - 3 * px, y + r - 1 * px); c.lineTo(x, y + r + 4 * px); c.lineTo(x + 3 * px, y + r - 1 * px); c.fill(); c.stroke();
    c.fillStyle = T.good ? '#1E7A49' : '#B02A1D'; c.font = '700 ' + (11 * px) + 'px system-ui, sans-serif';
    c.fillText(T.icon, x, y + 0.5 * px);
  }
  c.restore();
}

// ---------------------------------------------------------------- names and following one skier
const FIRST_NAMES = ['Maya', 'Leo', 'Ava', 'Noah', 'Ivy', 'Sam', 'Nora', 'Eli', 'Ruby', 'Owen', 'Zoe', 'Finn', 'Lila', 'Jack', 'Hazel', 'Theo', 'Isla', 'Max', 'June', 'Cal', 'Rosa', 'Ben', 'Tess', 'Kai', 'Lucy', 'Gus', 'Mira', 'Jude', 'Ada', 'Wes', 'Pia', 'Rex', 'Elsa', 'Hugo', 'Nell', 'Arlo', 'Cora', 'Ike', 'Vera', 'Milo'];
function nameOf(s) {
  if (!s.name) s.name = FIRST_NAMES[Math.random() * FIRST_NAMES.length | 0] + ' ' + 'ABCDEFGHJKLMNPRSTVW'[Math.random() * 19 | 0] + '.';
  return s.name;
}
const KIND_NAMES = { regular: 'Skier', park: 'Park rider', family: 'Family skier', powder: 'Powderhound', racer: 'Racer' };
function kindName(s) { return s.first ? 'First-timer' : s.ptype ? PTYPES[s.ptype].name.replace(/s$/, '') : KIND_NAMES[s.kind]; }
function noteRoute(s, k, o) { s.route = s.route || []; const last = s.route[s.route.length - 1]; if (!last || last[1] !== o) { s.route.push([k, o]); if (s.route.length > 30) s.route.shift(); } }
function skierAt(x, y, r) {
  let best = null, bd = r;
  for (const s of G.skiers) { if (s.st === INSIDE) continue; const d = Math.hypot(s.x - x, s.y - y); if (d < bd) { bd = d; best = s; } }
  return best;
}
function follow(s) {
  UI.follow = s || null;
  if (s) { nameOf(s); select(null, null); if (isNarrow()) setSide(false); }
  renderFollow();
}
function followRandom() {
  const pool = G.skiers.filter((s) => s.st === SKI || s.st === RIDE);
  if (!pool.length) { toast('Nobody is out skiing right now.'); return; }
  follow(pool[Math.random() * pool.length | 0]);
}
function stateText(s) {
  if (s.dead) return s.leftEarly ? 'Went home early: ' + LEAVE_REASONS[s.leftEarly] : 'Headed home for the day';
  switch (s.st) {
    case QUEUE: return 'In line for ' + esc(s.lift.name) + ' · ' + Math.max(1, Math.round(s.wait / 60)) + ' min so far';
    case RIDE: return 'Riding ' + esc(s.lift.name);
    case SKI: return 'Skiing ' + esc(s.tr.name);
    case DOWN: return 'Down on ' + (s.tr ? esc(s.tr.name) : 'the hill') + ', waiting for patrol';
    case INSIDE: return s.lodgeRent ? 'In the lodge, waiting to rent skis' : s.bld ? 'At the ' + BLD[s.bld.type].name.toLowerCase() : 'Inside';
    default: return s.home ? 'Heading home' : 'Walking';
  }
}
function renderFollow() {
  const el = $('followCard'); if (!el) return;
  const s = UI.follow;
  if (!s) { el.hidden = true; return; }
  el.hidden = false;
  const m = s.mood || 1, log = (s.log || []).slice(-4).reverse();
  el.innerHTML = '<div class="fc-head"><span class="fc-dot" style="background:' + MOOD_COLORS[moodBucket(m)] + '"></span><b>' + esc(nameOf(s)) + '</b><span class="sub">' + kindName(s) + (s.first ? ' · learning ' + Math.round(Math.min(1, s.learn || 0) * 100) + '%' : '') + ' · ' + LEVELS[s.lv].sym + ' ' + LEVELS[s.lv].short + '</span><button class="fc-x" data-act="unfollow" aria-label="Stop following">×</button></div>' +
    '<div class="fc-state">' + stateText(s) + '</div>' +
    '<div class="fc-mood"><span>' + moodWord(m) + '</span><div class="bar"><div style="width:' + Math.round(clamp(m / 1.5, 0, 1) * 100) + '%;background:' + MOOD_COLORS[moodBucket(m)] + '"></div></div><span class="sub">' + (s.runs || 0) + ' run' + (s.runs === 1 ? '' : 's') + '</span></div>' +
    (log.length ? '<div class="fc-log">' + log.map((e) => '<div class="' + (THOUGHTS[e.k].good ? 'good' : 'bad') + '"><i>' + THOUGHTS[e.k].icon + '</i>' + esc(e.txt) + '</div>').join('') + '</div>' : '<div class="sub">No thoughts yet. Give them a run or two.</div>');
}
function stepFollow() {
  const s = UI.follow; if (!s) return;
  if (!drag) { cam.x += (s.x - cam.x) * 0.12; cam.y += (s.y - cam.y) * 0.12; }
}
function drawFollow(c, px) {
  const s = UI.follow; if (!s) return;
  c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
  c.strokeStyle = 'rgba(224,168,46,.9)'; c.lineWidth = Math.max(3, 2.5 * px); c.setLineDash([2 * px, 6 * px]);
  for (const [k, o] of s.route || []) {
    if (o.gone) continue;
    if (k === 't') c.stroke(o.path);
    else { c.beginPath(); c.moveTo(o.a.x, o.a.y); c.lineTo(o.b.x, o.b.y); c.stroke(); }
  }
  c.setLineDash([]);
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 ' + (10 * px) + 'px system-ui, sans-serif';
  for (const e of s.log || []) {
    const T = THOUGHTS[e.k];
    c.fillStyle = '#fff'; c.beginPath(); c.arc(e.x, e.y, 7 * px, 0, 6.2832); c.fill();
    c.strokeStyle = T.good ? '#2E9E5B' : '#D93A2B'; c.lineWidth = 1.2 * px; c.stroke();
    c.fillStyle = T.good ? '#1E7A49' : '#B02A1D'; c.fillText(T.icon, e.x, e.y + 0.5 * px);
  }
  if (!s.dead) {
    c.strokeStyle = '#E0A82E'; c.lineWidth = 2.5 * px;
    c.beginPath(); c.arc(s.x, s.y, 9 * px, 0, 6.2832); c.stroke();
  }
  c.restore();
}

// ---------------------------------------------------------------- the day's reviews and report
function noteDeparture(s) {
  if (!s.log || !s.log.length) return;
  const st = G.stat; st.revs = st.revs || [];
  if (st.revs.length < 40) st.revs.push({ name: nameOf(s), kind: s.kind, mood: s.mood || 1, log: s.log.map((e) => ({ k: e.k, txt: e.txt })), left: s.leftEarly || null });
  else if (Math.random() < 0.15) st.revs[Math.random() * 40 | 0] = { name: nameOf(s), kind: s.kind, mood: s.mood || 1, log: s.log.map((e) => ({ k: e.k, txt: e.txt })), left: s.leftEarly || null };
}
function starsFor(m) { return clamp(Math.round(m * 3.6 - 0.2), 1, 5); }
function buildReport(earned, costs) {
  const st = G.stat, th = st.th || {};
  for (const s of G.skiers) noteDeparture(s);
  const rank = (good) => Object.keys(th).filter((k) => THOUGHTS[k].good === good).sort((a, b) => th[b] - th[a]).slice(0, 3).map((k) => ({ k, n: th[k] }));
  const revs = (st.revs || []).slice();
  const best = revs.filter((r) => r.log.some((e) => THOUGHTS[e.k].good)).sort((a, b) => b.mood - a.mood)[0];
  const worst = revs.filter((r) => r.log.some((e) => !THOUGHTS[e.k].good)).sort((a, b) => a.mood - b.mood)[0];
  const quote = (r, good) => { const e = r.log.slice().reverse().find((x) => THOUGHTS[x.k].good === good); return { name: r.name, kind: r.kind, stars: starsFor(r.mood), txt: e.txt }; };
  const lift = G.lifts.slice().sort((a, b) => b.rides - a.rides)[0], trail = G.trails.slice().sort((a, b) => b.laps - a.laps)[0];
  return {
    day: G.meta.day, visitors: st.visitors, earned: Math.round(earned), costs: Math.round(costs), mood: G.cap.moodDay || 1,
    good: rank(true), bad: rank(false), left: Object.assign({}, st.left || {}), leftN: Object.values(st.left || {}).reduce((a, b) => a + b, 0),
    lift: lift && lift.rides ? { id: lift.id, name: lift.name, rides: lift.rides } : null,
    trail: trail && trail.laps ? { id: trail.id, name: trail.name, laps: trail.laps } : null,
    wait: Math.round(st.max_wait / 60), falls: st.falls || 0,
    ops: { stops: st.stops || 0, evac: st.evac || 0, turned: st.turned || 0, noseat: st.noseat || 0, grads: st.firstGrads || 0 },
    best: best ? quote(best, true) : null, worst: worst && worst !== best ? quote(worst, false) : null
  };
}
function reportHTML(r) {
  if (!r) return '<div class="sub">No report yet. Finish a day first.</div>';
  const stars = (n) => '<span class="rv-stars">' + '★★★★★'.slice(0, n) + '<span>' + '★★★★★'.slice(n) + '</span></span>';
  const lens = (k, t) => '<button class="linkbtn" data-rep-lens="' + k + '">' + t + '</button>';
  let h = '<div class="rp-head"><div><div class="cap">DAY ' + r.day + ' REPORT</div><h2>' + fmt(r.visitors) + ' skiers · ' + moodWord(r.mood).toLowerCase() + '</h2></div><button class="fc-x" data-act="close-report" aria-label="Close the report">×</button></div>';
  h += '<div class="rp-nums"><div><b>+' + fmt(r.earned) + '</b><span>earned</span></div><div><b>−' + fmt(r.costs) + '</b><span>running costs</span></div><div><b>' + r.wait + ' min</b><span>longest line</span></div><div><b>' + r.falls + '</b><span>falls</span></div></div>';
  if (r.best || r.worst) {
    h += '<div class="rp-sec"><div class="cap">REVIEWS</div>';
    for (const q of [r.best, r.worst]) if (q) h += '<div class="rv">' + stars(q.stars) + '<div>“' + esc(q.txt) + '”</div><div class="sub">' + esc(q.name) + ', ' + KIND_NAMES[q.kind].toLowerCase() + '</div></div>';
    h += '</div>';
  }
  if (r.good.length || r.bad.length) {
    h += '<div class="rp-sec"><div class="cap">WHAT SKIERS WERE SAYING</div><div class="rp-th">';
    for (const x of r.good.concat(r.bad)) h += '<div class="' + (THOUGHTS[x.k].good ? 'good' : 'bad') + '"><i>' + THOUGHTS[x.k].icon + '</i>' + THOUGHTS[x.k].sum + '<b>' + x.n + '</b></div>';
    h += '</div></div>';
  }
  const o = r.ops || {}, opsRows = [[o.grads, 'first-timers graduated off the carpet'], [o.stops, 'lift stop' + (o.stops === 1 ? '' : 's')], [o.evac, 'riders lowered by rope'], [o.turned, 'skiers turned away: parking full'], [o.noseat, 'skiers couldn’t find a seat at lunch']].filter((x) => x[0]);
  if (opsRows.length) h += '<div class="rp-sec"><div class="cap">OPERATIONS</div>' + opsRows.map((x) => '<div class="rp-row"><span>' + fmt(x[0]) + ' ' + x[1] + '</span></div>').join('') + '</div>';
  if (r.leftN) {
    h += '<div class="rp-sec"><div class="cap">LEFT EARLY · ' + r.leftN + '</div>';
    for (const k of Object.keys(r.left).sort((a, b) => r.left[b] - r.left[a])) {
      const go = k === 'line' ? lens('traffic', 'See lift lines') : k === 'crowd' ? lens('traffic', 'See traffic') : k === 'alone' || k === 'fall' ? lens('coverage', 'See patrol coverage') : k === 'hungry' || k === 'noseat' ? lens('coverage', 'See food reach') : k === 'ice' || k === 'moguls' || k === 'slush' || k === 'rough' ? lens('snow', 'See the snow') : '';
      h += '<div class="rp-row"><span>' + r.left[k] + ' · ' + LEAVE_REASONS[k] + '</span>' + go + '</div>';
    }
    h += '</div>';
  }
  if (r.rep) {
    h += '<div class="rp-sec"><div class="cap">REPUTATION · ' + Math.round(r.rep.before) + ' → ' + Math.round(r.rep.after) + '</div>';
    for (const p of r.rep.parts) h += '<div class="rp-row"><span>' + esc(p.label) + '</span><b style="color:' + (p.v > 0 ? '#1E7A49' : '#B02A1D') + '">' + (p.v > 0 ? '+' : '') + p.v + '</b></div>';
    h += '</div>';
  }
  h += '<div class="rp-sec"><div class="cap">FAVORITES</div>';
  if (r.lift) h += '<div class="rp-row"><span>Most-ridden lift: <b>' + esc(r.lift.name) + '</b> · ' + fmt(r.lift.rides) + ' rides</span><button class="linkbtn" data-rep-go="lift:' + r.lift.id + '">Show</button></div>';
  if (r.trail) h += '<div class="rp-row"><span>Busiest trail: <b>' + esc(r.trail.name) + '</b> · ' + fmt(r.trail.laps) + ' runs</span><button class="linkbtn" data-rep-go="trail:' + r.trail.id + '">Show</button></div>';
  return h + '</div>';
}
function openReport() {
  const el = $('report'); if (!el) return;
  el.innerHTML = '<div class="rp-card">' + reportHTML(G.meta.report) + '</div>';
  el.hidden = false;
}
function closeReport() { const el = $('report'); if (el) el.hidden = true; }
// A saved report comes back from a file, so keep only what we know how to show.
function cleanReport(r) {
  if (!r || typeof r !== 'object') return null;
  const okT = (x) => x && THOUGHTS[x.k] && { k: x.k, n: x.n | 0 };
  const q = (x) => x && typeof x === 'object' && KIND_NAMES[x.kind] ? { name: String(x.name || '').slice(0, 30), kind: x.kind, stars: clamp(x.stars | 0, 1, 5), txt: String(x.txt || '').slice(0, 120) } : null;
  const left = {}; for (const k in r.left || {}) if (LEAVE_REASONS[k]) left[k] = r.left[k] | 0;
  const ref = (x, key) => x && typeof x === 'object' ? { id: x.id | 0, name: String(x.name || '').slice(0, 30), [key]: x[key] | 0 } : null;
  return { day: r.day | 0, visitors: r.visitors | 0, earned: r.earned | 0, costs: r.costs | 0, mood: clamp(+r.mood || 1, 0.3, 1.5),
    good: (r.good || []).map(okT).filter(Boolean).slice(0, 3), bad: (r.bad || []).map(okT).filter(Boolean).slice(0, 3),
    left, leftN: Object.values(left).reduce((a, b) => a + b, 0), lift: ref(r.lift, 'rides'), trail: ref(r.trail, 'laps'),
    wait: r.wait | 0, falls: r.falls | 0, best: q(r.best), worst: q(r.worst),
    ops: r.ops && typeof r.ops === 'object' ? { stops: r.ops.stops | 0, evac: r.ops.evac | 0, turned: r.ops.turned | 0, noseat: r.ops.noseat | 0, grads: r.ops.grads | 0 } : null,
    rep: r.rep && Array.isArray(r.rep.parts) ? { before: +r.rep.before || 0, after: +r.rep.after || 0, delta: +r.rep.delta || 0, parts: r.rep.parts.slice(0, 12).map((p) => ({ label: String(p.label).slice(0, 40), v: +p.v || 0 })) } : null };
}
