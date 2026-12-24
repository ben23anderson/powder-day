// How guests get from their cars to the snow. Close lots fill first. From a far lot they ride a cabriolet or a shuttle bus, or walk and grumble.
import { state } from './resort.js';
import { LIFTS, PLAZA, specOf } from './data.js';
import { doorOf } from './paths.js';

const NEAR = 330;                    // metres to the square that nobody minds walking
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const ends = (l) => [{ x: l.x0, z: l.z0 }, { x: l.x1, z: l.z1 }];
/** @private A link lift that runs from beside a lot to the village, as [lift, lot end, village end], or undefined. */
function linkFor(b) {
  for (const l of state.lifts) if (LIFTS[l.type].link && l.open) for (const [p, q] of [ends(l), ends(l).reverse()]) if (gap(p, b) < 150 && gap(q, PLAZA) < 260) return [l, p, q];
}
// Every lot, closest first, with the way in from it: walk, link, bus or far.
export function lots() {
  const bus = state.buildings.some((b) => b.type === 'shuttle');
  return state.buildings.filter((b) => b.type === 'parking').map((b) => { const d = gap(b, PLAZA), link = linkFor(b); return { b, d, link, way: link ? 'link' : d < NEAR ? 'walk' : bus ? 'bus' : 'far' }; }).sort((p, q) => p.d - q.d);
}
export const WAYS = { walk: 'A short walk from the square', link: 'Guests ride the link lift to the village', bus: 'Shuttle buses run to the square', far: 'Too far to walk. Build a shuttle stop, or a cabriolet from here to the village' };
// The first lot with room left.
export const findLot = (list) => list.find((q) => (q.b.parked || 0) < specOf(q.b).cars) || list[list.length - 1];
export const busStop = () => { const b = state.buildings.find((q) => q.type === 'shuttle'); return b ? doorOf(b) : { x: PLAZA.x, z: PLAZA.z }; };
