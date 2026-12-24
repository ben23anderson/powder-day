// The season: its calendar, the events you host, the star rating, what may go wrong, and the bonus each winter ends with.
import { heightAt, clamp, rng } from './terrain.js';
import { state, openTrails, countOf, runsFrom } from './resort.js';
import { LIFTS, BUILDINGS, specOf, NAMES_OF_RIDERS, PLAZA } from './data.js';
import { fencedBy } from './fences.js';
import { endSummer } from './summer.js';
import { groomedShare, patrolShare, patrolled, parkCover } from './ops.js';

const rnd = rng(77);
export const SEASON = 7;             // days in a winter
const GOLD = 88, SILVER = 76;        // out of 100
/** @private */
const total = (f) => state.buildings.reduce((n, b) => n + (specOf(b)[f] || 0), 0);
const drop = (t) => heightAt(...t.line[0]) - heightAt(...t.line[t.line.length - 1]);
const feet = (m) => Math.round(m * 3.281 / 10) * 10;

// ------------------------------------------------------------ season bonuses
export const PERKS = {
  range: { name: 'Night crew', note: 'Snowcats cover 25% more each night' }, crowd: { name: 'Weekend favorite', note: '15% more guests want to come on weekends' }, spend: { name: 'Good taste', note: 'Guests spend 15% more on food' },
  sponsor: { name: 'Big sponsors', note: 'Events pay 25% more' }, rescue: { name: 'Fast patrol', note: 'Patrollers travel 30% faster' }, crew: { name: 'Loyal staff', note: 'Staff cost 10% less' }
};
export const perk = (k) => (state.perks || []).filter((p) => p === k).length;
// Three bonuses to choose from at the end of a winter. Each can be taken twice.
export function perkChoices() { const all = Object.keys(PERKS).filter((k) => perk(k) < 2), at = state.season.no * 2; return all.map((_, i) => all[(at + i) % all.length]).slice(0, 3); }

// ------------------------------------------------------------ stars
// What visitors judge a resort on, each from 0 to 1, with the way to improve it.
export function starParts() {
  const l = state.last, trails = openTrails(), lifts = state.lifts.filter((q) => q.open), guests = Math.max(400, state.bestGuests), levels = new Set(trails.map((t) => Math.min(t.level, 2))).size;
  const park = Math.max(0, ...trails.map((t) => t.park?.score || 0)), v = (x) => clamp(x, 0, 1);
  return [
    { name: 'Lifts and lines', score: 0.65 * v(l ? 1.15 - l.wait / 25 : 0.6) + 0.35 * v(lifts.reduce((n, q) => n + LIFTS[q.type].worth, 0) / 60), tip: 'Shorten the lines with faster or extra lifts.' },
    { name: 'Terrain', score: 0.35 * levels / 3 + 0.65 * v(trails.reduce((n, t) => n + t.length, 0) / 11000), tip: 'Open more trails, with something for every level.' },
    { name: 'Food and beds', score: 0.55 * v(total('seats') / (guests * 0.085)) + 0.45 * v(total('beds') / (guests * 0.1)), tip: 'Add seats for lunch and rooms for the night.' },
    { name: 'Snow', score: 0.7 * groomedShare() + 0.3 * v(state.base / 45), tip: 'Groom more of the hill, and make snow when the base is thin.' },
    { name: 'Safety', score: 0.85 * patrolShare() + 0.15 * (l?.left ? 0 : 1), tip: 'Bring more runs within reach of patrol.' },
    { name: 'Things to do', score: 0.4 * v(park / 80) + 0.2 * (trails.some((t) => t.lit) ? 1 : 0) + 0.15 * v(countOf('bar')) + 0.25 * v((state.trophies || []).length / 5), tip: 'Build a park, light a run, add a bar and host events.' },
    { name: 'Happy guests', score: v(l ? (l.mood - 25) / 50 : 0.6), tip: 'Fix the top complaint on the Guests tab.' }
  ];
}
// Zero to five in halves. The weakest part counts extra, so one strength can't hide a gap.
export function stars() { const p = starParts().map((q) => q.score), avg = p.reduce((a, b) => a + b, 0) / p.length; return Math.max(0.5, Math.round((0.8 * avg + 0.2 * Math.min(...p)) * 11) / 2 > 5 ? 5 : Math.round((0.8 * avg + 0.2 * Math.min(...p)) * 11) / 2); }

// ------------------------------------------------------------ events
/** @private Requirements read as { name, have, need, unit, done }. */
const need = (name, have, want, unit = '') => ({ name, have, need: want, unit, done: have >= want });
// What each kind of event asks of the run it's held on.
const ASKS = {
  race: (t, q) => [need(`${feet(q.long).toLocaleString('en-US')} ft long`, t ? feet(t.length) : 0, feet(q.long), ' ft'), need(`${feet(q.tall).toLocaleString('en-US')} ft of vertical`, t ? feet(drop(t)) : 0, feet(q.tall), ' ft'), need('No park, moguls or trees', t && !t.feats.length && !t.style ? 1 : 0, 1), need('Groomed the night before', t?.smooth ? 1 : 0, 1),
    ...(q.watch ? [need('In reach of patrol', t ? Math.round(patrolled(t) * 100) : 0, q.watch, '%')] : [])],
  park: (t, q) => { const c = t?.park ? parkCover(t) : { have: 0, need: 1 }; return [need(`A park scoring ${q.score}`, t?.park?.score || 0, q.score), need(`Patrollers in reach of the park`, c.have, c.need), ...(q.pipe ? [need('A half pipe', t?.feats.filter((f) => f.k === 'pipe').length || 0, 1)] : [])]; },
  torch: (t) => [need('Lights along it', t?.lit ? 1 : 0, 1)]
};
// Which points along a run the TV cameras can see, and the share of it on film. Rounded down, so 100 means all of it.
export const filmed = (t, cams = state.buildings.filter((b) => b.type === 'camera')) => t.line.map(([x, z]) => cams.some((b) => Math.hypot(b.x - x, b.z - z) < specOf(b).reach));
export const onFilm = (t, cams) => { const seen = filmed(t, cams); return Math.floor(seen.filter(Boolean).length / seen.length * 100); };
/** @private What an event asks of a run. A televised one must be on camera from top to bottom. */
const asksOf = (k, q, t) => [...ASKS[q.on](t, q), ...(EVENTS[k].tv ? [need('On camera from top to bottom', t ? onFilm(t) : 0, 100, '%')] : [])];
// Runs that a televised event would use, for showing what the cameras still miss.
export const tvRuns = () => [...new Set(Object.keys(EVENTS).filter((k) => EVENTS[k].tv && EVENTS[k].stage <= state.stage).flatMap((k) => EVENTS[k].runs.map((_, i) => hostRun(k, i))))].filter(Boolean);
/** @private Of two runs that fit equally well, the grander one. */
const grand = (t, on) => (on === 'park' ? t.park?.score || 0 : drop(t) * t.length);
// Every run as a place to hold part of an event, best fit first: { t, asks, ok }.
export function runsFor(k, part = 0) {
  const q = EVENTS[k].runs[part];
  return state.trails.filter((t) => t.open || hosts(t, k, part)).map((t) => {
    const asks = [...asksOf(k, q, t), ...(t.open ? [] : [need('Open to guests', 0, 1)])];
    return { t, asks, ok: asks.every((n) => n.done), fit: asks.reduce((n, a) => n + Math.min(1, a.have / a.need), 0) / asks.length };
  }).sort((a, b) => b.ok - a.ok || b.fit - a.fit || grand(b.t, q.on) - grand(a.t, q.on));
}
/** @private */
const hosts = (t, k, part) => !!t.hosts?.includes(k + part);
// The run you picked, or the best fit if you haven't.
export const picked = (k, part = 0) => state.trails.find((t) => hosts(t, k, part));
export const hostRun = (k, part = 0) => picked(k, part) || runsFor(k, part)[0]?.t;
// Move part of an event to another run. A lift kept for the old one goes back to guests.
export function setHost(k, part, trail) {
  for (const t of state.trails) if (t.hosts) t.hosts = t.hosts.filter((h) => h !== k + part);
  if (trail) (trail.hosts ||= []).push(k + part);
  const b = planned();
  if (b?.key === k) for (const l of state.lifts) l.event &&= EVENTS[k].runs.some((_, i) => runsFrom(l).includes(hostRun(k, i)));
}
/** @private What the runs of an event still have to meet. */
const runAsks = (k) => (EVENTS[k].runs || []).flatMap((q, i) => { const t = hostRun(k, i); return [...asksOf(k, q, t), ...(t && !t.open ? [need(`${t.name} open to guests`, 0, 1)] : [])]; });
export const hosted = (k) => (state.trophies || []).some((t) => t.key === k && t.score >= SILVER);
const starNeed = (n) => need(`A ${n}-star resort`, stars(), n, ' stars');

// `purse` is what sponsors pay for a perfect show. `fame` is reputation. `crowd` multiplies the guests who want to come.
export const EVENTS = {
  torch: { name: 'Torchlight parade', kind: 'torch', stage: 0, lead: 1, days: 1, from: 17.5, to: 19.5, cost: 2000, purse: 7000, share: 0.15, fame: 1.5, crowd: 1.1, runs: [{ on: 'torch' }], note: 'Instructors ski down after dark, torches in hand.' },
  town: { name: 'Town ski race', kind: 'race', stage: 0, lead: 1, days: 1, from: 11, to: 14, cost: 4000, purse: 14000, share: 0.3, fame: 2, crowd: 1.15, runs: [{ on: 'race', long: 450, tall: 80 }], note: 'Neighbors, bragging rights and hot chocolate.' },
  jam: { name: 'Rail jam', kind: 'park', stage: 0, lead: 1, days: 1, from: 11, to: 14, cost: 5000, purse: 18000, share: 0.35, fame: 2.5, crowd: 1.2, runs: [{ on: 'park', score: 45 }], note: 'Local riders, loud music, one good park.' },
  college: { name: 'College championships', kind: 'race', stage: 1, lead: 1, days: 1, from: 10.5, to: 14, cost: 20000, purse: 85000, share: 0.6, fans: 600, fame: 4, crowd: 1.25, runs: [{ on: 'race', long: 600, tall: 140 }], note: 'Forty teams who need lunch and good patrol.', resort: () => [need('Runs in reach of patrol', Math.round(patrolShare() * 100), 60, '%'), need('Seats for lunch', total('seats'), 120), starNeed(2)] },
  concert: { name: 'Snow concert', kind: 'concert', stage: 1, lead: 1, days: 1, from: 15, to: 18, cost: 25000, purse: 95000, share: 0.6, fans: 600, fame: 3, crowd: 1.3, note: 'A headline band plays the base village.', resort: () => [need('An après bar at level 2', Math.max(0, ...state.buildings.filter((b) => b.type === 'bar').map((b) => b.level)), 2), need('Parking spaces for guests', total('cars'), 1800), starNeed(2)] },
  cup: { name: 'Grand Downhill', kind: 'race', stage: 2, lead: 2, days: 1, from: 10.5, to: 14, cost: 120000, purse: 620000, share: 1.2, fans: 1200, lift: true, fame: 7, crowd: 1.35, runs: [{ on: 'race', long: 1000, tall: 260, watch: 90 }], title: true, note: 'The fastest skiers alive, live on television.', resort: () => [need('Rooms for teams', total('beds'), 250), starNeed(3)] },
  extreme: { name: 'Big Air Open', kind: 'park', stage: 2, lead: 2, days: 2, from: 11, to: 15, cost: 180000, purse: 900000, share: 1.6, fans: 1200, lift: true, fame: 8, crowd: 1.35, runs: [{ on: 'park', score: 80, pipe: true }], title: true, note: 'Big air, half pipe and night finals over two days.', resort: () => [need('A run with lights', openTrails().some((t) => t.lit) ? 1 : 0, 1), need('Rooms for teams', total('beds'), 250), starNeed(3)] },
  games: { name: 'Mountain Games', kind: 'games', stage: 5, lead: 2, days: 3, from: 10.5, to: 15, cost: 900000, purse: 4500000, share: 4, fans: 2400, lift: true, fame: 12, crowd: 1.4, tv: true, runs: [{ on: 'race', long: 1000, tall: 260, as: 'Races, days 1 and 3' }, { on: 'park', score: 80, as: 'Park contest, day 2' }], title: true, note: 'Three days, the whole world watching. The flame in your village never goes out.', resort: () => [need('Silver or better at the Grand Downhill', hosted('cup') ? 1 : 0, 1), need('Silver or better at the Big Air Open', hosted('extreme') ? 1 : 0, 1), need('Rooms for athletes', total('beds'), 550), need('Team tents', countOf('camp'), 1), need('A wax cabin', countOf('wax'), 1), need('A media center', countOf('media'), 1), need('Parking spaces for guests', total('cars'), 2700), need('A gondola or tram', state.lifts.filter((l) => l.open && LIFTS[l.type].cabin).length, 1), need('Runs in reach of patrol', Math.round(patrolShare() * 100), 75, '%'), starNeed(4)] }
};
// `needs` is the run's part and the resort's part together. `venue` is the run used on each day of the event.
for (const [k, e] of Object.entries(EVENTS)) {
  e.needs = () => [...runAsks(k), ...(e.resort?.() || [])];
  e.venue = (day = 0) => (e.runs ? hostRun(k, e.runs.length > 1 && day === 1 ? 1 : 0) : null);
}
export const ready = (k) => EVENTS[k].needs().every((n) => n.done);
export const bookedOn = (day) => (state.season.booked || []).find((b) => day >= b.day && day < b.day + EVENTS[b.key].days);
/** @private Held, but short of Silver, so it may be tried again the same winter. */
const missed = (b) => b.off || (b.scores.length === EVENTS[b.key].days && b.scores.reduce((p, q) => p + q, 0) / b.scores.length < SILVER);
// Sponsors pay a share of what a good day here makes, so a prize is worth winning at any size.
export const purseOf = (k) => Math.round(Math.max(EVENTS[k].purse, state.bestProfit * EVENTS[k].share) / 1000) * 1000;
// Days this event could still go on this winter. One good one of each kind a winter.
export function freeDays(k) {
  const e = EVENTS[k], out = [];
  if (state.season.booked.some((b) => b.key === k && !missed(b))) return out;
  for (let d = state.season.day + e.lead; d + e.days - 1 <= SEASON; d++) if (Array.from({ length: e.days }, (_, i) => d + i).every((q) => !bookedOn(q))) out.push(d);
  return out;
}
// Settle an event on the runs it has now, so building beside one doesn't make another look better. `only` limits it to the parts one run hosts.
export function settleHosts(k, only) { (EVENTS[k].runs || []).forEach((_, i) => { const t = hostRun(k, i); if (t && (!only || t === only) && !picked(k, i)) setHost(k, i, t); }); }
export function book(k, day) { settleHosts(k); state.season.booked.push({ key: k, day, scores: [] }); state.cash -= EVENTS[k].cost; }
export function unbook(k) { const b = state.season.booked.find((q) => q.key === k && q.day > state.season.day); state.season.booked.splice(state.season.booked.indexOf(b), 1); state.cash += EVENTS[k].cost; freeLifts(); }

// ------------------------------------------------------------ stands and event lifts
// Stands with a view of the show: beside its run, or around the village square for a concert.
export const standsFor = (trail) => state.buildings.filter((b) => b.type === 'stands' && (trail ? trail.line.some((p) => Math.hypot(p[0] - b.x, p[1] - b.z) < specOf(b).reach) : Math.hypot(PLAZA.x - b.x, PLAZA.z - b.z) < PLAZA.r + 80));
/** @private */
const seatsFor = (trail) => standsFor(trail).reduce((n, b) => n + specOf(b).fans, 0);
// Lifts that let off at the top of, or beside, a run.
export const liftsTo = (trail) => state.lifts.filter((l) => l.open && runsFrom(l).includes(trail));
// An event still to come, or on now. Only then can a lift be kept for athletes.
export const planned = () => (state.season.booked || []).find((b) => !b.off && b.scores.length < EVENTS[b.key].days && b.day + EVENTS[b.key].days > state.season.day);
/** @private With nothing left to host, every lift goes back to the guests. */
const freeLifts = () => { if (!planned()) for (const l of [...state.lifts, ...state.trails]) l.event = false; };
// Guests are kept off a reserved lift for the same hours the venue is roped off.
export const reserved = (l) => !!l.event && !!state.event && state.event.kind !== 'concert' && state.hour > state.event.from - 1 && state.hour < state.event.to;
// Event gear that serves a run: at its top, at its bottom or anywhere beside it. With no run, it's whatever stands around the village square.
export function gear(type, trail) {
  const d = BUILDINGS[type];
  return state.buildings.filter((b) => b.type === type && (trail ? (d.kit === 'top' ? [trail.line[0]] : d.kit === 'end' ? [trail.line[trail.line.length - 1]] : trail.line).some((p) => Math.hypot(p[0] - b.x, p[1] - b.z) < d.reach) : Math.hypot(PLAZA.x - b.x, PLAZA.z - b.z) < PLAZA.r + d.reach));
}
const FAN = ['truck', 'tents', 'merch', 'medals'], TEAM = ['camp', 'wax', 'media'], FENCED = 120;
/** @private How complete the staging is around a run, as needs with a weight. The weights add up to ten. */
function staging(trail) {
  const one = (type) => (trail && gear(type, trail).length ? 1 : 0), any = (list) => list.filter(one).length;
  return [[2, need('A start house at the top', one('start'), 1)], [2, need('A finish arena at the bottom', one('finish'), 1)], [1.5, need('A video screen in view', one('screen'), 1)], [1, need('A commentary booth', one('booth'), 1)],
    [1.5, need(`${feet(FENCED)} ft of fence to keep crowds back`, trail ? feet(fencedBy(trail)) : 0, feet(FENCED), ' ft')], [1, need('A fan village by the finish: 3 kinds of stall', any(FAN), 3)], [1, need('Tents, wax and media for athletes', any(TEAM) + (trail && state.trails.some((t) => t !== trail && t.event && t.open) ? 1 : 0), 3)]];
}
export const nightReady = (trail) => !!trail && gear('tower', trail).length > 1;
// What bigger events like to have. It isn't required, but it's a fifth of the score, and the staging around the run is a tenth more.
export function wishes(k) {
  const e = EVENTS[k], out = [];
  if (!e.fans) return out;
  for (const t of new Set(Array.from({ length: e.days }, (_, d) => e.venue(d)))) {
    const at = e.kind === 'concert' ? 'around the village square' : `beside ${t?.name || 'the run'}`;
    out.push(need(`${e.fans.toLocaleString('en-US')} stand seats ${at}`, e.kind === 'concert' || t ? seatsFor(t) : 0, e.fans, ' seats'));
    if (e.lift) out.push(need(`A lift to ${t?.name || 'the run'} kept for athletes`, t && liftsTo(t).some((l) => l.event) ? 1 : 0, 1), ...staging(t).map(([, n]) => n));
  }
  return out;
}
// The run fans will want to see: the next event's, or the best race run.
export const showRun = () => { const b = planned(); return (b && EVENTS[b.key].venue(Math.max(0, state.season.day - b.day))) || hostRun('town'); };

// Morning of an event day. Without what it needs, it is called off and half the money is lost.
export function openEvent() {
  state.event = null;
  freeLifts();
  const b = bookedOn(state.season.day);
  if (!b || b.off) return;
  const e = EVENTS[b.key], leg = state.season.day - b.day, trail = e.venue(leg);
  if (!ready(b.key)) { b.off = true; state.cash += e.cost / 2; return; }
  const park = e.kind === 'park' || (e.kind === 'games' && leg === 1);
  // Finals under lights start at dusk.
  const night = !!b.nights?.[leg] && nightReady(trail), start = night ? 16.6 : e.from, stop = night ? 20.2 : e.to;
  state.event = { b, e, trail, leg, night, start, stop, kind: e.kind === 'games' ? (park ? 'park' : 'race') : e.kind, board: [], sent: 0, from: start, to: stop, field: e.kind === 'concert' ? 0 : e.kind === 'torch' ? 44 : 10 + e.stage * 3 };
}
// A venue is roped off from an hour before the first start until the last one is down.
export const roped = (t) => !!state.event && (state.event.trail === t || !!t.event) && state.event.kind !== 'torch' && state.hour > state.event.from - 1 && state.hour < state.event.to;
export const live = () => !!state.event && state.hour >= state.event.from && state.hour < state.event.to;
// Send competitors off at even gaps. `launch(trail, racer)` puts one on the snow, and `out` says if any are still coming down.
// The event is over when the last one is down, not when the clock says so. Returns true at that moment.
export function stepEvent(launch, out) {
  const v = state.event;
  if (!v || v.over || state.hour < v.from) return false;
  const gone = !!v.field && !state.trails.includes(v.trail);          // the run was taken out from under it
  if (gone || (v.field ? v.sent >= v.field && !out : state.hour >= v.to)) { v.over = true; v.to = state.hour; return true; }
  if (v.field) v.to = Math.max(v.to, state.hour + 0.02);
  // Whether athletes got their own lift is settled at the first start.
  v.lifted ??= !!v.trail && liftsTo(v.trail).some((l) => l.event);
  ask(v);
  const gap = (v.stop - v.start - 0.6) / v.field;
  if (v.sent < v.field && state.hour >= v.start + (v.wait || 0) + v.sent * gap) {
    const n = v.sent++, name = NAMES_OF_RIDERS[(n * 7 + state.season.no * 3 + state.season.day) % NAMES_OF_RIDERS.length];
    launch(v.trail, { bib: n + 1, name, torch: v.kind === 'torch', fast: 1.55 + rnd() * 0.25, points: 0, from: state.hour, falls: 0 });
    v.now = `${n + 1} of ${v.field}, ${name}`;
  }
  return false;
}
// Athletes riding up a reserved lift, spread over the event: two warm-ups and a race each.
export function athletes(l, seats) {
  const v = state.event;
  const due = v?.field * 3 * clamp((state.hour - v?.from + 1) / (v?.to - v?.from + 0.4), 0, 1);
  if (!v?.field || !runsFrom(l).includes(v.trail) || (v.rode || 0) >= due || state.hour > v.to - 0.4) return [];
  return Array.from({ length: Math.min(2, seats) }, () => ({ id: v.rode = (v.rode || 0) + 1, athlete: true, lift: l, leaving: true, test: true, skill: 2, mood: 80, wait: 0, phase: 0, x: l.x0, y: 0, z: l.z0, yaw: 0, roll: 0 }));
}
// A competitor is down. Races are won on time, park contests on points.
export function finished(r) {
  const v = state.event;
  if (!v || r.torch) return;
  const len = v.trail.length, time = len / (24 + v.e.stage * 3) * (1.75 - r.fast * 0.42) + r.falls * 4;
  v.board.push(v.kind === 'race' ? { name: r.name, by: time, text: `${Math.floor(time / 60)}:${(time % 60).toFixed(2).padStart(5, '0')}` } : { name: r.name, by: -r.points, text: `${r.points.toFixed(1)} points` });
  v.board.sort((a, b) => a.by - b.by);
}
// ------------------------------------------------------------ the two choices
// The evening before: how to set things up. The forecast says which suits the day.
const WORDS = { race: ['Icy and fast', 'Balanced', 'Soft and safe'], park: ['Go big', 'Balanced', 'Keep it mellow'], torch: ['Fireworks finale', 'Classic', 'Quiet and close'], concert: ['Big and loud', 'Balanced', 'Cozy set'] };
const PLANS = ['bold', 'balanced', 'gentle'], SUITS = { clear: 'bold', cloud: 'balanced', snow: 'gentle' };
export const kindOn = (b, day) => { const e = EVENTS[b.key]; return e.kind === 'games' ? (day - b.day === 1 ? 'park' : 'race') : e.kind; };
export const planChoices = (kind) => PLANS.map((k, i) => [k, WORDS[kind][i], ['Biggest thrills. Best under clear skies', 'Good on any day, best under cloud', 'Holds up in snow, but less exciting'][i]]);
export const planFor = (b, day) => b.plans?.[day - b.day] || 'balanced';
export function setPlan(b, day, plan) { b.plans ||= []; b.plans[day - b.day] = plan; }

// Halfway through: one call. The first answer is right when the sign points that way, the second when it doesn't.
const CALLS = {
  race: [{ ask: 'Wind at the start gate.', yes: 'The gusts are dying down.', no: 'The gusts are getting stronger.', picks: ['Wait half an hour', 'Lower the start'], wait: true },
    { ask: 'The course is getting rough.', yes: 'There’s plenty of daylight left.', no: 'Snow is moving in fast.', picks: ['Stop and smooth it', 'Race on'], wait: true }],
  park: [{ ask: 'The crowd wants an extra round.', yes: 'The riders are fresh and keen.', no: 'The riders look worn out.', picks: ['Give them one', 'Stick to the plan'] },
    { ask: 'Crosswind on the jumps.', yes: 'It comes and goes.', no: 'It hasn’t let up all day.', picks: ['Wait for a lull', 'Skip the biggest jump'], wait: true }],
  torch: [{ ask: 'Fog is drifting across the run.', yes: 'It’s thin and passing.', no: 'It’s getting thicker.', picks: ['Carry on as planned', 'Ski in close pairs'] }],
  concert: [{ ask: 'The square is packed.', yes: 'More people are still walking up.', no: 'People at the edges are heading home.', picks: ['Open the terrace', 'Bring everyone closer'] }]
};
/** @private Raise today's question halfway through. Left alone for forty minutes, the crew does something sensible. */
function ask(v) {
  const calls = v.b.calls ||= [], q = calls[v.leg];
  if (!q && state.hour > (v.from + v.to) / 2 - 0.3) { calls[v.leg] = { n: (rnd() * CALLS[v.kind].length) | 0, yes: rnd() < 0.5, at: state.hour, pick: null }; v.fresh = true; }
  else if (q && q.pick === null && state.hour > q.at + 0.67) q.pick = 2;
}
export function openCall() { const v = state.event, q = v?.b.calls?.[v.leg]; if (!q || q.pick !== null || !live()) return null; const c = CALLS[v.kind][q.n]; return { text: c.ask, sign: q.yes ? c.yes : c.no, picks: c.picks }; }
export function answer(i) {
  const v = state.event, q = v.b.calls[v.leg], c = CALLS[v.kind][q.n];
  q.pick = i;
  if (c.wait && i === 0) { v.wait = 0.5; v.to += 0.5; }
  return right(q) ? 'Good call. The crowd loved it.' : 'It didn’t go to plan, but the show goes on.';
}
/** @private */
const right = (q) => q.pick === (q.yes ? 0 : 1);

// Closing time on an event day: how good the show was, what it paid, and the trophy after its last day.
export function closeEvent(mood, left) {
  const v = state.event;
  if (!v) return null;
  const plan = planFor(v.b, state.season.day), off = Math.abs(PLANS.indexOf(plan) - PLANS.indexOf(SUITS[state.weather])), q = v.b.calls?.[v.leg];
  const parts = [
    { name: 'Course', most: 30, got: 30 - off * 10, tip: `Match the plan to the forecast. ${WORDS[v.kind][PLANS.indexOf(SUITS[state.weather])]} suited today.` },
    { name: 'Crowd', most: 30, got: Math.round(clamp(30 * (mood - 35) / 42 + (plan === 'bold' ? 4 : plan === 'gentle' ? -2 : 0), 0, 30)), tip: 'Happier guests make a louder crowd. Fix the top complaint first.' },
    { name: 'Care', most: 20, got: Math.max(4, 20 - Math.round(left * 8000 / Math.max(1500, state.arrived)) - (plan === 'bold' && off ? off * 4 : 0)), tip: left ? 'Nobody should wait for patrol. Add patrollers near busy runs.' : 'A bold plan in poor weather puts people at risk.' },
    { name: 'Your call', most: 20, got: !q || q.pick === 2 || q.pick === null ? 8 : right(q) ? 20 : 4, tip: !q || q.pick === 2 || q.pick === null ? 'Answer the question halfway through.' : 'Read the sign in the question before you answer.' }
  ];
  if (v.e.fans) {
    const seats = clamp(seatsFor(v.trail) / v.e.fans, 0, 1), most = v.e.lift ? 12 : 20, got = Math.round(seats * most) + (v.e.lift && v.lifted ? 8 : 0);
    const big = !!v.e.lift, k = big ? 0.7 : 0.8;
    for (const p of parts) { p.most *= k; p.got = Math.round(p.got * k); }
    parts.push({ name: 'Venue', most: 20, got, tip: seats < 1 ? `Build more stands ${v.trail ? `beside ${v.trail.name}` : 'around the village square'}.` : 'Keep a lift for the athletes.' });
    if (big) { const stage = staging(v.trail), short = stage.filter(([, n]) => !n.done).sort((a, b) => b[0] - a[0])[0]; parts.push({ name: 'Staging', most: 10, got: Math.round(stage.reduce((n, [w, q]) => n + w * Math.min(1, q.have / q.need), 0)), tip: short ? `It’s missing something: ${short[1].name[0].toLowerCase()}${short[1].name.slice(1)}.` : '' }); }
  }
  const score = parts.reduce((n, p) => n + p.got, 0), weak = parts.slice().sort((a, b) => a.got / a.most - b.got / b.most)[0];
  const pay = Math.round(purseOf(v.b.key) / v.e.days * clamp((score - 25) / 70, 0.1, 1.1) * (1 + 0.25 * perk('sponsor') + 0.04 * Math.min(3, gear('tents', v.trail).length) + (v.night ? 0.15 : 0)));
  // Fans buy a seat if there is one: up to six in ten of the day's guests.
  const seated = Math.round(Math.min(seatsFor(v.trail), state.arrived * 0.6)), gate = Math.round(seated * [10, 14, 20, 28, 32, 36][state.stage] * (gear('screen', v.trail).length ? 1.15 : 1));
  const stalls = Math.round(['truck', 'merch'].flatMap((k) => gear(k, v.trail)).reduce((n, b) => n + Math.min(specOf(b).sales, state.arrived * 0.4) * specOf(b).fee, 0));
  v.b.scores.push(score);
  const last = v.leg === v.e.days - 1, avg = Math.round(v.b.scores.reduce((a, b) => a + b, 0) / v.b.scores.length);
  const out = { name: v.e.name, key: v.b.key, score: last ? avg : score, parts, tip: weak.got < weak.most ? weak.tip : '', pay, seated, gate, stalls, last, leg: v.leg + 1, days: v.e.days, win: v.board[0]?.name, by: v.board[0]?.text, fame: v.e.fame / v.e.days * score / 75 * (gear('medals', v.trail).length ? 1.15 : 1) };
  if (last) state.trophies.push({ key: v.b.key, score: avg, season: state.season.no });
  state.event = null;
  if (last) freeLifts();
  return out;
}
export const medal = (score) => (score >= GOLD ? 'Gold' : score >= SILVER ? 'Silver' : 'Bronze');

// ------------------------------------------------------------ what may go wrong
// At most one thing, always announced the evening before, and settled with one choice. Never two days running.
export function forecastTrouble() {
  state.trouble = null;
  if (state.calm || state.dayNo < 3 || state.season.day >= SEASON || state.dayNo - (state.lastTrouble || 0) < 3) return;
  const lifts = state.lifts.filter((l) => l.open), worn = lifts.filter((l) => (l.wear || 0) >= 1).sort((a, b) => b.wear - a.wear)[0], high = lifts.filter((l) => !LIFTS[l.type].surface && heightAt(l.x1, l.z1) > 330);
  if (worn) state.trouble = { kind: 'wear', lift: state.lifts.indexOf(worn), price: Math.round(LIFTS[worn.type].cost * 0.12 / 100) * 100 };
  else if (high.length && rnd() < 0.2) state.trouble = { kind: 'wind', lift: state.lifts.indexOf(high[(rnd() * high.length) | 0]) };
  else if (state.tomorrow === 'snow' && rnd() < 0.35) state.trouble = { kind: 'storm', price: 3000 * (state.stage + 1) };
  if (state.trouble) state.lastTrouble = state.dayNo;
}
export function troubleText(q = state.trouble) {
  const l = state.lifts[q.lift];
  if (q.kind === 'storm') return { title: 'A big storm is coming', text: 'The road will be deep in snow by dawn.', picks: [['plough', `Plough all night, $${q.price.toLocaleString('en-US')}`], ['late', 'Leave it. A third fewer guests get here']] };
  if (!l) return null;
  if (q.kind === 'wind') return { title: `High winds at the top of ${l.name}`, text: 'It’s forecast to blow until lunch.', picks: [['hold', 'Close it until noon, then run normally'], ['slow', 'Run it at half speed all day']] };
  return { title: `${l.name} is due for service`, text: 'It has run hard for days. Left alone, it may stop tomorrow.', picks: [['fix', `Service it tonight, $${q.price.toLocaleString('en-US')}`], ['risk', 'Take the chance']] };
}
// Carry the choice into the new day. With none made, the free and careful option is taken.
export function startTrouble() {
  for (const l of state.lifts) { l.hold = null; l.slowed = false; }
  state.late = 1;
  const q = state.trouble, l = q && state.lifts[q.lift];
  state.trouble = null;
  if (!q) return;
  if (q.kind === 'storm') { if (q.choice === 'plough') state.cash -= q.price; else state.late = 0.67; }
  else if (l && q.kind === 'wind') { if (q.choice === 'slow') l.slowed = true; else l.hold = [0, 12]; }
  else if (l) { if (q.choice === 'fix') { state.cash -= q.price; l.wear = 0; } else { if (rnd() < 0.55) l.hold = [11, 13]; l.wear = 0.5; } }
}
export const held = (l) => !!l.hold && state.hour >= l.hold[0] && state.hour < l.hold[1];

// ------------------------------------------------------------ the turn of the year
export const newSeason = (no = 1, day = 1) => ({ no, day, booked: [], profit: 0, guests: 0, best: 0 });
export function endSeason(choice) {
  state.perks.push(choice); endSummer();
  state.season = newSeason(state.season.no + 1, 0);     // the morning makes it day 1
  const y = state.date.getFullYear() + (state.date.getMonth() > 6 ? 1 : 0);
  state.date = new Date(`${y}-12-18T12:00`);          // the next morning is opening day
  state.base = 26; state.fresh = 0;
}
