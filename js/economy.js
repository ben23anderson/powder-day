'use strict';
// The resort's economy. Skiers pay a little for every lift ride, more when they're happy;
// restaurants, après bars and lessons earn too. Lifts cost points to run each day, groomed
// trails cost points each night, and the snowcat fleet limits how much can be groomed.
// You can never go into debt: whatever can't be paid tonight just doesn't run tomorrow.
// Growth is gated by following demand: new lifts need expansion permits (earned by granting
// wishes and guest requests), and land beyond a small starting patch is bought in rings (points plus a star rating).

const RIDE_PTS = 0.35;                         // points per lift ride, times the rider's mood
const SPEND = { hut: 0.5, restaurant: 0.7, apres: 0.8, school: 2, market: 0.9, rental: 1.5 };   // points per visit
const LIFT_RUN = { carpet: 5, rope: 8, double: 20, quad: 35, six: 55, eight: 70, gondola: 90, tram: 140 };   // points per day
const CAT_REACH = 2500;                        // trail length one snowcat grooms in a night
const CATS_PER_GARAGE = 2, BASE_CATS = 1;
const START_PERMITS = 2;
const WISH_PERMITS_PER_DAY = 3;
// Land you may build on, as rings around the base (fraction of the distance to the farthest peak).
// You start with a small patch; each ring after that costs points and needs a star rating.
const LAND = [
  { r: 0.24, stars: 0, cost: 0 },
  { r: 0.34, stars: 0, cost: 600 },
  { r: 0.45, stars: 2, cost: 1200 },
  { r: 0.57, stars: 2.5, cost: 2000 },
  { r: 0.7, stars: 3, cost: 3200 },
  { r: 0.84, stars: 3.5, cost: 4800 },
  { r: 9, stars: 4, cost: 7000 }
];
const OLD_ZONES = [{ stars: 0, r: 0.42 }, { stars: 2, r: 0.6 }, { stars: 3, r: 0.78 }, { stars: 4, r: 0.92 }, { stars: 4.5, r: 9 }];   // before land cost points

// ---------------------------------------------------------------- mood and income
function moodHit(s, d) { s.mood = clamp((s.mood || 1) + d, 0.3, 1.5); }
function earn(pts, kind) {
  if (G.meta.sandbox) return;
  G.meta.earned += pts;
  const st = G.stat; st.inc = st.inc || {}; st.inc[kind] = (st.inc[kind] || 0) + pts;
}
function payRide(grp) { let p = 0; for (const s of grp) if (!s.pass) p += RIDE_PTS * (s.mood || 1); earn(p, 'rides'); }   // pass holders already paid
function avgMood() {
  let m = 0, n = 0;
  for (const s of G.skiers) if (s.st !== INSIDE) { m += s.mood || 1; n++; }
  return n ? m / n : (G.cap.mood || 1);
}
function moodWord(m) { return m >= 1.2 ? 'Delighted' : m >= 1.02 ? 'Happy' : m >= 0.85 ? 'Okay' : m >= 0.65 ? 'Grumpy' : 'Miserable'; }

// ---------------------------------------------------------------- running costs
function liftRunCost(l) { return Math.round(LIFT_RUN[l.type] * (l.fast ? 1.25 : 1)) + (l.singles && canSingles(l) ? SINGLES_RUN : 0); }
function liftsRunTotal() { let s = shuttleTotal(); for (const l of G.lifts) if (!l.off) s += liftRunCost(l); return s; }
function catCount() { return BASE_CATS + G.buildings.filter((b) => b.type === 'garage').length * CATS_PER_GARAGE; }
function groomNeed() { let s = 0; for (const t of G.trails) if (t.surface === 'g') s += t.len; return s; }
function tonightBill() { return liftsRunTotal() + groomTotal(); }

// Pay tonight's bills. Lifts first (busiest first), then grooming (busiest trails first) within
// what the snowcats can reach. Anything unpaid stays parked or skis rough tomorrow.
// What tonight's bills would pay, if the night came now: every running lift and groomed trail,
// with whether it gets paid ('ok'), runs out of points ('points') or of snowcat reach ('nocat').
function billPreview() {
  let left = Math.max(0, points()), reach = catCount() * CAT_REACH;
  const lifts = [], trails = [];
  for (const l of G.lifts.slice().sort((a, b) => (b.rides || 0) - (a.rides || 0))) {
    const cost = liftRunCost(l);
    if (l.off) { lifts.push({ l, cost: 0, status: 'off' }); continue; }
    if (cost <= left) { left -= cost; lifts.push({ l, cost, status: 'ok' }); } else lifts.push({ l, cost, status: 'points' });
  }
  for (const b of lots()) if (b.shuttle) {                    // shuttle buses run like lifts
    const x = { l: { id: -b.id, name: 'Shuttle bus', bus: b }, cost: SHUTTLE_RUN, status: SHUTTLE_RUN <= left ? 'ok' : 'points' };
    if (x.status === 'ok') left -= SHUTTLE_RUN;
    lifts.push(x);
  }
  for (const t of G.trails.filter((t) => t.surface === 'g').sort((a, b) => (b.laps || 0) - (a.laps || 0))) {
    const cost = groomCost(t);
    if (t.len > reach) trails.push({ t, cost, status: 'nocat' });
    else if (cost > left) trails.push({ t, cost, status: 'points' });
    else { left -= cost; reach -= t.len; trails.push({ t, cost, status: 'ok' }); }
  }
  return { lifts, trails };
}
function nightlyBills() {
  const m = G.meta;
  const B = m.sandbox ? null : billPreview();
  for (const t of G.trails) t.rough = false;
  for (const l of G.lifts) l.unpaid = false;
  for (const b of lots()) b.unpaid = false;
  if (m.sandbox) return '';
  let liftPaid = 0, groomPaid = 0, noCat = 0;
  const unpaid = [], rough = [];
  for (const x of B.lifts) { if (x.status === 'ok') liftPaid += x.cost; else if (x.status === 'points') { if (x.l.bus) x.l.bus.unpaid = true; else x.l.unpaid = true; unpaid.push(x.l); } }
  for (const x of B.trails) { if (x.status === 'ok') groomPaid += x.cost; else { x.t.rough = true; rough.push(x.t); if (x.status === 'nocat') noCat++; } }
  m.earned -= liftPaid + groomPaid;
  const st = G.stat;
  m.last_day = { day: m.day, inc: Object.assign({}, st.inc || {}), lifts: liftPaid, groom: groomPaid, mood: G.cap.moodDay || 1, unpaid: unpaid.length, rough: rough.length, nocat: noCat };
  let txt = ' Running costs ' + fmt(liftPaid + groomPaid) + '.';
  if (unpaid.length) txt += ' <b>Not enough points to run ' + unpaid.slice(0, 2).map((l) => esc(l.name)).join(' and ') + (unpaid.length > 2 ? ' and ' + (unpaid.length - 2) + ' more' : '') + ' tomorrow.</b>';
  if (rough.length) txt += ' <b>' + rough.length + ' trail' + (rough.length === 1 ? '' : 's') + ' went ungroomed</b>' + (noCat ? ' (' + (noCat === rough.length ? 'not enough snowcats' : noCat + ' for lack of snowcats') + ')' : '') + ' and will ski rough.';
  return txt;
}
function incomeToday() { const i = G.stat.inc || {}; let s = 0; for (const k in i) s += i[k]; return s; }

// ---------------------------------------------------------------- permits
function permitsUsed() { return G.lifts.filter((l) => !LIFT_TYPES[l.type].surface).length; }
function permits() { return G.meta.sandbox ? Infinity : (G.meta.permits | 0) - permitsUsed(); }
function needsPermit(type) { return !G.meta.sandbox && !LIFT_TYPES[type].surface; }   // carpets and rope tows are small enough to skip the paperwork
function grantPermit(n, why) {
  G.meta.permits = (G.meta.permits | 0) + n;
  // shown a moment later, so it isn't covered by the "built" message of the change that earned it
  if (typeof toast === 'function') setTimeout(() => toast('<b>' + why + '</b> +' + n + ' expansion permit' + (n === 1 ? '' : 's') + '. You have ' + permits() + ' for new lifts.', 'gold', 6000), 1600);
}

// Wishes that only change when you build something. When one disappears right after a change you
// made, it counts as granted and earns a permit (each wish once every few days).
const BUILD_WISH = /staying home|More lift capacity|More trail space|run$|terrain$|More runs|Go higher|patrol|terrain park|eat|food|après|ski school|Night skiing|Ungroomed black|rope tow/i;
function wishKeys() { return wishes().filter((w) => BUILD_WISH.test(w.title) && w.gain >= 5).map((w) => w.title); }
// How long each wish has been on the list (game seconds), so removing and rebuilding
// something can't farm permits: a wish must have stood for an hour to count.
function gameNow() { return G.meta.day * 86400 + G.clock; }
function trackWishes() {
  const now = new Set(wishKeys()), fresh = !G.wishAge;
  G.wishAge = G.wishAge || {};
  for (const k of now) if (!(k in G.wishAge)) G.wishAge[k] = gameNow() - (fresh ? 3600 : 0);
  for (const k of Object.keys(G.wishAge)) if (!now.has(k)) delete G.wishAge[k];
}
function noteWishesBefore() { if (!G.meta.sandbox && !G.wishBefore && G.cap.parts) G.wishBefore = wishKeys(); }
function checkWishesAfter() {
  const before = G.wishBefore; G.wishBefore = null;
  if (!before || !before.length || G.meta.sandbox) return;
  const now = new Set(wishKeys()), m = G.meta;
  m.granted = m.granted || {}; m.wish_day = m.wish_day || [0, 0];
  if (m.wish_day[0] !== m.day) m.wish_day = [m.day, 0];
  for (const k of before) {
    if (now.has(k) || m.wish_day[1] >= wishCap()) continue;
    if (m.granted[k] && m.day - m.granted[k] < 4) continue;
    if (!G.wishAge || G.wishAge[k] == null || gameNow() - G.wishAge[k] < 3600) continue;
    m.granted[k] = m.day; m.wish_day[1]++;
    grantPermit(1, 'Wish granted: ' + k.replace(/\.$/, '') + '.');
  }
}

// ---------------------------------------------------------------- guest requests
const REQUESTS = [
  { k: 'school', who: 'Families', ok: () => !G.buildings.some((b) => b.type === 'school') && G.cap.lvServed && G.cap.lvServed[0], t: () => 'Build a ski school so the kids can take lessons', done: () => G.buildings.some((b) => b.type === 'school' && b.node), pts: 150 },
  { k: 'food', who: 'Hungry skiers', ok: () => !G.buildings.some((b) => BLD[b.type].kind === 'food'), t: () => 'Somewhere to eat on the mountain', done: () => G.buildings.some((b) => BLD[b.type].kind === 'food' && b.node), pts: 120 },
  { k: 'apres', who: 'The après crowd', ok: () => !G.buildings.some((b) => b.type === 'apres') && G.stat.visitors > 80, t: () => 'An après bar for after the lifts close', done: () => G.buildings.some((b) => b.type === 'apres' && b.node), pts: 150 },
  { k: 'blue', who: 'Intermediates', ok: () => G.cap.lvServed && G.cap.lvServed[0], t: (r) => 'Open ' + r.n + ' blue run' + (r.n === 1 ? '' : 's'), init: (r) => { r.n = G.trails.filter((t) => t.open && t.level === 1).length + 1; }, done: (r) => G.trails.filter((t) => t.open && t.level === 1).length >= r.n, pts: 150 },
  { k: 'black', who: 'Experts', ok: () => G.cap.lvServed && G.cap.lvServed[1], t: (r) => 'Open ' + r.n + ' black run' + (r.n === 1 ? '' : 's'), init: (r) => { r.n = G.trails.filter((t) => t.open && t.level >= 2).length + 1; }, done: (r) => G.trails.filter((t) => t.open && t.level >= 2).length >= r.n, pts: 180 },
  { k: 'crowd', who: 'The town', ok: () => G.meta.best_day > 50, t: (r) => 'Bring ' + fmt(r.n) + ' skiers in one day', init: (r) => { r.n = Math.max(150, Math.round(G.meta.best_day * 1.2 / 50) * 50); }, done: (r) => G.stat.visitors >= r.n, pts: 200 },
  { k: 'mood', who: 'Regulars', ok: () => G.stat.visitors > 50 || G.meta.best_day > 50, t: () => 'Keep skiers happy: end a day with mood “Happy” or better', endOfDay: true, done: () => (G.cap.moodDay || 0) >= 1.02, pts: 180 },
  { k: 'lines', who: 'Season pass holders', ok: () => G.meta.best_day > 150, t: () => 'A day with 150+ skiers and no lift line over 5 minutes', endOfDay: true, done: () => G.stat.visitors >= 150 && G.stat.max_wait <= 300, pts: 200 },
  { k: 'night', who: 'After-work skiers', ok: () => !G.trails.some((t) => t.lit) && G.trails.length >= 2, t: () => 'Light a run for night skiing', done: () => G.trails.some((t) => t.lit && t.open), pts: 150 },
  { k: 'park', who: 'Park riders', ok: () => !G.trails.some((t) => t.park) && G.trails.some((t) => t.level >= 1 && !t.cat), t: () => 'Add a terrain park', done: () => G.trails.some((t) => t.park && t.open), pts: 150 },
  { k: 'patrol', who: 'Ski patrol', ok: () => G.trails.length >= 3 && (G.cap.parts ? G.cap.parts.safety < 0.9 : true), t: () => 'Cover 80% of trails with patrol', done: () => G.trails.length && G.trails.filter((t) => (t.cov || 0) > 0.5).length / G.trails.length >= 0.8, pts: 160 },
  { k: 'race', who: 'The race club', ok: () => G.trails.some((t) => t.open && t.level >= 1 && !t.cat) && !eventTomorrow(), t: () => 'Host a race day', done: () => { const e = eventToday() || eventTomorrow(); return !!(e && e.kind === 'race'); }, pts: 120 },
  { k: 'rental', who: 'First-timers', ok: () => !G.buildings.some((b) => b.type === 'rental') && G.cap.lvServed && G.cap.lvServed[0] && (G.stat.rentLodge || 0) > 5, t: () => 'A rental shop, so we’re not stuck in line in the lodge', done: () => G.buildings.some((b) => b.type === 'rental' && b.node), pts: 120 },
  { k: 'grads', who: 'The ski school', ok: () => G.buildings.some((b) => b.type === 'school' && b.node) && G.meta.best_day > 100, t: (r) => 'Graduate ' + r.n + ' first-timers off the carpet in one day', init: (r) => { r.n = Math.max(8, Math.round((G.stat.firstGrads || 4) * 1.4)); }, endOfDay: true, done: (r) => (G.stat.firstGrads || 0) >= r.n, pts: 160 },
  { k: 'stars', who: 'Travel writers', ok: () => bestStars() < 5, t: (r) => 'Reach a ' + r.n + '-star rating', init: (r) => { r.n = Math.min(5, Math.floor(bestStars() * 2) / 2 + 0.5); }, done: (r) => (G.cap.stars || 0) >= r.n, pts: 220 }
];
const REQ_DAYS = 3, REQ_MAX = 2;
function requests() { G.meta.requests = G.meta.requests || []; return G.meta.requests; }
function refillRequests() {
  if (G.meta.sandbox || !(G.meta.best_day > 0)) return;   // requests start once the resort has had a day of skiers
  const R = requests(), used = new Set(R.map((r) => r.k)), recent = G.meta.req_recent || {};
  const pool = REQUESTS.filter((q) => !used.has(q.k) && !(recent[q.k] && G.meta.day - recent[q.k] < 2) && q.ok());
  while (R.length < REQ_MAX && pool.length) {
    const q = pool.splice(Math.random() * pool.length | 0, 1)[0];
    const r = { k: q.k, until: G.meta.day + REQ_DAYS - 1 };
    if (q.init) q.init(r);
    if (q.done(r) && !q.endOfDay) continue;          // already satisfied: pick another
    R.push(r);
  }
}
function reqDef(r) { return REQUESTS.find((q) => q.k === r.k); }
function finishRequest(r, q) {
  const R = requests(); R.splice(R.indexOf(r), 1);
  G.meta.req_recent = G.meta.req_recent || {}; G.meta.req_recent[r.k] = G.meta.day;
  G.meta.earned += q.pts;
  G.meta.req_done = (G.meta.req_done | 0) + 1;
  grantPermit(1, q.who + ' are thrilled: ' + q.t(r).replace(/^./, (c) => c.toLowerCase()) + '. +' + q.pts + ' points,');
}
function checkRequests(endOfDay) {
  if (G.meta.sandbox) return;
  for (const r of requests().slice()) {
    const q = reqDef(r);
    if (!q) { requests().splice(requests().indexOf(r), 1); continue; }
    if (!!q.endOfDay !== !!endOfDay) continue;
    if (q.done(r)) finishRequest(r, q);
  }
  if (endOfDay) {
    for (const r of requests().slice()) if (G.meta.day >= r.until) { requests().splice(requests().indexOf(r), 1); (G.meta.req_recent = G.meta.req_recent || {})[r.k] = G.meta.day; }
  }
}
function requestsHTML() {
  if (G.meta.sandbox) return '';
  const R = requests();
  let h = '<section class="list"><div class="cap">GUEST REQUESTS · EACH EARNS POINTS AND A PERMIT</div>';
  if (!R.length) h += '<div class="sub">No requests right now. New ones come in each morning.</div>';
  for (const r of R) {
    const q = reqDef(r); if (!q) continue;
    const days = r.until - G.meta.day + 1;
    h += '<div class="req"><div class="row"><span><b>' + q.who + '</b></span><span class="pill">' + (days <= 1 ? 'Last day' : days + ' days left') + '</span></div><div>' + q.t(r) + '</div><div class="sub">Reward: ' + q.pts + ' points and 1 expansion permit</div></div>';
  }
  return h + '</section>';
}

// ---------------------------------------------------------------- land
// The first ring of land is centred where the player chose to start (the base area by default).
function landCenter() { return G.meta.land_c || G.world.base; }
function zoneDist() {   // the map's scale: from its natural base to the farthest summit
  const w = G.world, b = w.base;
  if (!w._zd) w._zd = Math.max(...w.peaks.map((p) => Math.hypot(p.x - b.x, p.y - b.y))) * 1.08;
  return w._zd;
}
function bestStars() { return rating(); }   // the current rating (an average of recent days) decides what you can buy
function zoneIndex() { return clamp(G.meta.land | 0, 0, LAND.length - 1); }
function zoneR(i) { return LAND[i == null ? zoneIndex() : i].r * zoneDist(); }
function inZone(x, y) {
  if (G.meta.sandbox) return true;
  const b = landCenter(), r = zoneR(landOpenIndex());
  return r > 5 * zoneDist() || Math.hypot(x - b.x, y - b.y) <= r;
}
function nextZone() { const i = zoneIndex(); return i < LAND.length - 1 ? LAND[i + 1] : null; }
function starText(v) { return (v % 1 ? Math.floor(v) + '½' : v) + ' star' + (v === 1 ? '' : 's'); }
function miles(units) { return (units * FT / 5280).toFixed(1); }
// Why the next ring can't be bought yet, or '' if it can.
function landBlock() {
  const nz = nextZone();
  if (!nz) return 'You own the whole mountain.';
  if (landLocked()) return 'Some land you own is locked by your rating. Get back to ' + starText(LAND[landOpenIndex() + 1].stars) + ' first.';
  if (bestStars() < nz.stars) return 'Needs a ' + starText(nz.stars).replace(' stars', '-star').replace(' star', '-star') + ' rating (now: ' + starText(Math.floor(bestStars() * 2) / 2) + ').';
  if (!canAfford(nz.cost)) return 'Needs ' + fmt(nz.cost) + ' points (you have ' + fmt(points()) + ').';
  return '';
}
function buyLand() {
  const nz = nextZone(), why = landBlock();
  if (!nz || why) { toast(why, 'warn', 5000); return; }
  G.meta.earned -= nz.cost;
  G.meta.land = zoneIndex() + 1;
  G.dirty = true;
  toast('<b>New land!</b> You can now build ' + (nz.r > 5 ? 'anywhere on the mountain.' : 'up to ' + miles(zoneR()) + ' mi from the base.') + ' −' + fmt(nz.cost) + ' points.', 'gold', 6000);
  if (typeof renderSide === 'function') renderSide();
  if (typeof updatePoints === 'function') updatePoints();
}
function zoneMessage() {
  if (landLocked()) return '<b>That land is locked.</b> You own it, but your rating has slipped to ' + starText(rating()) + '. Get back to ' + starText(LAND[landOpenIndex() + 1].stars) + ' to build there again.';
  const nz = nextZone(); if (!nz) return '';
  const why = landBlock();
  return '<b>That land isn’t yours yet.</b> The next ring of land costs ' + fmt(nz.cost) + ' points. ' + (why ? why : '<button class="toast-btn" data-act="buy-land">Buy it for ' + fmt(nz.cost) + '</button>');
}
function landHTML() {
  if (G.meta.sandbox) return '';
  const nz = nextZone(), why = landBlock();
  let h = '<section class="tip"><div class="row"><b>Land</b><span class="sub">' + (nz ? 'up to ' + miles(zoneR()) + ' mi from the base' : 'the whole mountain') + '</span></div>';
  if (nz) {
    h += '<div class="sub">The next ring ' + (nz.r > 5 ? 'opens the whole mountain' : 'reaches ' + miles(nz.r * zoneDist()) + ' mi out') + ' for <b>' + fmt(nz.cost) + ' points</b>' + (nz.stars ? ' and needs ' + starText(nz.stars) : '') + '.</div>';
    h += '<button class="plain" data-act="buy-land" style="height:34px;margin-top:6px"' + (why ? ' disabled' : '') + '>Buy land · ' + fmt(nz.cost) + '</button>';
    if (why) h += '<div class="sub">' + why + '</div>';
  }
  if (canPickStart()) h += '<button class="linkbtn" data-act="move-start" style="align-self:flex-start;margin-top:4px">Move your starting spot</button><div class="sub">Only until you build your first lift or trail.</div>';
  return h + '</section>';
}
function noteStars() {
  const m = G.meta, nz = nextZone(), before = bestStars() >= (nz ? nz.stars : 0);
  if ((G.cap.stars || 0) > (m.best_stars || 0)) {
    m.best_stars = G.cap.stars;
    if (nz && !before && !landLocked() && bestStars() >= nz.stars && !m.sandbox && typeof toast === 'function') toast('<b>Your rating lets you buy more land.</b> The next ring costs ' + fmt(nz.cost) + ' points. <button class="toast-btn" data-act="buy-land">Buy it</button>', 'gold', 7000);
  }
}
// Older saves: keep every structure they built inside their land, and at least what their stars had opened.
function migrateLand(m) {
  if (m.land != null) return;
  const b = landCenter(), D = zoneDist();
  let far = 0;
  const see = (x, y) => { far = Math.max(far, Math.hypot(x - b.x, y - b.y)); };
  for (const n of G.nodes) see(n.x, n.y);
  for (const p of G.patrols) see(p.x, p.y);
  for (const x of G.buildings) see(x.x, x.y);
  let oldR = 0; for (const z of OLD_ZONES) if ((m.best_stars || 0) >= z.stars) oldR = z.r * D;
  const need = Math.max(far + 1, oldR);
  let i = 0; while (i < LAND.length - 1 && LAND[i].r * D < need) i++;
  m.land = i;
}
function drawZone(c, px, map) {
  if (map) return;
  if (UI.pickStart) { drawStartPick(c, px); return; }
  if (G.meta.sandbox) return;
  const r = zoneR(), ro = zoneR(landOpenIndex()), D = zoneDist();
  const w = G.world, b = landCenter();
  c.save();
  if (ro < r - 1) {                                            // owned but locked by a slipping rating
    c.beginPath(); c.arc(b.x, b.y, Math.min(r, 9 * D), 0, 6.2832); c.arc(b.x, b.y, ro, 0, 6.2832, true);
    c.fillStyle = 'rgba(176,42,29,.12)'; c.fill();
    c.beginPath(); c.arc(b.x, b.y, ro, 0, 6.2832);
    c.strokeStyle = 'rgba(176,42,29,.7)'; c.lineWidth = 2 * px; c.setLineDash([6 * px, 6 * px]); c.stroke(); c.setLineDash([]);
    const txt = 'Locked past here until ' + starText(LAND[landOpenIndex() + 1].stars), fs = 12 * px, y = b.y + ro + 18 * px;
    c.font = '600 ' + fs + 'px Inter, system-ui, sans-serif'; c.textAlign = 'center';
    const tw = c.measureText(txt).width;
    c.fillStyle = 'rgba(176,42,29,.88)'; c.fillRect(b.x - tw / 2 - 8 * px, y - fs - 4 * px, tw + 16 * px, fs + 10 * px);
    c.fillStyle = '#fff'; c.fillText(txt, b.x, y);
  }
  if (r > 5 * D) { c.restore(); return; }
  c.beginPath(); c.rect(0, 0, w.W, w.H); c.arc(b.x, b.y, r, 0, 6.2832, true);
  c.fillStyle = 'rgba(30,44,60,.18)'; c.fill();
  c.beginPath(); c.arc(b.x, b.y, r, 0, 6.2832);
  c.strokeStyle = 'rgba(30,44,60,.55)'; c.lineWidth = 2 * px; c.setLineDash([10 * px, 7 * px]); c.stroke(); c.setLineDash([]);
  const nz = nextZone();
  if (nz) {
    const why = landBlock(), fs = 12 * px, y = Math.max(b.y - r - 8 * px, (G.view ? G.view.y0 : 0) + 30 * px);
    const txt = bestStars() < nz.stars ? 'More land: ' + starText(nz.stars) + ' + ' + fmt(nz.cost) + ' pts' : 'More land: ' + fmt(nz.cost) + ' pts';
    c.font = '600 ' + fs + 'px Inter, system-ui, sans-serif'; c.textAlign = 'center';
    const tw = c.measureText(txt).width;
    c.fillStyle = why ? 'rgba(30,44,60,.8)' : 'rgba(176,122,16,.92)'; c.fillRect(b.x - tw / 2 - 8 * px, y - fs - 4 * px, tw + 16 * px, fs + 10 * px);
    c.fillStyle = '#fff'; c.fillText(txt, b.x, y);
  }
  c.restore();
}

// A finished run nudges a skier's mood: a good run helps, rough or crowded snow hurts.
function runMood(s, t, rho) {
  s.runs = (s.runs || 0) + 1;
  const sn = snowMood(s, t);
  let d = 0.02 + sn.d, said = false;
  if (t.rough && t.snow !== 'ice' && t.snow !== 'moguls') d -= s.lv === 0 ? 0.06 : 0.02;   // should have been groomed
  if (sn.k) { thought(s, sn.k, t.name); said = true; }
  if (rho > 2) { d -= 0.04; if (!said && Math.random() < 0.5) { thought(s, 'crowd', t.name); said = true; } }
  if (t.park && s.park) { d += 0.04; if (!said) { const k = parkThought(s, t); if (k) { thought(s, k, t.name); said = true; } } }
  if (!said && d > 0 && Math.random() < 0.05) thought(s, 'cruise', t.name);
  moodHit(s, d);
}

// ---------------------------------------------------------------- reputation
// Word of mouth. Each night the day's experience moves it: crowded trails, long lines, hunger,
// skiers leaving early and missing basics pull it down fast; happy days build it back slowly.
// It scales how many skiers come, so a struggling resort shrinks until you fix what's wrong.
const REP_START = 50;
function reputation() { return G.meta.rep == null ? REP_START : G.meta.rep; }
function repMult() { return 0.45 + 1.1 * reputation() / 100; }        // 0 → ×0.45, 50 → ×1.0, 100 → ×1.55
function repWord(r) { return r >= 85 ? 'Legendary' : r >= 70 ? 'Loved' : r >= 55 ? 'Well liked' : r >= 40 ? 'Mixed' : r >= 25 ? 'Poor' : 'Terrible'; }
function dayReputation() {
  const st = G.stat, m = G.meta, th = st.th || {}, V = st.visitors || 0;
  if (m.sandbox || V < 20) return null;
  const has = (k) => G.buildings.some((b) => b.node && BLD[b.type].kind === k);
  const leftN = Object.values(st.left || {}).reduce((a, b) => a + b, 0);
  const N = st.busyN || 0, heat = N ? st.heatSum / N : 0, wait = N ? st.waitSum / N / 60 : 0, load = st.loadN ? st.loadSum / st.loadN : 0;
  st.load = load;
  const foodSeats = G.buildings.filter((b) => b.node && BLD[b.type].kind === 'food').reduce((a, b) => a + BLD[b.type].seats, 0);
  const seatNeed = (G.cap.peak || 0) / 7;
  const parts = [
    ['Crowded trails', -Math.min(7, Math.max(0, load - 0.85) * 9 + Math.max(0, heat - 1.2) * 4 + (th.crowd || 0) / V * 3)],
    ['Long lift lines', -Math.min(6, Math.max(0, wait - 2) * 0.8 + (th.line || 0) / V * 4) - (st.max_wait > 600 ? 1.5 : 0)],
    ['Hungry, cold skiers', -Math.min(6, (st.hungry || 0) / V * 20)],
    ['Skiers leaving early', -Math.min(6, leftN / V * 25)],
    ['Icy, bumpy or slushy snow', -Math.min(3, ((th.rough || 0) + (th.ice || 0) + 0.3 * (th.moguls || 0) + 0.4 * (th.slush || 0)) / V * 5)],
    ['Nowhere to sit at lunch', -Math.min(1.5, (st.noseat || 0) / V * 6)],
    ['Parking full, skiers turned away', -Math.min(2, (st.turned || 0) / Math.max(V, 1) * 6)],
    ['Lift evacuations', st.evac ? -Math.min(3, 0.8 + st.evac / V * 30) : 0],
    ['Long lines to rent skis', -Math.min(1.5, (st.rentLodge || 0) / V * 8)],
    ['Trampled, messy base area', -Math.min(1.5, Math.max(0, wornCells() - 25) / 120)],
    ['Falls with no patrol', -Math.min(3, (st.unaided || 0) * 0.5)],
    ['No food on the mountain', V > 40 && !has('food') ? -3 : 0],
    ['Not enough seats to eat', has('food') && foodSeats < seatNeed ? -Math.min(2, (1 - foodSeats / seatNeed) * 3) : 0],
    ['No après bar', V > 150 && !has('apres') ? -1.5 : 0],
    ['No ski school', V > 120 && !has('school') ? -1 : 0],
    ['No ski patrol', V > 100 && !G.patrols.length ? -1.5 : 0],
    ['Happy skiers', Math.min(4, Math.max(0, (G.cap.moodDay || 1) - 1) * 20)],
    ['Great runs and good food', Math.min(2, ((th.cruise || 0) + (th.food || 0) + (th.powder || 0) + (th.park || 0) + (th.apres || 0) + (th.cord || 0) + (th.corn || 0)) / V * 2)],
    ['First-timers graduating', Math.min(1.5, (st.firstGrads || 0) / V * 15)]
  ].map(([label, v]) => ({ label, v: Math.round(v * 10) / 10 })).filter((p) => Math.abs(p.v) >= 0.3);
  const before = reputation();
  const raw = parts.reduce((a, p) => a + p.v, 0);
  // shown as their own lines so the report adds up
  if (raw < 0 && m.day <= 2) parts.push({ label: 'New resort, skiers go easy', v: Math.round(-raw * 5) / 10 });
  if (raw > 0 && before < 40) parts.push({ label: 'Comeback buzz', v: Math.round(raw * 5) / 10 });
  const sum = parts.reduce((a, p) => a + p.v, 0), delta = clamp(sum, -12, 6);
  if (delta !== sum) parts.push({ label: delta > sum ? 'Worst-day limit' : 'Best-day limit', v: Math.round((delta - sum) * 10) / 10 });
  const after = clamp(Math.round((before + delta) * 10) / 10, 0, 100);
  m.rep = after;
  const out = { before, after, delta: Math.round((after - before) * 10) / 10, load: Math.round(load * 100) / 100, parts: parts.sort((a, b) => a.v - b.v) };
  m.rep_last = out;
  return out;
}
function repLine(r) {   // one short sentence for the recap
  if (!r) return '';
  const worst = r.parts.filter((p) => p.v < 0).slice(0, 2).map((p) => p.label.toLowerCase());
  return ' Reputation ' + (r.delta >= 0 ? '▲' : '▼') + Math.abs(Math.round(r.delta)) + (r.delta < 0 && worst.length ? ' (' + worst.join(', ') + ')' : '') + '.';
}
function repHTML() {
  if (G.meta.sandbox) return '';
  const r = reputation(), last = G.meta.rep_last, mult = repMult();
  const col = r >= 55 ? '#2E9E5B' : r >= 40 ? '#E3A21A' : '#D93A2B';
  let h = '<section class="list"><div class="row"><b>Reputation</b><span class="sub"><b style="color:#15232F">' + Math.round(r) + '</b> · ' + repWord(r) + (last && last.delta ? ' <span style="color:' + (last.delta > 0 ? '#1E7A49' : '#B02A1D') + '">' + (last.delta > 0 ? '▲' : '▼') + Math.abs(Math.round(last.delta)) + '</span>' : '') + '</span></div>' +
    '<div class="bar"><div style="width:' + Math.round(r) + '%;background:' + col + '"></div></div>';
  h += '<div class="sub">' + (mult < 0.98 ? 'Word is getting around: <b>' + Math.round((1 - mult) * 100) + '% fewer skiers</b> are coming.' : mult > 1.02 ? 'Word of mouth brings <b>' + Math.round((mult - 1) * 100) + '% more skiers</b>.' : 'Word of mouth is neutral.') + '</div>';
  if (last && last.parts.length) {
    const bad = last.parts.filter((p) => p.v < 0).slice(0, 3), good = last.parts.filter((p) => p.v > 0);
    if (bad.length) h += '<div class="sub">Hurting it: ' + bad.map((p) => p.label.toLowerCase() + ' (' + p.v + ')').join(', ') + '.</div>';
    else if (good.length) h += '<div class="sub">Yesterday’s skiers had a good day, so it’s climbing.</div>';
  } else h += '<div class="sub">Crowded trails, long lines and hungry skiers hurt it each night. Happy days build it back slowly.</div>';
  return h + '</section>';
}

// ---------------------------------------------------------------- choosing where the resort starts
// A new resort opens with the lodge at the suggested base. Before anything is built the player can
// pick another spot: the lodge moves there and the first ring of land is centred on it.
function canPickStart() { return !G.lifts.length && !G.trails.length && !(G.meta.land | 0) && G.lodges.length === 1 && G.meta.day === 1; }
function startProblem(x, y) {
  const w = G.world;
  if (x < 150 || y < 150 || x > w.W - 150 || y > w.H - 150) return 'Too close to the edge of the map.';
  if (heightOf(w, x, y) > 0.7) return 'That’s too high up for a base lodge. Pick somewhere lower.';
  return '';
}
function drawStartPick(c, px) {
  const p = UI.startSpot || landCenter(), r = LAND[0].r * zoneDist(), bad = startProblem(p.x, p.y);
  c.save();
  c.beginPath(); c.rect(0, 0, G.world.W, G.world.H); c.arc(p.x, p.y, r, 0, 6.2832, true);
  c.fillStyle = 'rgba(30,44,60,.22)'; c.fill();
  c.beginPath(); c.arc(p.x, p.y, r, 0, 6.2832);
  c.strokeStyle = bad ? '#D93A2B' : '#E0A82E'; c.lineWidth = 3 * px; c.setLineDash([10 * px, 7 * px]); c.stroke(); c.setLineDash([]);
  c.fillStyle = bad ? '#D93A2B' : '#E0A82E'; c.beginPath(); c.arc(p.x, p.y, 9 * px, 0, 6.2832); c.fill();
  c.strokeStyle = '#fff'; c.lineWidth = 2 * px; c.stroke();
  c.restore();
}
function placeStart(x, y) {
  const bad = startProblem(x, y);
  if (bad) { toast(bad, 'warn'); return false; }
  const n = G.lodges[0].node;
  n.x = x; n.y = y; n.h = hAt(x, y);
  const box = paintForest(x, y, 130, 0);
  if (box && typeof bakeTrees === 'function') bakeTrees(box);
  G.meta.land_c = { x: Math.round(x), y: Math.round(y) };
  rebuildGraph();
  G.dirty = true;
  return true;
}
