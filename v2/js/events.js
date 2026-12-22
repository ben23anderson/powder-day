// The season: its calendar, the events you host, the star rating, what may go wrong, and the bonus each winter ends with.
import { heightAt, clamp, rng } from './terrain.js';
import { state, openTrails, countOf } from './resort.js';
import { LIFTS, specOf, NAMES_OF_RIDERS } from './data.js';
import { groomedShare, patrolShare, patrolled, parkCover } from './ops.js';

const rnd = rng(77);
export const SEASON = 7;             // days in a winter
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
/** @private The open run closest to what a race asks for, and the biggest of those that qualify. */
const raceRun = (long, tall) => { const fit = (t) => Math.min(1, t.length / long) + Math.min(1, drop(t) / tall) + (t.smooth ? 0.5 : 0); return openTrails().filter((t) => !t.feats.length).sort((a, b) => fit(b) - fit(a) || drop(b) * b.length - drop(a) * a.length)[0]; };
/** @private */
const parkRun = () => openTrails().filter((t) => t.park).sort((a, b) => b.park.score - a.park.score)[0];
/** @private */
const litRun = () => openTrails().filter((t) => t.lit).sort((a, b) => b.length - a.length)[0];
/** @private */
const race = (long, tall) => () => { const t = raceRun(long, tall); return [need(`A race run ${feet(long).toLocaleString('en-US')} ft long, without a park`, t ? feet(t.length) : 0, feet(long), ' ft'), need(`${feet(tall).toLocaleString('en-US')} ft of vertical on it`, t ? feet(drop(t)) : 0, feet(tall), ' ft'), need('Groomed the night before', t?.smooth ? 1 : 0, 1)]; };
/** @private */
const park = (score) => () => { const t = parkRun(), c = t ? parkCover(t) : { have: 0, need: 1 }; return [need(`A park scoring ${score}`, t?.park.score || 0, score), need('Patrollers in reach of the park', c.have, c.need)]; };
export const hosted = (k) => (state.trophies || []).some((t) => t.key === k && t.score >= 60);
const starNeed = (n) => need(`A ${n}-star resort`, stars(), n, ' stars');

// `purse` is what sponsors pay for a perfect show. `fame` is reputation. `crowd` multiplies the guests who want to come.
export const EVENTS = {
  torch: { name: 'Torchlight parade', kind: 'torch', stage: 0, lead: 1, days: 1, from: 17.5, to: 19.5, cost: 2000, purse: 7000, fame: 1.5, crowd: 1.1, venue: litRun, note: 'Instructors ski down after dark, torches in hand.', needs: () => [need('A run with lights', litRun() ? 1 : 0, 1)] },
  town: { name: 'Town ski race', kind: 'race', stage: 0, lead: 1, days: 1, from: 11, to: 14, cost: 4000, purse: 14000, fame: 2, crowd: 1.15, venue: () => raceRun(450, 80), note: 'Neighbors, bragging rights and hot chocolate.', needs: race(450, 80) },
  jam: { name: 'Rail jam', kind: 'park', stage: 0, lead: 1, days: 1, from: 11, to: 14, cost: 5000, purse: 18000, fame: 2.5, crowd: 1.2, venue: parkRun, note: 'Local riders, loud music, one good park.', needs: park(45) },
  college: { name: 'College championships', kind: 'race', stage: 1, lead: 1, days: 1, from: 10.5, to: 14, cost: 20000, purse: 85000, fame: 4, crowd: 1.25, venue: () => raceRun(600, 140), note: 'Forty teams who need lunch and good patrol.', needs: () => [...race(600, 140)(), need('Runs in reach of patrol', Math.round(patrolShare() * 100), 60, '%'), need('Seats for lunch', total('seats'), 120), starNeed(2)] },
  concert: { name: 'Snow concert', kind: 'concert', stage: 1, lead: 1, days: 1, from: 15, to: 18, cost: 25000, purse: 95000, fame: 3, crowd: 1.3, venue: () => null, note: 'A headline band plays the base village.', needs: () => [need('An après bar at level 2', Math.max(0, ...state.buildings.filter((b) => b.type === 'bar').map((b) => b.level)), 2), need('Parking spaces for guests', total('cars'), 1800), starNeed(2)] },
  cup: { name: 'World Cup downhill', kind: 'race', stage: 2, lead: 2, days: 1, from: 10.5, to: 14, cost: 120000, purse: 620000, fame: 7, crowd: 1.35, venue: () => raceRun(1000, 260), title: true, note: 'The fastest skiers alive, live on television.', needs: () => [...race(1000, 260)(), need('Race run in reach of patrol', Math.round((raceRun(1000, 260) ? patrolled(raceRun(1000, 260)) : 0) * 100), 90, '%'), need('Rooms for teams', total('beds'), 250), starNeed(3)] },
  extreme: { name: 'Extreme Winter Games', kind: 'park', stage: 2, lead: 2, days: 2, from: 11, to: 15, cost: 180000, purse: 900000, fame: 8, crowd: 1.35, venue: parkRun, title: true, note: 'Big air, half pipe and night finals over two days.', needs: () => [...park(80)(), need('A half pipe in that park', parkRun()?.feats.filter((f) => f.k === 'pipe').length || 0, 1), need('A run with lights', litRun() ? 1 : 0, 1), need('Rooms for teams', total('beds'), 250), starNeed(3)] },
  games: { name: 'Winter Games', kind: 'games', stage: 3, lead: 2, days: 3, from: 10.5, to: 15, cost: 900000, purse: 4500000, fame: 12, crowd: 1.4, venue: (d) => (d === 1 ? parkRun() : raceRun(1000, 260)), title: true, note: 'Three days, the whole world watching. The flame in your village never goes out.', needs: () => [...race(1000, 260)(), ...park(80)(), need('World Cup hosted well', hosted('cup') ? 1 : 0, 1), need('Extreme Winter Games hosted well', hosted('extreme') ? 1 : 0, 1), need('Rooms for athletes', total('beds'), 550), need('Parking spaces for guests', total('cars'), 2700), need('A gondola or tram', state.lifts.filter((l) => l.open && LIFTS[l.type].cabin).length, 1), need('Runs in reach of patrol', Math.round(patrolShare() * 100), 75, '%'), starNeed(4)] }
};
export const ready = (k) => EVENTS[k].needs().every((n) => n.done);
export const bookedOn = (day) => (state.season.booked || []).find((b) => day >= b.day && day < b.day + EVENTS[b.key].days);
// Days this event could still go on this winter. One of each kind a winter.
export function freeDays(k) {
  const e = EVENTS[k], out = [];
  if (state.season.booked.some((b) => b.key === k)) return out;
  for (let d = state.season.day + e.lead; d + e.days - 1 <= SEASON; d++) if (Array.from({ length: e.days }, (_, i) => d + i).every((q) => !bookedOn(q))) out.push(d);
  return out;
}
export function book(k, day) { state.season.booked.push({ key: k, day, scores: [] }); state.cash -= EVENTS[k].cost; }
export function unbook(k) { const b = state.season.booked.find((q) => q.key === k); state.season.booked.splice(state.season.booked.indexOf(b), 1); state.cash += EVENTS[k].cost; }

// Morning of an event day. Without what it needs, it is called off and half the money is lost.
export function openEvent() {
  state.event = null;
  const b = bookedOn(state.season.day);
  if (!b || b.off) return;
  const e = EVENTS[b.key], leg = state.season.day - b.day, trail = e.venue(leg);
  if (!ready(b.key)) { b.off = true; state.cash += e.cost / 2; return; }
  const park = e.kind === 'park' || (e.kind === 'games' && leg === 1);
  state.event = { b, e, trail, leg, kind: e.kind === 'games' ? (park ? 'park' : 'race') : e.kind, board: [], sent: 0, field: e.kind === 'concert' ? 0 : e.kind === 'torch' ? 44 : 10 + e.stage * 3 };
}
// A venue is roped off from an hour before the first start until the last one is down.
export const roped = (t) => !!state.event && state.event.trail === t && state.event.kind !== 'torch' && state.hour > state.event.e.from - 1 && state.hour < state.event.e.to;
export const live = () => !!state.event && state.hour >= state.event.e.from && state.hour < state.event.e.to;
// Send competitors off at even gaps. `launch(trail, racer)` puts one on the snow.
export function stepEvent(launch) {
  const v = state.event;
  if (!v || !live() || !v.field || !state.trails.includes(v.trail)) return;
  const gap = (v.e.to - v.e.from - 0.6) / v.field;
  if (v.sent < v.field && state.hour >= v.e.from + v.sent * gap) {
    const n = v.sent++, name = NAMES_OF_RIDERS[(n * 7 + state.season.no * 3 + state.season.day) % NAMES_OF_RIDERS.length];
    launch(v.trail, { bib: n + 1, name, torch: v.kind === 'torch', fast: 1.55 + rnd() * 0.25, points: 0, from: state.hour, falls: 0 });
    v.now = `${n + 1} of ${v.field}, ${name}`;
  }
}
// A competitor is down. Races are won on time, park contests on points.
export function finished(r) {
  const v = state.event;
  if (!v || r.torch) return;
  const len = v.trail.length, time = len / (24 + v.e.stage * 3) * (1.75 - r.fast * 0.42) + r.falls * 4;
  v.board.push(v.kind === 'race' ? { name: r.name, by: time, text: `${Math.floor(time / 60)}:${(time % 60).toFixed(2).padStart(5, '0')}` } : { name: r.name, by: -r.points, text: `${r.points.toFixed(1)} points` });
  v.board.sort((a, b) => a.by - b.by);
}
// Closing time on an event day: how good the show was, what it paid, and the trophy after its last day.
export function closeEvent(mood, left) {
  const v = state.event;
  if (!v) return null;
  const weather = { clear: 1, cloud: 0.85, snow: 0.5 }[state.weather], score = Math.round(clamp(mood * 0.55 + 12 * weather + 14 * clamp(stars() / 4, 0, 1) + (left ? 0 : 12) + 14, 10, 100));
  const pay = Math.round(v.e.purse / v.e.days * (0.35 + score / 100 * 0.75) * (1 + 0.25 * perk('sponsor')));
  v.b.scores.push(score);
  const last = v.leg === v.e.days - 1, avg = Math.round(v.b.scores.reduce((a, b) => a + b, 0) / v.b.scores.length), out = { name: v.e.name, key: v.b.key, score: last ? avg : score, pay, last, leg: v.leg + 1, days: v.e.days, win: v.board[0]?.name, by: v.board[0]?.text, fame: v.e.fame / v.e.days * score / 75 };
  if (last) { state.trophies.push({ key: v.b.key, score: avg, season: state.season.no }); }
  state.event = null;
  return out;
}
export const medal = (score) => (score >= 80 ? 'Gold' : score >= 60 ? 'Silver' : 'Bronze');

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
  for (const l of state.lifts) { l.hold = null; l.slowed = false; l.wear = (l.wear || 0) + (l.open ? 0.11 : 0); }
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
  state.perks.push(choice);
  state.season = newSeason(state.season.no + 1, 0);     // the morning makes it day 1
  const y = state.date.getFullYear() + (state.date.getMonth() > 6 ? 1 : 0);
  state.date = new Date(`${y}-12-18T12:00`);          // the next morning is opening day
  state.base = 26; state.fresh = 0;
}
