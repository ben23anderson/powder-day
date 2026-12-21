'use strict';
// Goals: milestones with bronze, silver and gold tiers; the star rating; scenarios and the daily mountain.
// Milestones ask for quality, not just size, and the harder tiers need streaks of good days.
// The star rating is the average of the last five days, facilities only count when they're big enough
// for the crowd, five stars needs every part to be excellent, and a falling rating can lock land you own.

const TIER_NAMES = ['Bronze', 'Silver', 'Gold'], TIER_PTS = [250, 400, 600], TIER_COL = ['#B87333', '#8E99A6', '#E0A82E'];
const HAPPY = 1.02, OKAY = 0.85;

function summitPeak() { return G.world.peaks.reduce((a, b) => b.h > a.h ? b : a); }
function summitLift() { const p = summitPeak(); return G.lifts.find((l) => l.open && Math.hypot(l.b.x - p.x, l.b.y - p.y) < 300 && l.b.h > p.h - 0.09) || null; }
function openRuns(lv) { return G.trails.filter((t) => t.open && !t.cat && (lv == null || rlv(t) === lv)).length; }
function peakLift(p, lv) { return G.lifts.some((l) => l.open && Math.hypot(l.b.x - p.x, l.b.y - p.y) < 300 && l.b.h > p.h - 0.09 && (lv == null || l.b.useful[lv])); }

// Each tier is either a check that can pass any time (test) or a check on a finished day (day), maybe n days in a row.
const MILESTONES = [
  { k: 'open', t: 'Opening day', u: 'quad', tiers: [
    { d: 'A skier rides a lift and skis a run', test: () => G.stat.laps > 0 && G.lifts.some((l) => l.rides > 0) },
    { d: 'A day with 150+ skiers who end it Happy', day: (D) => D.visitors >= 150 && D.mood >= HAPPY },
    { d: '5 days in a row with 300+ skiers who end them Happy', day: (D) => D.visitors >= 300 && D.mood >= HAPPY, n: 5 }] },
  { k: 'all', t: 'Something for everyone', u: 'wide', tiers: [
    { d: 'Open a green, a blue and a black run', test: () => G.cap.levels >= 3, prog: () => [G.cap.levels || 0, 3] },
    { d: 'Every level gets the share of terrain it wants', test: () => !!G.cap.lvFit && G.cap.lvFit.every((f) => f >= 0.95) },
    { d: '…plus a double black, a terrain park and a catwalk', test: () => !!G.cap.lvFit && G.cap.lvFit.every((f) => f >= 0.95) && G.trails.some((t) => t.open && t.level === 3) && G.trails.some((t) => t.open && t.park) && G.trails.some((t) => t.open && t.cat) }] },
  { k: 'v250', t: 'Word gets out', u: 'fast', tiers: [
    { d: '300 skiers in a day who end it Okay or better', day: (D) => D.visitors >= 300 && D.mood >= OKAY, prog: () => [G.stat.visitors, 300] },
    { d: '3 days in a row with 300+ Happy skiers', day: (D) => D.visitors >= 300 && D.mood >= HAPPY, n: 3 },
    { d: '3 days in a row with 600+ Happy skiers and nobody leaving over lines or crowds', day: (D) => D.visitors >= 600 && D.mood >= HAPPY && D.leftLC === 0, n: 3 }] },
  { k: 'top', t: 'Top of the world', u: 'gondola', tiers: [
    { d: 'Run a lift to the highest peak', test: () => !!summitLift() },
    { d: 'A green way down from the summit lift, so beginners can go too', test: () => { const l = summitLift(); return !!(l && l.b.useful[0]); } },
    { d: '1,000+ skiers in a day with no line over 5 minutes at the summit lift', day: (D) => D.visitors >= 1000 && D.summitWait <= 300 }] },
  { k: 'v750', t: 'Packed house', u: 'six', tiers: [
    { d: '1,000 skiers in a day with no lift line over 10 minutes', day: (D) => D.visitors >= 1000 && D.maxWait <= 600, prog: () => [G.stat.visitors, 1000] },
    { d: '3 days in a row with 1,000+ Happy skiers', day: (D) => D.visitors >= 1000 && D.mood >= HAPPY, n: 3 },
    { d: '2,000 Happy skiers in a day, with under 2% leaving early', day: (D) => D.visitors >= 2000 && D.mood >= HAPPY && D.leftPct < 0.02 }] },
  { k: 'smooth', t: 'Smooth operator', u: 'lodge', tiers: [
    { d: 'A day with 300+ skiers and no lift line over 5 minutes', day: (D) => D.visitors >= 300 && D.maxWait <= 300 },
    { d: '3 days in a row like that', day: (D) => D.visitors >= 300 && D.maxWait <= 300, n: 3 },
    { d: '5 days in a row with 800+ skiers and no line over 5 minutes', day: (D) => D.visitors >= 800 && D.maxWait <= 300, n: 5 }] },
  { k: 't15', t: 'Trail blazer', u: 'glades', tiers: [
    { d: 'Open 15 runs', test: () => openRuns() >= 15, prog: () => [openRuns(), 15] },
    { d: 'Open 25 runs, with at least 5 green, 5 blue and 5 black', test: () => openRuns() >= 25 && [0, 1, 2].every((lv) => openRuns(lv) >= 5), prog: () => [openRuns(), 25] },
    { d: 'Open 40 runs', test: () => openRuns() >= 40, prog: () => [openRuns(), 40] }] },
  { k: 'peaks', t: 'Peak to peak', u: 'tram', tiers: [
    { d: 'Run a lift up every peak', test: () => G.world.peaks.every((p) => peakLift(p)), prog: () => [G.world.peaks.filter((p) => peakLift(p)).length, G.world.peaks.length] },
    { d: 'Every peak has a way down for intermediates', test: () => G.world.peaks.every((p) => peakLift(p, 1)), prog: () => [G.world.peaks.filter((p) => peakLift(p, 1)).length, G.world.peaks.length] },
    { d: '…and a reputation of 70 or more', test: () => G.world.peaks.every((p) => peakLift(p, 1)) && reputation() >= 70 }] },
  { k: 'safe', t: 'Safety first', u: null, tiers: [
    { d: '3 days in a row where patrol reached every fall', day: (D) => D.falls >= 3 && D.unaided === 0, n: 3 },
    { d: '7 days in a row like that, with no lift evacuations', day: (D) => D.falls >= 3 && D.unaided === 0 && D.evac === 0, n: 7 },
    { d: '14 days in a row like that, with 95% patrol coverage', day: (D) => D.falls >= 3 && D.unaided === 0 && D.evac === 0 && D.safety >= 0.95, n: 14 }] },
  { k: 'learn', t: 'Learn to ski', u: null, tiers: [
    { d: 'Graduate 10 first-timers in a day', day: (D) => D.firstGrads >= 10, prog: () => [G.stat.firstGrads || 0, 10] },
    { d: 'Graduate 150 first-timers in all', test: () => (G.meta.grads_total | 0) >= 150, prog: () => [G.meta.grads_total | 0, 150] },
    { d: 'Graduate 60 first-timers in a day, with beginners ending it Happy', day: (D) => D.firstGrads >= 60 && D.begMood >= HAPPY }] },
  { k: 'v2000', t: 'Big mountain', u: 'jackets', tiers: [
    { d: '3,000 skiers in a day who end it Okay or better', day: (D) => D.visitors >= 3000 && D.mood >= OKAY, prog: () => [G.stat.visitors, 3000] },
    { d: '3 days in a row with 3,000+ skiers', day: (D) => D.visitors >= 3000, n: 3 },
    { d: '3,000+ Happy skiers in a day, with under 2% leaving early', day: (D) => D.visitors >= 3000 && D.mood >= HAPPY && D.leftPct < 0.02 }] },
  { k: 'v3500', t: 'Mega resort', u: 'gold', tiers: [
    { d: '6,000 skiers in a day', day: (D) => D.visitors >= 6000, prog: () => [G.stat.visitors, 6000] },
    { d: 'A 4½-star rating', test: () => !G.meta.sandbox && (G.cap.stars || 0) >= 4.5 },
    { d: 'A 5-star rating 5 days in a row', day: (D) => D.stars >= 5, n: 5 }] }
];
function msTier(k) { const m = G.meta; m.tier = m.tier || {}; return m.tier[k] != null ? m.tier[k] | 0 : (m.done && m.done[k] ? 1 : 0); }
function goldCount() { return MILESTONES.filter((M) => msTier(M.k) >= 3).length; }
function award(k, i) {
  const m = G.meta, M = MILESTONES.find((x) => x.k === k);
  if (!M || msTier(k) !== i) return;
  m.tier[k] = i + 1; m.streak = m.streak || {}; m.streak[k] = 0;
  if (i === 0) { m.done[k] = m.day; if (M.u) m.unlocked[M.u] = true; }
  m.earned += TIER_PTS[i]; G.dirty = true;
  if (typeof toast === 'function') toast('<b>' + TIER_NAMES[i] + ': ' + M.t + '</b>' + (i === 0 && M.u ? ' · ' + UNLOCK_NAMES[M.u] + ' unlocked' : '') + (i === 2 ? ' · a gold badge for your resort' : '') + ' · +' + TIER_PTS[i] + ' points', 'gold', 6000);
  if (typeof refreshUI === 'function') refreshUI();
}
function checkMilestones() {
  for (const M of MILESTONES) {
    const i = msTier(M.k), T = M.tiers[i];
    if (T && T.test && T.test()) award(M.k, i);
  }
}
// End of a day: day checks and streaks.
function dayMilestones(D) {
  const m = G.meta; m.streak = m.streak || {};
  for (const M of MILESTONES) {
    let i = msTier(M.k);
    const T = M.tiers[i];
    if (!T || !T.day) continue;
    if (T.day(D)) { m.streak[M.k] = (m.streak[M.k] | 0) + 1; if (m.streak[M.k] >= (T.n || 1)) award(M.k, i); }
    else m.streak[M.k] = 0;
  }
}
function daySummary() {
  const st = G.stat, V = st.visitors || 0, left = st.left || {};
  const leftN = Object.values(left).reduce((a, b) => a + b, 0), sl = summitLift();
  return { visitors: V, mood: G.cap.moodDay || 1, maxWait: st.max_wait || 0, leftN, leftPct: V ? leftN / V : 0, leftLC: (left.line || 0) + (left.crowd || 0),
    falls: st.falls || 0, unaided: st.unaided || 0, evac: st.evac || 0, turned: st.turned || 0, firstGrads: st.firstGrads || 0,
    begMood: st.begN ? st.begSum / st.begN : 1, stars: G.meta.sandbox ? 0 : G.cap.stars || 0, safety: G.cap.safety == null ? 1 : G.cap.safety, summitWait: sl ? sl.maxWait || 0 : Infinity };
}
// Every 20 seconds of game time (from calcDemand): numbers the day's checks need.
function trackDayGoals() {
  const st = G.stat;
  for (const s of G.skiers) if (s.lv === 0 && s.st !== INSIDE) { st.begSum = (st.begSum || 0) + (s.mood || 1); st.begN = (st.begN || 0) + 1; }
}
function milestonesListHTML() {
  const m = G.meta;
  let h = '<div class="sub">' + MILESTONES.filter((M) => msTier(M.k)).length + ' of ' + MILESTONES.length + ' started · ' + goldCount() + ' gold. Bronze unlocks something new to build with; silver and gold take streaks of good days.</div><section class="list">';
  for (const M of MILESTONES) {
    const i = msTier(M.k), T = M.tiers[i], p = T && T.prog ? T.prog() : null, st = (m.streak || {})[M.k] | 0;
    h += '<div class="ms' + (i ? ' done' : '') + '"><span class="medals">' + [0, 1, 2].map((k) => '<i style="background:' + (k < i ? TIER_COL[k] : 'transparent') + ';border-color:' + TIER_COL[k] + '" title="' + TIER_NAMES[k] + (k < i ? ' earned' : '') + '"></i>').join('') + '</span><div style="flex-grow:1"><div class="t">' + M.t + (i === 3 ? ' <span class="pill gold">Gold</span>' : '') + '</div>';
    if (T) {
      h += '<div class="d"><b style="color:' + TIER_COL[i] + '">' + TIER_NAMES[i] + ':</b> ' + T.d + (i === 0 && M.u ? ' · unlocks <b>' + UNLOCK_NAMES[M.u] + '</b>' : '') + ' · +' + TIER_PTS[i] + '</div>';
      if (p) h += '<div class="bar"><div style="width:' + Math.min(100, p[0] / p[1] * 100) + '%;background:' + TIER_COL[i] + '"></div></div><div class="d">' + fmt(Math.min(p[0], p[1])) + ' of ' + fmt(p[1]) + (T.day ? ' today' : '') + '</div>';
      if (T.n > 1) h += '<div class="d">Streak: <b>' + st + ' of ' + T.n + ' days</b></div>';
    } else h += '<div class="d">All three tiers earned.</div>';
    h += '</div></div>';
  }
  return h + '</section>';
}

// ---------------------------------------------------------------- star rating
function rating() { return G.cap.stars || 0; }
function litShare() { let a = 0, T = 0; for (const t of G.trails) if (t.open && !t.cat) { T += t.len; if (t.lit) a += t.len; } return T ? a / T : 0; }
function starParts() {
  const c = G.cap, st = G.stat, peak = Math.max(c.peak || 0, 40), V = st.visitors || 0, beg = c.lvServed && c.lvServed[0];
  const seatsK = (k) => G.buildings.reduce((a, b) => a + (b.node && BLD[b.type].kind === k ? BLD[b.type].seats : 0), 0);
  const fac = {
    food: clamp(seatsK('food') / (peak / 6), 0, 1),
    apres: clamp(seatsK('apres') / (peak / 15), 0, 1),
    school: beg ? clamp(seatsK('school') / (peak / 50 + 4), 0, 1) : 1,
    rental: beg ? clamp(seatsK('rental') / (peak / 60 + 4), 0, 1) : 1,
    patrol: G.patrols.length ? (c.safety == null ? 1 : c.safety) : 0,
    park: Math.min(1, (c.parkShare || 0) / 0.12),
    night: Math.min(1, litShare() / 0.15),
    parking: V ? 1 - clamp((st.turned || 0) / V * 3, 0, 1) : 1
  };
  const W = { food: 0.24, apres: 0.1, school: 0.12, rental: 0.08, patrol: 0.2, park: 0.1, night: 0.08, parking: 0.08 };
  let facilities = 0; for (const k in W) facilities += W[k] * fac[k];
  return { terrain: c.quality || 0, size: Math.sqrt(Math.min(1, (c.peak || 0) / 2500)), facilities, rep: G.meta.sandbox ? 0.6 : reputation() / 100, mood: clamp(((c.moodDay || c.mood || 1) - 0.75) / 0.45, 0, 1), fac };
}
const STAR_W = { terrain: 0.3, size: 0.2, facilities: 0.2, rep: 0.15, mood: 0.15 };
const STAR_NAMES = { terrain: 'Terrain', size: 'Size', facilities: 'Facilities', rep: 'Reputation', mood: 'Skier mood' };
const FAC_HINT = { food: 'more seats to eat (about one for every 6 skiers)', apres: 'more après seats', school: 'a bigger ski school', rental: 'a rental shop', patrol: 'patrol covering your risky runs', park: 'a bigger terrain park', night: 'more lit runs for night skiing', parking: 'more parking: skiers were turned away' };
const PART_HINT = { terrain: 'Fix what the Demand tab flags: variety, lines, elbow room and safety.', size: 'Draw a bigger crowd: more lifts and runs.', rep: 'Win back your reputation: ease crowding and lines, and keep skiers fed.', mood: 'Happier skiers: shorter lines, better snow and warm food.' };
function computeStars() {
  const c = G.cap, P = starParts();
  c.peak = Math.max(c.peak || 0, c.target || 0);
  let score = 0; for (const k in STAR_W) score += STAR_W[k] * P[k];
  const minPart = Math.min(P.terrain, P.size, P.facilities, P.rep, P.mood);
  const cap = minPart >= 0.85 ? 5 : minPart >= 0.7 ? 4.5 : 4, raw = 0.5 + 4.5 * score;
  c.starLive = clamp(Math.round(Math.min(raw, cap) * 2) / 2, 0.5, 5);
  c.starParts = P; c.starCapped = raw > cap + 0.25;
  const hist = G.meta.star_hist || [];
  if (G.meta.sandbox) c.stars = c.starLive;
  else if (!hist.length) c.stars = Math.min(c.starLive, 1);        // a brand-new resort has to earn its rating
  else c.stars = clamp(Math.round((hist.reduce((a, b) => a + b, 0) + (5 - hist.length)) / 5 * 2) / 2, 0.5, 5);   // days it hasn't had yet count as 1 star
  // what's holding the rating back
  const weak = Object.keys(STAR_W).sort((a, b) => STAR_W[b] * (1 - P[b]) - STAR_W[a] * (1 - P[a]))[0];
  const worstFac = Object.keys(P.fac).sort((a, b) => P.fac[a] - P.fac[b])[0];
  const lowest = Object.keys(STAR_W).sort((a, b) => P[a] - P[b])[0];
  const say = (k) => k === 'facilities' ? 'Better facilities: ' + FAC_HINT[worstFac] + '.' : PART_HINT[k];
  c.starHint = c.starLive >= 5 ? 'Five stars. A legendary resort.' : c.starCapped ? STAR_NAMES[lowest] + ' is holding you back: ' + (lowest === 'facilities' ? FAC_HINT[worstFac] + '.' : PART_HINT[lowest].charAt(0).toLowerCase() + PART_HINT[lowest].slice(1)) + ' Top ratings need every part strong.' : say(weak);
}
// End of a day: the day's rating joins the last five, and the resort's rating is their average.
function dayStars() {
  if (G.meta.sandbox) return '';
  const m = G.meta, before = G.cap.stars || 0, lockedBefore = landLocked();
  computeStars();
  m.star_hist = (m.star_hist || []).concat(G.cap.starLive).slice(-5);
  computeStars();
  const after = G.cap.stars;
  m.best_stars = Math.max(m.best_stars || 0, after);
  if (after < before) return ' <b>Rating slipped to ' + starText(after) + '.</b>' + (!lockedBefore && landLocked() ? ' Land past ' + starText(LAND[landOpenIndex() + 1].stars) + ' is locked until you earn it back.' : '');
  if (after > before) return ' Rating up to ' + starText(after) + '.';
  return '';
}
function starPanelHTML() {
  const c = G.cap, P = c.starParts, hist = G.meta.star_hist || [];
  let h = '<section class="list"><div class="row"><span>' + starsHTML(c.stars || 0.5, 20) + '</span><span class="sub">' + (c.stars || 0.5) + ' star resort</span></div>';
  if (!G.meta.sandbox) h += '<div class="sub">' + 'The average of your last 5 days' + (hist.length ? ': ' + hist.map((v) => String(v).replace('.5', '½')).join(' · ') + (hist.length < 5 ? ', and days you haven’t had yet count as 1' : '') : '. A new resort starts at 1 star') + '. Today’s pace: ' + starsHTML(c.starLive || 0.5, 12) + '</div>';
  if (P) {
    h += '<div class="starparts">' + Object.keys(STAR_W).map((k) => '<div><span>' + STAR_NAMES[k] + '</span><div class="bar"><div style="width:' + Math.round(P[k] * 100) + '%;background:' + (P[k] < 0.5 ? '#E07A1F' : P[k] < 0.85 ? '#1F6FD1' : '#2E9E5B') + '"></div></div></div>').join('') + '</div>';
  }
  if (c.starHint) h += '<div class="sub">Next star: ' + c.starHint + '</div>';
  if (landLocked()) h += '<div class="sub" style="color:#B02A1D"><b>Some land you own is locked.</b> Get back to ' + starText(LAND[landOpenIndex() + 1].stars) + ' to build there again.</div>';
  const g = goldCount();
  if (g) h += '<div class="badges">' + MILESTONES.filter((M) => msTier(M.k) >= 3).map((M) => '<span class="badge" title="Gold: ' + M.t + '">★ ' + M.t + '</span>').join('') + '</div>';
  return h + '</section>';
}
// Land you own but your current rating doesn't support stays closed to new building.
function landOpenIndex() {
  const owned = zoneIndex();
  if (G.meta.sandbox) return owned;
  let i = 0; while (i < owned && LAND[i + 1].stars <= rating()) i++;
  return i;
}
function landLocked() { return !G.meta.sandbox && landOpenIndex() < zoneIndex(); }

// ---------------------------------------------------------------- scenarios and the daily mountain
const SCN = {
  shoe: { name: 'Shoestring start', days: 30, blurb: '300 points and one permit to start, and permits come slowly. Reach 3 stars and a 1,000-skier day, and end with a reputation of 60 or more.' },
  race: { name: 'Host the big race', days: 20, blurb: 'The World Cup comes on day 20. Have a race-ready black run, and the lifts and parking for 2,500 skiers that day.' },
  family: { name: 'Family hill', days: 30, blurb: 'Twice as many first-timers come. Graduate 600 of them this season and keep beginners happy.' },
  daily: { name: 'Daily mountain', days: 10, blurb: 'Everyone gets the same mountain today. Ten days to score as many points as you can.' }
};
const CUP = { skiers: 2500, drop: 1200, cov: 0.8 };
function scnActive() { const s = G.meta.scn; return s && SCN[s.k] ? s : null; }
function todayKey() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function dailySeed(key) { let h = 2166136261; for (const ch of key) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) % 2e9; }
function scnSetup(meta, k) {
  meta.scn = { k, end: SCN[k].days, grads: 0, beg: [], earned: 0 };
  if (k === 'shoe') { meta.earned = 300; meta.permits = 1; }
  if (k === 'daily') {
    const key = todayKey(), seed = dailySeed(key), r = mulberry32(seed);
    meta.seed = seed; meta.shape = 'm'; meta.scn.date = key;
    meta.gen = { trees: Math.round((0.25 + 0.5 * r()) * 20) / 20, extreme: r() < 0.5 ? 0.25 : 0.7, v: 2 };
    meta.name = 'Daily ' + new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
}
function wishCap() { const s = scnActive(); return s && s.k === 'shoe' && !s.over ? 1 : WISH_PERMITS_PER_DAY; }
function cupTrail() { const s = scnActive(); return s && s.course ? G.trails.find((t) => t.id === s.course) || null : null; }
function cupChecks(t) {
  return [
    { ok: !!t && !t.cat && t.level >= 2, t: 'A black run' },
    { ok: !!t && t.an.drop >= CUP.drop, t: fmt(CUP.drop) + '+ ft drop' + (t ? ' (' + fmt(t.an.drop) + ')' : '') },
    { ok: !!t && t.surface === 'g', t: 'Groomed' },
    { ok: !!t && (t.cov || 0) >= CUP.cov, t: 'Patrol covers 80%' + (t ? ' (' + Math.round((t.cov || 0) * 100) + '%)' : '') }
  ];
}
// Goals for the scenario panel: { t, ok, sub }.
function scnGoals(s) {
  const m = G.meta;
  if (s.k === 'shoe') return [
    { t: 'Reach a 3-star rating', ok: !!s.d_stars, sub: s.d_stars ? 'Done on day ' + s.d_stars : 'Now ' + starText(rating()) },
    { t: 'Bring 1,000 skiers in one day', ok: !!s.d_crowd, sub: s.d_crowd ? 'Done on day ' + s.d_crowd : 'Best so far: ' + fmt(m.best_day) },
    { t: 'End with a reputation of 60+', ok: reputation() >= 60, sub: 'Now ' + Math.round(reputation()) }];
  if (s.k === 'race') {
    const t = cupTrail(), ch = cupChecks(t), ready = ch.every((x) => x.ok);
    return [
      { t: 'A race-ready course', ok: ready, sub: t ? esc(t.name) + ': ' + ch.map((x) => (x.ok ? '✓ ' : '✕ ') + x.t).join(' · ') : 'Select a black run and make it the World Cup course.' },
      { t: fmt(CUP.skiers) + ' skiers on race day', ok: s.r_crowd >= CUP.skiers, sub: s.done ? fmt(s.r_crowd | 0) + ' came' : 'Best day so far: ' + fmt(m.best_day) },
      { t: 'Nobody turned away for parking', ok: s.done ? !s.r_turned : parkingCap() >= CUP.skiers * 0.8, sub: s.done ? (s.r_turned ? fmt(s.r_turned) + ' turned away' : 'Everyone parked') : fmt(parkingCap()) + ' spaces now · aim for ' + fmt(CUP.skiers * 0.8) + '+' },
      { t: 'No lift line over 10 minutes on race day', ok: s.done ? s.r_wait <= 600 : false, sub: s.done ? 'Longest: ' + Math.round(s.r_wait / 60) + ' min' : 'Today’s longest: ' + Math.round((G.stat.max_wait || 0) / 60) + ' min' }];
  }
  if (s.k === 'family') {
    const bm = s.beg.length ? s.beg.reduce((a, b) => a + b, 0) / s.beg.length : 0;
    return [
      { t: 'Graduate 600 first-timers', ok: (s.grads | 0) >= 600, sub: fmt(s.grads | 0) + ' so far', prog: [s.grads | 0, 600] },
      { t: 'Beginners end their days Happy', ok: bm >= HAPPY, sub: s.beg.length ? 'Season average: ' + moodWord(bm) : 'No days yet' }];
  }
  return [{ t: 'Score as many points as you can', ok: false, sub: 'Score so far: <b>' + fmt(dailyScore(s)) + '</b>' + (dailyBest(s.date) ? ' · your best today: ' + fmt(dailyBest(s.date)) : '') }];
}
function dailyScore(s) { return Math.round((s.earned || 0) + 500 * (G.cap.stars || 0) + 10 * reputation()); }
function dailyBest(key) { return +lsGet(KEY + '.daily.' + key) || 0; }
// End of each day in a scenario.
function scnDay(D) {
  const s = scnActive(); if (!s || s.over) return;
  const m = G.meta;
  s.earned = (s.earned || 0) + incomeToday();
  if (s.k === 'shoe') { if (!s.d_stars && rating() >= 3) s.d_stars = m.day; if (!s.d_crowd && D.visitors >= 1000) s.d_crowd = m.day; }
  if (s.k === 'family') s.beg.push(D.begMood);
  if (s.k === 'race' && m.day === s.end) { s.done = true; s.r_crowd = D.visitors; s.r_turned = D.turned; s.r_wait = D.maxWait; s.r_ready = cupChecks(cupTrail()).filter((x) => x.ok).length; }
  if (m.day >= s.end) finishScenario(s);
}
function gradeOf(v) { return v >= 90 ? 'A' : v >= 75 ? 'B' : v >= 60 ? 'C' : v >= 45 ? 'D' : 'F'; }
function finishScenario(s) {
  const lines = [];
  let score = 0;
  if (s.k === 'shoe') {
    const a = s.d_stars ? 30 : 0, b = s.d_crowd ? 30 : 0, r = reputation() >= 60 ? 30 : Math.round(reputation() / 60 * 20);
    const early = s.d_stars && s.d_crowd ? Math.round(10 * (s.end - Math.max(s.d_stars, s.d_crowd)) / s.end) : 0;
    lines.push(['3-star rating', a], ['1,000-skier day', b], ['Reputation ' + Math.round(reputation()), r], ['Finished early', early]);
    score = a + b + r + early;
  } else if (s.k === 'race') {
    const c = Math.round((s.r_ready | 0) * 6.25), v = Math.round(25 * Math.min(1, (s.r_crowd | 0) / CUP.skiers)), p = Math.round(25 * (1 - Math.min(1, (s.r_turned | 0) / 500))), w = s.r_wait <= 600 ? 25 : Math.round(25 * Math.max(0, 1 - (s.r_wait - 600) / 1200));
    lines.push(['Course ready (' + (s.r_ready | 0) + ' of 4)', c], [fmt(s.r_crowd | 0) + ' skiers came', v], [(s.r_turned ? fmt(s.r_turned) + ' turned away' : 'Everyone parked'), p], ['Longest line ' + Math.round((s.r_wait | 0) / 60) + ' min', w]);
    score = c + v + p + w;
  } else if (s.k === 'family') {
    const bm = s.beg.length ? s.beg.reduce((a, b) => a + b, 0) / s.beg.length : 0;
    const g = Math.round(60 * Math.min(1, (s.grads | 0) / 600)), b = Math.round(40 * clamp((bm - OKAY) / (HAPPY - OKAY), 0, 1));
    lines.push([fmt(s.grads | 0) + ' first-timers graduated', g], ['Beginner mood: ' + moodWord(bm).toLowerCase(), b]);
    score = g + b;
  } else {
    score = dailyScore(s);
    lines.push(['Points earned', Math.round(s.earned || 0)], ['Star rating × 500', Math.round(500 * (G.cap.stars || 0))], ['Reputation × 10', Math.round(10 * reputation())]);
    const best = dailyBest(s.date);
    if (score > best) lsSet(KEY + '.daily.' + s.date, String(score));
    s.best = Math.max(best, score);
  }
  s.over = true;
  s.result = { score, grade: s.k === 'daily' ? '' : gradeOf(score), lines };
  G.dirty = true;
  if (typeof setTimeout === 'function') setTimeout(() => { if (typeof openScnResult === 'function') openScnResult(); }, 600);
}
function scnPanelHTML() {
  const s = scnActive(); if (!s) return '';
  const S = SCN[s.k], m = G.meta;
  let h = '<section class="scn"><div class="row"><b>' + S.name + '</b><span class="sub">' + (s.over ? 'Finished' : 'Day ' + Math.min(m.day, s.end) + ' of ' + s.end) + '</span></div>';
  if (s.over && s.result) h += '<div class="sub">' + (s.result.grade ? 'Grade <b>' + s.result.grade + '</b> · ' + s.result.score + ' of 100' : 'Score <b>' + fmt(s.result.score) + '</b>') + '. Keep playing as long as you like. <button class="linkbtn" data-act="scn-result">See the results</button></div>';
  else {
    if (s.k === 'race') h += '<div class="sub">' + (m.day >= s.end ? '<b>Race day!</b> The World Cup is on ' + (cupTrail() ? esc(cupTrail().name) : 'your course') + '.' : 'The World Cup is in ' + (s.end - m.day) + ' day' + (s.end - m.day === 1 ? '' : 's') + '.') + '</div>';
    for (const g of scnGoals(s)) h += '<div class="goal' + (g.ok ? ' ok' : '') + '"><i>' + (g.ok ? '✓' : '') + '</i><div><div>' + g.t + '</div><div class="sub">' + g.sub + '</div>' + (g.prog ? '<div class="bar"><div style="width:' + Math.min(100, g.prog[0] / g.prog[1] * 100) + '%;background:#2E9E5B"></div></div>' : '') + '</div></div>';
  }
  return h + '</section>';
}
function scnResultHTML() {
  const s = scnActive(); if (!s || !s.result) return '';
  const r = s.result, S = SCN[s.k];
  let h = '<div class="rp-head"><div><div class="cap">' + S.name.toUpperCase() + ' · RESULTS</div><h2>' + (r.grade ? 'Grade ' + r.grade + ' · ' + r.score + ' of 100' : 'Score ' + fmt(r.score)) + '</h2></div><button class="fc-x" data-act="close-report" aria-label="Close the results">×</button></div>';
  h += '<div class="rp-sec">' + r.lines.map((l) => '<div class="rp-row"><span>' + l[0] + '</span><b>' + fmt(l[1]) + '</b></div>').join('') + '</div>';
  if (s.k === 'daily') h += '<div class="sub">' + (s.best > r.score ? 'Your best on this mountain today: ' + fmt(s.best) + '.' : 'That’s your best on today’s mountain.') + ' A new daily mountain comes tomorrow.</div>';
  h += '<div class="sub">You can keep playing this resort as long as you like.</div><div class="chips" style="margin-top:10px"><button class="chip" data-act="close-report">Keep playing</button><button class="chip" data-act="scn-new">Try another scenario</button></div>';
  return h;
}
