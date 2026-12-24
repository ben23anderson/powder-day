// The mountain crews: snowcats that groom at night, ski patrol by day, and lights that keep runs open after dark.
import { heightAt } from './terrain.js';
import { state, openTrails, runsFrom } from './resort.js';
import { specOf, LIFTS } from './data.js';
import { featSpot } from './park.js';
import { tooBig, trimmed, wild, flat } from './runs.js';
import { controlled } from './weather.js';
import { charm } from './upkeep.js';
import { roped, held, perk, reserved } from './events.js';

export const CAT = { cost: 20000, run: 350, range: 2000 };   // `range`: metres of standard-width run one cat grooms in a night
export const LIGHTS = { perM: 60, run: 500 };
const GIVE_UP = 80;                  // seconds an injured guest lies there when nobody can come

const crews = (type) => state.buildings.filter((b) => b.type === type);
const inReach = (b, x, z) => Math.hypot(b.x - x, b.z - z) < specOf(b).reach;

// ------------------------------------------------------------ snowcats
export const catCount = () => crews('shed').reduce((n, b) => n + (b.cats || 0), 0);
// A wide run takes more passes, so it uses up more of a cat's night.
export const catRange = () => CAT.range * (1 + 0.25 * perk('range'));
export const catWork = (t) => t.length * t.width / 36;

// Who grooms what tonight. Runs marked first go first, then the most skied, each to the shed in reach with the most range left.
export function groomPlan() {
  const sheds = crews('shed').map((b) => ({ b, left: (b.cats || 0) * catRange() * (0.5 + 0.5 * charm(b)) })), jobs = new Map(), missed = new Map();
  const runs = openTrails().filter((t) => t.groom && !wild(t) && t.style !== 'glade' && (t.style !== 'mogul' || tooBig(t))).sort((a, b) => !!b.first - !!a.first || (b.passes || 0) / b.length - (a.passes || 0) / a.length);
  for (const t of runs) {
    const near = sheds.filter((s) => t.line.some((p) => inReach(s.b, p[0], p[1]))).sort((a, b) => b.left - a.left);
    if (!near.length) missed.set(t, 'No snowcat shed reaches it.');
    else if (near[0].left < catWork(t)) missed.set(t, near.some((s) => s.b.cats) ? 'Tonight’s snowcats run out of range before they get to it.' : 'The shed in reach has no snowcats.');
    else { near[0].left -= catWork(t); jobs.set(t, near[0].b); }
  }
  const sum = (list) => list.reduce((n, t) => n + catWork(t), 0);
  return { jobs, missed, done: sum([...jobs.keys()]), wanted: sum(runs) };
}
// The share of open runs that were groomed last night.
export function groomedShare() {
  const all = openTrails().filter(flat), sum = (l) => l.reduce((n, t) => n + t.length, 0);      // glades and moguls aren't meant to be flat
  return all.length ? sum(all.filter((t) => t.smooth)) / sum(all) : 0;
}
// Send the cats out: returns the metres groomed.
export function groomTonight() {
  const plan = groomPlan();
  for (const t of state.trails) t.smooth = plan.jobs.has(t);
  return plan.done;
}

// ------------------------------------------------------------ grooming in the daytime
// A cat works one half of the run going out and the other half coming back, so guests share what's left.
export const dayCats = [];           // { t, b, step, x, z, yaw, u, side, wear, price }
export const freshRuns = [];         // finished, and waiting for main to say so
export function clearDayCats() { dayCats.length = freshRuns.length = 0; }
export const catFor = (t) => dayCats.find((c) => c.t === t && c.step !== 'back');
export const catAt = (t) => dayCats.find((c) => c.t === t && c.step === 'work');
// The width guests can use right now, and how much of it is worth having between the trees.
export const lanes = (t) => t.width * (catAt(t) ? 0.5 : 1);
export const room = (t) => lanes(t) * (t.style === 'glade' ? 0.6 : 1);
export const dayPrice = (t) => Math.round((150 + catWork(t)) / 50) * 50;       // about twice the night rate
const DAY_CAT = 18;                  // metres a second while it works, and more with nobody in the way
const pace = (t) => DAY_CAT * (t.open ? 1 : 1.6);
export const dayMinutes = (t) => Math.max(5, Math.round(t.length * 2 / pace(t) / 2 / 5) * 5);   // a second is half a minute on the clock

// Why a cat can't go out to a run now, or '' if it can.
export function dayProblem(t) {
  const near = crews('shed').filter((b) => t.line.some((p) => inReach(b, p[0], p[1])));
  if (t.style === 'glade') return 'A snowcat can’t fit between the trees.';
  if (wild(t)) return 'This run is left wild.';
  if (roped(t)) return `${t.name} is roped off for the event.`;
  if (state.hour > closing() - 1.5) return 'It’s too close to closing. The snowcats go out tonight.';
  if (!near.length) return 'No snowcat shed reaches this run.';
  if (!near.some((b) => b.cats)) return 'The shed in reach has no snowcats.';
  return near.some(spare) ? '' : 'Every snowcat in reach is already out.';
}
const spare = (b) => (b.cats || 0) > dayCats.filter((c) => c.b === b).length;
export function groomNow(t) {
  const why = dayProblem(t);
  if (why) return why;
  const b = crews('shed').find((q) => spare(q) && t.line.some((p) => inReach(q, p[0], p[1]))), last = t.line.length - 1, from = (i) => Math.hypot(t.line[i][0] - b.x, t.line[i][1] - b.z);
  dayCats.push({ t, b, step: 'out', x: b.x, z: b.z, yaw: 0, up: from(last) < from(0), u: 0, side: 1, wear: Math.max(0, (t.passes || 0) - trimmed(t)), price: dayPrice(t) });
  return '';
}
export function stepDayCats(dt) {
  for (const c of [...dayCats]) {
    const { t, b } = c;
    if (!state.buildings.includes(b) || dayCats.filter((q) => q.b === b).indexOf(c) >= (b.cats || 0)) { dayCats.splice(dayCats.indexOf(c), 1); continue; }
    if (c.step !== 'back' && (!state.trails.includes(t) || roped(t))) c.step = 'back';
    if (c.step === 'out') { const [x, z] = t.line[c.up ? t.line.length - 1 : 0]; if (head(c, x, z, 26 * dt)) c.step = 'work'; }
    else if (c.step === 'work') {
      const go = Math.min(1 - c.u, dt * pace(t) / (t.length * 2));
      c.u += go; c.side = c.u < 0.5 ? 1 : -1;
      t.passes = Math.max(0, (t.passes || 0) - c.wear * go);
      state.today.grooming += c.price * go; state.today.midday = (state.today.midday || 0) + c.price * go;
      // Along the run and back again, starting from the end closest to the shed.
      const leg = c.u < 0.5 ? c.u * 2 : 2 - c.u * 2, far = (c.up ? 1 - leg : leg) * t.length, last = t.line.length - 1;
      let i = t.dist.findIndex((d) => d > far) - 1;
      if (i < 0) i = last - 1;
      const [ax, az] = t.line[i], [bx, bz] = t.line[i + 1], l = t.step[i + 1] || 1, k = Math.min(1, (far - t.dist[i]) / l), dx = (bx - ax) / l, dz = (bz - az) / l, off = c.side * t.width / 4, down = (c.u < 0.5) !== c.up ? 1 : -1;
      c.x = ax + (bx - ax) * k + dz * off; c.z = az + (bz - az) * k - dx * off; c.yaw = Math.atan2(dx * down, dz * down);
      if (c.u >= 1 - 1e-9) { t.smooth = flat(t); freshRuns.push(t); c.step = 'back'; }
    } else if (head(c, b.x, b.z, 26 * dt)) dayCats.splice(dayCats.indexOf(c), 1);
  }
}

// ------------------------------------------------------------ night skiing
export const DUSK = 15.6;            // lifts without a lit run stop loading
const LAST_RIDE = 20;
const litFrom = (l) => l.open && runsFrom(l).some((t) => t.open && !t.dead && t.lit);
export const nightOn = () => state.lifts.some(litFrom);
export const closing = () => (nightOn() || state.event?.night ? 21 : 18.2);
export const skiable = (t) => t.open && !t.dead && !roped(t) && !controlled(t) && (state.hour < DUSK || t.lit);
export const loading = (l) => l.open && !LIFTS[l.type].link && !held(l) && !reserved(l) && (state.hour < DUSK || (state.hour < LAST_RIDE && litFrom(l)));
// The after-work crowd, as a share of the day's guests. It takes about a mile of lit runs to draw them all.
export const nightShare = () => 0.13 * Math.min(1, openTrails().filter((t) => t.lit).reduce((n, t) => n + t.length, 0) / 1600);

// ------------------------------------------------------------ ski patrol
export const patrol = { calls: [], hurt: 0, left: 0, waits: [] };
export function clearPatrol() { Object.assign(patrol, { calls: [], hurt: 0, left: 0, waits: [] }); }

const huts = (x, z) => crews('patrol').filter((b) => inReach(b, x, z));
// How much of a run a patroller can get to quickly, 0 to 1.
export const patrolled = (t) => t.line.filter((p) => huts(p[0], p[1]).length).length / t.line.length;
export function patrolShare() {
  const all = openTrails(), sum = all.reduce((n, t) => n + t.length, 0);
  return sum ? all.reduce((n, t) => n + t.length * patrolled(t), 0) / sum : 0;
}
// Patrollers a park needs, from its hardest feature and how much there is to hit: { need, have }. They count when they can reach the hardest one.
export function parkCover(t) {
  if (!t.feats.length) return { need: 0, have: 0 };
  const top = t.feats.reduce((a, b) => (b.hard > a.hard ? b : a)), all = t.feats.reduce((n, f) => n + f.hard, 0), p = featSpot(t, top);
  return { need: top.hard >= 8.5 ? 6 : top.hard >= 6 || all >= 18 ? 4 : top.hard >= 3.5 ? 2 : 1, have: huts(p.x, p.z).reduce((n, b) => n + specOf(b).teams, 0) };
}

// Patrollers who can work a run after a storm.
export const stormTeams = (t) => crews('patrol').filter((b) => t.line.some((p) => inReach(b, p[0], p[1]))).reduce((n, b) => n + specOf(b).teams, 0);
export function callPatrol(s) { patrol.calls.push({ s, wait: 0, step: 'waiting' }); patrol.hurt++; }
/** @private Move a patroller straight toward a spot. True once there. */
function head(c, x, z, go) {
  const d = Math.hypot(x - c.x, z - c.z);
  c.yaw = Math.atan2(x - c.x, z - c.z);
  if (d <= go) { c.x = x; c.z = z; return true; }
  c.x += (x - c.x) / d * go; c.z += (z - c.z) / d * go;
  return false;
}
// Patrollers ski out to each injured guest, treat them, and bring them down to the hut. `over(s, seconds, helped)` is called at the end.
export function stepPatrol(dt, over) {
  for (const c of patrol.calls) {
    const { s } = c;
    if (s.mode !== 'hurt' || (c.hut && !state.buildings.includes(c.hut))) { if (s.mode === 'hurt') { c.hut = null; c.step = 'waiting'; } else { c.step = 'over'; continue; } }
    if (c.step === 'waiting' || c.step === 'out') c.wait += dt;
    if (c.step === 'waiting') {
      const free = huts(s.x, s.z).filter((b) => patrol.calls.filter((q) => q.hut === b).length < specOf(b).teams).sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0];
      if (free) Object.assign(c, { hut: free, step: 'out', x: free.x, z: free.z });
      else if (c.wait > GIVE_UP) { c.step = 'over'; patrol.left++; over(s, c.wait, false); }
    } else if (c.step === 'out') { if (head(c, s.x, s.z, 20 * dt * (1 + 0.3 * perk('rescue')))) { c.step = 'care'; c.care = 6; patrol.waits.push(c.wait); } }
    else if (c.step === 'care') { if ((c.care -= dt) < 0) c.step = 'back'; }
    else if (c.step === 'back') {
      const home = head(c, c.hut.x, c.hut.z, 15 * dt);
      s.x = c.x - Math.sin(c.yaw) * 4; s.z = c.z - Math.cos(c.yaw) * 4; s.yaw = c.yaw;   // riding the sled behind
      if (home) { c.step = 'over'; over(s, c.wait, true); }
    }
    s.y = heightAt(s.x, s.z); s.roll = 1.4;
  }
  patrol.calls = patrol.calls.filter((c) => c.step !== 'over');
}
