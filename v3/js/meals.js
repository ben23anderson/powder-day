// Where guests eat. Food is only at lodges, so skiers plan their way to one: this works out how much skiing lies between any spot and the next meal.
import { state, liftsNear, runsFrom } from './resort.js';
import { BUILDINGS } from './data.js';
import { broken } from './upkeep.js';

export const SKI_TO_EAT = 1800;      // metres of runs a hungry skier will happily ski to reach a meal
const WALK = 240;                    // metres they'll go from the end of a run or the top of a lift
const BESIDE = 60;                   // metres from the edge of a run to a lodge they'd stop at on the way down

const near = (b, x, z) => Math.hypot(b.x - x, b.z - z);
// Food within a short walk of a spot, closest first.
export const foodNear = (x, z) => state.buildings.filter((b) => BUILDINGS[b.type].food && !broken(b) && near(b, x, z) < WALK).sort((a, b) => near(a, x, z) - near(b, x, z));

/** @private Lodges a run passes on its way down, and the step where a skier would pull over. */
function passing(t) {
  const out = [];
  for (const b of state.buildings) if (BUILDINGS[b.type].food) {
    let at = -1, best = t.width / 2 + BESIDE;
    t.line.forEach((p, i) => { const d = near(b, p[0], p[1]); if (d < best) { best = d; at = i; } });
    if (at > 0) out.push({ at, b });
  }
  return out;
}

// Skiing left before a meal, from each step of every run (`t.meal`) and from the top of every lift (`l.meal`). Riding a lift is a rest, so it doesn't count.
export function planMeals() {
  for (const l of state.lifts) l.meal = foodNear(l.x1, l.z1).length ? 0 : Infinity;
  const runs = state.trails.filter((t) => t.open && !t.dead);
  for (const t of state.trails) { t.meal = new Array(t.line.length).fill(Infinity); t.stops = passing(t); }
  const ends = new Map(runs.map((t) => { const [x, z] = t.line[t.line.length - 1]; return [t, { fed: foodNear(x, z).length > 0, lifts: liftsNear(x, z, 420).filter((l) => l.open) }]; }));
  // Each pass lets the answer travel one more run or lift, until nothing gets closer.
  for (let more = true; more;) {
    more = false;
    for (const t of runs) {
      const { fed, lifts } = ends.get(t), last = t.line.length - 1;
      let left = fed ? 0 : t.into?.trail.open ? t.into.trail.meal[t.into.at] : t.crest ? t.crest.meal : Math.min(Infinity, ...lifts.map((l) => l.meal), ...(t.on?.starts || []).map((q) => q.meal[0]));
      for (let i = last; i >= 0; i--) {
        if (i < last) left += t.step[i + 1];
        for (const f of t.forks) if (f.at === i) left = Math.min(left, f.trail.meal[0]);
        for (const p of t.stops) if (p.at === i) left = 0;
        if (left < t.meal[i] - 0.5) { t.meal[i] = left; more = true; }
      }
    }
    for (const l of state.lifts) for (const t of runsFrom(l)) {
      const d = runs.includes(t) ? t.meal[l.entry.get(t) || l.m?.entry.get(t) || 0] : Infinity;
      if (d < l.meal - 0.5) { l.meal = d; more = true; }
    }
  }
}

// How strongly a hungry skier leans toward a way down, given the skiing left before a meal.
export const lure = (meal) => (meal > SKI_TO_EAT ? 0.05 : 1 / (0.15 + meal / SKI_TO_EAT));

// Runs and lifts that bring skiers right to a building's door.
export function broughtBy(b) {
  const ends = state.trails.filter((t) => t.open && !t.dead && (near(b, ...t.line[t.line.length - 1]) < WALK || passing(t).some((p) => p.b === b)));
  return [...ends, ...state.lifts.filter((l) => l.open && near(b, l.x1, l.z1) < WALK)];
}
