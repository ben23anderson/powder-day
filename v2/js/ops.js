// The mountain crews: snowcats that groom at night, ski patrol by day, and lights that keep runs open after dark.
import { heightAt } from './terrain.js';
import { state, openTrails } from './resort.js';
import { specOf } from './data.js';
import { featSpot } from './park.js';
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

// Who grooms what tonight. The most skied runs go first, each to the shed in reach with the most range left.
export function groomPlan() {
  const sheds = crews('shed').map((b) => ({ b, left: (b.cats || 0) * catRange() })), jobs = new Map(), missed = new Map();
  const runs = openTrails().filter((t) => t.groom).sort((a, b) => (b.passes || 0) / b.length - (a.passes || 0) / a.length);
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
  const all = openTrails(), sum = (l) => l.reduce((n, t) => n + t.length, 0);
  return all.length ? sum(all.filter((t) => t.smooth)) / sum(all) : 0;
}
// Send the cats out: returns the metres groomed.
export function groomTonight() {
  const plan = groomPlan();
  for (const t of state.trails) t.smooth = plan.jobs.has(t);
  return plan.done;
}

// ------------------------------------------------------------ night skiing
export const DUSK = 15.6;            // lifts without a lit run stop loading
const LAST_RIDE = 20;
const litFrom = (l) => l.open && (l.starts || []).some((t) => t.open && !t.dead && t.lit);
export const nightOn = () => state.lifts.some(litFrom);
export const closing = () => (nightOn() ? 21 : 18.2);
export const skiable = (t) => t.open && !t.dead && !roped(t) && (state.hour < DUSK || t.lit);
export const loading = (l) => l.open && !held(l) && !reserved(l) && (state.hour < DUSK || (state.hour < LAST_RIDE && litFrom(l)));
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
