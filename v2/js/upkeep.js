// Upkeep: lifts and buildings wear a little every day. Mechanics put it right overnight for everything in their reach,
// and you choose when to overhaul something yourself or replace it. Nothing breaks unless it has been left for weeks.
import { state } from './resort.js';
import { LIFTS, BUILDINGS, specOf } from './data.js';
import { clamp } from './terrain.js';

const LIFT = 0.08, HOUSE = 0.03, AGE = 0.012;      // wear added each day, and how fast things grow old
const MEND = 0.16;                                 // wear one mechanic's job takes off
export const WORN = 0.6, BROKEN = 1.2;
const isLift = (q) => !!q.chairs || q.x0 !== undefined;
const cared = (b) => !BUILDINGS[b.type].bare && !b.due && !['parking', 'rack'].includes(b.type);
/** @private Everything that wears. */
export const things = () => [...state.lifts, ...state.buildings.filter(cared)];
export const nameOf = (q) => (isLift(q) ? q.name : specOf(q).name);
export const valueOf = (q) => (isLift(q) ? LIFTS[q.type].cost + LIFTS[q.type].perM * Math.hypot(q.x1 - q.x0, q.z1 - q.z0) : specOf(q).cost);
// The shape something is in, in a word.
export const shapeOf = (q) => { const w = q.wear || 0; return w < 0.25 ? 'Like new' : w < WORN ? 'Good' : w < 1 ? 'Worn' : isLift(q) || w < BROKEN ? 'Needs work' : 'Out of order'; };
export const broken = (b) => !state.calm && !isLift(b) && (b.wear || 0) >= BROKEN;
// Worn buildings please fewer guests.
export const charm = (b) => ((b.wear || 0) < WORN || state.calm ? 1 : (b.wear || 0) < 1 ? 0.8 : 0.5);

const shops = () => state.buildings.filter((b) => b.type === 'workshop');
const spots = (q) => (isLift(q) ? [[q.x0, q.z0], [(q.x0 + q.x1) / 2, (q.z0 + q.z1) / 2], [q.x1, q.z1]] : [[q.x, q.z]]);
export const reached = (q) => shops().some((b) => spots(q).some(([x, z]) => Math.hypot(b.x - x, b.z - z) < specOf(b).reach));
/** @private Old machinery can be kept going, but never quite like new. */
const floor = (q) => clamp((q.old || 0) * 0.35, 0, 0.55);
// A night's work: the mechanics take the most worn things in reach first.
export function mendTonight() {
  const jobs = new Map(shops().map((b) => [b, specOf(b).mend])), done = [];
  for (const q of things().sort((a, b) => (b.wear || 0) - (a.wear || 0))) {
    while ((q.wear || 0) > floor(q) + 0.02) {
      const b = [...jobs.keys()].find((w) => jobs.get(w) > 0 && spots(q).some(([x, z]) => Math.hypot(w.x - x, w.z - z) < specOf(w).reach));
      if (!b) break;
      jobs.set(b, jobs.get(b) - 1); q.wear = Math.max(floor(q), q.wear - MEND);
      if (!done.includes(q)) done.push(q);
    }
  }
  return done.length;
}
// Another day of use. A closed lift hardly wears.
export function wearDay() {
  for (const q of things()) {
    q.old = (q.old || 0) + AGE;
    q.wear = Math.min(1.4, (q.wear || 0) + (isLift(q) ? (q.open ? LIFT : LIFT * 0.1) : HOUSE) * (1 + q.old));
  }
}
const round = (v) => Math.max(500, Math.round(v / 500) * 500);
// An overhaul puts it right and takes half the years off. A replacement is new in every way.
export const overhaulPrice = (q) => round(valueOf(q) * 0.06), replacePrice = (q) => round(valueOf(q) * 0.35);
export function overhaul(q) { state.cash -= overhaulPrice(q); q.wear = 0; q.old = (q.old || 0) / 2; }
export function replace(q) { state.cash -= replacePrice(q); q.wear = 0; q.old = 0; }
// Things that have been left too long and that no mechanic will get to.
export const wornOut = () => things().filter((q) => (q.wear || 0) >= WORN).sort((a, b) => b.wear - a.wear);
export const wellKept = () => { const all = things(); return all.length ? all.filter((q) => (q.wear || 0) < WORN).length / all.length : 1; };
